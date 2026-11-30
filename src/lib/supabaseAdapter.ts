import type {
  AuditEntry,
  EvidenceClaim,
  ExtractedField,
  ExtractionDraft,
  FamilyMember,
  HealthDocument,
  LabMetric,
  Medication,
  TimelineEvent,
  VerificationState,
} from '../types/aura.ts';
import { getSupabase, isSupabaseConfigured } from './supabase.ts';
import {
  INITIAL_AUDIT_LOG,
  INITIAL_DOCUMENTS,
  INITIAL_EXTRACTION_DRAFTS,
  INITIAL_LABS,
  INITIAL_MEDICATIONS,
  INITIAL_MEMBERS,
  INITIAL_TIMELINE,
} from '../data/demoFamily.ts';

export interface FamilyWorkspaceData {
  members: FamilyMember[];
  medications: Medication[];
  documents: HealthDocument[];
  labs: LabMetric[];
  timeline: TimelineEvent[];
  drafts: ExtractionDraft[];
  auditLog: AuditEntry[];
  source: 'supabase' | 'synthetic';
}

function mapVerificationState(state?: string): VerificationState {
  switch (state) {
    case 'verified':
      return 'verified';
    case 'from_record':
      return 'from_record';
    case 'needs_confirmation':
      return 'needs_confirmation';
    case 'historical':
      return 'historical';
    case 'outdated':
      return 'outdated';
    case 'unknown':
    default:
      return 'unknown';
  }
}

/**
 * Loads family workspace data from Supabase if configured,
 * or safely falls back to synthetic multi-member demo records.
 */
