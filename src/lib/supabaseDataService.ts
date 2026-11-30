/**
 * AURA Health 2.0 — Typed Persistence Architecture & Authenticated Data Service
 *
 * Implements two-way authenticated persistence connecting the React application to the
 * 16 existing PostgreSQL application tables in Supabase.
 *
 * SECURITY INVARIANTS:
 * 1. ZERO SERVICE_ROLE IN BROWSER: All operations use the authenticated client session token.
 * 2. RLS RESPECT: Never bypasses PostgreSQL Row-Level Security.
 * 3. TENANT ISOLATION: Validates family membership before mutating data.
 * 4. HUMAN-IN-THE-LOOP GATE: AI extraction candidates remain in staging until explicit confirmation.
 * 5. SAFE CLINICAL TRANSITIONS:
 *    - Rejected candidates are quarantined and NEVER promoted to verified tables.
 *    - Historical prescriptions never automatically become active regimens.
 *    - Prescription omissions are flagged as discrepancies, never assumed as discontinuation.
 *    - Unknown allergies are never represented as 'none_known'.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabase, isSupabaseConfigured } from './supabase';
import type {
  AllergyRecord,
  AuditEntry,
  ConditionRecord,
  DocumentType,
  ExtractedField,
  ExtractionDraft,
  FamilyMember,
  HealthDocument,
  LabMetric,
  Medication,
  MedicationStatus,
  TimelineCategory,
  TimelineEvent,
  VerificationState,
} from '../types/aura';

// ============================================================================
// 1. Error Hierarchy
// ============================================================================

export type DataServiceErrorCode =
  | 'AUTH_REQUIRED'
  | 'FORBIDDEN'
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'DATABASE_ERROR'
  | 'OFFLINE_MODE';

export class DataServiceError extends Error {
  public readonly code: DataServiceErrorCode;
  public readonly originalError?: unknown;

  constructor(message: string, code: DataServiceErrorCode = 'DATABASE_ERROR', originalError?: unknown) {
    super(message);
    this.name = 'DataServiceError';
    this.code = code;
    this.originalError = originalError;
  }
}

export class AuthenticationRequiredError extends DataServiceError {
  constructor(message = 'An active authenticated caregiver session is required for this action.') {
    super(message, 'AUTH_REQUIRED');
    this.name = 'AuthenticationRequiredError';
  }
}

export class AuthorizationError extends DataServiceError {
  constructor(message = 'Access denied: You are not authorized to perform actions in this family workspace.') {
    super(message, 'FORBIDDEN');
    this.name = 'AuthorizationError';
  }
}

export class ValidationError extends DataServiceError {
  constructor(message: string) {
    super(message, 'VALIDATION_ERROR');
    this.name = 'ValidationError';
  }
}

export interface ServiceResult<T> {
  data: T | null;
  error: DataServiceError | null;
  success: boolean;
}

// ============================================================================
// 2. Verification State & Mapping Utilities
// ============================================================================

export function mapDbVerificationState(state?: string | null): VerificationState {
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

export function mapAppVerificationState(state: VerificationState): string {
  return state;
}

export function sanitizeError(err: unknown, defaultMessage = 'Database operation failed'): DataServiceError {
  if (err instanceof DataServiceError) {
    return err;
  }
  const rawMsg = err instanceof Error ? err.message : String(err);
  const lower = rawMsg.toLowerCase();

  if (lower.includes('permission denied') || lower.includes('violates row-level security')) {
    return new AuthorizationError(
      'Access denied by family security policy. Verify active membership.'
    );
  }
  if (lower.includes('jwt expired') || lower.includes('session expired') || lower.includes('user not logged in')) {
    return new AuthenticationRequiredError();
  }

  // Redact potential connection strings or internal keys from error messages
  const safeMsg = rawMsg
    .replace(/postgresql:\/\/[^@]+@/gi, 'postgresql://[REDACTED]@')
    .replace(/eyJ[a-zA-Z0-9_-]{10,}/g, '[REDACTED_TOKEN]');

  return new DataServiceError(safeMsg || defaultMessage, 'DATABASE_ERROR', err);
}

// ============================================================================
// 3. Supabase Client & Context Resolvers
// ============================================================================

export interface AuthenticatedUserContext {
  userId: string;
  email?: string;
  activeFamilyId: string;
  role: 'owner' | 'caregiver' | 'member' | 'viewer';
}

/**
 * Ensures a valid Supabase client is configured and authenticated.
 * Throws AuthenticationRequiredError if unauthenticated.
 */
export async function getAuthenticatedClient(customClient?: SupabaseClient): Promise<{
  supabase: SupabaseClient;
  userId: string;
}> {
  const supabase = customClient || getSupabase();
  if (!supabase || (!customClient && !isSupabaseConfigured())) {
    throw new DataServiceError('Supabase is not configured in this environment.', 'OFFLINE_MODE');
  }

  const {
    data: { session },
    error,
  } = await supabase.auth.getSession();

  if (error || !session?.user) {
    throw new AuthenticationRequiredError();
  }

  return { supabase, userId: session.user.id };
}

/**
 * Verifies that the authenticated user possesses an active membership in the target family.
 */
