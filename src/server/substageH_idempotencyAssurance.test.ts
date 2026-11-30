import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  confirmAndPromoteExtractionDraft,
  saveExtractionDraft,
  upsertMedicationEntity,
  upsertHealthFact,
} from '../lib/supabaseDataService.ts';
import { createMockSupabaseClient } from '../lib/supabaseDataService.test.ts';
import type { ExtractedField } from '../types/aura.ts';

describe('Sub-Stage H: Concurrency, Idempotency & Live Cloud Assurance Suite', () => {
  test('1. Concurrency: Concurrent confirmation calls do NOT create duplicate medications', async () => {
    const { client, state } = createMockSupabaseClient('usr-caregiver-sharma', {
      families: [{ id: 'fam-sharma', name: 'Sharma Family' }],
      family_memberships: [
        { id: 'mem-s1', family_id: 'fam-sharma', user_id: 'usr-caregiver-sharma', role: 'caregiver', status: 'active' },
      ],
      patients: [{ id: 'pat-ramesh', family_id: 'fam-sharma', display_name: 'Ramesh Sharma' }],
      documents: [{ id: 'doc-concurrent-rx', family_id: 'fam-sharma', processing_status: 'needs_review' }],
      document_extractions: [
        {
          id: 'draft-concurrent-rx',
          document_id: 'doc-concurrent-rx',
          family_id: 'fam-sharma',
          status: 'needs_review',
          review_status: 'pending',
          extracted_fields: [],
        },
      ],
      medication_entities: [],
    });

    const confirmedFields: ExtractedField[] = [
      {
        id: 'f-amlo',
        category: 'medication',
        label: 'Amlodipine 5mg',
        value: 'Amlodipine 5mg',
        brandName: 'Amlopres 5',
        activeIngredient: 'Amlodipine',
        secondaryValue: '5mg once daily',
        state: 'confirmed',
      },
    ];

    // Fire TWO concurrent promotion requests simultaneously (Simulating high-concurrency race condition)
    const [res1, res2] = await Promise.all([
      confirmAndPromoteExtractionDraft(
        {
          draftId: 'draft-concurrent-rx',
          familyId: 'fam-sharma',
          patientId: 'pat-ramesh',
          documentId: 'doc-concurrent-rx',
          confirmedFields,
        },
        client
      ),
      confirmAndPromoteExtractionDraft(
        {
          draftId: 'draft-concurrent-rx',
          familyId: 'fam-sharma',
          patientId: 'pat-ramesh',
          documentId: 'doc-concurrent-rx',
          confirmedFields,
        },
        client
      ),
    ]);

    assert.ok(res1.success);
    assert.ok(res2.success);

    // CRITICAL CONCURRENCY INVARIANT:
    // Natural key deduplication ensures exactly 1 medication entity exists!
    assert.equal(
      state.medication_entities.length,
      1,
      'Concurrent execution must NEVER create duplicate medication records'
    );
    assert.equal(state.medication_entities[0].recorded_name, 'Amlodipine 5mg');
  });

  test('2. Partial Promotion Recovery: Retrying a partially completed draft updates in-place', async () => {
    const { client, state } = createMockSupabaseClient('usr-caregiver-sharma', {
      families: [{ id: 'fam-sharma', name: 'Sharma Family' }],
      family_memberships: [
        { id: 'mem-s1', family_id: 'fam-sharma', user_id: 'usr-caregiver-sharma', role: 'caregiver', status: 'active' },
      ],
      patients: [{ id: 'pat-ramesh', family_id: 'fam-sharma', display_name: 'Ramesh Sharma' }],
      documents: [{ id: 'doc-partial-rx', family_id: 'fam-sharma', processing_status: 'needs_review' }],
      // Pre-existing medication entity from a partially failed promotion
      medication_entities: [
        {
          id: 'med-existing-amlo',
          family_id: 'fam-sharma',
          patient_id: 'pat-ramesh',
          source_document_id: 'doc-partial-rx',
          recorded_name: 'Amlodipine 5mg',
          medication_status: 'current_confirmed',
          verification_state: 'verified',
        },
      ],
    });

    // Caregiver retries promotion
    const retryRes = await upsertMedicationEntity(
      {
        familyId: 'fam-sharma',
        patientId: 'pat-ramesh',
        sourceDocumentId: 'doc-partial-rx',
        recordedName: 'Amlodipine 5mg',
        strength: '5mg once daily at 9am',
        status: 'active',
        verificationState: 'verified',
      },
      client
    );

    assert.ok(retryRes.success);
    assert.equal(retryRes.data?.medicationId, 'med-existing-amlo');
    // Ensure row count is still 1 (updated in place, not inserted)
    assert.equal(state.medication_entities.length, 1);
    assert.equal(state.medication_entities[0].strength, '5mg once daily at 9am');
  });

  test('3. Health Fact Natural Key Deduplication under Repeated Calls', async () => {
    const { client, state } = createMockSupabaseClient('usr-caregiver-sharma', {
      families: [{ id: 'fam-sharma', name: 'Sharma Family' }],
      family_memberships: [
        { id: 'mem-s1', family_id: 'fam-sharma', user_id: 'usr-caregiver-sharma', role: 'caregiver', status: 'active' },
      ],
      patients: [{ id: 'pat-ramesh', family_id: 'fam-sharma', display_name: 'Ramesh Sharma' }],
      health_facts: [],
    });

    // Call 1: Insert Allergy
    const fact1 = await upsertHealthFact(
      {
        familyId: 'fam-sharma',
        patientId: 'pat-ramesh',
        factType: 'allergy',
        sourceExtractionId: 'draft-allergy-101',
        value: { allergen: 'Penicillin', severity: 'Severe' },
        verificationState: 'verified',
      },
      client
    );
    assert.ok(fact1.success);
    assert.equal(state.health_facts.length, 1);

    // Call 2: Repeated Call with updated details
    const fact2 = await upsertHealthFact(
      {
        familyId: 'fam-sharma',
        patientId: 'pat-ramesh',
        factType: 'allergy',
        sourceExtractionId: 'draft-allergy-101',
        value: { allergen: 'Penicillin', severity: 'Severe - Anaphylaxis' },
        verificationState: 'verified',
      },
      client
    );
    assert.ok(fact2.success);
    assert.equal(fact2.data?.factId, fact1.data?.factId, 'Must update existing fact ID');
    assert.equal(state.health_facts.length, 1, 'Must NOT insert duplicate allergy');
    assert.equal(state.health_facts[0].value.severity, 'Severe - Anaphylaxis');
  });

  test('4. Session Expiry Boundary: Fails closed when session is invalid or revoked', async () => {
    const { client, setSessionUser } = createMockSupabaseClient('usr-caregiver-sharma', {
      families: [{ id: 'fam-sharma', name: 'Sharma Family' }],
      family_memberships: [
        { id: 'mem-s1', family_id: 'fam-sharma', user_id: 'usr-caregiver-sharma', role: 'caregiver', status: 'active' },
      ],
      patients: [{ id: 'pat-ramesh', family_id: 'fam-sharma', display_name: 'Ramesh Sharma' }],
      documents: [{ id: 'doc-expiry-test', family_id: 'fam-sharma', processing_status: 'needs_review' }],
      document_extractions: [
        {
          id: 'draft-expiry-test',
          document_id: 'doc-expiry-test',
          family_id: 'fam-sharma',
          status: 'needs_review',
          review_status: 'pending',
          extracted_fields: [],
        },
      ],
    });

    // Revoke / invalidate user session
    setSessionUser(null);

    const promoteRes = await confirmAndPromoteExtractionDraft(
      {
        draftId: 'draft-expiry-test',
        familyId: 'fam-sharma',
        patientId: 'pat-ramesh',
        documentId: 'doc-expiry-test',
        confirmedFields: [
          {
            id: 'f-1',
            category: 'medication',
            label: 'Test Med',
            value: 'Test Med 10mg',
            state: 'confirmed',
          },
        ],
      },
      client
    );

    assert.equal(promoteRes.success, false);
    assert.match(promoteRes.error?.message || '', /Unauthenticated|session/i);
  });
});