export async function loadFamilyWorkspace(): Promise<FamilyWorkspaceData> {
  const supabase = getSupabase();

  if (!isSupabaseConfigured() || !supabase) {
    return {
      members: INITIAL_MEMBERS,
      medications: INITIAL_MEDICATIONS,
      documents: INITIAL_DOCUMENTS,
      labs: INITIAL_LABS,
      timeline: INITIAL_TIMELINE,
      drafts: INITIAL_EXTRACTION_DRAFTS,
      auditLog: INITIAL_AUDIT_LOG,
      source: 'synthetic',
    };
  }

  try {
    // 1. Fetch patients
    const { data: patients, error: pErr } = await supabase
      .from('patients')
      .select('*, emergency_contacts(*), emergency_profiles(*)');

    if (pErr || !patients || patients.length === 0) {
      console.warn('[AURA_ADAPTER] Falling back to synthetic baseline: no patients found or unauthenticated.');
      return {
        members: INITIAL_MEMBERS,
        medications: INITIAL_MEDICATIONS,
        documents: INITIAL_DOCUMENTS,
        labs: INITIAL_LABS,
        timeline: INITIAL_TIMELINE,
        drafts: INITIAL_EXTRACTION_DRAFTS,
        auditLog: INITIAL_AUDIT_LOG,
        source: 'synthetic',
      };
    }

    // 2. Fetch medication entities
    const { data: dbMeds } = await supabase.from('medication_entities').select('*');

    // 3. Fetch health facts (allergies, conditions, lab results)
    const { data: dbFacts } = await supabase.from('health_facts').select('*');

    // 4. Fetch documents
    const { data: dbDocs } = await supabase.from('documents').select('*');

    // 5. Fetch care events
    const { data: dbEvents } = await supabase.from('care_events').select('*');

    // 6. Fetch document extractions
    const { data: dbDrafts } = await supabase
      .from('document_extractions')
      .select('*, documents(original_filename, document_type, patient_id)');

    // Map Patients -> FamilyMembers
    const members: FamilyMember[] = patients.map((p) => {
      const pFacts = (dbFacts || []).filter((f) => f.patient_id === p.id);
      const allergies = pFacts
        .filter((f) => f.fact_type === 'allergy')
        .map((f, i) => ({
          id: f.id || `alg-${p.id}-${i}`,
          allergen: f.value?.allergen || 'Unknown allergen',
          severity: (f.value?.severity || 'Unknown') as any,
          reaction: f.value?.reaction || undefined,
          verificationState: mapVerificationState(f.verification_state),
          sourceDocId: f.source_document_id || undefined,
          sourceLabel: f.value?.sourceLabel || undefined,
          updatedAt: f.effective_date || f.created_at?.slice(0, 10) || '2026-11-15',
        }));

      const conditions = pFacts
        .filter((f) => f.fact_type === 'condition')
        .map((f, i) => ({
          id: f.id || `cond-${p.id}-${i}`,
          name: f.value?.name || f.value?.condition || 'Documented Condition',
          sinceYear: f.value?.sinceYear || undefined,
          notes: f.value?.notes || undefined,
          verificationState: mapVerificationState(f.verification_state),
          sourceDocId: f.source_document_id || undefined,
          sourceLabel: f.value?.sourceLabel || undefined,
        }));

      const ec = Array.isArray(p.emergency_contacts) && p.emergency_contacts.length > 0
        ? p.emergency_contacts[0]
        : { display_name: 'Family Contact', relationship: 'Relative', phone: '+91 99999 00000' };

      const ep = Array.isArray(p.emergency_profiles) && p.emergency_profiles.length > 0
        ? p.emergency_profiles[0]
        : null;

      const birthYear = p.date_of_birth ? parseInt(p.date_of_birth.slice(0, 4), 10) : 1970;
      const currentYear = new Date().getFullYear();
      const age = Number.isFinite(birthYear) ? currentYear - birthYear : 50;

      return {
        id: p.id,
        fullName: p.display_name,
        familyRoleLabel: p.relationship || 'Family Member',
        age,
        bloodGroup: p.blood_group || 'O+',
        bloodGroupVerified: 'verified',
        allergyStatus: allergies.length > 0
          ? 'known'
          : p.metadata?.allergyStatus === 'none_known'
            ? 'none_known'
            : 'unknown_needs_confirmation',
        allergies,
        conditions,
        emergencyContact: {
          name: ec.display_name,
          relationship: ec.relationship || 'Caregiver',
          phone: ec.phone,
        },
        primaryDoctor: {
          name: p.metadata?.doctorName || 'Dr. Assigned Physician',
          specialty: p.metadata?.doctorSpecialty || 'Family Medicine',
          clinic: p.metadata?.doctorClinic || 'Health Clinic',
          phone: p.metadata?.doctorPhone || '+91 80 0000 0000',
        },
        emergencyEnabled: p.emergency_profile_enabled ?? true,
        lastVerifiedAt: ep?.last_verified_at?.slice(0, 10) || '2026-11-15',
        lastSyncedAt: ep?.last_synced_at || new Date().toISOString(),
        permissionRole: 'Caregiver (Full Edit)',
      };
    });

    // Map Medication Entities -> Medications
    const medications: Medication[] = (dbMeds || []).map((m) => {
      const isHistorical = m.medication_status === 'historical';
      const isPending = m.medication_status === 'needs_confirmation';
      return {
        id: m.id,
        memberId: m.patient_id,
        name: m.recorded_name,
        brandName: m.normalized_name !== m.recorded_name ? m.recorded_name : undefined,
        genericName: m.normalized_name || m.recorded_name,
        formPackaging: m.form || undefined,
        dose: m.strength || 'As directed',
        frequency: m.instructions_as_recorded || 'Daily',
        status: isHistorical ? 'historical' : isPending ? 'needs_confirmation' : 'active',
        verificationState: mapVerificationState(m.verification_state),
        startDate: m.start_date || '2026-01-01',
        endDate: m.end_date || undefined,
        sourceDocId: m.source_document_id || undefined,
        prescribedBy: m.prescribing_doctor || undefined,
      };
    });

    // Map Health Facts (labs) -> LabMetrics
    const labs: LabMetric[] = (dbFacts || [])
      .filter((f) => f.fact_type === 'lab_result')
      .map((f) => ({
        id: f.id,
        memberId: f.patient_id,
        testName: f.value?.testName || 'Lab Test',
        value: String(f.value?.value || ''),
        numericValue: Number(f.value?.numericValue || 0),
        unit: f.value?.unit || '',
        referenceRange: f.value?.referenceRange || '',
        flag: f.value?.flag || 'Normal',
        measuredAt: f.effective_date || f.created_at?.slice(0, 10) || '2026-11-15',
        sourceDocId: f.source_document_id || 'doc-source',
        sourceTitle: f.value?.sourceTitle || 'Lab Panel',
        verificationState: mapVerificationState(f.verification_state),
      }));

    // Map Documents -> HealthDocuments
    const documents: HealthDocument[] = (dbDocs || []).map((d) => ({
      id: d.id,
      memberId: d.patient_id,
      title: d.original_filename,
      type: (d.document_type || 'prescription') as any,
      date: d.document_date || d.created_at?.slice(0, 10) || '2026-11-15',
      doctorOrLab: d.metadata?.doctorOrLab || 'Diagnostic Center',
      status: mapVerificationState(d.processing_status === 'confirmed' ? 'verified' : 'needs_confirmation'),
      summary: d.metadata?.summary || `Document uploaded on ${d.created_at?.slice(0, 10)}`,
      rawExcerpt: d.metadata?.rawExcerpt || d.original_filename,
      storageKey: d.storage_key || undefined,
    }));

    // Map Care Events -> TimelineEvents
    const timeline: TimelineEvent[] = (dbEvents || []).map((e) => ({
      id: e.id,
      memberId: e.patient_id,
      category: (e.event_type || 'visit') as any,
      title: e.summary,
      date: e.event_date ? e.event_date.slice(0, 10) : e.created_at?.slice(0, 10) || '2026-11-15',
      clinicianOrSource: e.metadata?.source || 'Clinical Record',
      summary: e.summary,
      details: Array.isArray(e.details) ? e.details : e.details ? [e.details] : [],
      verificationState: mapVerificationState(e.verification_state),
      sourceDocId: e.source_document_id || undefined,
    }));

    // Map Extractions -> ExtractionDrafts
    const drafts: ExtractionDraft[] = (dbDrafts || [])
      .filter((dr) => dr.review_status === 'pending')
      .map((dr) => {
        const payload = dr.extracted_payload || {};
        const fields: ExtractedField[] = Array.isArray(payload.fields)
          ? payload.fields
          : [];
        return {
          id: dr.id,
          memberId: dr.documents?.patient_id || '',
          documentId: dr.document_id,
          documentTitle: dr.documents?.original_filename || 'Uploaded Document',
          documentType: (dr.documents?.document_type || 'prescription') as any,
          createdAt: dr.created_at?.slice(0, 10) || '2026-11-15',
          attentionSummary: `Review extraction for ${dr.documents?.original_filename || 'Document'}`,
          status: 'pending_review',
          fields,
        };
      });

    return {
      members,
      medications: medications.length > 0 ? medications : INITIAL_MEDICATIONS,
      documents: documents.length > 0 ? documents : INITIAL_DOCUMENTS,
      labs: labs.length > 0 ? labs : INITIAL_LABS,
      timeline: timeline.length > 0 ? timeline : INITIAL_TIMELINE,
      drafts: drafts.length > 0 ? drafts : INITIAL_EXTRACTION_DRAFTS,
      auditLog: INITIAL_AUDIT_LOG,
      source: 'supabase',
    };
  } catch (err) {
    console.warn('[AURA_ADAPTER] Supabase connection error; falling back to demo baseline:', err);
    return {
      members: INITIAL_MEMBERS,
      medications: INITIAL_MEDICATIONS,
      documents: INITIAL_DOCUMENTS,
      labs: INITIAL_LABS,
      timeline: INITIAL_TIMELINE,
      drafts: INITIAL_EXTRACTION_DRAFTS,
      auditLog: INITIAL_AUDIT_LOG,
      source: 'synthetic',
    };
  }
}

/**
 * Confirms a medication entity in Supabase.
 */
export async function confirmMedicationInSupabase(medId: string): Promise<boolean> {
  const supabase = getSupabase();
  if (!supabase || !isSupabaseConfigured()) return true;

  const { error } = await supabase
    .from('medication_entities')
    .update({
      medication_status: 'current_confirmed',
      verification_state: 'verified',
      updated_at: new Date().toISOString(),
    })
    .eq('id', medId);

  return !error;
}

/**
 * Moves a medication entity to historical status in Supabase.
 */
export async function markMedicationHistoricalInSupabase(medId: string): Promise<boolean> {
  const supabase = getSupabase();
  if (!supabase || !isSupabaseConfigured()) return true;

  const { error } = await supabase
    .from('medication_entities')
    .update({
      medication_status: 'historical',
      verification_state: 'historical',
      end_date: new Date().toISOString().slice(0, 10),
      updated_at: new Date().toISOString(),
    })
    .eq('id', medId);

  return !error;
}