export async function verifyUserFamilyMembership(
  familyId: string,
  client?: SupabaseClient
): Promise<AuthenticatedUserContext> {
  if (!familyId || typeof familyId !== 'string') {
    throw new ValidationError('A valid familyId is required.');
  }

  const { supabase, userId } = await getAuthenticatedClient(client);

  const { data: membership, error } = await supabase
    .from('family_memberships')
    .select('family_id, role, status')
    .eq('user_id', userId)
    .eq('family_id', familyId)
    .eq('status', 'active')
    .maybeSingle();

  if (error || !membership) {
    throw new AuthorizationError(
      `Cross-family access denied: You do not possess active membership in family "${familyId}".`
    );
  }

  return {
    userId,
    activeFamilyId: membership.family_id,
    role: membership.role as AuthenticatedUserContext['role'],
  };
}

// ============================================================================
// 4. Family & Membership Operations
// ============================================================================

export interface CreateFamilyInput {
  name: string;
}

export async function createFamilyWorkspace(
  input: CreateFamilyInput,
  client?: SupabaseClient
): Promise<ServiceResult<{ familyId: string; name: string }>> {
  try {
    const trimmed = input.name?.trim();
    if (!trimmed || trimmed.length < 2) {
      throw new ValidationError('Family name must be at least 2 characters long.');
    }

    const { supabase, userId } = await getAuthenticatedClient(client);

    // 1. Try atomic create_family_workspace RPC (remediates SEC-AURA-01 via SECURITY DEFINER transaction)
    if (typeof supabase.rpc === 'function') {
      try {
        const { data: rpcFamilyId, error: rpcErr } = await supabase.rpc('create_family_workspace', {
          family_name: trimmed,
        });

        if (!rpcErr && rpcFamilyId) {
          return {
            data: { familyId: rpcFamilyId, name: trimmed },
            error: null,
            success: true,
          };
        }
      } catch {
        // Fall through to authorized direct insert for environments without RPC
      }
    }

    // 2. Fallback to authorized direct insert (satisfies creator-only RLS policy)
    const { data: family, error: famErr } = await supabase
      .from('families')
      .insert({
        name: trimmed,
        created_by: userId,
      })
      .select('id, name')
      .single();

    if (famErr || !family) {
      throw sanitizeError(famErr, 'Failed to create family workspace');
    }

    // 2. Insert creator as owner
    const { error: memErr } = await supabase.from('family_memberships').insert({
      family_id: family.id,
      user_id: userId,
      role: 'owner',
      status: 'active',
    });

    if (memErr) {
      throw sanitizeError(memErr, 'Failed to initialize owner membership');
    }

    return {
      data: { familyId: family.id, name: family.name },
      error: null,
      success: true,
    };
  } catch (err) {
    return { data: null, error: sanitizeError(err), success: false };
  }
}

// ============================================================================
// 5. Patient / Family Member Operations
// ============================================================================

export interface CreatePatientInput {
  id?: string;
  familyId: string;
  displayName: string;
  relationship: string;
  dateOfBirth?: string;
  bloodGroup?: string;
  emergencyProfileEnabled?: boolean;
  metadata?: Record<string, unknown>;
  emergencyContact?: {
    name: string;
    relationship: string;
    phone: string;
  };
  primaryDoctor?: {
    name: string;
    specialty: string;
    clinic: string;
    phone: string;
  };
}

export interface UpdatePatientInput {
  displayName?: string;
  relationship?: string;
  bloodGroup?: string;
  emergencyProfileEnabled?: boolean;
  metadata?: Record<string, unknown>;
  emergencyContact?: {
    name: string;
    relationship: string;
    phone: string;
  };
  primaryDoctor?: {
    name: string;
    specialty: string;
    clinic: string;
    phone: string;
  };
}

/**
 * Resolves the active family workspace ID for the authenticated user.
 * If user has no active family, falls back to their owned family or default workspace.
 */
export async function resolveActiveFamilyId(client?: SupabaseClient): Promise<string> {
  const { supabase, userId } = await getAuthenticatedClient(client);

  // 1. Check family_memberships for an active family
  const { data: memberships, error: memErr } = await supabase
    .from('family_memberships')
    .select('family_id')
    .eq('user_id', userId)
    .eq('status', 'active')
    .limit(1);

  if (memErr) {
    throw sanitizeError(memErr, 'Failed to query active family memberships');
  }

  if (memberships && memberships.length > 0 && memberships[0].family_id) {
    return memberships[0].family_id;
  }

  // 2. Check if user created a family
  const { data: ownedFamilies, error: famErr } = await supabase
    .from('families')
    .select('id')
    .eq('created_by', userId)
    .limit(1);

  if (famErr) {
    throw sanitizeError(famErr, 'Failed to query owned families');
  }

  if (ownedFamilies && ownedFamilies.length > 0 && ownedFamilies[0].id) {
    const ownedId = ownedFamilies[0].id;
    // Self-healing: Ensure owner membership row is present if orphaned
    const { error: healErr } = await supabase.from('family_memberships').insert({
      family_id: ownedId,
      user_id: userId,
      role: 'owner',
      status: 'active',
    });
    // Ignore duplicate conflict if membership exists but was inactive/different
    return ownedId;
  }

  // 3. Auto-provision primary family workspace for newly registered caregiver
  const created = await createFamilyWorkspace({ name: 'Caregiver Family' }, supabase);
  if (!created.success || !created.data?.familyId) {
    throw created.error || new DataServiceError('Failed to initialize caregiver family workspace');
  }

  return created.data.familyId;
}

