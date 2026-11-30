import React, { useEffect, useState } from 'react';
import {
  INITIAL_AUDIT_LOG,
  INITIAL_DOCUMENTS,
  INITIAL_EXTRACTION_DRAFTS,
  INITIAL_LABS,
  INITIAL_MEDICATIONS,
  INITIAL_MEMBERS,
  INITIAL_TIMELINE,
} from './data/demoFamily';
import type {
  AppTab,
  AuditEntry,
  DocumentType,
  ExtractedField,
  ExtractionDraft,
  FamilyMember,
  HealthDocument,
  LabMetric,
  Medication,
  TimelineEvent,
} from './types/aura';
import { Shell } from './components/Shell';
import { SourceDocumentModal } from './components/SourceDocumentModal';
import { lookupMedicineReference } from './lib/clinicalSafety';
import {
  confirmMedicationInSupabase,
  loadFamilyWorkspace,
  markMedicationHistoricalInSupabase,
} from './lib/supabaseAdapter';
import { HomeView } from './views/HomeView';
import { FamilyView } from './views/FamilyView';
import { MemberProfileView } from './views/MemberProfileView';
import { TimelineView } from './views/TimelineView';
import { MedicinesView } from './views/MedicinesView';
import { RecordsView } from './views/RecordsView';
import { AskAuraView } from './views/AskAuraView';
import { DoctorBriefView } from './views/DoctorBriefView';
import { SettingsView } from './views/SettingsView';
import { EmergencyModeOverlay } from './views/EmergencyModeOverlay';
import { AddRecordModal } from './views/AddRecordModal';
import { ExtractionReviewModal } from './views/ExtractionReviewModal';
import { MemberModal, type MemberFormData } from './views/MemberModal';
import { MedicationModal, type MedicationFormData } from './views/MedicationModal';
import {
  createPatient,
  updatePatient,
  resolveActiveFamilyId,
  createMedication,
  updateMedication,
  confirmMedication,
  markMedicationHistorical,
  recordPrescriptionOmissionDiscrepancy,
  createDocumentRecord,
  saveExtractionDraft,
  confirmAndPromoteExtractionDraft,
} from './lib/supabaseDataService';
import { AuthProvider, useAuth } from './features/auth/AuthContext';
import { AuthScreen } from './features/auth/AuthScreen';

