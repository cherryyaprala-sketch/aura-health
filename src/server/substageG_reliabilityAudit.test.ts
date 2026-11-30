import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  createPresignedUploadTicket,
  validateFileMagicBytes,
  validateStorageKey,
  generateAuthorizedDownloadUrl,
  StorageValidationError,
  SIGNED_URL_EXPIRY_SECONDS,
} from './storageTicketService.ts';
import {
  createDocumentRecord,
  saveExtractionDraft,
  confirmAndPromoteExtractionDraft,
  rejectExtractionCandidate,
} from '../lib/supabaseDataService.ts';
import { createMockSupabaseClient } from '../lib/supabaseDataService.test.ts';
import type { SessionUser } from './auth.ts';
import type { ExtractedField } from '../types/aura.ts';

describe('Sub-Stage G: Live Reliability, Idempotency & Failure Audit Suite', () => {
  const caregiverSharma: SessionUser = {
    id: 'usr-caregiver-sharma',
    email: 'priya@sharma.family',
    familyMemberships: [
      {
        familyId: 'fam-sharma',
        role: 'caregiver',
        status: 'active',
      },
    ],
  };

  const caregiverVerma: SessionUser = {
    id: 'usr-caregiver-verma',
    email: 'anil@verma.family',
    familyMemberships: [
      {
        familyId: 'fam-verma',
        role: 'caregiver',
        status: 'active',
      },
    ],
  };

  test('1. Idempotency: Double-click confirmation does NOT duplicate canonical records', async () => {
    const { client, state } = createMockSupabaseClient('usr-caregiver-sharma', {
      families: [{ id: 'fam-sharma', name: 'Sharma Family' }],
      family_memberships: [
        { id: 'mem-s1', family_id: 'fam-sharma', user_id: 'usr-caregiver-sharma', role: 'caregiver', status: 'active' },
      ],
      patients: [{ id: 'pat-ramesh', family_id: 'fam-sharma', display_name: 'Ramesh Sharma' }],
      documents: [{ id: 'doc-cardio-99', family_id: 'fam-sharma', processing_status: 'needs_review' }],
      document_extractions: [
        {
          id: 'draft-cardio-99',
          document_id: 'doc-cardio-99',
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
        id: 'f-1',
        category: 'medication',
        label: 'Amlodipine 5mg',
        value: 'Amlodipine 5mg',
        brandName: 'Amlopres 5',
        activeIngredient: 'Amlodipine',
        secondaryValue: '5mg once daily',
        state: 'confirmed',
      },
    ];

    // First Click: Caregiver confirms and promotes
    const firstRes = await confirmAndPromoteExtractionDraft(
      {
        draftId: 'draft-cardio-99',
        familyId: 'fam-sharma',
        patientId: 'pat-ramesh',
        documentId: 'doc-cardio-99',
        confirmedFields,
      },
      client
    );

    assert.ok(firstRes.success);
    assert.equal(state.medication_entities.length, 1, 'First confirmation must insert exactly 1 medication');
    assert.equal(state.document_extractions[0].status, 'completed');
    assert.equal(state.document_extractions[0].review_status, 'approved');

    // Second Click (Simulated rapid double-click or network retry):
    const secondRes = await confirmAndPromoteExtractionDraft(
      {
        draftId: 'draft-cardio-99',
        familyId: 'fam-sharma',
        patientId: 'pat-ramesh',
        documentId: 'doc-cardio-99',
        confirmedFields,
      },
      client
    );

    assert.ok(secondRes.success, 'Second call must succeed idempotently');
    assert.equal(
      state.medication_entities.length,
      1,
      'CRITICAL IDEMPOTENCY INVARIANT: Second call must NOT insert duplicate medication records'
    );
  });

  test('2. Browser Refresh Simulation: Staged extractions survive across sessions', async () => {
    const { client, state } = createMockSupabaseClient('usr-caregiver-sharma', {
      families: [{ id: 'fam-sharma', name: 'Sharma Family' }],
      family_memberships: [
        { id: 'mem-s1', family_id: 'fam-sharma', user_id: 'usr-caregiver-sharma', role: 'caregiver', status: 'active' },
      ],
      patients: [{ id: 'pat-ramesh', family_id: 'fam-sharma', display_name: 'Ramesh Sharma' }],
      documents: [{ id: 'doc-refresh-test', family_id: 'fam-sharma', processing_status: 'needs_review' }],
      document_extractions: [],
    });

    const stagedFields: ExtractedField[] = [
      {
        id: 'f-staged-1',
        category: 'medication',
        label: 'Metformin 500mg',
        value: 'Metformin 500mg',
        state: 'needs_review',
      },
    ];

    // 1. Stage draft
    const saveRes = await saveExtractionDraft(
      {
        id: 'draft-refresh-test',
        documentId: 'doc-refresh-test',
        familyId: 'fam-sharma',
        rawText: 'Metformin 500mg daily with evening meal',
        extractedFields: stagedFields,
        status: 'needs_review',
      },
      client
    );
    assert.ok(saveRes.success);

    // 2. Simulate browser reload / reconnection by querying pending extractions
    const { data: pendingDrafts, error } = await client
      .from('document_extractions')
      .select('*')
      .eq('family_id', 'fam-sharma')
      .eq('status', 'needs_review');

    assert.equal(error, null);
    assert.equal(pendingDrafts?.length, 1);
    assert.equal(pendingDrafts[0].id, 'draft-refresh-test');
    assert.equal(pendingDrafts[0].status, 'needs_review');
    assert.equal(pendingDrafts[0].extracted_fields.length, 1);
    assert.equal(pendingDrafts[0].extracted_fields[0].value, 'Metformin 500mg');
  });

  test('3. Rejection Workflow: Quarantines draft and preserves source evidence without deletion', async () => {
    const { client, state } = createMockSupabaseClient('usr-caregiver-sharma', {
      families: [{ id: 'fam-sharma', name: 'Sharma Family' }],
      family_memberships: [
        { id: 'mem-s1', family_id: 'fam-sharma', user_id: 'usr-caregiver-sharma', role: 'caregiver', status: 'active' },
      ],
      patients: [{ id: 'pat-ramesh', family_id: 'fam-sharma', display_name: 'Ramesh Sharma' }],
      documents: [{ id: 'doc-rejected-rx', family_id: 'fam-sharma', processing_status: 'needs_review' }],
      document_extractions: [
        {
          id: 'draft-rejected-rx',
          document_id: 'doc-rejected-rx',
          family_id: 'fam-sharma',
          status: 'needs_review',
          review_status: 'pending',
          extracted_fields: [
            {
              id: 'f-bad-1',
              category: 'medication',
              label: 'Unclear Drug',
              value: 'Unreadable 100mg',
              state: 'needs_review',
            },
          ],
        },
      ],
      medication_entities: [],
    });

    const rejectRes = await rejectExtractionCandidate(
      {
        draftId: 'draft-rejected-rx',
        familyId: 'fam-sharma',
        reason: 'Handwriting unreadable / corrupted scan',
      },
      client
    );

    assert.ok(rejectRes.success);
    assert.equal(state.document_extractions[0].status, 'rejected');
    assert.equal(state.document_extractions[0].review_status, 'rejected');

    // Clinical Safety Invariant: Nothing added to clinical tables
    assert.equal(state.medication_entities.length, 0);

    // Audit Trail Invariant: Source document in documents table is preserved
    assert.equal(state.documents.length, 1);
    assert.equal(state.documents[0].id, 'doc-rejected-rx');
  });

  test('4. Tenant Isolation (IDOR Defense): Denies cross-family access to documents and signed URLs', async () => {
    const { client } = createMockSupabaseClient('usr-caregiver-sharma', {
      families: [
        { id: 'fam-sharma', name: 'Sharma Family' },
        { id: 'fam-verma', name: 'Verma Family' },
      ],
      family_memberships: [
        { id: 'mem-s1', family_id: 'fam-sharma', user_id: 'usr-caregiver-sharma', role: 'caregiver', status: 'active' },
        { id: 'mem-v1', family_id: 'fam-verma', user_id: 'usr-caregiver-verma', role: 'caregiver', status: 'active' },
      ],
      documents: [
        {
          id: 'doc-sharma-confidential',
          family_id: 'fam-sharma',
          patient_id: 'pat-ramesh',
          storage_key: 'fam-sharma/pat-ramesh/doc-uuid_confidential.pdf',
        },
      ],
    });

    // Caregiver Verma attempts to generate download URL for Sharma confidential file
    await assert.rejects(
      () =>
        generateAuthorizedDownloadUrl({
          user: caregiverVerma,
          documentId: 'doc-sharma-confidential',
          storageKey: 'fam-sharma/pat-ramesh/doc-uuid_confidential.pdf',
          client,
        }),
      /Forbidden|Unauthorized|Access Denied/i
    );
  });

  test('5. Path Traversal & Storage Key Tampering Defense', () => {
    // Valid storage key
    assert.doesNotThrow(() => {
      validateStorageKey('fam-sharma/pat-ramesh/doc-uuid_prescription.pdf');
    });

    // Malicious directory traversal attempts
    assert.throws(
      () => validateStorageKey('../../../etc/passwd'),
      StorageValidationError
    );
    assert.throws(
      () => validateStorageKey('fam-sharma/..\\..\\secret.key'),
      StorageValidationError
    );
    assert.throws(
      () => validateStorageKey('fam-sharma/pat-ramesh/doc-1%2e%2e/payload.exe'),
      StorageValidationError
    );
    assert.throws(
      () => validateStorageKey('/absolute/path/doc.pdf'),
      StorageValidationError
    );
  });

  test('6. Magic Bytes & MIME-Spoofing Defense', () => {
    // Legitimate PDF (%PDF)
    const legitPdf = Buffer.from('%PDF-1.4 header contents');
    assert.equal(validateFileMagicBytes(legitPdf, 'application/pdf'), true);

    // Legitimate JPEG (0xFF 0xD8 0xFF)
    const legitJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    assert.equal(validateFileMagicBytes(legitJpeg, 'image/jpeg'), true);

    // Legitimate PNG (0x89 0x50 0x4E 0x47)
    const legitPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    assert.equal(validateFileMagicBytes(legitPng, 'image/png'), true);

    // Windows PE Executable (MZ) pretending to be a PDF
    const peBinary = Buffer.from('MZ\x90\x00\x03\x00\x00\x00');
    assert.equal(validateFileMagicBytes(peBinary, 'application/pdf'), false);

    // Linux ELF Binary (\x7fELF) pretending to be a JPEG
    const elfBinary = Buffer.from('\x7fELF\x02\x01\x01\x00');
    assert.equal(validateFileMagicBytes(elfBinary, 'image/jpeg'), false);
  });

  test('7. Finite Expiry Bounds for Signed URLs (900 seconds / 15 minutes)', async () => {
    assert.equal(SIGNED_URL_EXPIRY_SECONDS, 900);

    const { ticket } = await createPresignedUploadTicket({
      familyId: 'fam-sharma',
      patientId: 'pat-ramesh',
      uploadedBy: 'usr-caregiver-sharma',
      filename: 'Lab_Report.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 1024 * 200,
      documentType: 'lab_report',
    });

    const now = Date.now();
    const expiresAt = new Date(ticket.expiresAt).getTime();
    const diffSeconds = Math.round((expiresAt - now) / 1000);

    assert.ok(diffSeconds >= 890 && diffSeconds <= 905, 'Expiry must be bounded to 15 minutes');
  });

  test('8. Medicine Packaging Promotion Safety Invariant: Capped at needs_confirmation', async () => {
    const { client, state } = createMockSupabaseClient('usr-caregiver-sharma', {
      families: [{ id: 'fam-sharma', name: 'Sharma Family' }],
      family_memberships: [
        { id: 'mem-s1', family_id: 'fam-sharma', user_id: 'usr-caregiver-sharma', role: 'caregiver', status: 'active' },
      ],
      patients: [{ id: 'pat-ramesh', family_id: 'fam-sharma', display_name: 'Ramesh Sharma' }],
      documents: [{ id: 'doc-packaging-box', family_id: 'fam-sharma', processing_status: 'needs_review' }],
      document_extractions: [
        {
          id: 'draft-packaging-box',
          document_id: 'doc-packaging-box',
          family_id: 'fam-sharma',
          status: 'needs_review',
          review_status: 'pending',
          extracted_fields: [],
        },
      ],
      medication_entities: [],
    });

    const packagingConfirmedFields: ExtractedField[] = [
      {
        id: 'f-pkg-1',
        category: 'medication',
        label: 'Augmentin 625 Duo',
        value: 'Augmentin 625 Duo',
        brandName: 'Augmentin',
        activeIngredient: 'Amoxicillin + Clavulanic Acid',
        state: 'confirmed',
      },
    ];

    const promoteRes = await confirmAndPromoteExtractionDraft(
      {
        draftId: 'draft-packaging-box',
        familyId: 'fam-sharma',
        patientId: 'pat-ramesh',
        documentId: 'doc-packaging-box',
        documentType: 'medicine_packaging',
        confirmedFields: packagingConfirmedFields,
      },
      client
    );

    assert.ok(promoteRes.success);
    assert.equal(state.medication_entities.length, 1);

    const promotedMed = state.medication_entities[0];
    assert.equal(
      promotedMed.medication_status,
      'needs_confirmation',
      'Packaging extractions must NEVER receive active status'
    );
    assert.equal(
      promotedMed.verification_state,
      'from_record',
      'Packaging extractions must NEVER receive verified status without doctor prescription'
    );
    assert.equal(promotedMed.metadata?.packagingExtracted, true);
    assert.equal(promotedMed.metadata?.requiresPrescriptionConfirmation, true);
  });
});