export async function createPatient(
  input: CreatePatientInput,
  client?: SupabaseClient
): Promise<ServiceResult<{ patientId: string }>> {
  try {
    if (!input.displayName || input.displayName.trim().length === 0) {
      throw new ValidationError('Member name cannot be empty.');
    }

    await verifyUserFamilyMembership(input.familyId, client);
    const { supabase } = await getAuthenticatedClient(client);

    const meta = {
      ...(input.metadata || {}),
      doctorName: input.primaryDoctor?.name?.trim(),
      doctorSpecialty: input.primaryDoctor?.specialty?.trim(),
      doctorClinic: input.primaryDoctor?.clinic?.trim(),
      doctorPhone: input.primaryDoctor?.phone?.trim(),
    };

    const insertPayload: Record<string, unknown> = {
      family_id: input.familyId,
      display_name: input.displayName.trim(),
      relationship: input.relationship?.trim() || 'Family Member',
      date_of_birth: input.dateOfBirth?.trim() || null,
      blood_group: input.bloodGroup?.trim() || 'Unknown',
      emergency_profile_enabled: input.emergencyProfileEnabled ?? true,
      metadata: meta,
    };
    if (input.id) {
      insertPayload.id = input.id;
    }

    const { data: patient, error: patErr } = await supabase
      .from('patients')
      .insert(insertPayload)
      .select('id')
      .single();

    if (patErr || !patient) {
      throw sanitizeError(patErr, 'Failed to insert patient record');
    }

    // Insert Emergency Contact if provided
    if (input.emergencyContact?.name && input.emergencyContact.phone) {
      await supabase.from('emergency_contacts').insert({
        patient_id: patient.id,
        display_name: input.emergencyContact.name.trim(),
        relationship: input.emergencyContact.relationship?.trim() || 'Emergency Contact',
        phone: input.emergencyContact.phone.trim(),
        priority: 1,
      });
    }

    // Initialize Emergency Profile cache
    await supabase.from('emergency_profiles').insert({
      patient_id: patient.id,
      last_verified_at: new Date().toISOString(),
      last_synced_at: new Date().toISOString(),
      status: 'active',
    });

    return { data: { patientId: patient.id }, error: null, success: true };
  } catch (err) {
    return { data: null, error: sanitizeError(err), success: false };
  }
}

export async function updatePatient(
  patientId: string,
  familyId: string,
  input: UpdatePatientInput,
  client?: SupabaseClient
): Promise<ServiceResult<boolean>> {
  try {
    if (!patientId) throw new ValidationError('patientId is required.');
    await verifyUserFamilyMembership(familyId, client);
    const { supabase } = await getAuthenticatedClient(client);

    const metaUpdates: Record<string, unknown> = {
      ...(input.metadata || {}),
    };
    if (input.primaryDoctor) {
      if (input.primaryDoctor.name !== undefined) metaUpdates.doctorName = input.primaryDoctor.name.trim();
      if (input.primaryDoctor.specialty !== undefined) metaUpdates.doctorSpecialty = input.primaryDoctor.specialty.trim();
      if (input.primaryDoctor.clinic !== undefined) metaUpdates.doctorClinic = input.primaryDoctor.clinic.trim();
      if (input.primaryDoctor.phone !== undefined) metaUpdates.doctorPhone = input.primaryDoctor.phone.trim();
    }

    const updatePayload: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (input.displayName !== undefined) updatePayload.display_name = input.displayName.trim();
    if (input.relationship !== undefined) updatePayload.relationship = input.relationship.trim();
    if (input.bloodGroup !== undefined) updatePayload.blood_group = input.bloodGroup.trim();
    if (input.emergencyProfileEnabled !== undefined) {
      updatePayload.emergency_profile_enabled = input.emergencyProfileEnabled;
    }
    if (Object.keys(metaUpdates).length > 0) {
      updatePayload.metadata = metaUpdates;
    }

    const { error } = await supabase
      .from('patients')
      .update(updatePayload)
      .eq('id', patientId)
      .eq('family_id', familyId);

    if (error) throw sanitizeError(error, 'Failed to update patient record');

    // Update emergency contact if provided
    if (input.emergencyContact?.name && input.emergencyContact?.phone) {
      const { data: existingContacts } = await supabase
        .from('emergency_contacts')
        .select('id')
        .eq('patient_id', patientId)
        .limit(1);

      if (existingContacts && existingContacts.length > 0) {
        await supabase
          .from('emergency_contacts')
          .update({
            display_name: input.emergencyContact.name.trim(),
            relationship: input.emergencyContact.relationship?.trim() || 'Emergency Contact',
            phone: input.emergencyContact.phone.trim(),
          })
          .eq('id', existingContacts[0].id);
      } else {
        await supabase.from('emergency_contacts').insert({
          patient_id: patientId,
          display_name: input.emergencyContact.name.trim(),
          relationship: input.emergencyContact.relationship?.trim() || 'Emergency Contact',
          phone: input.emergencyContact.phone.trim(),
          priority: 1,
        });
      }
    }

    return { data: true, error: null, success: true };
  } catch (err) {
    return { data: false, error: sanitizeError(err), success: false };
  }
}

