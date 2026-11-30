import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import { extractDocumentStaging } from './aiGateway.ts';
import {
  validateFileMagicBytes,
  MAX_DOCUMENT_SIZE_BYTES,
  STORAGE_BUCKET,
  SIGNED_URL_EXPIRY_SECONDS,
} from './storageTicketService.ts';
import {
  confirmAndPromoteExtractionDraft,
  rejectExtractionCandidate,
} from '../lib/supabaseDataService.ts';
import { createMockSupabaseClient } from '../lib/supabaseDataService.test.ts';
import type { ExtractedField } from '../types/aura.ts';

describe('Medicine Packaging Intake & Clinical Safety Gate Suite (Sub-Stage E)', () => {
  test('1. Tablet Strip / Blister Pack: extracts brand, molecule, strength, batch, expiry and packaging form', async () => {
    const rawPackagingText =
      'Medicine Packaging: Glycomet 500 SR (Metformin Hydrochloride Prolonged-Release Tablets IP 500mg) | Strip of 10 Tablets | Mfr: USV Private Limited | B.No. G24190 | MFD. 09/2026 | EXP. 08/2029 | Store below 25°C.';

    const result = await extractDocumentStaging(rawPackagingText, 'Ramesh Sharma', 'medicine_packaging');

    assert.ok(result.fields.length >= 4, 'Expected multiple extracted candidate fields');

    // 1. Check medication field
    const medField = result.fields.find((f) => f.category === 'medication');
    assert.ok(medField, 'Expected medication field');
    assert.match(medField.brandName || '', /Glycomet/i, 'Expected brand Glycomet');
    assert.match(medField.activeIngredient || '', /Metformin/i, 'Expected generic Metformin');
    assert.match(medField.value, /500/i, 'Expected strength 500mg');
    assert.match(
      medField.notes || '',
      /Dosage frequency is NOT indicated on packaging/i,
      'Safety note must warn that dosage frequency requires prescription confirmation'
    );

    // 2. Check packaging details: Batch, Expiry, Manufacturer, Form
    const batchField = result.fields.find((f) => f.category === 'packaging_detail' && f.label === 'Batch Number');
    assert.ok(batchField, 'Expected batch number field');
    assert.equal(batchField.value, 'G24190');

    const expField = result.fields.find((f) => f.category === 'packaging_detail' && f.label === 'Expiry Date');
    assert.ok(expField, 'Expected expiry date field');
    assert.equal(expField.value, '08/2029');

    const mfrField = result.fields.find((f) => f.category === 'packaging_detail' && f.label === 'Manufacturer');
    assert.ok(mfrField, 'Expected manufacturer field');
    assert.match(mfrField.value, /USV Private Limited/i);

    const formField = result.fields.find((f) => f.category === 'packaging_detail' && f.label === 'Packaging Form');
    assert.ok(formField, 'Expected packaging form field');
    assert.match(formField.value, /Strip of 10 Tablets/i);
  });

  test('2. Medicine Box / Carton: extracts product details and packaging form', async () => {
    const rawBoxText =
      'Augmentin 625 Duo (Amoxicillin and Potassium Clavulanate Tablets IP 625mg) | Box of 10 Tablets | Mfr: GlaxoSmithKline Pharmaceuticals Ltd | B.No. AG9921 | EXP. 11/2028';

    const result = await extractDocumentStaging(rawBoxText, 'Lakshmi Sharma', 'medicine_packaging');

    const medField = result.fields.find((f) => f.category === 'medication');
    assert.ok(medField, 'Expected medication field');
    assert.match(medField.brandName || '', /Augmentin/i);

    const batchField = result.fields.find((f) => f.category === 'packaging_detail' && f.label === 'Batch Number');
    assert.ok(batchField, 'Expected batch number field');
    assert.equal(batchField.value, 'AG9921');

    const formField = result.fields.find((f) => f.category === 'packaging_detail' && f.label === 'Packaging Form');
    assert.ok(formField, 'Expected box form field');
    assert.match(formField.value, /Box of 10 Tablets/i);
  });

  test('3. Syrup Bottle / Liquid: extracts bottle packaging form and volume', async () => {
    const rawBottleText =
      'Benadryl Cough Syrup (Diphenhydramine Hydrochloride 14mg/5ml) | Bottle of 100ml | Mfr: Johnson & Johnson Pvt Ltd | B.No. BN4412 | EXP. 06/2028';

    const result = await extractDocumentStaging(rawBottleText, 'Priya Sharma', 'medicine_packaging');

    const formField = result.fields.find((f) => f.category === 'packaging_detail' && f.label === 'Packaging Form');
    assert.ok(formField, 'Expected bottle form field');
    assert.match(formField.value, /Bottle of 100ml/i);

    const batchField = result.fields.find((f) => f.category === 'packaging_detail' && f.label === 'Batch Number');
    assert.ok(batchField, 'Expected batch number field');
    assert.equal(batchField.value, 'BN4412');
  });

  test('4. Zero Hallucination: missing details remain absent without fabrication', async () => {
    // Only product name and strength; no batch number or expiry provided
    const rawSparseText = 'Medicine Packaging: Paracetamol 500mg | Store in cool dry place.';

    const result = await extractDocumentStaging(rawSparseText, 'Aarav Sharma', 'medicine_packaging');

    const batchField = result.fields.find((f) => f.category === 'packaging_detail' && f.label === 'Batch Number');
    assert.equal(batchField, undefined, 'Must not invent or fabricate a batch number');

    const expField = result.fields.find((f) => f.category === 'packaging_detail' && f.label === 'Expiry Date');
    assert.equal(expField, undefined, 'Must not invent or fabricate an expiry date');
  });

  test('5. Magic Byte Validation: rejects spoofed executables or corrupted image uploads', () => {
    // Corrupted or spoofed buffer (ELF / EXE executable bytes pretending to be JPEG)
    const fakeExeBuffer = Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0x00, 0x00]);
    assert.equal(validateFileMagicBytes(fakeExeBuffer, 'image/jpeg'), false, 'Must reject ELF binary masked as JPEG');

    // Genuine JPEG SOI bytes 0xFF, 0xD8, 0xFF
    const genuineJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    assert.equal(validateFileMagicBytes(genuineJpeg, 'image/jpeg'), true, 'Must accept genuine JPEG SOI magic bytes');

    // Genuine PNG bytes 0x89, 0x50, 0x4E, 0x47
    const genuinePng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]);
    assert.equal(validateFileMagicBytes(genuinePng, 'image/png'), true, 'Must accept genuine PNG header magic bytes');

    // Genuine PDF bytes %PDF
    const genuinePdf = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31]);
    assert.equal(validateFileMagicBytes(genuinePdf, 'application/pdf'), true, 'Must accept genuine PDF %PDF magic bytes');
  });

  test('6. Storage Limits & Boundaries: enforces 10 MiB limit and 900s private signed URL expiry', () => {
    assert.equal(MAX_DOCUMENT_SIZE_BYTES, 10 * 1024 * 1024, 'Max allowed upload size must be 10 MiB');
    assert.equal(SIGNED_URL_EXPIRY_SECONDS, 900, 'Signed URL expiry must be 15 minutes (900 seconds) maximum');
    assert.equal(STORAGE_BUCKET, 'aura-health-documents', 'Storage bucket must be private aura-health-documents');
  });

  test('7. Caregiver Rejection: rejected packaging candidate fields are NEVER promoted to canonical tables', async () => {
    const { client, state } = createMockSupabaseClient('usr-caregiver-1', {
      families: [{ id: 'fam-sharma', name: 'Sharma Family' }],
      family_memberships: [{ id: 'mem-1', family_id: 'fam-sharma', user_id: 'usr-caregiver-1', role: 'owner', status: 'active' }],
      documents: [{ id: 'doc-pkg-1', family_id: 'fam-sharma', processing_status: 'needs_review' }],
      document_extractions: [{ id: 'draft-pkg-1', document_id: 'doc-pkg-1', family_id: 'fam-sharma', status: 'needs_review' }],
    });

    // 2 candidate fields: one accepted, one rejected
    const fields: ExtractedField[] = [
      {
        id: 'f-med-accepted',
        category: 'medication',
        label: 'Accepted Molecule',
        value: 'Glycomet 500mg',
        activeIngredient: 'Metformin Hydrochloride',
        brandName: 'Glycomet',
        state: 'confirmed',
      },
      {
        id: 'f-med-rejected',
        category: 'medication',
        label: 'Spurious Extraction',
        value: 'Random Antibiotic 250mg',
        state: 'needs_review', // Not confirmed by caregiver
      },
    ];

    const promoteRes = await confirmAndPromoteExtractionDraft(
      {
        draftId: 'draft-pkg-1',
        familyId: 'fam-sharma',
        patientId: 'pat-ramesh',
        documentId: 'doc-pkg-1',
        documentType: 'medicine_packaging',
        confirmedFields: fields,
      },
      client
    );

    assert.ok(promoteRes.success, 'Promotion should succeed for confirmed fields');
    assert.equal(promoteRes.data?.promotedMedicationIds.length, 1, 'Only 1 medication should be promoted');

    assert.equal(state.medication_entities.length, 1);
    assert.equal(state.medication_entities[0].recorded_name, 'Glycomet 500mg');
    assert.ok(
      !state.medication_entities.some((m: any) => m.recorded_name.includes('Random Antibiotic')),
      'Rejected or unconfirmed field must NEVER be inserted into canonical medication table'
    );
  });

  test('8. Clinical Safety Invariant: packaging medications are promoted to needs_confirmation, NEVER active verified', async () => {
    const { client, state } = createMockSupabaseClient('usr-caregiver-1', {
      families: [{ id: 'fam-sharma', name: 'Sharma Family' }],
      family_memberships: [{ id: 'mem-1', family_id: 'fam-sharma', user_id: 'usr-caregiver-1', role: 'owner', status: 'active' }],
      documents: [{ id: 'doc-pkg-2', family_id: 'fam-sharma', processing_status: 'needs_review' }],
      document_extractions: [{ id: 'draft-pkg-2', document_id: 'doc-pkg-2', family_id: 'fam-sharma', status: 'needs_review' }],
    });

    const fields: ExtractedField[] = [
      {
        id: 'f-pkg-med',
        category: 'medication',
        label: 'Photographed Drug',
        value: 'Glycomet 500 SR',
        activeIngredient: 'Metformin Hydrochloride',
        brandName: 'Glycomet 500 SR',
        state: 'confirmed',
      },
    ];

    const promoteRes = await confirmAndPromoteExtractionDraft(
      {
        draftId: 'draft-pkg-2',
        familyId: 'fam-sharma',
        patientId: 'pat-ramesh',
        documentId: 'doc-pkg-2',
        documentType: 'medicine_packaging',
        confirmedFields: fields,
      },
      client
    );

    assert.ok(promoteRes.success);
    assert.equal(state.medication_entities.length, 1);

    // CRITICAL CLINICAL SAFETY VERIFICATION:
    // Packaging proves product identity, NOT active doctor prescription.
    // Therefore medication_status must be 'needs_confirmation' and verification_state must be 'from_record'.
    assert.equal(
      state.medication_entities[0].medication_status,
      'needs_confirmation',
      'Packaging medication must be staged into needs_confirmation status'
    );
    assert.equal(
      state.medication_entities[0].verification_state,
      'from_record',
      'Packaging medication must have from_record verification state, NOT verified'
    );
    assert.equal(
      state.medication_entities[0].metadata?.requiresPrescriptionConfirmation,
      true,
      'Medication metadata must flag that doctor prescription confirmation is required'
    );
  });

  test('9. Explicit Draft Rejection: rejectExtractionCandidate marks draft as rejected and quarantines it', async () => {
    const { client, state } = createMockSupabaseClient('usr-caregiver-1', {
      families: [{ id: 'fam-sharma', name: 'Sharma Family' }],
      family_memberships: [{ id: 'mem-1', family_id: 'fam-sharma', user_id: 'usr-caregiver-1', role: 'owner', status: 'active' }],
      document_extractions: [{ id: 'draft-pkg-bad', family_id: 'fam-sharma', status: 'needs_review' }],
    });

    const rejectRes = await rejectExtractionCandidate(
      {
        draftId: 'draft-pkg-bad',
        familyId: 'fam-sharma',
        reason: 'Caregiver flagged blurred or unreadable medicine photo',
      },
      client
    );

    assert.ok(rejectRes.success, 'Rejection should succeed');
    const updatedDraft = state.document_extractions.find((d: any) => d.id === 'draft-pkg-bad');
    assert.ok(updatedDraft);
    assert.equal(updatedDraft.status, 'rejected');
  });
});
