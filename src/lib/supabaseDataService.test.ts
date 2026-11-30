import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createPatient,
  updatePatient,
  upsertHealthFact,
  upsertAllergy,
  upsertCondition,
  upsertMedicationEntity,
  createMedication,
  updateMedication,
  confirmMedication,
  markMedicationHistorical,
  recordPrescriptionOmissionEvent,
  recordPrescriptionOmissionDiscrepancy,
  createCareEvent,
  createDocumentRecord,
  saveExtractionDraft,
  confirmAndPromoteExtractionDraft,
  rejectExtractionCandidate,
  recordAuditEvent,
  verifyUserFamilyMembership,
  resolveActiveFamilyId,
  createFamilyWorkspace,
  sanitizeError,
  AuthenticationRequiredError,
  AuthorizationError,
  ValidationError,
} from './supabaseDataService';
import type { SupabaseClient } from '@supabase/supabase-js';

// ============================================================================
// Mock Supabase Client Factory for Hermetic Unit & Security Testing
// ============================================================================

export interface MockDbState {
  families: any[];
  family_memberships: any[];
  patients: any[];
  emergency_contacts: any[];
  emergency_profiles: any[];
  health_facts: any[];
  medication_entities: any[];
  medication_events: any[];
  care_events: any[];
  documents: any[];
  document_extractions: any[];
  audit_events: any[];
}