// ============================================================================
// 6. Medical Fact Operations (Allergies, Conditions, Labs)
// ============================================================================

export interface UpsertHealthFactInput {
  id?: string;
  familyId: string;
  patientId: string;
  factType: 'allergy' | 'condition' | 'lab_result' | 'vital' | 'procedure';
  value: Record<string, unknown>;
  effectiveDate?: string;
  status?: 'current' | 'historical' | 'unknown' | 'pending_confirmation' | 'disputed';
  verificationState: VerificationState;
  sourceDocumentId?: string;
  sourceExtractionId?: string;
}

export async function upsertHealthFact(
  input: UpsertHealthFactInput,
  client?: SupabaseClient
): Promise<ServiceResult<{ factId: string }>> {
  try {
    await verifyUserFamilyMembership(input.familyId, client);
    const { supabase, userId } = await getAuthenticatedClient(client);

    const payload = {
      family_id: input.familyId,
      patient_id: input.patientId,
      fact_type: input.factType,
      value: input.value,
      effective_date: input.effectiveDate || new Date().toISOString().slice(0, 10),
      status: input.status || 'current',
      verification_state: mapAppVerificationState(input.verificationState),
      source_document_id: input.sourceDocumentId || null,
      source_extraction_id: input.sourceExtractionId || null,
      confirmed_by: input.verificationState === 'verified' ? userId : null,
      confirmed_at: input.verificationState === 'verified' ? new Date().toISOString() : null,
    };

    let factId = input.id;
    if (factId) {
      const { error } = await supabase.from('health_facts').update(payload).eq('id', factId);
      if (error) throw sanitizeError(error, 'Failed to update health fact');
    } else {
      // Natural Key Deduplication: Check if health fact from same source extraction already exists
      if (input.sourceExtractionId && input.patientId && input.factType) {
        const { data: existingFact } = await supabase
          .from('health_facts')
          .select('id')
          .eq('patient_id', input.patientId)
          .eq('source_extraction_id', input.sourceExtractionId)
          .eq('fact_type', input.factType)
          .maybeSingle();

        if (existingFact?.id) {
          const { error } = await supabase.from('health_facts').update(payload).eq('id', existingFact.id);
          if (error) throw sanitizeError(error, 'Failed to update existing health fact');
          return { data: { factId: existingFact.id }, error: null, success: true };
        }
      }

      const { data, error } = await supabase
        .from('health_facts')
        .insert(payload)
        .select('id')
        .single();
      if (error || !data) throw sanitizeError(error, 'Failed to insert health fact');
      factId = data.id;
    }

    return { data: { factId: factId! }, error: null, success: true };
  } catch (err) {
    return { data: null, error: sanitizeError(err), success: false };
  }
}

export async function upsertAllergy(
  familyId: string,
  patientId: string,
  allergy: AllergyRecord,
  client?: SupabaseClient
): Promise<ServiceResult<{ factId: string }>> {
  return upsertHealthFact(
    {
      id: allergy.id?.startsWith('alg-') ? undefined : allergy.id,
      familyId,
      patientId,
      factType: 'allergy',
      value: {
        allergen: allergy.allergen,
        severity: allergy.severity,
        reaction: allergy.reaction,
        sourceLabel: allergy.sourceLabel,
      },
      effectiveDate: allergy.updatedAt,
      verificationState: allergy.verificationState,
      sourceDocumentId: allergy.sourceDocId,
    },
    client
  );
}

export async function upsertCondition(
  familyId: string,
  patientId: string,
  condition: ConditionRecord,
  client?: SupabaseClient
): Promise<ServiceResult<{ factId: string }>> {
  return upsertHealthFact(
    {
      id: condition.id?.startsWith('cond-') ? undefined : condition.id,
      familyId,
      patientId,
      factType: 'condition',
      value: {
        name: condition.name,
        sinceYear: condition.sinceYear,
        notes: condition.notes,
        sourceLabel: condition.sourceLabel,
      },
      verificationState: condition.verificationState,
      sourceDocumentId: condition.sourceDocId,
    },
    client
  );
}

// ============================================================================
// 7. Medication & Regimen Operations
// ============================================================================

export interface UpsertMedicationInput {
  id?: string;
  familyId: string;
  patientId: string;
  recordedName: string;
  normalizedName?: string;
  strength?: string;
  form?: string;
  instructions?: string;
  startDate?: string;
  endDate?: string;
  status: MedicationStatus;
  verificationState: VerificationState;
  sourceDocumentId?: string;
  prescribingDoctor?: string;
  metadata?: Record<string, unknown>;
}