function AuthenticatedApp() {
  const { session, user, isDemoMode, loading, signOut, exitDemoMode } = useAuth();
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [selectedMemberId, setSelectedMemberId] = useState<string>('mem-ramesh');
  const [askPreset, setAskPreset] = useState<{ question?: string; memberId?: string }>({});

  const [members, setMembers] = useState<FamilyMember[]>(INITIAL_MEMBERS);
  const [medications, setMedications] = useState<Medication[]>(INITIAL_MEDICATIONS);
  const [documents, setDocuments] = useState<HealthDocument[]>(INITIAL_DOCUMENTS);
  const [labs, setLabs] = useState<LabMetric[]>(INITIAL_LABS);
  const [timeline, setTimeline] = useState<TimelineEvent[]>(INITIAL_TIMELINE);
  const [drafts, setDrafts] = useState<ExtractionDraft[]>(INITIAL_EXTRACTION_DRAFTS);
  const [auditLog, setAuditLog] = useState<AuditEntry[]>(INITIAL_AUDIT_LOG);

  const [emergencyOpen, setEmergencyOpen] = useState(false);
  const [emergencyInitialMemberId, setEmergencyInitialMemberId] = useState<string | null>(null);
  const [addRecordOpen, setAddRecordOpen] = useState(false);
  const [addRecordMemberId, setAddRecordMemberId] = useState<string | undefined>(undefined);
  const [activeReviewDraftId, setActiveReviewDraftId] = useState<string | null>(null);
  const [viewingDocId, setViewingDocId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Sub-Stage C: Family Member Persistence State
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [memberModalMode, setMemberModalMode] = useState<'add' | 'edit'>('add');
  const [editingMember, setEditingMember] = useState<FamilyMember | null>(null);
  const [isSavingMember, setIsSavingMember] = useState(false);
  const [memberSaveError, setMemberSaveError] = useState<string | null>(null);

  // Sub-Stage D: Medication Persistence State
  const [medicationModalOpen, setMedicationModalOpen] = useState(false);
  const [medicationModalMode, setMedicationModalMode] = useState<'create' | 'edit'>('create');
  const [editingMedication, setEditingMedication] = useState<Medication | null>(null);
  const [medicationMemberId, setMedicationMemberId] = useState<string>('mem-ramesh');
  const [isSavingMedication, setIsSavingMedication] = useState(false);
  const [medicationSaveError, setMedicationSaveError] = useState<string | null>(null);

  const notify = (message: string) => {
    setToastMessage(message);
  };

  useEffect(() => {
    let isMounted = true;
    loadFamilyWorkspace().then((data) => {
      if (!isMounted) return;
      setMembers(data.members);
      setMedications(data.medications);
      setDocuments(data.documents);
      setLabs(data.labs);
      setTimeline(data.timeline);
      setDrafts(data.drafts);
      setAuditLog(data.auditLog);
      if (data.source === 'supabase') {
        notify('Connected to Supabase cloud database.');
      }
    });
    return () => {
      isMounted = false;
    };
  }, [session]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F7F7F4] flex flex-col items-center justify-center p-4">
        <div className="h-10 w-10 animate-spin rounded-full border-3 border-[#176B61] border-t-transparent" />
        <p className="mt-4 text-sm text-[#52605C] font-semibold">Connecting AURA Health Caregiver Workspace...</p>
      </div>
    );
  }

  if (!session && !isDemoMode) {
    return <AuthScreen />;
  }

  const appendAudit = (action: string, scope: string, outcome: AuditEntry['outcome'] = 'allowed') => {
    const now = new Date().toISOString().slice(0, 16).replace('T', ' ');
    setAuditLog((prev) => [
      {
        id: `aud-${Date.now()}`,
        timestamp: now,
        action,
        actor: 'Caregiver (Active Session)',
        scope,
        outcome,
      },
      ...prev,
    ]);
  };

  const pendingDraftCount = drafts.filter((d) => d.status === 'pending_review').length;

  const openEmergency = (memberId: string | null = null) => {
    setEmergencyInitialMemberId(memberId);
    setEmergencyOpen(true);
    appendAudit('Opened Emergency Mode', memberId || 'Who needs help selector', 'allowed');
  };

  const handleSelectMember = (memberId: string) => {
    setSelectedMemberId(memberId);
    setActiveTab('member');
  };

  const handleOpenAsk = (presetQuestion?: string, memberId?: string) => {
    setAskPreset({ question: presetQuestion, memberId });
    setActiveTab('ask');
  };

  const handleConfirmMedication = async (medId: string) => {
    const target = medications.find((m) => m.id === medId);
    if (!target) return;

    if (isDemoMode) {
      setMedications((prev) => {
        return prev.map((m) => {
          if (m.id === medId) {
            return {
              ...m,
              status: 'active',
              verificationState: 'verified',
              changeNote: undefined,
            };
          }
          if (
            target.name.toLowerCase() === m.name.toLowerCase() &&
            m.memberId === target.memberId &&
            m.id !== target.id &&
            m.status === 'active'
          ) {
            return {
              ...m,
              status: 'historical',
              verificationState: 'historical',
              endDate: target.startDate,
              timingNotes: `Replaced by ${target.dose} on ${target.startDate}`,
            };
          }
          return m;
        });
      });

      const member = members.find((m) => m.id === target.memberId);
      appendAudit(`Confirmed medication ${target.name} ${target.dose}`, member?.fullName || 'Family');
      notify(`${target.name} ${target.dose} confirmed as an active verified medicine (Demo Mode).`);
      return;
    }

    // Authenticated Mode
    try {
      const activeFamilyId = await resolveActiveFamilyId();
      const res = await confirmMedication(medId, activeFamilyId);
      if (!res.success) {
        notify(`Persistence error: ${res.error?.message || 'Failed to confirm medication in database'}`);
        return;
      }
      const refreshed = await loadFamilyWorkspace();
      setMedications(refreshed.medications);
      const member = members.find((m) => m.id === target.memberId);
      appendAudit(`Confirmed medication in database: ${target.name} ${target.dose}`, member?.fullName || 'Family');
      notify(`${target.name} ${target.dose} confirmed as active verified medicine in database.`);
    } catch (err: any) {
      notify(`Database error: ${err.message || 'Failed to update medication status'}`);
    }
  };

  const handleMarkHistorical = async (medId: string) => {
    const target = medications.find((m) => m.id === medId);
    if (!target) return;

    if (isDemoMode) {
      setMedications((prev) =>
        prev.map((m) =>
          m.id === medId
            ? {
                ...m,
                status: 'historical',
                verificationState: 'historical',
                endDate: new Date().toISOString().slice(0, 10),
              }
            : m
        )
      );
      notify(`${target.name} moved to historical medications (Demo Mode).`);
      return;
    }

    // Authenticated Mode
    try {
      const activeFamilyId = await resolveActiveFamilyId();
      const res = await markMedicationHistorical(medId, activeFamilyId, {
        endDate: new Date().toISOString().slice(0, 10),
        timingNotes: 'Moved to historical regimens by caregiver',
      });
      if (!res.success) {
        notify(`Persistence error: ${res.error?.message || 'Failed to move medication to historical in database'}`);
        return;
      }
      const refreshed = await loadFamilyWorkspace();
      setMedications(refreshed.medications);
      notify(`${target.name} moved to historical medications in database.`);
    } catch (err: any) {
      notify(`Database error: ${err.message || 'Failed to update medication in database'}`);
    }
  };

  const handleOpenAddMedication = (memberId: string) => {
    setMedicationMemberId(memberId);
    setEditingMedication(null);
    setMedicationModalMode('create');
    setMedicationSaveError(null);
    setMedicationModalOpen(true);
  };

  const handleOpenEditMedication = (med: Medication) => {
    setMedicationMemberId(med.memberId);
    setEditingMedication(med);
    setMedicationModalMode('edit');
    setMedicationSaveError(null);
    setMedicationModalOpen(true);
  };

  const handleSaveMedication = async (formData: MedicationFormData) => {
    setIsSavingMedication(true);
    setMedicationSaveError(null);

    const targetMember = members.find((m) => m.id === medicationMemberId) || members[0];

    // 1. DEMO MODE: Local synthetic state update
    if (isDemoMode) {
      if (medicationModalMode === 'edit' && editingMedication) {
        setMedications((prev) =>
          prev.map((m) =>
            m.id === editingMedication.id
              ? {
                  ...m,
                  name: formData.name,
                  brandName: formData.brandName,
                  genericName: formData.genericName,
                  dose: formData.dose,
                  formPackaging: formData.formPackaging,
                  frequency: formData.frequency,
                  timingNotes: formData.timingNotes,
                  startDate: formData.startDate,
                  endDate: formData.endDate,
                  status: formData.status,
                  verificationState: formData.verificationState,
                  prescribedBy: formData.prescribedBy,
                }
              : m
          )
        );
        appendAudit(`Updated medication: ${formData.name} ${formData.dose} for ${targetMember.fullName}`, 'Caregiver');
        notify(`Updated ${formData.name} in ${targetMember.fullName}'s regimen (Demo Mode).`);
      } else {
        const newMed: Medication = {
          id: `med-${Date.now()}`,
          memberId: medicationMemberId,
          name: formData.name,
          brandName: formData.brandName,
          genericName: formData.genericName || formData.name,
          dose: formData.dose,
          formPackaging: formData.formPackaging,
          frequency: formData.frequency,
          timingNotes: formData.timingNotes,
          startDate: formData.startDate || new Date().toISOString().slice(0, 10),
          endDate: formData.endDate,
          status: formData.status,
          verificationState: formData.verificationState,
          prescribedBy: formData.prescribedBy || targetMember.primaryDoctor.name,
          sourceTitle: formData.sourceTitle || 'Caregiver Verified Entry',
        };
        setMedications((prev) => [newMed, ...prev]);
        appendAudit(`Recorded new medication: ${formData.name} ${formData.dose} for ${targetMember.fullName}`, 'Caregiver');
        notify(`Added ${formData.name} ${formData.dose} to ${targetMember.fullName}'s regimen (Demo Mode).`);
      }
      setIsSavingMedication(false);
      setMedicationModalOpen(false);
      return;
    }

    // 2. AUTHENTICATED MODE: Persist directly to Supabase via service layer
    try {
      const activeFamilyId = await resolveActiveFamilyId();

      if (medicationModalMode === 'edit' && editingMedication) {
        const res = await updateMedication(editingMedication.id, activeFamilyId, {
          recordedName: formData.name,
          normalizedName: formData.genericName,
          strength: formData.dose,
          form: formData.formPackaging,
          instructions: formData.frequency,
          startDate: formData.startDate,
          endDate: formData.endDate,
          status: formData.status,
          verificationState: formData.verificationState,
          prescribingDoctor: formData.prescribedBy,
          metadata: {
            timingNotes: formData.timingNotes,
            sourceTitle: formData.sourceTitle,
          },
        });

        if (!res.success) {
          throw res.error || new Error('Failed to update medication in database');
        }

        const refreshed = await loadFamilyWorkspace();
        setMedications(refreshed.medications);
        appendAudit(`Updated medication in database: ${formData.name} ${formData.dose}`, 'Caregiver');
        notify(`Successfully updated ${formData.name} in database.`);
      } else {
        const res = await createMedication({
          familyId: activeFamilyId,
          patientId: medicationMemberId,
          recordedName: formData.name,
          normalizedName: formData.genericName,
          strength: formData.dose,
          form: formData.formPackaging,
          instructions: formData.frequency,
          startDate: formData.startDate,
          endDate: formData.endDate,
          status: formData.status,
          verificationState: formData.verificationState,
          prescribingDoctor: formData.prescribedBy,
          metadata: {
            timingNotes: formData.timingNotes,
            sourceTitle: formData.sourceTitle,
          },
        });

        if (!res.success || !res.data?.medicationId) {
          throw res.error || new Error('Failed to save medication to database');
        }

        const refreshed = await loadFamilyWorkspace();
        setMedications(refreshed.medications);
        appendAudit(`Created medication in database: ${formData.name} ${formData.dose}`, 'Caregiver');
        notify(`Successfully saved ${formData.name} to database.`);
      }

      setIsSavingMedication(false);
      setMedicationModalOpen(false);
    } catch (err: any) {
      setIsSavingMedication(false);
      const safeMsg = err.message || 'Database write failed';
      setMedicationSaveError(safeMsg);
      notify(`Persistence error: ${safeMsg}`);
    }
  };

  const handleRecordOmission = async (params: {
    patientId: string;
    omittedDrugName: string;
    explanation: string;
  }) => {
    const member = members.find((m) => m.id === params.patientId);
    appendAudit(
      `Prescription omission logged: ${params.omittedDrugName} preserved as active chronic therapy`,
      member?.fullName || 'Family'
    );

    if (!isDemoMode) {
      try {
        const activeFamilyId = await resolveActiveFamilyId();
        const res = await recordPrescriptionOmissionDiscrepancy({
          familyId: activeFamilyId,
          patientId: params.patientId,
          omittedDrugName: params.omittedDrugName,
          comparedPrescriptions: {
            priorDocTitle: 'July GP Regimen',
            latestDocTitle: 'Oct 28 Cardiology Prescription',
          },
          explanation: params.explanation,
        });

        if (res.success) {
          notify(`Omission discrepancy recorded in clinical safety log for ${member?.fullName || 'patient'}.`);
        } else {
          notify(`Warning: ${res.error?.message || 'Failed to record omission event in database.'}`);
        }
      } catch (err: any) {
        notify(`Omission log error: ${err.message || 'Could not persist omission event.'}`);
      }
    } else {
      notify(`Prescription omission safeguard logged for ${member?.fullName || 'patient'} (Demo Mode).`);
    }
  };

  const handleConfirmNoAllergies = (memberId: string) => {
    setMembers((prev) =>
      prev.map((m) =>
        m.id === memberId
          ? { ...m, allergyStatus: 'none_known', lastVerifiedAt: '2026-11-15' }
          : m
      )
    );
    const member = members.find((m) => m.id === memberId);
    appendAudit('Verified no known drug allergies', member?.fullName || 'Family');
    notify(`${member?.fullName}'s allergy status verified as No known drug allergies.`);
  };

  const handleOpenAddMember = () => {
    setEditingMember(null);
    setMemberModalMode('add');
    setMemberSaveError(null);
    setMemberModalOpen(true);
  };

  const handleOpenEditMember = (member: FamilyMember) => {
    setEditingMember(member);
    setMemberModalMode('edit');
    setMemberSaveError(null);
    setMemberModalOpen(true);
  };

  const handleSaveMember = async (formData: MemberFormData) => {
    setIsSavingMember(true);
    setMemberSaveError(null);

    // 1. DEMO MODE: Local synthetic state update
    if (isDemoMode) {
      if (memberModalMode === 'edit' && editingMember) {
        setMembers((prev) =>
          prev.map((m) =>
            m.id === editingMember.id
              ? {
                  ...m,
                  fullName: formData.fullName,
                  familyRoleLabel: formData.familyRoleLabel,
                  age: formData.age,
                  bloodGroup: formData.bloodGroup,
                  emergencyEnabled: formData.emergencyEnabled,
                  emergencyContact: formData.emergencyContact,
                  primaryDoctor: formData.primaryDoctor,
                  lastVerifiedAt: new Date().toISOString().slice(0, 10),
                }
              : m
          )
        );
        appendAudit(`Updated member profile (Demo Mode): ${formData.fullName}`, 'Caregiver');
        notify(`Updated ${formData.fullName}'s profile (Demo Mode).`);
      } else {
        const newMember: FamilyMember = {
          id: `mem-${Date.now()}`,
          fullName: formData.fullName,
          familyRoleLabel: formData.familyRoleLabel,
          age: formData.age,
          bloodGroup: formData.bloodGroup,
          bloodGroupVerified: 'needs_confirmation',
          allergyStatus: 'unknown_needs_confirmation',
          allergies: [],
          conditions: [],
          emergencyContact: formData.emergencyContact,
          primaryDoctor: formData.primaryDoctor,
          emergencyEnabled: formData.emergencyEnabled,
          lastVerifiedAt: new Date().toISOString().slice(0, 10),
          lastSyncedAt: new Date().toISOString(),
          permissionRole: 'Member (View & Add)',
        };
        setMembers((prev) => [...prev, newMember]);
        appendAudit(`Added family member (Demo Mode): ${formData.fullName}`, 'Caregiver');
        notify(`Added ${formData.fullName} to family (Demo Mode).`);
      }
      setIsSavingMember(false);
      setMemberModalOpen(false);
      return;
    }

    // 2. AUTHENTICATED MODE: Genuine Two-Way Supabase Database Persistence
    try {
      const activeFamilyId = await resolveActiveFamilyId();

      if (memberModalMode === 'edit' && editingMember) {
        const result = await updatePatient(editingMember.id, activeFamilyId, {
          displayName: formData.fullName,
          relationship: formData.familyRoleLabel,
          bloodGroup: formData.bloodGroup,
          emergencyProfileEnabled: formData.emergencyEnabled,
          emergencyContact: formData.emergencyContact,
          primaryDoctor: formData.primaryDoctor,
        });

        if (!result.success || result.error) {
          throw result.error || new Error('Failed to update member in database');
        }

        // Successfully updated in database -> reload from database
        const refreshed = await loadFamilyWorkspace();
        setMembers(refreshed.members);
        appendAudit(`Updated member profile in database: ${formData.fullName}`, 'Caregiver');
        notify(`Successfully updated ${formData.fullName} in database.`);
      } else {
        const birthYear = new Date().getFullYear() - (formData.age || 40);
        const dateOfBirth = `${birthYear}-01-01`;

        const result = await createPatient({
          familyId: activeFamilyId,
          displayName: formData.fullName,
          relationship: formData.familyRoleLabel,
          bloodGroup: formData.bloodGroup,
          dateOfBirth,
          emergencyProfileEnabled: formData.emergencyEnabled,
          emergencyContact: formData.emergencyContact,
          primaryDoctor: formData.primaryDoctor,
        });

        if (!result.success || !result.data?.patientId) {
          throw result.error || new Error('Failed to create member in database');
        }

        // Successfully created in database -> reload from database
        const refreshed = await loadFamilyWorkspace();
        setMembers(refreshed.members);
        appendAudit(`Created family member in database: ${formData.fullName}`, 'Caregiver');
        notify(`Successfully saved ${formData.fullName} to database.`);
      }

      setIsSavingMember(false);
      setMemberModalOpen(false);
    } catch (err: any) {
      setIsSavingMember(false);
      const safeMsg = err.message || 'Database write failed';
      setMemberSaveError(safeMsg);
      notify(`Persistence error: ${safeMsg}`);
    }
  };

  const handleExtractedReady = (payload: {
    memberId: string;
    title: string;
    documentType: DocumentType;
    doctorOrLab: string;
    date: string;
    rawText: string;
    fields: ExtractedField[];
    modelUsed: string;
    documentId?: string;
    storageKey?: string;
  }) => {
    const docId = payload.documentId || `doc-${Date.now()}`;
    const draftId = `ext-${Date.now()}`;
    const member = members.find((m) => m.id === payload.memberId);

    const newDoc: HealthDocument = {
      id: docId,
      memberId: payload.memberId,
      title: payload.title,
      type: payload.documentType,
      date: payload.date,
      doctorOrLab: payload.doctorOrLab,
      status: 'needs_confirmation',
      summary: `Uploaded for extraction (${payload.modelUsed}). Pending caregiver review.`,
      rawExcerpt: payload.rawText,
      extractedCount: payload.fields.length,
      storageKey: payload.storageKey,
    };

    const newDraft: ExtractionDraft = {
      id: draftId,
      memberId: payload.memberId,
      documentId: docId,
      documentTitle: payload.title,
      documentType: payload.documentType,
      createdAt: payload.date,
      attentionSummary: `${member?.familyRoleLabel || 'Family'}'s new ${payload.documentType.replace('_', ' ')} — review extraction`,
      status: 'pending_review',
      fields: payload.fields,
    };

    setDocuments((prev) => [newDoc, ...prev]);
    setDrafts((prev) => [newDraft, ...prev]);
    setAddRecordOpen(false);
    setActiveReviewDraftId(draftId);
    appendAudit(`Extracted ${payload.fields.length} candidate fields (${payload.modelUsed})`, member?.fullName || 'Family');

    // If authenticated mode, persist document metadata & extraction draft in Supabase
    if (!isDemoMode) {
      void (async () => {
        try {
          const activeFamilyId = await resolveActiveFamilyId();
          const docRes = await createDocumentRecord({
            id: docId,
            familyId: activeFamilyId,
            patientId: payload.memberId,
            originalFilename: payload.title,
            documentType: payload.documentType,
            mimeType: payload.documentType === 'medicine_packaging' ? 'image/jpeg' : 'application/pdf',
            sizeBytes: 1024,
            storageKey: payload.storageKey || `${activeFamilyId}/${payload.memberId}/${docId}_${payload.title.replace(/\s+/g, '_')}`,
            documentDate: payload.date,
            summary: `Uploaded for extraction (${payload.modelUsed})`,
            rawExcerpt: payload.rawText,
            processingStatus: 'needs_review',
          });

          if (docRes.success) {
            await saveExtractionDraft({
              id: draftId,
              documentId: docId,
              familyId: activeFamilyId,
              rawText: payload.rawText,
              extractedFields: payload.fields,
              status: 'needs_review',
            });
          }
        } catch {
          // Graceful fallback for offline / demo mode
        }
      })();
    }
  };

  const handleConfirmAndPromoteDraft = async (draftId: string, updatedFields: ExtractedField[]) => {
    const draft = drafts.find((d) => d.id === draftId);
    if (!draft) return;

    const member = members.find((m) => m.id === draft.memberId);

    // 1. Mark draft completed
    setDrafts((prev) =>
      prev.map((d) =>
        d.id === draftId ? { ...d, status: 'completed', fields: updatedFields } : d
      )
    );

    // 2. Promote document status to verified
    setDocuments((prev) =>
      prev.map((doc) =>
        doc.id === draft.documentId
          ? {
              ...doc,
              status: 'verified',
              summary: updatedFields
                .filter((f) => f.category !== 'patient' && f.category !== 'date')
                .map((f) => `${f.label}: ${f.value}`)
                .slice(0, 2)
                .join(' · ') || doc.summary,
            }
          : doc
      )
    );

    // 3. Special handling for seeded drafts & general newly extracted medicines
    if (draft.id === 'ext-ramesh-cardio') {
      setMedications((prev) =>
        prev.map((m) => {
          if (m.id === 'med-telmisartan-new' || m.id === 'med-atorvastatin') {
            return { ...m, status: 'active', verificationState: 'verified', changeNote: undefined };
          }
          if (m.id === 'med-telmisartan-old') {
            return {
              ...m,
              status: 'historical',
              verificationState: 'historical',
              endDate: '2026-10-28',
              timingNotes: 'Replaced by Telmisartan 40mg',
            };
          }
          if (m.id === 'med-metformin') {
            return { ...m, omissionFlag: false, changeNote: undefined };
          }
          return m;
        })
      );
    } else if (draft.id === 'ext-lakshmi-lab') {
      setMembers((prev) =>
        prev.map((m) =>
          m.id === 'mem-lakshmi'
            ? { ...m, allergyStatus: 'none_known', lastVerifiedAt: '2026-11-15' }
            : m
        )
      );
      setLabs((prev) =>
        prev.map((l) =>
          l.sourceDocId === 'doc-lakshmi-oct-lab'
            ? { ...l, verificationState: 'verified' }
            : l
        )
      );
    } else {
      // Promote any newly extracted medication fields into active or staged meds
      const medFields = updatedFields.filter((f) => f.category === 'medication' && f.value.trim().length > 0);
      const isPackaging = draft.documentType === 'medicine_packaging';

      // Extract packaging details (batch, expiry, manufacturer, form)
      const packagingDetails = updatedFields.filter((f) => f.category === 'packaging_detail');
      const formPackagingField = packagingDetails.find(
        (f) => f.label.toLowerCase().includes('form') || f.label.toLowerCase().includes('packaging')
      );
      const batchField = packagingDetails.find(
        (f) => f.label.toLowerCase().includes('batch') || f.label.toLowerCase().includes('b.no')
      );
      const expField = packagingDetails.find(
        (f) => f.label.toLowerCase().includes('exp') || f.label.toLowerCase().includes('expiry')
      );
      const mfrField = packagingDetails.find(
        (f) => f.label.toLowerCase().includes('mfr') || f.label.toLowerCase().includes('manufacturer')
      );

      let timingNotesFromPackaging = '';
      if (isPackaging) {
        const parts: string[] = [];
        if (batchField) parts.push(`Batch: ${batchField.value}`);
        if (expField) parts.push(`Exp: ${expField.value}`);
        if (mfrField) parts.push(`Mfr: ${mfrField.value}`);
        timingNotesFromPackaging = parts.length > 0 ? parts.join(' · ') : 'Photographed packaging';
      }

      if (medFields.length > 0) {
        const addedMeds: Medication[] = medFields.map((f, i) => {
          const lookup = lookupMedicineReference(
            `${f.brandName || ''} ${f.activeIngredient || ''} ${f.value}`
          );
          const cleanName = f.activeIngredient || lookup.activeIngredient || f.value.split(' ')[0] || f.label;
          return {
            id: `med-promoted-${Date.now()}-${i}`,
            memberId: draft.memberId,
            name: f.value.split(' ')[0] || cleanName,
            brandName: f.brandName || lookup.brandName,
            genericName: f.activeIngredient || lookup.activeIngredient,
            dose: f.value.split(' ').slice(1).join(' ') || 'As directed',
            formPackaging: formPackagingField?.value,
            // Packaging safety invariant: never infer frequency or active status from packaging
            frequency: isPackaging
              ? 'Frequency not specified on packaging (Requires prescription confirmation)'
              : 'As prescribed',
            timingNotes: isPackaging ? timingNotesFromPackaging : undefined,
            status: isPackaging ? 'needs_confirmation' : 'active',
            verificationState: isPackaging ? 'from_record' : 'verified',
            identityOutcome: f.identityOutcome || lookup.identityOutcome,
            referenceSource: f.referenceSource || lookup.referenceSource,
            startDate: draft.createdAt,
            sourceDocId: draft.documentId,
            sourceTitle: draft.documentTitle,
            changeNote: isPackaging
              ? 'Extracted from photographed packaging; requires doctor confirmation of prescription and daily dosage.'
              : undefined,
          };
        });
        setMedications((prev) => [...addedMeds, ...prev]);
      }

      // If authenticated with Supabase, persist promoted fields and update extraction draft
      if (!isDemoMode) {
        try {
          const activeFamilyId = await resolveActiveFamilyId();
          void confirmAndPromoteExtractionDraft({
            draftId: draft.id,
            familyId: activeFamilyId,
            patientId: draft.memberId,
            documentId: draft.documentId,
            documentType: draft.documentType,
            confirmedFields: updatedFields,
          });
        } catch {
          // Non-blocking in demo/offline mode
        }
      }
    }

    // 4. Update member verification date
    setMembers((prev) =>
      prev.map((m) =>
        m.id === draft.memberId ? { ...m, lastVerifiedAt: '2026-11-15' } : m
      )
    );

    // 5. Promote or add timeline event
    setTimeline((prev) => {
      const existing = prev.some((t) => t.sourceDocId === draft.documentId);
      if (existing) {
        return prev.map((t) =>
          t.sourceDocId === draft.documentId
            ? { ...t, verificationState: draft.documentType === 'medicine_packaging' ? 'from_record' : 'verified' }
            : t
        );
      }
      return [
        {
          id: `evt-${Date.now()}`,
          memberId: draft.memberId,
          category: draft.documentType === 'lab_report' ? 'lab_report' : 'prescription',
          title:
            draft.documentType === 'medicine_packaging'
              ? `${draft.documentTitle} staged`
              : `${draft.documentTitle} verified`,
          date: draft.createdAt,
          clinicianOrSource: member?.fullName || 'Caregiver Upload',
          summary: updatedFields
            .filter((f) => f.category !== 'patient' && f.category !== 'date')
            .map((f) => `${f.label}: ${f.value}`)
            .slice(0, 2)
            .join(' · '),
          details: updatedFields.map((f) => `${f.label}: ${f.value}`),
          verificationState: draft.documentType === 'medicine_packaging' ? 'from_record' : 'verified',
          sourceDocId: draft.documentId,
          sourceTitle: draft.documentTitle,
        },
        ...prev,
      ];
    });

    setActiveReviewDraftId(null);
    appendAudit(`Confirmed and promoted "${draft.documentTitle}"`, member?.fullName || 'Family');
    notify(
      draft.documentType === 'medicine_packaging'
        ? `Staged photographed packaging for ${member?.fullName || 'family'} (Needs confirmation).`
        : `Verified and saved updates to ${member?.fullName || 'family'}'s health record.`
    );
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      notice: 'AURA Health Synthetic Demo Vault Export',
      members,
      medications,
      labs,
      documents,
      timeline,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'aura-health-family-vault-demo.json';
    a.click();
    URL.revokeObjectURL(url);
    appendAudit('Exported family vault JSON', 'Rao Family Vault');
    notify('Synthetic family vault JSON downloaded.');
  };

  const handleResetDemoData = () => {
    setMembers(INITIAL_MEMBERS);
    setMedications(INITIAL_MEDICATIONS);
    setDocuments(INITIAL_DOCUMENTS);
    setLabs(INITIAL_LABS);
    setTimeline(INITIAL_TIMELINE);
    setDrafts(INITIAL_EXTRACTION_DRAFTS);
    setAuditLog(INITIAL_AUDIT_LOG);
    notify('Demo data restored to initial state.');
  };

  const currentMember = members.find((m) => m.id === selectedMemberId) || members[0];
  const viewingDoc = viewingDocId ? documents.find((d) => d.id === viewingDocId) || null : null;
  const activeReviewDraft = activeReviewDraftId
    ? drafts.find((d) => d.id === activeReviewDraftId) || null
    : null;

  const hasOverlayOpen =
    emergencyOpen || addRecordOpen || activeReviewDraft !== null || viewingDoc !== null;

  return (
    <>
      <div aria-hidden={hasOverlayOpen || undefined}>
        <Shell
          activeTab={activeTab}
          onNavigate={(tab) => {
            if (tab === 'ask') setAskPreset({});
            setActiveTab(tab);
          }}
          onOpenEmergency={() => openEmergency(null)}
          pendingCount={pendingDraftCount}
          toastMessage={toastMessage}
          onDismissToast={() => setToastMessage(null)}
          userEmail={user?.email || null}
          isDemoMode={isDemoMode}
          onSignOut={signOut}
          onOpenAuth={exitDemoMode}
        >
      {activeTab === 'home' && (
        <HomeView
          members={members}
          medications={medications}
          drafts={drafts}
          timeline={timeline}
          onSelectMember={handleSelectMember}
          onReviewDraft={(draftId) => setActiveReviewDraftId(draftId)}
          onOpenAsk={(q) => handleOpenAsk(q)}
          onOpenAddRecord={() => {
            setAddRecordMemberId(undefined);
            setAddRecordOpen(true);
          }}
          onOpenEmergency={() => openEmergency(null)}
          onOpenTimeline={() => setActiveTab('timeline')}
        />
      )}

      {activeTab === 'family' && (
        <FamilyView
          members={members}
          medications={medications}
          drafts={drafts}
          onSelectMember={handleSelectMember}
          onOpenEmergencyForMember={(id) => openEmergency(id)}
          onOpenDoctorBrief={(id) => {
            setSelectedMemberId(id);
            setActiveTab('doctor_brief');
          }}
          onOpenAddMember={handleOpenAddMember}
          onEditMember={handleOpenEditMember}
        />
      )}

      {activeTab === 'member' && (
        <MemberProfileView
          member={currentMember}
          medications={medications}
          documents={documents}
          labs={labs}
          timeline={timeline}
          onBack={() => setActiveTab('family')}
          onOpenEmergency={(id) => openEmergency(id)}
          onAskAboutMember={(m) => handleOpenAsk(`What medicines does ${m.familyRoleLabel} take?`, m.id)}
          onAddRecordForMember={(id) => {
            setAddRecordMemberId(id);
            setAddRecordOpen(true);
          }}
          onOpenDoctorBrief={(id) => {
            setSelectedMemberId(id);
            setActiveTab('doctor_brief');
          }}
          onViewDocument={(docId) => setViewingDocId(docId)}
          onConfirmNoAllergies={handleConfirmNoAllergies}
          onEditMember={handleOpenEditMember}
        />
      )}

      {activeTab === 'timeline' && (
        <TimelineView
          members={members}
          timeline={timeline}
          onViewSourceDocument={(docId) => setViewingDocId(docId)}
        />
      )}

      {activeTab === 'medicines' && (
        <MedicinesView
          members={members}
          medications={medications}
          onConfirmMedication={handleConfirmMedication}
          onMarkHistorical={handleMarkHistorical}
          onViewSourceDocument={(docId) => setViewingDocId(docId)}
          onOpenAddMedication={handleOpenAddMedication}
          onEditMedication={handleOpenEditMedication}
          onRecordOmission={handleRecordOmission}
        />
      )}

      {activeTab === 'records' && (
        <RecordsView
          members={members}
          documents={documents}
          drafts={drafts}
          onOpenAddRecord={() => {
            setAddRecordMemberId(undefined);
            setAddRecordOpen(true);
          }}
          onViewDocument={(docId) => setViewingDocId(docId)}
          onReviewDraftByDocId={(docId) => {
            const found = drafts.find((d) => d.documentId === docId && d.status === 'pending_review');
            if (found) setActiveReviewDraftId(found.id);
          }}
        />
      )}

      {activeTab === 'ask' && (
        <AskAuraView
          members={members}
          medications={medications}
          documents={documents}
          labs={labs}
          timeline={timeline}
          initialQuestion={askPreset.question}
          preferredMemberId={askPreset.memberId}
          onViewSourceDocument={(docId) => setViewingDocId(docId)}
          onOpenEmergency={() => openEmergency(null)}
          onOpenDoctorBrief={(memberId) => {
            setSelectedMemberId(memberId);
            setActiveTab('doctor_brief');
          }}
        />
      )}

      {activeTab === 'doctor_brief' && (
        <DoctorBriefView
          members={members}
          initialMemberId={selectedMemberId}
          medications={medications}
          labs={labs}
          documents={documents}
          onBack={() => setActiveTab('member')}
          onViewSourceDocument={(docId) => setViewingDocId(docId)}
          onNotify={notify}
        />
      )}

      {activeTab === 'settings' && (
        <SettingsView
          members={members}
          auditLog={auditLog}
          userEmail={user?.email || null}
          isDemoMode={isDemoMode}
          onSignOut={signOut}
          onOpenAuth={exitDemoMode}
          onToggleEmergencyEnabled={(id) =>
            setMembers((prev) =>
              prev.map((m) => (m.id === id ? { ...m, emergencyEnabled: !m.emergencyEnabled } : m))
            )
          }
          onChangePermission={(id, role) =>
            setMembers((prev) =>
              prev.map((m) => (m.id === id ? { ...m, permissionRole: role } : m))
            )
          }
          onExportJson={handleExportJson}
          onResetDemoData={handleResetDemoData}
        />
      )}

        </Shell>
      </div>

      {/* Global High-Priority Emergency Mode Overlay */}
      <EmergencyModeOverlay
        isOpen={emergencyOpen}
        initialMemberId={emergencyInitialMemberId}
        members={members.filter((m) => m.emergencyEnabled)}
        medications={medications}
        onClose={() => setEmergencyOpen(false)}
        onViewFullHistory={(id) => {
          setSelectedMemberId(id);
          setActiveTab('member');
        }}
        onNotify={notify}
      />

      {/* Add Health Record Modal */}
      <AddRecordModal
        isOpen={addRecordOpen}
        initialMemberId={addRecordMemberId}
        members={members}
        onClose={() => setAddRecordOpen(false)}
        onExtractedReady={handleExtractedReady}
      />

      {/* AI Extraction Review Modal */}
      <ExtractionReviewModal
        draft={activeReviewDraft}
        document={
          activeReviewDraft
            ? documents.find((d) => d.id === activeReviewDraft.documentId)
            : undefined
        }
        member={
          activeReviewDraft
            ? members.find((m) => m.id === activeReviewDraft.memberId)
            : undefined
        }
        onClose={() => setActiveReviewDraftId(null)}
        onConfirmAndPromote={handleConfirmAndPromoteDraft}
      />

      {/* Source Document Preview Modal */}
      <SourceDocumentModal
        document={viewingDoc}
        member={viewingDoc ? members.find((m) => m.id === viewingDoc.memberId) : undefined}
        onClose={() => setViewingDocId(null)}
        onReviewExtraction={(docId) => {
          const found = drafts.find((d) => d.documentId === docId && d.status === 'pending_review');
          if (found) setActiveReviewDraftId(found.id);
        }}
      />

      {/* Member Creation & Edit Modal (Sub-Stage C Persistence) */}
      <MemberModal
        isOpen={memberModalOpen}
        mode={memberModalMode}
        initialMember={editingMember}
        isSaving={isSavingMember}
        error={memberSaveError}
        onClose={() => {
          if (!isSavingMember) setMemberModalOpen(false);
        }}
        onSave={handleSaveMember}
      />

      {/* Medication Creation & Edit Modal (Sub-Stage D Persistence) */}
      <MedicationModal
        isOpen={medicationModalOpen}
        mode={medicationModalMode}
        initialData={editingMedication}
        memberName={
          members.find((m) => m.id === medicationMemberId)?.fullName || 'Family Member'
        }
        memberId={medicationMemberId}
        isSaving={isSavingMedication}
        error={medicationSaveError}
        onClose={() => {
          if (!isSavingMedication) setMedicationModalOpen(false);
        }}
        onSave={handleSaveMedication}
      />
    </>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AuthenticatedApp />
    </AuthProvider>
  );
}
