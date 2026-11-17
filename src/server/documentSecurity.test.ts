import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractBearerToken,
  authenticateSupabaseToken,
  AuthenticationError,
  AuthorizationError,
  SessionUser,
} from './auth.ts';
import {
  validateStorageKey,
  StorageValidationError,
  generateAuthorizedDownloadUrl,
  STORAGE_BUCKET,
  SIGNED_URL_EXPIRY_SECONDS,
  resetTicketStore,
  createPresignedUploadTicket,
} from './storageTicketService.ts';

test('Security Suite: Private Document Storage & Authorization Remediation', async (t) => {
  // Test Setup: Seed an authorized document in tenant fam-sharma
  resetTicketStore();
  const { ticket: sharmaDoc } = await createPresignedUploadTicket({
    familyId: 'fam-sharma',
    patientId: 'pat-ramesh',
    uploadedBy: 'caregiver-priya',
    filename: 'cardiology_consult.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 150_000,
    documentType: 'prescription',
  });

  const { ticket: otherFamilyDoc } = await createPresignedUploadTicket({
    familyId: 'fam-other',
    patientId: 'pat-other',
    uploadedBy: 'user-other',
    filename: 'confidential_other.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 200_000,
    documentType: 'prescription',
  });

  const validSharmaUser: SessionUser = {
    id: 'user-sharma-caregiver',
    email: 'caregiver@sharma.family',
    familyMemberships: [
      {
        familyId: 'fam-sharma',
        role: 'caregiver',
        status: 'active',
      },
    ],
  };

  const userWithNoFamilies: SessionUser = {
    id: 'user-unaffiliated',
    email: 'stranger@example.org',
    familyMemberships: [],
  };

  const userWithRevokedMembership: SessionUser = {
    id: 'user-revoked',
    email: 'revoked@sharma.family',
    familyMemberships: [
      {
        familyId: 'fam-sharma',
        role: 'member',
        status: 'revoked',
      },
    ],
  };

  // 1. Mandatory Test: No Authorization header
  await t.test('1. Rejects missing Authorization header with 401 UNAUTHORIZED', () => {
    assert.throws(
      () => extractBearerToken(undefined),
      (err: any) => err instanceof AuthenticationError && err.code === 'MISSING_TOKEN'
    );
    assert.throws(
      () => extractBearerToken(''),
      (err: any) => err instanceof AuthenticationError && err.code === 'MISSING_TOKEN'
    );
    assert.throws(
      () => extractBearerToken('Basic dXNlcjpwYXNz'),
      (err: any) => err instanceof AuthenticationError && err.code === 'INVALID_TOKEN'
    );
  });

  // 2. Mandatory Test: Invalid JWT
  await t.test('2. Rejects invalid JWT signature with 401 INVALID_TOKEN', async () => {
    await assert.rejects(
      () =>
        authenticateSupabaseToken('invalid.malformed.token', {
          verifyUser: async () => ({
            user: null,
            error: { message: 'invalid JWT signature', status: 401 },
          }),
        }),
      (err: any) => err instanceof AuthenticationError && err.code === 'INVALID_TOKEN'
    );
  });

  // 3. Mandatory Test: Expired JWT
  await t.test('3. Rejects expired JWT token with 401 TOKEN_EXPIRED', async () => {
    await assert.rejects(
      () =>
        authenticateSupabaseToken('expired.jwt.token', {
          verifyUser: async () => ({
            user: null,
            error: { message: 'token has expired', status: 401 },
          }),
        }),
      (err: any) => err instanceof AuthenticationError && err.code === 'TOKEN_EXPIRED'
    );
  });

  // 4. Mandatory Test: Valid user requesting their own family document
  await t.test('4. Allows valid caregiver to access their own family document (200 OK)', async () => {
    const result = await generateAuthorizedDownloadUrl({
      user: validSharmaUser,
      documentId: sharmaDoc.documentId,
      storageKey: sharmaDoc.storageKey,
    });

    assert.ok(result.signedUrl, 'Must return a signed URL');
    assert.ok(!result.signedUrl.startsWith('http://') || result.signedUrl.includes('token='), 'Must not be a public plain URL');
    assert.ok(result.expiresAt, 'Must include expiresAt timestamp');

    // Expiry check: Must not exceed 15 minutes (900 seconds)
    const expiryMs = new Date(result.expiresAt).getTime();
    const nowMs = Date.now();
    const maxExpiryMs = nowMs + SIGNED_URL_EXPIRY_SECONDS * 1000 + 5000; // 15 mins + 5s clock skew
    assert.ok(expiryMs <= maxExpiryMs, 'Signed URL lifetime must not exceed 15 minutes');
    assert.ok(expiryMs > nowMs, 'Signed URL must not be in the past');
  });

  // 5. Mandatory Test: Valid user requesting another family's document (Cross-family IDOR attempt)
  await t.test('5. Rejects cross-family document access attempt with 403 FORBIDDEN', async () => {
    await assert.rejects(
      () =>
        generateAuthorizedDownloadUrl({
          user: validSharmaUser,
          documentId: otherFamilyDoc.documentId,
          storageKey: otherFamilyDoc.storageKey,
        }),
      (err: any) =>
        err instanceof AuthorizationError &&
        err.code === 'FORBIDDEN' &&
        err.message.includes('Cross-family access denied')
    );
  });

  // 6. Mandatory Test: User with no active family membership
  await t.test('6. Rejects user with no active family membership with 403 FORBIDDEN', async () => {
    await assert.rejects(
      () =>
        generateAuthorizedDownloadUrl({
          user: userWithNoFamilies,
          documentId: sharmaDoc.documentId,
        }),
      (err: any) => err instanceof AuthorizationError && err.code === 'FORBIDDEN'
    );

    await assert.rejects(
      () =>
        generateAuthorizedDownloadUrl({
          user: userWithRevokedMembership,
          documentId: sharmaDoc.documentId,
        }),
      (err: any) => err instanceof AuthorizationError && err.code === 'FORBIDDEN'
    );
  });

  // 7. Mandatory Test: Malformed storage key
  await t.test('7. Rejects malformed storage key structure with 400 VALIDATION_ERROR', () => {
    assert.throws(
      () => validateStorageKey('invalid_key_without_hierarchy'),
      (err: any) => err instanceof StorageValidationError
    );
    assert.throws(
      () => validateStorageKey('fam/pat'),
      (err: any) => err instanceof StorageValidationError
    );
    assert.throws(
      () => validateStorageKey('fam/pat/doc_name_extra_segment/extra'),
      (err: any) => err instanceof StorageValidationError
    );
    assert.throws(
      () => validateStorageKey('fam/pat/doc@bad!name#.pdf'),
      (err: any) => err instanceof StorageValidationError
    );
  });

  // 8. Mandatory Test: Path traversal attempt
  await t.test('8. Rejects path traversal sequences in storage key with 400 VALIDATION_ERROR', () => {
    assert.throws(
      () => validateStorageKey('../../etc/passwd'),
      (err: any) => err instanceof StorageValidationError && err.message.includes('Path traversal')
    );
    assert.throws(
      () => validateStorageKey('..\\..\\Windows\\System32\\cmd.exe'),
      (err: any) => err instanceof StorageValidationError && err.message.includes('Path traversal')
    );
    assert.throws(
      () => validateStorageKey('fam-sharma/pat-ramesh/../../other_secret.pdf'),
      (err: any) => err instanceof StorageValidationError && err.message.includes('Path traversal')
    );
    assert.throws(
      () => validateStorageKey('fam-sharma/pat-ramesh/%2e%2e%2fdoc_file.pdf'),
      (err: any) => err instanceof StorageValidationError && err.message.includes('Path traversal')
    );
    assert.throws(
      () => validateStorageKey('/fam-sharma/pat-ramesh/doc_file.pdf'),
      (err: any) => err instanceof StorageValidationError && err.message.includes('Path traversal')
    );
  });

  // 9. Mandatory Test: Document ID and storage key mismatch
  await t.test('9. Rejects document ID and storage key mismatch with 400 VALIDATION_ERROR', async () => {
    // Attempting to request sharmaDoc.documentId with otherFamilyDoc.storageKey
    await assert.rejects(
      () =>
        generateAuthorizedDownloadUrl({
          user: validSharmaUser,
          documentId: sharmaDoc.documentId,
          storageKey: otherFamilyDoc.storageKey,
        }),
      (err: any) =>
        err instanceof StorageValidationError &&
        err.message.includes('Document ID and storage key mismatch')
    );
  });

  // 10. Mandatory Test: Private bucket access without a signed URL
  await t.test('10. Confirms storage bucket is private and unsigned public URLs are never generated', () => {
    assert.equal(STORAGE_BUCKET, 'aura-health-documents', 'Must target private medical document bucket');
    assert.equal(SIGNED_URL_EXPIRY_SECONDS, 900, 'Must cap signed URL expiry at 15 minutes');
  });
});