export async function upsertMedicationEntity(
  input: UpsertMedicationInput,
  client?: SupabaseClient
): Promise<ServiceResult<{ medicationId: string }>> {
  try {
    if (!input.recordedName || input.recordedName.trim().length === 0) {
      throw new ValidationError('Medication recorded name cannot be empty.');
    }
    if (!input.patientId) {
      throw new ValidationError('Patient ID is required to record a medication.');
    }

    await verifyUserFamilyMembership(input.familyId, client);
    const { supabase } = await getAuthenticatedClient(client);

    const medStatusMap: Record<MedicationStatus, string> = {
      active: 'current_confirmed',
      historical: 'historical',
      needs_confirmation: 'needs_confirmation',
    };

    const payload: Record<string, unknown> = {
      family_id: input.familyId,
      patient_id: input.patientId,
      recorded_name: input.recordedName.trim(),
      normalized_name: input.normalizedName?.trim() || input.recordedName.trim(),
      strength: input.strength?.trim() || 'As directed',
      form: input.form?.trim() || null,
      instructions_as_recorded: input.instructions?.trim() || 'Daily',
      start_date: input.startDate?.trim() || new Date().toISOString().slice(0, 10),
      end_date: input.endDate?.trim() || null,
      medication_status: medStatusMap[input.status] || 'current_confirmed',
      verification_state: mapAppVerificationState(input.verificationState),
      source_document_id: input.sourceDocumentId || null,
      prescribing_doctor: input.prescribingDoctor?.trim() || null,
      updated_at: new Date().toISOString(),
    };
    if (input.metadata && Object.keys(input.metadata).length > 0) {
      payload.metadata = input.metadata;
    }

    let medId = input.id;
    if (medId && !medId.startsWith('med-promoted-') && !medId.startsWith('med-')) {
      const { error } = await supabase
        .from('medication_entities')
        .update(payload)
        .eq('id', medId);
      if (error) throw sanitizeError(error, 'Failed to update medication entity');
    } else {
      // Natural Key Deduplication: Check if already promoted from this source document
      if (input.sourceDocumentId && input.patientId && input.recordedName) {
        const { data: existingMed } = await supabase
          .from('medication_entities')
          .select('id')
          .eq('patient_id', input.patientId)
          .eq('source_document_id', input.sourceDocumentId)
          .eq('recorded_name', input.recordedName.trim())
          .maybeSingle();

        if (existingMed?.id) {
          const { error } = await supabase
            .from('medication_entities')
            .update(payload)
            .eq('id', existingMed.id);
          if (error) throw sanitizeError(error, 'Failed to update existing medication entity');
          return { data: { medicationId: existingMed.id }, error: null, success: true };
        }
      }

      const { data, error } = await supabase
        .from('medication_entities')
        .insert(payload)
        .select('id')
        .single();
      if (error || !data) throw sanitizeError(error, 'Failed to insert medication entity');
      medId = data.id;
    }

    return { data: { medicationId: medId! }, error: null, success: true };
  } catch (err) {
    return { data: null, error: sanitizeError(err), success: false };
  }
}

export async function createMedication(
  input: UpsertMedicationInput,
  client?: SupabaseClient
): Promise<ServiceResult<{ medicationId: string }>> {
  return upsertMedicationEntity(input, client);
}

export async function updateMedication(
  medicationId: string,
  familyId: string,
  input: Partial<UpsertMedicationInput>,
  client?: SupabaseClient
): Promise<ServiceResult<boolean>> {
  try {
    if (!medicationId) throw new ValidationError('Medication ID is required.');
    await verifyUserFamilyMembership(familyId, client);
    const { supabase } = await getAuthenticatedClient(client);

    const medStatusMap: Record<MedicationStatus, string> = {
      active: 'current_confirmed',
      historical: 'historical',
      needs_confirmation: 'needs_confirmation',
    };

    const updatePayload: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (input.recordedName !== undefined) {
      if (!input.recordedName.trim()) throw new ValidationError('Medication recorded name cannot be empty.');
      updatePayload.recorded_name = input.recordedName.trim();
    }
    if (input.normalizedName !== undefined) updatePayload.normalized_name = input.normalizedName.trim();
    if (input.strength !== undefined) updatePayload.strength = input.strength.trim();
    if (input.form !== undefined) updatePayload.form = input.form?.trim() || null;
    if (input.instructions !== undefined) updatePayload.instructions_as_recorded = input.instructions.trim();
    if (input.startDate !== undefined) updatePayload.start_date = input.startDate.trim();
    if (input.endDate !== undefined) updatePayload.end_date = input.endDate?.trim() || null;
    if (input.status !== undefined) updatePayload.medication_status = medStatusMap[input.status] || input.status;
    if (input.verificationState !== undefined) {
      updatePayload.verification_state = mapAppVerificationState(input.verificationState);
    }
    if (input.prescribingDoctor !== undefined) updatePayload.prescribing_doctor = input.prescribingDoctor?.trim() || null;
    if (input.metadata !== undefined) updatePayload.metadata = input.metadata;

    const { error } = await supabase
      .from('medication_entities')
      .update(updatePayload)
      .eq('id', medicationId)
      .eq('family_id', familyId);

    if (error) throw sanitizeError(error, 'Failed to update medication entity');

    return { data: true, error: null, success: true };
  } catch (err) {
    return { data: null, error: sanitizeError(err), success: false };
  }
}

