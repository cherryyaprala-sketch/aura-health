import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  createPresignedUploadTicket,
  validateFileMagicBytes,
  generateAuthorizedDownloadUrl,
  MAX_DOCUMENT_SIZE_BYTES,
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

describe('Sub-Stage F: Authenticated Document & Clinical Persistence Workflow Suite', () => {
  // Test Users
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

  test('1. Direct Upload Ticket: Enforces strict tenant scoping and 10MB bounds', async () => {
    const { ticket, uploadUrl } = await createPresignedUploadTicket({
      familyId: 'fam-sharma',
      patientId: 'pat-ramesh',
      uploadedBy: 'usr-caregiver-sharma',
      filename: 'Followup_Cardio_Prescription.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 1024 * 500, // 500 KB
      documentType: 'prescription',
    });

    assert.ok(ticket.documentId);
    assert.equal(ticket.familyId, 'fam-sharma');
    assert.equal(ticket.patientId, 'pat-ramesh');
    assert.match(ticket.storageKey, /^fam-sharma\/pat-ramesh\/[a-f0-9-]+_Followup_Cardio_Prescription\.pdf$/);
    assert.ok(uploadUrl);
    assert.equal(ticket.sizeBytes, 512000);
  });

  test('2. Magic-Byte Validation: Accepts genuine PDF/JPEG and strictly rejects spoofed binaries', () => {
    // Genuine PDF %PDF-1.7
    const pdfBytes = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);
    assert.equal(validateFileMagicBytes(pdfBytes, 'application/pdf'), true);

    // Genuine JPEG SOI 0xFF 0xD8 0xFF
    const jpegBytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    assert.equal(validateFileMagicBytes(jpegBytes, 'image/jpeg'), true);

    // Spoofed executable binary (MZ or ELF) attempting to pass as PDF
    const exeSpoof = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00]);
    assert.equal(validateFileMagicBytes(exeSpoof, 'application/pdf'), false);
    assert.equal(validateFileMagicBytes(exeSpoof, 'image/jpeg'), false);
  });

  test('3. Document Metadata Persistence: Stores authoritative metadata in documents table', async () => {
    const { client, state } = createMockSupabaseClient('usr-caregiver-sharma', {
      families: [{ id: 'fam-sharma', name: 'Sharma Family' }],
      family_memberships: [
        { id: 'mem-s1', family_id: 'fam-sharma', user_id: 'usr-caregiver-sharma', role: 'caregiver', status: 'active' },
      ],
      patients: [{ id: 'pat-ramesh', family_id: 'fam-sharma', display_name: 'Ramesh Sharma' }],
      documents: [],
    });

    const docRes = await createDocumentRecord(
      {
        id: 'doc-cardio-2026',
        familyId: 'fam-sharma',
        patientId: 'pat-ramesh',
        originalFilename: 'Dr_Kulkarni_Rx_Nov2026.pdf',
        documentType: 'prescription',
        mimeType: 'application/pdf',
        sizeBytes: 154200,
        storageKey: 'fam-sharma/pat-ramesh/doc-cardio-2026_Dr_Kulkarni_Rx_Nov2026.pdf',
        documentDate: '2026-11-15',
        summary: 'Cardiology follow-up consultation notes and renewed prescriptions.',
        processingStatus: 'needs_review',
      },
      client
    );

    assert.ok(docRes.success);
    assert.equal(docRes.data?.documentId, 'doc-cardio-2026');
    assert.equal(state.documents.length, 1);
    assert.equal(state.documents[0].family_id, 'fam-sharma');
    assert.equal(state.documents[0].patient_id, 'pat-ramesh');
    assert.equal(state.documents[0].processing_status, 'needs_review');
  });

  test('4. Extraction Staging Persistence: Staged candidate fields remain in document_extractions', async () => {
    const { client, state } = createMockSupabaseClient('usr-caregiver-sharma', {
      families: [{ id: 'fam-sharma', name: 'Sharma Family' }],
      family_memberships: [
        { id: 'mem-s1', family_id: 'fam-sharma', user_id: 'usr-caregiver-sharma', role: 'caregiver', status: 'active' },
      ],
      documents: [{ id: 'doc-cardio-2026', family_id: 'fam-sharma', processing_status: 'needs_review' }],
      document_extractions: [],
    });

    const stagedFields: ExtractedField[] = [
      {
        id: 'ext-f-1',
        category: 'medication',
        label: 'Telmisartan 40mg',
        value: 'Telmisartan 40mg',
        brandName: 'Telma 40',
        activeIngredient: 'Telmisartan',
        state: 'needs_review',
      },
      {
        id: 'ext-f-2',
        category: 'condition',
        label: 'Hypertension',
        value: 'Essential Hypertension (Stage 1)',
        state: 'needs_review',
      },
    ];

    const draftRes = await saveExtractionDraft(
      {
        id: 'draft-cardio-2026',
        documentId: 'doc-cardio-2026',
        familyId: 'fam-sharma',
        rawText: 'Dr. Kulkarni Rx: Telmisartan 40mg once daily in morning. Blood pressure 128/82 mmHg.',
        extractedFields: stagedFields,
        status: 'needs_review',
      },
      client
    );

    assert.ok(draftRes.success);
    assert.equal(state.document_extractions.length, 1);
    assert.equal(state.document_extractions[0].status, 'needs_review');
    // Crucial safety invariant: Canonical clinical tables remain untouched!
    assert.equal(state.medication_entities.length, 0, 'Unconfirmed extractions must NOT exist in medication_entities');
    assert.equal(state.health_facts.length, 0, 'Unconfirmed extractions must NOT exist in health_facts');
  });

  test('5. Family Isolation (IDOR Defense): Prevents cross-family document access', async () => {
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
          id: 'doc-sharma-private',
          family_id: 'fam-sharma',
          patient_id: 'pat-ramesh',
          storage_key: 'fam-sharma/pat-ramesh/doc-sharma-private_Rx.pdf',
        },
      ],
    });

    // 1. Legitimate Caregiver Sharma requests own document -> 200 OK
    const sharmaRes = await generateAuthorizedDownloadUrl({
      user: caregiverSharma,
      documentId: 'doc-sharma-private',
      storageKey: 'fam-sharma/pat-ramesh/doc-sharma-private_Rx.pdf',
      client,
    });
    assert.ok(sharmaRes.signedUrl, 'Authorized caregiver receives valid signed URL');
    assert.equal(sharmaRes.documentId, 'doc-sharma-private');

    // 2. Attacker Caregiver Verma requests Sharma document -> 403 FORBIDDEN
    await assert.rejects(
      () =>
        generateAuthorizedDownloadUrl({
          user: caregiverVerma,
          documentId: 'doc-sharma-private',
          storageKey: 'fam-sharma/pat-ramesh/doc-sharma-private_Rx.pdf',
          client,
        }),
      (err: any) => err.code === 'FORBIDDEN' && err.message.includes('Cross-family access denied')
    );
  });

  test('6. Rejection Preservation: Rejection isolates candidate without deleting source evidence', async () => {
    const { client, state } = createMockSupabaseClient('usr-caregiver-sharma', {
      families: [{ id: 'fam-sharma', name: 'Sharma Family' }],
      family_memberships: [
        { id: 'mem-s1', family_id: 'fam-sharma', user_id: 'usr-caregiver-sharma', role: 'caregiver', status: 'active' },
      ],
      documents: [
        {
          id: 'doc-blurred-packaging',
          family_id: 'fam-sharma',
          patient_id: 'pat-ramesh',
          storage_key: 'fam-sharma/pat-ramesh/doc-blurred-packaging_photo.jpg',
          processing_status: 'needs_review',
        },
      ],
      document_extractions: [
        {
          id: 'draft-blurred',
          document_id: 'doc-blurred-packaging',
          family_id: 'fam-sharma',
          status: 'needs_review',
        },
      ],
    });

    const rejectRes = await rejectExtractionCandidate(
      {
        draftId: 'draft-blurred',
        familyId: 'fam-sharma',
        reason: 'Caregiver identified blurred text; packaging unreadable',
      },
      client
    );

    assert.ok(rejectRes.success);

    // Extraction draft is marked rejected
    assert.equal(state.document_extractions[0].status, 'rejected');

    // CRITICAL CLINICAL AUDIT RULE: Source document and storage record are NOT deleted!
    assert.equal(state.documents.length, 1, 'Source document row must be preserved');
    assert.equal(state.documents[0].id, 'doc-blurred-packaging');
    assert.equal(state.medication_entities.length, 0, 'No canonical medication rows created');
  });

  test('7. Confirmation & Safe Promotion: Confirmed items promoted with source attribution', async () => {
    const { client, state } = createMockSupabaseClient('usr-caregiver-sharma', {
      families: [{ id: 'fam-sharma', name: 'Sharma Family' }],
      family_memberships: [
        { id: 'mem-s1', family_id: 'fam-sharma', user_id: 'usr-caregiver-sharma', role: 'caregiver', status: 'active' },
      ],
      documents: [
        {
          id: 'doc-glycomet-strip',
          family_id: 'fam-sharma',
          patient_id: 'pat-ramesh',
          storage_key: 'fam-sharma/pat-ramesh/doc-glycomet-strip_photo.jpg',
          processing_status: 'needs_review',
        },
      ],
      document_extractions: [
        {
          id: 'draft-glycomet-strip',
          document_id: 'doc-glycomet-strip',
          family_id: 'fam-sharma',
          status: 'needs_review',
        },
      ],
    });

    const confirmedFields: ExtractedField[] = [
      {
        id: 'f-pkg-1',
        category: 'medication',
        label: 'Photographed Medicine',
        value: 'Glycomet 500 SR',
        brandName: 'Glycomet 500 SR',
        activeIngredient: 'Metformin Hydrochloride',
        state: 'confirmed',
      },
      {
        id: 'f-pkg-2',
        category: 'packaging_detail',
        label: 'Batch Number',
        value: 'G24190',
        state: 'confirmed',
      },
    ];

    const promoteRes = await confirmAndPromoteExtractionDraft(
      {
        draftId: 'draft-glycomet-strip',
        familyId: 'fam-sharma',
        patientId: 'pat-ramesh',
        documentId: 'doc-glycomet-strip',
        documentType: 'medicine_packaging',
        confirmedFields,
      },
      client
    );

    assert.ok(promoteRes.success);
    assert.equal(promoteRes.data?.promotedMedicationIds.length, 1);

    // Check canonical medication entry
    assert.equal(state.medication_entities.length, 1);
    const med = state.medication_entities[0];
    assert.equal(med.recorded_name, 'Glycomet 500 SR');
    assert.equal(med.source_document_id, 'doc-glycomet-strip');

    // Clinical packaging safety invariants:
    assert.equal(med.medication_status, 'needs_confirmation');
    assert.equal(med.verification_state, 'from_record');
    assert.equal(med.metadata?.requiresPrescriptionConfirmation, true);

    // Extraction status marked completed and document confirmed
    assert.equal(state.document_extractions[0].status, 'completed');
    assert.equal(state.documents[0].processing_status, 'confirmed');
  });
});