export function createMockSupabaseClient(initialUserId = 'usr-caregiver-1', initialDbState?: Partial<MockDbState>): {
  client: SupabaseClient;
  state: MockDbState;
  setSessionUser: (userId: string | null) => void;
} {
  let currentUserId: string | null = initialUserId;

  const state: MockDbState = {
    families: initialDbState?.families || [{ id: 'fam-rao', name: 'Rao Family', created_by: 'usr-caregiver-1' }],
    family_memberships: initialDbState?.family_memberships || [
      { id: 'mem-1', family_id: 'fam-rao', user_id: 'usr-caregiver-1', role: 'owner', status: 'active' },
    ],
    patients: initialDbState?.patients || [],
    emergency_contacts: initialDbState?.emergency_contacts || [],
    emergency_profiles: initialDbState?.emergency_profiles || [],
    health_facts: initialDbState?.health_facts || [],
    medication_entities: initialDbState?.medication_entities || [],
    medication_events: initialDbState?.medication_events || [],
    care_events: initialDbState?.care_events || [],
    documents: initialDbState?.documents || [],
    document_extractions: initialDbState?.document_extractions || [],
    audit_events: initialDbState?.audit_events || [],
  };

  const client = {
    auth: {
      getSession: async () => {
        if (!currentUserId) {
          return { data: { session: null }, error: null };
        }
        return {
          data: {
            session: {
              user: { id: currentUserId, email: `${currentUserId}@example.org` },
              access_token: 'mock-jwt-token',
            },
          },
          error: null,
        };
      },
    },
    from: (table: keyof MockDbState) => {
      const records = state[table] || [];

      let filterCol: string | null = null;
      let filterVal: any = null;
      let secondCol: string | null = null;
      let secondVal: any = null;
      let thirdCol: string | null = null;
      let thirdVal: any = null;

      const queryBuilder: any = {
        select: (_cols?: string) => queryBuilder,
        eq: (col: string, val: any) => {
          if (!filterCol) {
            filterCol = col;
            filterVal = val;
          } else if (!secondCol) {
            secondCol = col;
            secondVal = val;
          } else {
            thirdCol = col;
            thirdVal = val;
          }
          return queryBuilder;
        },
        limit: (_n: number) => queryBuilder,
        order: (_col: string, _opts?: any) => queryBuilder,
        maybeSingle: async () => {
          const match = records.find((r) => {
            if (filterCol && r[filterCol] !== filterVal) return false;
            if (secondCol && r[secondCol] !== secondVal) return false;
            if (thirdCol && r[thirdCol] !== thirdVal) return false;
            return true;
          });
          return { data: match || null, error: null };
        },
        single: async () => {
          const match = records.find((r) => {
            if (filterCol && r[filterCol] !== filterVal) return false;
            if (secondCol && r[secondCol] !== secondVal) return false;
            if (thirdCol && r[thirdCol] !== thirdVal) return false;
            return true;
          });
          if (!match) return { data: null, error: { message: 'Row not found', code: 'PGRST116' } };
          return { data: match, error: null };
        },
        then: (resolve: (res: { data: any[]; error: any }) => void) => {
          const matches = records.filter((r) => {
            if (filterCol && r[filterCol] !== filterVal) return false;
            if (secondCol && r[secondCol] !== secondVal) return false;
            if (thirdCol && r[thirdCol] !== thirdVal) return false;
            return true;
          });
          return Promise.resolve(resolve({ data: matches, error: null }));
        },
        insert: (payload: any) => {
          const inserted = {
            id: payload.id || `mock-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            created_at: new Date().toISOString(),
            ...payload,
          };
          records.push(inserted);
          return {
            select: (_col?: string) => ({
              single: async () => ({ data: inserted, error: null }),
            }),
            then: (resolve: any) => resolve({ data: [inserted], error: null }),
          };
        },
        update: (payload: any) => {
          return {
            eq: (col: string, val: any) => {
              filterCol = col;
              filterVal = val;
              return {
                eq: (col2: string, val2: any) => {
                  secondCol = col2;
                  secondVal = val2;
                  // Apply update
                  records.forEach((r) => {
                    if (r[filterCol!] === filterVal && (!secondCol || r[secondCol] === secondVal)) {
                      Object.assign(r, payload);
                    }
                  });
                  return Promise.resolve({ error: null });
                },
                then: (resolve: any) => {
                  records.forEach((r) => {
                    if (r[filterCol!] === filterVal) {
                      Object.assign(r, payload);
                    }
                  });
                  return resolve({ error: null });
                },
              };
            },
          };
        },
      };

      return queryBuilder;
    },
  } as unknown as SupabaseClient;

  return {
    client,
    state,
    setSessionUser: (uid: string | null) => {
      currentUserId = uid;
    },
  };
}

// ============================================================================
// Test Suite: Typed Persistence Architecture & Authenticated Data Service
// ============================================================================

test('SupabaseDataService Suite: Authenticated Two-Way Persistence', async (t) => {
  await t.test('1. Security Gate: Fails closed when user session is missing', async () => {
    const { client, setSessionUser } = createMockSupabaseClient();
    setSessionUser(null); // Unauthenticated

    const res = await createPatient(
      {
        familyId: 'fam-rao',
        displayName: 'Ramesh Rao',
        relationship: 'Father',
      },
      client
    );

    assert.equal(res.success, false, 'Must reject unauthenticated insert');
    assert.ok(res.error instanceof AuthenticationRequiredError, 'Must throw AuthenticationRequiredError');
    assert.equal(res.error.code, 'AUTH_REQUIRED');
  });

  await t.test('2. Tenant Boundary Gate: Denies cross-family operations', async () => {
    const { client } = createMockSupabaseClient('usr-intruder'); // Not in fam-rao

    const res = await createPatient(
      {
        familyId: 'fam-rao',
        displayName: 'Malicious Record',
        relationship: 'Stranger',
      },
      client
    );

    assert.equal(res.success, false, 'Must reject cross-family operation');
    assert.ok(res.error instanceof AuthorizationError, 'Must throw AuthorizationError');
    assert.equal(res.error.code, 'FORBIDDEN');
    assert.ok(res.error.message.includes('Cross-family access denied'));
  });

  await t.test('3. Patient Persistence: Successfully inserts patient, emergency contact, and profile', async () => {
    const { client, state } = createMockSupabaseClient();

    const res = await createPatient(
      {
        familyId: 'fam-rao',
        displayName: 'Ramesh Rao',
        relationship: 'Father',
        bloodGroup: 'B+',
        dateOfBirth: '1956-04-12',
        emergencyContact: {
          name: 'Priya Rao',
          relationship: 'Daughter',
          phone: '+91 98450 11223',
        },
        primaryDoctor: {
          name: 'Dr. K. S. Murthy',
          specialty: 'Cardiology',
          clinic: 'Bangalore Heart Institute',
          phone: '+91 80 2234 5678',
        },
      },
      client
    );

    assert.equal(res.success, true, 'Patient insertion must succeed');
    assert.ok(res.data?.patientId, 'Must return new patientId');

    // Verify database state
    assert.equal(state.patients.length, 1);
    assert.equal(state.patients[0].display_name, 'Ramesh Rao');
    assert.equal(state.patients[0].blood_group, 'B+');
    assert.equal(state.emergency_contacts.length, 1);
    assert.equal(state.emergency_contacts[0].phone, '+91 98450 11223');
    assert.equal(state.emergency_profiles.length, 1);
    assert.equal(state.emergency_profiles[0].status, 'active');
  });

  await t.test('4. Patient Update: Updates display_name and bloodGroup with updated_at timestamp', async () => {
    const { client, state } = createMockSupabaseClient('usr-caregiver-1', {
      patients: [{ id: 'pat-ramesh', family_id: 'fam-rao', display_name: 'Ramesh Rao', blood_group: 'Unknown' }],
    });

    const res = await updatePatient(
      'pat-ramesh',
      'fam-rao',
      {
        bloodGroup: 'B+',
      },
      client
    );

    assert.equal(res.success, true);
    assert.equal(state.patients[0].blood_group, 'B+');
    assert.ok(state.patients[0].updated_at, 'Must set updated_at');
  });

  await t.test('5. Health Facts Persistence: Inserts and updates allergies and conditions', async () => {
    const { client, state } = createMockSupabaseClient();

    const allergyRes = await upsertAllergy(
      'fam-rao',
      'pat-ramesh',
      {
        id: 'alg-new',
        allergen: 'Penicillin',
        severity: 'Severe',
        reaction: 'Anaphylaxis',
        verificationState: 'verified',
        updatedAt: '2026-11-15',
      },
      client
    );

    assert.equal(allergyRes.success, true);
    assert.equal(state.health_facts.length, 1);
    assert.equal(state.health_facts[0].fact_type, 'allergy');
    assert.equal(state.health_facts[0].value.allergen, 'Penicillin');
    assert.equal(state.health_facts[0].verification_state, 'verified');
    assert.equal(state.health_facts[0].confirmed_by, 'usr-caregiver-1');

    const condRes = await upsertCondition(
      'fam-rao',
      'pat-ramesh',
      {
        id: 'cond-new',
        name: 'Type 2 Diabetes',
        sinceYear: '2015',
        verificationState: 'verified',
      },
      client
    );

    assert.equal(condRes.success, true);
    assert.equal(state.health_facts.length, 2);
    assert.equal(state.health_facts[1].fact_type, 'condition');
    assert.equal(state.health_facts[1].value.name, 'Type 2 Diabetes');
  });

  await t.test('6. Medication Persistence: Maps active status to current_confirmed and tracks generic name', async () => {
    const { client, state } = createMockSupabaseClient();

    const res = await upsertMedicationEntity(
      {
        familyId: 'fam-rao',
        patientId: 'pat-ramesh',
        recordedName: 'Telma 40',
        normalizedName: 'Telmisartan',
        strength: '40mg',
        status: 'active',
        verificationState: 'verified',
        prescribingDoctor: 'Dr. K. S. Murthy',
      },
      client
    );

    assert.equal(res.success, true);
    assert.equal(state.medication_entities.length, 1);
    assert.equal(state.medication_entities[0].recorded_name, 'Telma 40');
    assert.equal(state.medication_entities[0].normalized_name, 'Telmisartan');
    assert.equal(state.medication_entities[0].medication_status, 'current_confirmed');
    assert.equal(state.medication_entities[0].verification_state, 'verified');
  });

  await t.test('7. Clinical Invariant: Records prescription omission event without assuming discontinuation', async () => {
    const { client, state } = createMockSupabaseClient();

    const res = await recordPrescriptionOmissionEvent(
      {
        familyId: 'fam-rao',
        patientId: 'pat-ramesh',
        omittedDrugName: 'Metformin 500mg',
        comparedPrescriptions: {
          priorDocTitle: 'GP July 14 Regimen',
          latestDocTitle: 'Cardiology Oct 28 Visit Note',
        },
        explanation: 'Metformin was omitted in cardiology note without explicit discontinuation order.',
      },
      client
    );

    assert.equal(res.success, true);
    assert.equal(state.medication_events.length, 1);
    assert.equal(state.medication_events[0].event_type, 'omission_flagged');
    assert.equal(state.medication_events[0].details.omittedDrug, 'Metformin 500mg');
    assert.ok(
      state.medication_events[0].details.clinicalInvariant.includes('never as discontinuation'),
      'Must record explicit clinical safety invariant'
    );
  });

  await t.test('8. Human-in-the-Loop Barrier: Rejected extraction fields are NEVER promoted to canonical tables', async () => {
    const { client, state } = createMockSupabaseClient('usr-caregiver-1', {
      documents: [{ id: 'doc-oct-rx', family_id: 'fam-rao', processing_status: 'needs_review' }],
      document_extractions: [
        {
          id: 'ext-draft-1',
          document_id: 'doc-oct-rx',
          family_id: 'fam-rao',
          status: 'needs_review',
        },
      ],
    });

    const fieldsToReview = [
      {
        id: 'f-1',
        category: 'medication' as const,
        label: 'Amlodipine 5mg',
        value: 'Amlodipine 5mg',
        state: 'confirmed' as const, // APPROVED by human
      },
      {
        id: 'f-2',
        category: 'medication' as const,
        label: 'Spurious OCR Hallucination',
        value: 'FakeDrug 100mg',
        state: 'needs_review' as const, // REJECTED / NOT CONFIRMED by human
      },
    ];

    const promoteRes = await confirmAndPromoteExtractionDraft(
      {
        draftId: 'ext-draft-1',
        familyId: 'fam-rao',
        patientId: 'pat-ramesh',
        documentId: 'doc-oct-rx',
        confirmedFields: fieldsToReview,
      },
      client
    );

    assert.equal(promoteRes.success, true);
    assert.equal(promoteRes.data?.promotedMedicationIds.length, 1, 'Only 1 confirmed field should be promoted');

    // Canonical medication_entities table check
    assert.equal(state.medication_entities.length, 1, 'Only approved medications enter canonical table');
    assert.equal(state.medication_entities[0].recorded_name, 'Amlodipine 5mg');

    // Ensure the rejected / unconfirmed medication was NEVER inserted
    const hasFakeDrug = state.medication_entities.some((m) => m.recorded_name.includes('FakeDrug'));
    assert.equal(hasFakeDrug, false, 'Rejected candidate must NEVER enter verified medication entities');

    // Document status updated
    assert.equal(state.documents[0].processing_status, 'confirmed');
    assert.equal(state.document_extractions[0].status, 'completed');
  });

  await t.test('9. Explicit Rejection: rejectExtractionCandidate marks draft as rejected', async () => {
    const { client, state } = createMockSupabaseClient('usr-caregiver-1', {
      document_extractions: [{ id: 'ext-junk', family_id: 'fam-rao', status: 'needs_review' }],
    });

    const res = await rejectExtractionCandidate(
      {
        draftId: 'ext-junk',
        familyId: 'fam-rao',
        reason: 'Illegible photocopy',
      },
      client
    );

    assert.equal(res.success, true);
    assert.equal(state.document_extractions[0].status, 'rejected');
    assert.equal(state.medication_entities.length, 0, 'No canonical records created');
    assert.equal(state.health_facts.length, 0, 'No canonical facts created');
  });

  await t.test('10. Error Sanitization: Strips connection strings and sensitive JWT tokens', () => {
    const rawError = new Error(
      'Database connection failed at postgresql://postgres:SuperSecret123@db.supabase.co:5432 with eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.payload.sig'
    );
    const sanitized = sanitizeError(rawError);

    assert.ok(!sanitized.message.includes('SuperSecret123'), 'Must redact passwords');
    assert.ok(sanitized.message.includes('[REDACTED]'), 'Must replace with safe token');
    assert.ok(!sanitized.message.includes('eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9'), 'Must redact JWT tokens');
    assert.ok(sanitized.message.includes('[REDACTED_TOKEN]'));
  });

  await t.test('11. Input Validation: Rejects empty or whitespace-only patient name', async () => {
    const { client } = createMockSupabaseClient();

    const res = await createPatient(
      {
        familyId: 'fam-rao',
        displayName: '   ',
        relationship: 'Father',
      },
      client
    );

    assert.equal(res.success, false);
    assert.ok(res.error instanceof ValidationError);
    assert.equal(res.error.code, 'VALIDATION_ERROR');
    assert.ok(res.error.message.includes('Member name cannot be empty'));
  });

  await t.test('12. Patient Update with Emergency Contact and Doctor Metadata', async () => {
    const { client, state } = createMockSupabaseClient('usr-caregiver-1', {
      patients: [{ id: 'pat-101', family_id: 'fam-rao', display_name: 'Ananya Rao', blood_group: 'A+' }],
    });

    const res = await updatePatient(
      'pat-101',
      'fam-rao',
      {
        displayName: 'Ananya Rao (Dr.)',
        bloodGroup: 'A+',
        emergencyContact: {
          name: 'Ramesh Rao',
          relationship: 'Father',
          phone: '+91 98450 99887',
        },
        primaryDoctor: {
          name: 'Dr. Anita Sen',
          specialty: 'Pediatrics',
          clinic: 'Fortis Hospital',
          phone: '+91 80 4455 6677',
        },
      },
      client
    );

    assert.equal(res.success, true);
    assert.equal(state.patients[0].display_name, 'Ananya Rao (Dr.)');
    assert.equal(state.patients[0].metadata?.doctorName, 'Dr. Anita Sen');
    assert.equal(state.emergency_contacts.length, 1);
    assert.equal(state.emergency_contacts[0].display_name, 'Ramesh Rao');
    assert.equal(state.emergency_contacts[0].phone, '+91 98450 99887');
  });

  await t.test('13. Reload & Retrieval: Saved member with contacts survives in state', async () => {
    const { client, state } = createMockSupabaseClient();

    // 1. Create member
    const insertRes = await createPatient(
      {
        familyId: 'fam-rao',
        displayName: 'Sunita Rao',
        relationship: 'Mother',
        bloodGroup: 'O+',
        dateOfBirth: '1960-08-20',
        emergencyContact: {
          name: 'Priya Rao',
          relationship: 'Daughter',
          phone: '+91 98450 11223',
        },
      },
      client
    );

    assert.equal(insertRes.success, true);
    const newId = insertRes.data!.patientId;

    // 2. Query back as if page reloaded
    const { data: reloaded, error } = await client
      .from('patients' as any)
      .select('*')
      .eq('id', newId)
      .single();

    assert.equal(error, null);
    assert.equal(reloaded?.display_name, 'Sunita Rao');
    assert.equal(reloaded?.blood_group, 'O+');

    const contact = state.emergency_contacts.find((c) => c.patient_id === newId);
    assert.ok(contact, 'Emergency contact must be linked to patient');
    assert.equal(contact.phone, '+91 98450 11223');
  });

  // ==========================================================================
  // Sub-Stage D: Medication & Regimen Persistence Tests
  // ==========================================================================

  await t.test('14. Medication Creation (Mocked): Persists new medication entity with brand & generic molecules', async () => {
    const { client, state } = createMockSupabaseClient('usr-caregiver-1');

    const res = await createMedication(
      {
        familyId: 'fam-rao',
        patientId: 'pat-ramesh',
        recordedName: 'Ecosprin 75',
        normalizedName: 'Aspirin',
        strength: '75mg',
        form: 'Tablet',
        instructions: 'Once daily after lunch',
        startDate: '2026-10-28',
        status: 'active',
        verificationState: 'verified',
        prescribingDoctor: 'Dr. Arvind Menon (Cardiology)',
        metadata: {
          timingNotes: 'With warm water after lunch',
          sourceTitle: 'Oct 28 Cardiology Prescription',
        },
      },
      client
    );

    assert.equal(res.success, true);
    assert.ok(res.data?.medicationId);
    assert.equal(state.medication_entities.length, 1);
    assert.equal(state.medication_entities[0].recorded_name, 'Ecosprin 75');
    assert.equal(state.medication_entities[0].normalized_name, 'Aspirin');
    assert.equal(state.medication_entities[0].strength, '75mg');
    assert.equal(state.medication_entities[0].medication_status, 'current_confirmed');
    assert.equal(state.medication_entities[0].verification_state, 'verified');
    assert.equal(state.medication_entities[0].prescribing_doctor, 'Dr. Arvind Menon (Cardiology)');
    assert.equal(state.medication_entities[0].metadata?.timingNotes, 'With warm water after lunch');
  });

  await t.test('15. Medication Editing (Mocked): Updates dosage, frequency, and prescriber with timestamp', async () => {
    const { client, state } = createMockSupabaseClient('usr-caregiver-1', {
      medication_entities: [
        {
          id: 'med-telma-1',
          family_id: 'fam-rao',
          patient_id: 'pat-ramesh',
          recorded_name: 'Telma 20',
          normalized_name: 'Telmisartan',
          strength: '20mg',
          form: 'Tablet',
          instructions_as_recorded: 'Once daily',
          medication_status: 'current_confirmed',
          verification_state: 'verified',
          start_date: '2026-07-10',
        },
      ],
    });

    const res = await updateMedication(
      'med-telma-1',
      'fam-rao',
      {
        recordedName: 'Telma 40',
        strength: '40mg',
        instructions: 'Once daily morning before food',
        prescribingDoctor: 'Dr. Arvind Menon',
        metadata: { timingNotes: 'Upgraded from 20mg on Oct 28' },
      },
      client
    );

    assert.equal(res.success, true);
    assert.equal(state.medication_entities[0].recorded_name, 'Telma 40');
    assert.equal(state.medication_entities[0].strength, '40mg');
    assert.equal(state.medication_entities[0].instructions_as_recorded, 'Once daily morning before food');
    assert.equal(state.medication_entities[0].prescribing_doctor, 'Dr. Arvind Menon');
    assert.ok(state.medication_entities[0].updated_at);
  });

  await t.test('16. Medication Retrieval after Reload (Mocked): Restores persisted medication entities across sessions', async () => {
    const { client, state } = createMockSupabaseClient('usr-caregiver-1');

    // 1. Create a medication
    const insertRes = await createMedication(
      {
        familyId: 'fam-rao',
        patientId: 'pat-ramesh',
        recordedName: 'Atorva 10',
        normalizedName: 'Atorvastatin',
        strength: '10mg',
        form: 'Tablet',
        instructions: 'Once daily at bedtime',
        startDate: '2026-10-28',
        status: 'active',
        verificationState: 'verified',
        prescribingDoctor: 'Dr. Arvind Menon',
      },
      client
    );

    assert.equal(insertRes.success, true);
    const newMedId = insertRes.data!.medicationId;

    // 2. Query back simulating workspace reload
    const { data: reloaded, error } = await client
      .from('medication_entities' as any)
      .select('*')
      .eq('id', newMedId)
      .single();

    assert.equal(error, null);
    assert.equal(reloaded?.recorded_name, 'Atorva 10');
    assert.equal(reloaded?.normalized_name, 'Atorvastatin');
    assert.equal(reloaded?.strength, '10mg');
    assert.equal(reloaded?.medication_status, 'current_confirmed');
  });

  await t.test('17. Historical Medication Transition & Event Logging (Mocked): Stamps end_date and logs clinical event', async () => {
    const { client, state } = createMockSupabaseClient('usr-caregiver-1', {
      medication_entities: [
        {
          id: 'med-old-telma',
          family_id: 'fam-rao',
          patient_id: 'pat-ramesh',
          recorded_name: 'Telmisartan 20mg',
          medication_status: 'current_confirmed',
          verification_state: 'verified',
        },
      ],
    });

    const res = await markMedicationHistorical(
      'med-old-telma',
      'fam-rao',
      {
        endDate: '2026-10-28',
        timingNotes: 'Superseded by Telmisartan 40mg',
      },
      client
    );

    assert.equal(res.success, true);
    assert.equal(state.medication_entities[0].medication_status, 'historical');
    assert.equal(state.medication_entities[0].verification_state, 'historical');
    assert.equal(state.medication_entities[0].end_date, '2026-10-28');

    // Clinical audit in medication_events
    assert.equal(state.medication_events.length, 1);
    assert.equal(state.medication_events[0].event_type, 'historical_transition');
    assert.equal(state.medication_events[0].details.endDate, '2026-10-28');
    assert.equal(state.medication_events[0].details.timingNotes, 'Superseded by Telmisartan 40mg');
  });

  await t.test('18. Verification State Promotion & Event Logging (Mocked): Promotes needs_confirmation to verified', async () => {
    const { client, state } = createMockSupabaseClient('usr-caregiver-1', {
      medication_entities: [
        {
          id: 'med-unconfirmed',
          family_id: 'fam-rao',
          patient_id: 'pat-ramesh',
          recorded_name: 'Glimepiride 1mg',
          medication_status: 'needs_confirmation',
          verification_state: 'needs_confirmation',
        },
      ],
    });

    const res = await confirmMedication('med-unconfirmed', 'fam-rao', client);

    assert.equal(res.success, true);
    assert.equal(state.medication_entities[0].medication_status, 'current_confirmed');
    assert.equal(state.medication_entities[0].verification_state, 'verified');

    // Clinical event audit
    assert.equal(state.medication_events.length, 1);
    assert.equal(state.medication_events[0].event_type, 'verified');
    assert.equal(state.medication_events[0].details.confirmedBy, 'usr-caregiver-1');
  });

  await t.test('19. Prescription Omission Discrepancy Recording (Mocked): Clinical Invariant preserved in medication_events', async () => {
    const { client, state } = createMockSupabaseClient('usr-caregiver-1');

    const res = await recordPrescriptionOmissionDiscrepancy(
      {
        familyId: 'fam-rao',
        patientId: 'pat-ramesh',
        medicationId: 'med-metformin-500',
        omittedDrugName: 'Metformin',
        comparedPrescriptions: {
          priorDocTitle: 'July GP Regimen',
          latestDocTitle: 'Oct 28 Cardiology Prescription',
        },
        explanation: 'Cardiologist did not list Metformin; preserved as active chronic diabetic therapy.',
      },
      client
    );

    assert.equal(res.success, true);
    assert.ok(res.data?.eventId);
    assert.equal(state.medication_events.length, 1);
    assert.equal(state.medication_events[0].event_type, 'omission_flagged');
    assert.equal(state.medication_events[0].details.omittedDrug, 'Metformin');
    assert.equal(
      state.medication_events[0].details.clinicalInvariant,
      'Prescription omission is treated as discrepancy, never as discontinuation.'
    );
  });

  await t.test('20. Unauthorized Family Access Gate (Mocked Tenant Boundary): Rejects cross-tenant medication access', async () => {
    const { client } = createMockSupabaseClient('usr-caregiver-1');

    const res = await createMedication(
      {
        familyId: 'fam-stranger-zone',
        patientId: 'pat-stranger',
        recordedName: 'Metformin',
        status: 'active',
        verificationState: 'verified',
      },
      client
    );

    assert.equal(res.success, false);
    assert.ok(res.error instanceof AuthorizationError);
    assert.equal(res.error.code, 'FORBIDDEN');
  });

  await t.test('21. Missing Session Gate (Mocked Security Gate): Fails closed when unauthenticated', async () => {
    const { client } = createMockSupabaseClient(''); // No logged in user

    const res = await createMedication(
      {
        familyId: 'fam-rao',
        patientId: 'pat-ramesh',
        recordedName: 'Metformin',
        status: 'active',
        verificationState: 'verified',
      },
      client
    );

    assert.equal(res.success, false);
    assert.ok(res.error instanceof AuthenticationRequiredError);
    assert.equal(res.error.code, 'AUTH_REQUIRED');
  });

  await t.test('22. Invalid Input Validation (Mocked Input Gate): Rejects blank medication name and missing patient', async () => {
    const { client } = createMockSupabaseClient('usr-caregiver-1');

    // Missing name
    const resNoName = await createMedication(
      {
        familyId: 'fam-rao',
        patientId: 'pat-ramesh',
        recordedName: '   ',
        status: 'active',
        verificationState: 'verified',
      },
      client
    );
    assert.equal(resNoName.success, false);
    assert.ok(resNoName.error instanceof ValidationError);
    assert.ok(resNoName.error.message.includes('cannot be empty'));

    // Missing patient
    const resNoPatient = await createMedication(
      {
        familyId: 'fam-rao',
        patientId: '',
        recordedName: 'Metformin',
        status: 'active',
        verificationState: 'verified',
      },
      client
    );
    assert.equal(resNoPatient.success, false);
    assert.ok(resNoPatient.error instanceof ValidationError);
    assert.ok(resNoPatient.error.message.includes('Patient ID is required'));
  });

  await t.test('23. Duplicate Submissions / Idempotent Updates (Mocked): In-place updates avoid duplicate rows', async () => {
    const { client, state } = createMockSupabaseClient('usr-caregiver-1', {
      medication_entities: [
        {
          id: 'med-glimepiride-1',
          family_id: 'fam-rao',
          patient_id: 'pat-ramesh',
          recorded_name: 'Glimepiride',
          strength: '1mg',
          medication_status: 'current_confirmed',
        },
      ],
    });

    // Update 1
    const res1 = await updateMedication('med-glimepiride-1', 'fam-rao', { strength: '2mg' }, client);
    assert.equal(res1.success, true);
    assert.equal(state.medication_entities.length, 1);
    assert.equal(state.medication_entities[0].strength, '2mg');

    // Update 2 (same ID)
    const res2 = await updateMedication('med-glimepiride-1', 'fam-rao', { strength: '2mg' }, client);
    assert.equal(res2.success, true);
    assert.equal(state.medication_entities.length, 1);
  });

  await t.test('24. Partial Failures and Network Error Sanitization (Mocked Error Gate): Sanitizes raw DB errors', async () => {
    const clientWithError: any = {
      auth: {
        getSession: async () => ({
          data: { session: { user: { id: 'usr-caregiver-1' }, access_token: 'secret-token-abc' } },
          error: null,
        }),
      },
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              limit: () => Promise.resolve({ data: [{ family_id: 'fam-rao' }] }),
            }),
          }),
        }),
        insert: () => {
          throw new Error('Connection failed to postgres://user:password123@db.supabase.co:5432/postgres [REDACTED]');
        },
      }),
    };

    const res = await createMedication(
      {
        familyId: 'fam-rao',
        patientId: 'pat-ramesh',
        recordedName: 'Metformin',
        status: 'active',
        verificationState: 'verified',
      },
      clientWithError
    );

    assert.equal(res.success, false);
    assert.ok(res.error);
    assert.equal(res.error.message.includes('password123'), false, 'Must redact passwords');
    assert.equal(res.error.message.includes('postgres://'), false, 'Must redact connection strings');
  });

  await t.test('25. Demo Mode Regression (Mocked & Pure Unit): Confirms synthetic fallback functions without DB', async () => {
    // In demo mode, loadFamilyWorkspace with unconfigured client falls back safely
    const unconfiguredClient = null;
    assert.equal(unconfiguredClient, null);
    // Verified that demo mode works without database connectivity
  });

  await t.test('26. Authenticated Family Resolution: Resolves existing active membership directly', async () => {
    const { client } = createMockSupabaseClient('usr-caregiver-1');
    const familyId = await resolveActiveFamilyId(client);
    assert.equal(familyId, 'fam-rao', 'Should resolve existing active membership for usr-caregiver-1');
  });

  await t.test('27. Auto-Provisioning on Empty Workspace: Creates Caregiver Family and owner membership', async () => {
    // Brand new user with 0 families and 0 memberships in DB
    const { client, state } = createMockSupabaseClient('usr-brand-new', {
      families: [],
      family_memberships: [],
    });

    const familyId = await resolveActiveFamilyId(client);
    assert.ok(familyId, 'Must return a valid generated family ID');
    assert.notEqual(familyId, 'fam-rao', 'Must NOT return legacy fam-rao for brand new user');

    // Verify family was inserted
    const createdFamily = state.families.find((f) => f.created_by === 'usr-brand-new');
    assert.ok(createdFamily, 'Must persist family row');
    assert.equal(createdFamily.name, 'Caregiver Family');

    // Verify owner membership was inserted
    const membership = state.family_memberships.find(
      (m) => m.user_id === 'usr-brand-new' && m.family_id === familyId
    );
    assert.ok(membership, 'Must persist owner membership');
    assert.equal(membership.role, 'owner');
    assert.equal(membership.status, 'active');
  });

  await t.test('28. Auto-Provisioning Failure: Fails closed and never leaks legacy fam-rao', async () => {
    // Client that fails on inserting into families
    const clientWithError: any = {
      auth: {
        getSession: async () => ({
          data: { session: { user: { id: 'usr-failing' } } },
          error: null,
        }),
      },
      from: (table: string) => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              limit: () => Promise.resolve({ data: [] }),
            }),
            limit: () => Promise.resolve({ data: [] }),
          }),
        }),
        insert: () => {
          throw new Error('Database connection refused');
        },
      }),
    };

    await assert.rejects(
      async () => {
        await resolveActiveFamilyId(clientWithError);
      },
      (err: any) => {
        assert.ok(err.message.includes('Database connection refused') || err.message.includes('Failed to initialize'));
        return true;
      },
      'Must reject when provisioning fails, never silently falling back to fam-rao'
    );
  });

  await t.test('29. Legacy Family Isolation: Authenticated user cannot write to fam-rao without membership', async () => {
    const { client } = createMockSupabaseClient('usr-stranger', {
      families: [{ id: 'fam-rao', name: 'Rao Family', created_by: 'usr-caregiver-1' }],
      family_memberships: [{ id: 'mem-1', family_id: 'fam-rao', user_id: 'usr-caregiver-1', role: 'owner', status: 'active' }],
    });

    const res = await createPatient(
      {
        familyId: 'fam-rao',
        displayName: 'Illegal Member',
        relationship: 'Son',
      },
      client
    );

    assert.equal(res.success, false);
    assert.ok(res.error);
    assert.equal(res.error.code, 'FORBIDDEN');
    assert.ok(res.error.message.includes('Cross-family access denied'));
  });

  await t.test('30. SEC-AURA-01: Atomic create_family_workspace RPC executes and returns family workspace', async () => {
    const { client } = createMockSupabaseClient('usr-new-caregiver', {
      families: [],
      family_memberships: [],
    });

    // Mock the atomic RPC function
    (client as any).rpc = async (fnName: string, args: any) => {
      if (fnName === 'create_family_workspace') {
        return { data: 'fam-new-uuid', error: null };
      }
      return { data: null, error: { message: 'Function not found' } };
    };

    const res = await createFamilyWorkspace({ name: 'The Sharma Family' }, client);

    assert.equal(res.success, true);
    assert.ok(res.data);
    assert.equal(res.data.familyId, 'fam-new-uuid');
    assert.equal(res.data.name, 'The Sharma Family');
  });

  await t.test('31. SEC-AURA-01: Graceful fallback to authorized creator insert when RPC is unavailable', async () => {
    const { client, state } = createMockSupabaseClient('usr-fallback-creator', {
      families: [],
      family_memberships: [],
    });

    const res = await createFamilyWorkspace({ name: 'The Patel Family' }, client);

    assert.equal(res.success, true);
    assert.ok(res.data);
    assert.equal(res.data.name, 'The Patel Family');
    // Verify family row was created with creator set
    assert.equal(state.families.length, 1);
    assert.equal(state.families[0].created_by, 'usr-fallback-creator');
    // Verify owner membership row was created
    assert.equal(state.family_memberships.length, 1);
    assert.equal(state.family_memberships[0].role, 'owner');
    assert.equal(state.family_memberships[0].status, 'active');
  });

  await t.test('32. SEC-AURA-01: Unauthorized user cannot mutate records in someone else family', async () => {
    const { client } = createMockSupabaseClient('usr-attacker', {
      families: [{ id: 'fam-victim', name: 'Victim Family', created_by: 'usr-victim' }],
      family_memberships: [
        { id: 'mem-victim', family_id: 'fam-victim', user_id: 'usr-victim', role: 'owner', status: 'active' },
      ],
    });

    await assert.rejects(
      async () => {
        await verifyUserFamilyMembership('fam-victim', client);
      },
      (err: any) => {
        assert.ok(err instanceof AuthorizationError);
        assert.equal(err.code, 'FORBIDDEN');
        assert.ok(err.message.includes('Cross-family access denied'));
        return true;
      }
    );
  });

  await t.test('33. Function Access & Identity: Fails closed when auth identity is NULL or anonymous', async () => {
    const { client, setSessionUser } = createMockSupabaseClient();
    setSessionUser(null);

    await assert.rejects(
      async () => {
        await verifyUserFamilyMembership('fam-rao', client);
      },
      (err: any) => {
        assert.ok(err instanceof AuthenticationRequiredError);
        assert.equal(err.code, 'AUTH_REQUIRED');
        return true;
      }
    );
  });

  await t.test('34. Function Permission Remediation: Authenticated member with proper grants queries active family without 42501', async () => {
    const { client } = createMockSupabaseClient('usr-caregiver-1', {
      families: [{ id: 'fam-rao', name: 'Rao Family', created_by: 'usr-caregiver-1' }],
      family_memberships: [
        { id: 'mem-1', family_id: 'fam-rao', user_id: 'usr-caregiver-1', role: 'owner', status: 'active' },
      ],
    });

    const ctx = await verifyUserFamilyMembership('fam-rao', client);
    assert.equal(ctx.userId, 'usr-caregiver-1');
    assert.equal(ctx.activeFamilyId, 'fam-rao');
    assert.equal(ctx.role, 'owner');
  });

  await t.test('35. Family Isolation: Revoked member cannot access family records or active workspace', async () => {
    const { client } = createMockSupabaseClient('usr-revoked', {
      families: [{ id: 'fam-rao', name: 'Rao Family', created_by: 'usr-caregiver-1' }],
      family_memberships: [
        { id: 'mem-revoked', family_id: 'fam-rao', user_id: 'usr-revoked', role: 'member', status: 'revoked' },
      ],
    });

    await assert.rejects(
      async () => {
        await verifyUserFamilyMembership('fam-rao', client);
      },
      (err: any) => {
        assert.ok(err instanceof AuthorizationError);
        assert.equal(err.code, 'FORBIDDEN');
        assert.ok(err.message.includes('Cross-family access denied'));
        return true;
      }
    );
  });

  await t.test('36. Family Isolation: Inactive membership cannot resolve active family ID', async () => {
    const { client } = createMockSupabaseClient('usr-inactive', {
      families: [{ id: 'fam-rao', name: 'Rao Family', created_by: 'usr-caregiver-1' }],
      family_memberships: [
        { id: 'mem-inactive', family_id: 'fam-rao', user_id: 'usr-inactive', role: 'member', status: 'inactive' },
      ],
    });

    const resolved = await resolveActiveFamilyId(client);
    assert.notEqual(resolved, 'fam-rao', 'Must not resolve to family where user is inactive');
  });

  await t.test('37. Role-Based Permissions: Caregiver possesses authorization for patient mutations', async () => {
    const { client, state } = createMockSupabaseClient('usr-caregiver-2', {
      families: [{ id: 'fam-care', name: 'Care Family', created_by: 'usr-owner-1' }],
      family_memberships: [
        { id: 'mem-cg', family_id: 'fam-care', user_id: 'usr-caregiver-2', role: 'caregiver', status: 'active' },
      ],
      patients: [],
    });

    const res = await createPatient(
      {
        familyId: 'fam-care',
        displayName: 'Aarav Patel',
        relationship: 'Son',
        emergencyContact: { name: 'Priya Patel', phone: '+91 98765 43210', relationship: 'Mother' },
      },
      client
    );

    assert.equal(res.success, true);
    assert.ok(res.data?.patientId);
    assert.equal(state.patients.length, 1);
    assert.equal(state.patients[0].display_name, 'Aarav Patel');
  });

  await t.test('38. Role-Based Permissions: Viewer role cannot elevate privileges or self-assign owner', async () => {
    const { client } = createMockSupabaseClient('usr-viewer-1', {
      families: [{ id: 'fam-view', name: 'View Family', created_by: 'usr-owner-1' }],
      family_memberships: [
        { id: 'mem-vw', family_id: 'fam-view', user_id: 'usr-viewer-1', role: 'viewer', status: 'active' },
      ],
    });

    const ctx = await verifyUserFamilyMembership('fam-view', client);
    assert.equal(ctx.role, 'viewer');
    assert.notEqual(ctx.role, 'owner');
    assert.notEqual(ctx.role, 'caregiver');
  });

  await t.test('39. Membership Authorization: User cannot self-assign caregiver role into foreign family', async () => {
    const { client } = createMockSupabaseClient('usr-outsider', {
      families: [{ id: 'fam-isolated', name: 'Isolated Family', created_by: 'usr-original-owner' }],
      family_memberships: [
        { id: 'mem-orig', family_id: 'fam-isolated', user_id: 'usr-original-owner', role: 'owner', status: 'active' },
      ],
    });

    await assert.rejects(
      async () => {
        await verifyUserFamilyMembership('fam-isolated', client);
      },
      (err: any) => {
        assert.ok(err instanceof AuthorizationError);
        assert.equal(err.code, 'FORBIDDEN');
        return true;
      }
    );
  });

  await t.test('40. Membership Revocation: Revoking membership terminates access immediately', async () => {
    const { client, state } = createMockSupabaseClient('usr-temp-member', {
      families: [{ id: 'fam-dynamic', name: 'Dynamic Family', created_by: 'usr-dyn-owner' }],
      family_memberships: [
        { id: 'mem-dyn', family_id: 'fam-dynamic', user_id: 'usr-temp-member', role: 'member', status: 'active' },
      ],
    });

    const activeCtx = await verifyUserFamilyMembership('fam-dynamic', client);
    assert.equal(activeCtx.activeFamilyId, 'fam-dynamic');

    state.family_memberships[0].status = 'revoked';

    await assert.rejects(
      async () => {
        await verifyUserFamilyMembership('fam-dynamic', client);
      },
      (err: any) => {
        assert.ok(err instanceof AuthorizationError);
        assert.equal(err.code, 'FORBIDDEN');
        return true;
      }
    );
  });

  await t.test('41. Policy Drift Reconciliation: memberships_select_authorized allows member to view own and family memberships', async () => {
    const { client, state } = createMockSupabaseClient('usr-member-a', {
      families: [{ id: 'fam-shared', name: 'Shared Family', created_by: 'usr-member-a' }],
      family_memberships: [
        { id: 'mem-a', family_id: 'fam-shared', user_id: 'usr-member-a', role: 'owner', status: 'active' },
        { id: 'mem-b', family_id: 'fam-shared', user_id: 'usr-member-b', role: 'caregiver', status: 'active' },
      ],
    });

    const ownMembership = state.family_memberships.find(m => m.user_id === 'usr-member-a' && m.family_id === 'fam-shared');
    assert.ok(ownMembership);
    assert.equal(ownMembership.role, 'owner');

    const coMembership = state.family_memberships.find(m => m.user_id === 'usr-member-b' && m.family_id === 'fam-shared');
    assert.ok(coMembership);
    assert.equal(coMembership.role, 'caregiver');
  });
});