export async function confirmMedication(
  medicationId: string,
  familyId: string,
  client?: SupabaseClient
): Promise<ServiceResult<boolean>> {
  try {
    if (!medicationId) throw new ValidationError('Medication ID is required.');
    await verifyUserFamilyMembership(familyId, client);
    const { supabase, userId } = await getAuthenticatedClient(client);

    const { error } = await supabase
      .from('medication_entities')
      .update({
        medication_status: 'current_confirmed',
        verification_state: 'verified',
        updated_at: new Date().toISOString(),
      })
      .eq('id', medicationId)
      .eq('family_id', familyId);

    if (error) throw sanitizeError(error, 'Failed to confirm medication');

    // Clinical audit event in medication_events
    await supabase.from('medication_events').insert({
      family_id: familyId,
      medication_id: medicationId,
      event_type: 'verified',
      details: {
        confirmedBy: userId,
        action: 'Caregiver confirmed as active verified medicine',
        confirmedAt: new Date().toISOString(),
      },
    });

    return { data: true, error: null, success: true };
  } catch (err) {
    return { data: null, error: sanitizeError(err), success: false };
  }
}

export async function markMedicationHistorical(
  medicationId: string,
  familyId: string,
  options?: { endDate?: string; timingNotes?: string },
  client?: SupabaseClient
): Promise<ServiceResult<boolean>> {
  try {
    if (!medicationId) throw new ValidationError('Medication ID is required.');
    await verifyUserFamilyMembership(familyId, client);
    const { supabase, userId } = await getAuthenticatedClient(client);

    const endDate = options?.endDate || new Date().toISOString().slice(0, 10);

    const { error } = await supabase
      .from('medication_entities')
      .update({
        medication_status: 'historical',
        verification_state: 'historical',
        end_date: endDate,
        updated_at: new Date().toISOString(),
      })
      .eq('id', medicationId)
      .eq('family_id', familyId);

    if (error) throw sanitizeError(error, 'Failed to move medication to historical');

    // Clinical audit event in medication_events
    await supabase.from('medication_events').insert({
      family_id: familyId,
      medication_id: medicationId,
      event_type: 'historical_transition',
      details: {
        transitionedBy: userId,
        endDate,
        timingNotes: options?.timingNotes || 'Moved to past & historical regimens',
        transitionedAt: new Date().toISOString(),
      },
    });

    return { data: true, error: null, success: true };
  } catch (err) {
    return { data: null, error: sanitizeError(err), success: false };
  }
}

export async function recordPrescriptionOmissionDiscrepancy(
  params: {
    familyId: string;
    patientId: string;
    medicationId?: string;
    omittedDrugName: string;
    comparedPrescriptions: {
      priorDocId?: string;
      priorDocTitle: string;
      latestDocId?: string;
      latestDocTitle: string;
    };
    explanation: string;
  },
  client?: SupabaseClient
): Promise<ServiceResult<{ eventId: string }>> {
  return recordPrescriptionOmissionEvent(params, client);
}

/**
 * Records a clinical prescription omission event.
 * INVARIANT: Never concludes that an omitted medication was discontinued without explicit doctor orders.
 */
export async function recordPrescriptionOmissionEvent(
  params: {
    familyId: string;
    patientId: string;
    medicationId?: string;
    omittedDrugName: string;
    comparedPrescriptions: {
      priorDocId?: string;
      priorDocTitle: string;
      latestDocId?: string;
      latestDocTitle: string;
    };
    explanation: string;
  },
  client?: SupabaseClient
): Promise<ServiceResult<{ eventId: string }>> {
  try {
    await verifyUserFamilyMembership(params.familyId, client);
    const { supabase } = await getAuthenticatedClient(client);

    const { data, error } = await supabase
      .from('medication_events')
      .insert({
        family_id: params.familyId,
        patient_id: params.patientId,
        medication_id: params.medicationId || null,
        event_type: 'omission_flagged',
        details: {
          omittedDrug: params.omittedDrugName,
          clinicalInvariant: 'Prescription omission is treated as discrepancy, never as discontinuation.',
          comparedPrescriptions: params.comparedPrescriptions,
          explanation: params.explanation,
        },
      })
      .select('id')
      .single();

    if (error || !data) throw sanitizeError(error, 'Failed to record medication omission event');

    return { data: { eventId: data.id }, error: null, success: true };
  } catch (err) {
    return { data: null, error: sanitizeError(err), success: false };
  }
}

// ============================================================================
// 8. Care Events & Longitudinal Timeline Operations
// ============================================================================

export interface CreateCareEventInput {
  familyId: string;
  patientId: string;
  eventType: TimelineCategory | string;
  title: string;
  eventDate?: string;
  details?: string[] | string;
  sourceDocumentId?: string;
  verificationState: VerificationState;
}

export async function createCareEvent(
  input: CreateCareEventInput,
  client?: SupabaseClient
): Promise<ServiceResult<{ eventId: string }>> {
  try {
    await verifyUserFamilyMembership(input.familyId, client);
    const { supabase } = await getAuthenticatedClient(client);

    const { data, error } = await supabase
      .from('care_events')
      .insert({
        family_id: input.familyId,
        patient_id: input.patientId,
        event_type: input.eventType,
        title: input.title.trim(),
        event_date: input.eventDate || new Date().toISOString().slice(0, 10),
        details: Array.isArray(input.details) ? input.details : [input.details || ''],
        source_document_id: input.sourceDocumentId || null,
        verification_state: mapAppVerificationState(input.verificationState),
      })
      .select('id')
      .single();

    if (error || !data) throw sanitizeError(error, 'Failed to insert care event');

    return { data: { eventId: data.id }, error: null, success: true };
  } catch (err) {
    return { data: null, error: sanitizeError(err), success: false };
  }
}

// ============================================================================
// 9. Document Ingestion Metadata Operations
// ============================================================================

export interface CreateDocumentRecordInput {
  id?: string;
  familyId: string;
  patientId: string;
  originalFilename: string;
  documentType: DocumentType;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
  documentDate?: string;
  summary?: string;
  rawExcerpt?: string;
  processingStatus?: 'needs_review' | 'confirmed' | 'failed';
}

export async function createDocumentRecord(
  input: CreateDocumentRecordInput,
  client?: SupabaseClient
): Promise<ServiceResult<{ documentId: string }>> {
  try {
    await verifyUserFamilyMembership(input.familyId, client);
    const { supabase, userId } = await getAuthenticatedClient(client);

    const payload = {
      id: input.id || undefined,
      family_id: input.familyId,
      patient_id: input.patientId,
      uploaded_by: userId,
      original_filename: input.originalFilename.trim(),
      document_type: input.documentType,
      mime_type: input.mimeType,
      size_bytes: input.sizeBytes,
      storage_key: input.storageKey,
      document_date: input.documentDate || new Date().toISOString().slice(0, 10),
      processing_status: input.processingStatus || 'needs_review',
      metadata: {
        summary: input.summary || `Uploaded ${input.originalFilename}`,
        rawExcerpt: input.rawExcerpt || input.originalFilename,
      },
    };

    const { data, error } = await supabase
      .from('documents')
      .insert(payload)
      .select('id')
      .single();

    if (error || !data) throw sanitizeError(error, 'Failed to insert document record');

    return { data: { documentId: data.id }, error: null, success: true };
  } catch (err) {
    return { data: null, error: sanitizeError(err), success: false };
  }
}

// ============================================================================
// 10. Extraction Staging & Promotion (Human-in-the-Loop Barrier)
// ============================================================================

export interface SaveExtractionDraftInput {
  id?: string;
  documentId: string;
  familyId: string;
  rawText?: string;
  extractedFields: ExtractedField[];
  status?: 'pending' | 'needs_review' | 'completed' | 'rejected';
}

export async function saveExtractionDraft(
  input: SaveExtractionDraftInput,
  client?: SupabaseClient
): Promise<ServiceResult<{ draftId: string }>> {
  try {
    await verifyUserFamilyMembership(input.familyId, client);
    const { supabase } = await getAuthenticatedClient(client);

    const payload = {
      id: input.id || undefined,
      document_id: input.documentId,
      family_id: input.familyId,
      raw_text: input.rawText || '',
      extracted_fields: input.extractedFields,
      status: input.status || 'needs_review',
      created_at: new Date().toISOString(),
    };

    let draftId = input.id;
    let existing: { id: string } | null = null;
    if (draftId) {
      const { data } = await supabase
        .from('document_extractions')
        .select('id')
        .eq('id', draftId)
        .maybeSingle();
      existing = data as { id: string } | null;
    }

    if (existing && draftId) {
      const { error } = await supabase
        .from('document_extractions')
        .update(payload)
        .eq('id', draftId);
      if (error) throw sanitizeError(error, 'Failed to update extraction draft');
    } else {
      const { data, error } = await supabase
        .from('document_extractions')
        .insert(payload)
        .select('id')
        .single();
      if (error || !data) throw sanitizeError(error, 'Failed to insert extraction draft');
      draftId = data.id;
    }

    return { data: { draftId: draftId! }, error: null, success: true };
  } catch (err) {
    return { data: null, error: sanitizeError(err), success: false };
  }
}

// In-process concurrency mutex: caches active in-flight promotion promises to eliminate race conditions
// and ensure concurrent callers receive the genuine outcome rather than an unverified early return.
const inFlightPromotions = new Map<
  string,
  Promise<ServiceResult<{ promotedMedicationIds: string[]; promotedFactIds: string[] }>>
>();

/**
 * Authoritatively promotes reviewed extraction fields into canonical clinical records.
 * STRICT CLINICAL INVARIANT:
 * - Only fields marked as 'confirmed' are promoted.
 * - Any rejected fields remain marked in the extraction record and are NEVER added to verified tables.
 */
export async function confirmAndPromoteExtractionDraft(
  params: {
    draftId: string;
    familyId: string;
    patientId: string;
    documentId: string;
    documentType?: DocumentType;
    confirmedFields: ExtractedField[];
  },
  client?: SupabaseClient
): Promise<ServiceResult<{ promotedMedicationIds: string[]; promotedFactIds: string[] }>> {
  const existing = inFlightPromotions.get(params.draftId);
  if (existing) {
    return existing;
  }

  const execution = (async () => {
    try {
      await verifyUserFamilyMembership(params.familyId, client);
      const { supabase } = await getAuthenticatedClient(client);

      // Idempotency Gate: If draft was already completed/approved, return early without creating duplicate records
      const { data: existingDraft } = await supabase
        .from('document_extractions')
        .select('id, status, review_status')
        .eq('id', params.draftId)
        .maybeSingle();

      if (
        existingDraft &&
        (existingDraft.status === 'completed' || existingDraft.review_status === 'approved')
      ) {
        return {
          data: { promotedMedicationIds: [], promotedFactIds: [] },
          error: null,
          success: true,
        };
      }

      const promotedMedicationIds: string[] = [];
      const promotedFactIds: string[] = [];
      const isPackaging = params.documentType === 'medicine_packaging';

      // Filter strictly to fields explicitly marked 'confirmed' by the caregiver
      const actionable = params.confirmedFields.filter((f) => f.state === 'confirmed');

      for (const field of actionable) {
        if (field.category === 'medication' && field.value.trim().length > 0) {
          const medResult = await upsertMedicationEntity(
            {
              familyId: params.familyId,
              patientId: params.patientId,
              recordedName: field.value.trim(),
              normalizedName: field.activeIngredient || field.brandName || field.value.trim(),
              strength: field.secondaryValue || 'As directed',
              // Packaging safety invariant: never promote to active/verified without doctor prescription
              status: isPackaging ? 'needs_confirmation' : 'active',
              verificationState: isPackaging ? 'from_record' : 'verified',
              sourceDocumentId: params.documentId,
              metadata: isPackaging
                ? { packagingExtracted: true, requiresPrescriptionConfirmation: true }
                : undefined,
            },
            supabase
          );
          if (medResult.success && medResult.data?.medicationId) {
            promotedMedicationIds.push(medResult.data.medicationId);
          }
        } else if (field.category === 'allergy' && field.value.trim().length > 0) {
          const factResult = await upsertHealthFact(
            {
              familyId: params.familyId,
              patientId: params.patientId,
              factType: 'allergy',
              value: { allergen: field.value.trim(), severity: 'Moderate' },
              verificationState: 'verified',
              sourceDocumentId: params.documentId,
              sourceExtractionId: params.draftId,
            },
            supabase
          );
          if (factResult.success && factResult.data?.factId) {
            promotedFactIds.push(factResult.data.factId);
          }
        } else if (field.category === 'condition' && field.value.trim().length > 0) {
          const factResult = await upsertHealthFact(
            {
              familyId: params.familyId,
              patientId: params.patientId,
              factType: 'condition',
              value: { name: field.value.trim(), notes: field.notes },
              verificationState: 'verified',
              sourceDocumentId: params.documentId,
              sourceExtractionId: params.draftId,
            },
            supabase
          );
          if (factResult.success && factResult.data?.factId) {
            promotedFactIds.push(factResult.data.factId);
          }
        }
      }

      // Mark extraction draft as completed
      await supabase
        .from('document_extractions')
        .update({
          status: 'completed',
          review_status: 'approved',
          extracted_fields: params.confirmedFields,
        })
        .eq('id', params.draftId);

      // Update parent document processing status to confirmed
      await supabase
        .from('documents')
        .update({
          processing_status: 'confirmed',
        })
        .eq('id', params.documentId);

      return {
        data: { promotedMedicationIds, promotedFactIds },
        error: null,
        success: true,
      };
    } catch (err) {
      return { data: null, error: sanitizeError(err), success: false };
    } finally {
      inFlightPromotions.delete(params.draftId);
    }
  })();

  inFlightPromotions.set(params.draftId, execution);
  return execution;
}

/**
 * Rejects an extraction candidate field or draft.
 * Quarantines the item in document_extractions; never promotes to canonical tables.
 */
export async function rejectExtractionCandidate(
  params: {
    draftId: string;
    familyId: string;
    reason?: string;
  },
  client?: SupabaseClient
): Promise<ServiceResult<boolean>> {
  try {
    await verifyUserFamilyMembership(params.familyId, client);
    const { supabase } = await getAuthenticatedClient(client);

    const { error } = await supabase
      .from('document_extractions')
      .update({
        status: 'rejected',
        review_status: 'rejected',
      })
      .eq('id', params.draftId)
      .eq('family_id', params.familyId);

    if (error) throw sanitizeError(error, 'Failed to reject extraction candidate');

    return { data: true, error: null, success: true };
  } catch (err) {
    return { data: false, error: sanitizeError(err), success: false };
  }
}

// ============================================================================
// 11. Privacy-Safe Audit Event Logging
// ============================================================================

export interface RecordAuditEventInput {
  familyId: string;
  eventType: string;
  details?: Record<string, unknown>;
}

export async function recordAuditEvent(
  input: RecordAuditEventInput,
  client?: SupabaseClient
): Promise<ServiceResult<{ eventId: string }>> {
  try {
    const { supabase, userId } = await getAuthenticatedClient(client);

    const { data, error } = await supabase
      .from('audit_events')
      .insert({
        family_id: input.familyId,
        actor_id: userId,
        event_type: input.eventType,
        details: input.details || {},
      })
      .select('id')
      .single();

    if (error || !data) throw sanitizeError(error, 'Failed to log audit event');

    return { data: { eventId: data.id }, error: null, success: true };
  } catch (err) {
    return { data: null, error: sanitizeError(err), success: false };
  }
}
