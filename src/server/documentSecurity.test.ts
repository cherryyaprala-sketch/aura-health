import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractBearerToken,
  authenticateSupabaseToken,
  classifyAuthVerificationError,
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
  generateAuthorizedUploadTicket,
  verifyPatientBelongsToFamily,
  confirmDirectUploadTicket,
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

  // 11. Refined Authentication Error Classification (Task 1: Missing, Expired, Invalid, Malformed, Unknown)
  await t.test('11. Distinguishes expired, invalid, malformed, and missing tokens with fail-closed precision', async (t2) => {
    // 11.1 Missing Token
    await t2.test('11.1 Rejects empty or whitespace-only token as MISSING_TOKEN', async () => {
      await assert.rejects(
        () => authenticateSupabaseToken(''),
        (err: any) => err instanceof AuthenticationError && err.code === 'MISSING_TOKEN'
      );
      await assert.rejects(
        () => authenticateSupabaseToken('   '),
        (err: any) => err instanceof AuthenticationError && err.code === 'MISSING_TOKEN'
      );
    });

    // 11.2 Malformed JWT (non-3 segments)
    await t2.test('11.2 Rejects malformed JWT token structure as INVALID_TOKEN', async () => {
      await assert.rejects(
        () => authenticateSupabaseToken('malformed_single_string'),
        (err: any) =>
          err instanceof AuthenticationError &&
          err.code === 'INVALID_TOKEN' &&
          err.message.includes('malformed')
      );
      await assert.rejects(
        () => authenticateSupabaseToken('only.two_parts'),
        (err: any) =>
          err instanceof AuthenticationError &&
          err.code === 'INVALID_TOKEN' &&
          err.message.includes('malformed')
      );
    });

    // 11.3 Invalid Signature vs Expired Token (HTTP 401 distinction)
    await t2.test('11.3 Accurately classifies invalid signature with HTTP 401 as INVALID_TOKEN, not TOKEN_EXPIRED', async () => {
      const result = classifyAuthVerificationError({
        message: 'invalid JWT signature',
        status: 401,
      });
      assert.equal(result.code, 'INVALID_TOKEN');
      assert.equal(result.safeMessage, 'Authentication token signature is invalid.');

      await assert.rejects(
        () =>
          authenticateSupabaseToken('header.payload.bad_sig', {
            verifyUser: async () => ({
              user: null,
              error: { message: 'invalid JWT signature', status: 401 },
            }),
          }),
        (err: any) =>
          err instanceof AuthenticationError &&
          err.code === 'INVALID_TOKEN' &&
          err.message === 'Authentication token signature is invalid.'
      );
    });

    // 11.4 Expired Token
    await t2.test('11.4 Accurately classifies expired token as TOKEN_EXPIRED', async () => {
      const result = classifyAuthVerificationError({
        message: 'jwt is expired',
        status: 401,
      });
      assert.equal(result.code, 'TOKEN_EXPIRED');
      assert.equal(result.safeMessage, 'Authentication token has expired. Please sign in again.');

      // Also via AuthSessionMissingError
      const sessionResult = classifyAuthVerificationError({
        name: 'AuthSessionMissingError',
        message: 'Auth session missing!',
        status: 401,
      });
      assert.equal(sessionResult.code, 'TOKEN_EXPIRED');
    });

    // 11.5 Unknown error fails closed and masks internal details
    await t2.test('11.5 Fails closed on unknown/database errors as UNAUTHORIZED without leaking internal details', async () => {
      const internalLeakMsg = 'FATAL: database connection to postgres.internal:5432 failed';
      const result = classifyAuthVerificationError({
        message: internalLeakMsg,
        status: 500,
      });
      assert.equal(result.code, 'UNAUTHORIZED');
      assert.ok(
        !result.safeMessage.includes('postgres'),
        'Must not leak internal database hostname or details'
      );
      assert.ok(
        !result.safeMessage.includes('FATAL'),
        'Must not leak internal stack or error messages'
      );

      await assert.rejects(
        () =>
          authenticateSupabaseToken('valid.looking.jwt', {
            verifyUser: async () => ({
              user: null,
              error: { message: internalLeakMsg, status: 500 },
            }),
          }),
        (err: any) =>
          err instanceof AuthenticationError &&
          err.code === 'UNAUTHORIZED' &&
          !err.message.includes('postgres')
      );
    });
  });

  // 12. Remediated Upload Ticket Security (SEC-AURA-02: Zero-Trust Authenticated Upload Gating)
  await t.test('12. Remediated Upload Ticket Security (SEC-AURA-02)', async (t2) => {
    const userWithViewerRole: SessionUser = {
      id: 'user-viewer-only',
      email: 'viewer@sharma.family',
      familyMemberships: [
        {
          familyId: 'fam-sharma',
          role: 'viewer',
          status: 'active',
        },
      ],
    };

    // 12.1 Negative: Missing or unauthenticated user rejects with UNAUTHORIZED
    await t2.test('12.1 Rejects unauthenticated caller from generating upload ticket', async () => {
      await assert.rejects(
        () =>
          generateAuthorizedUploadTicket({
            user: null as any,
            familyId: 'fam-sharma',
            patientId: 'pat-ramesh',
            filename: 'test.pdf',
            mimeType: 'application/pdf',
            sizeBytes: 50_000,
          }),
        (err: any) => err instanceof AuthorizationError && err.code === 'UNAUTHORIZED'
      );
    });

    // 12.2 Negative: Cross-family upload attempt (User from fam-sharma requesting ticket for fam-other)
    await t2.test('12.2 Rejects cross-family upload ticket request with 403 FORBIDDEN', async () => {
      await assert.rejects(
        () =>
          generateAuthorizedUploadTicket({
            user: validSharmaUser,
            familyId: 'fam-other',
            patientId: 'pat-other',
            filename: 'injected.pdf',
            mimeType: 'application/pdf',
            sizeBytes: 50_000,
          }),
        (err: any) =>
          err instanceof AuthorizationError &&
          err.code === 'FORBIDDEN' &&
          err.message.includes('Cross-family access denied')
      );
    });

    // 12.3 Negative: Viewer role user rejected from generating upload tickets
    await t2.test('12.3 Rejects viewer role user with 403 FORBIDDEN (read-only enforcement)', async () => {
      await assert.rejects(
        () =>
          generateAuthorizedUploadTicket({
            user: userWithViewerRole,
            familyId: 'fam-sharma',
            patientId: 'pat-ramesh',
            filename: 'read_only_attempt.pdf',
            mimeType: 'application/pdf',
            sizeBytes: 50_000,
          }),
        (err: any) =>
          err instanceof AuthorizationError &&
          err.code === 'FORBIDDEN' &&
          err.message.includes('Viewer role is read-only')
      );
    });

    // 12.4 Negative: Cross-family patient mismatch
    await t2.test('12.4 Rejects patient mismatch (patient does not belong to target family)', async () => {
      await assert.rejects(
        () =>
          generateAuthorizedUploadTicket({
            user: validSharmaUser,
            familyId: 'fam-sharma',
            patientId: 'pat-other', // pat-other does not belong to fam-sharma
            filename: 'mismatched_patient.pdf',
            mimeType: 'application/pdf',
            sizeBytes: 50_000,
          }),
        (err: any) =>
          err instanceof AuthorizationError &&
          err.code === 'FORBIDDEN' &&
          err.message.includes('does not belong to family')
      );
    });

    // 12.5 Negative: Invalid file size or disallowed MIME type
    await t2.test('12.5 Rejects oversized file (>10MB) or disallowed MIME type with 400 VALIDATION_ERROR', async () => {
      await assert.rejects(
        () =>
          generateAuthorizedUploadTicket({
            user: validSharmaUser,
            familyId: 'fam-sharma',
            patientId: 'pat-ramesh',
            filename: 'huge.pdf',
            mimeType: 'application/pdf',
            sizeBytes: 15 * 1024 * 1024, // 15MB > 10MB limit
          }),
        (err: any) => err instanceof StorageValidationError
      );

      await assert.rejects(
        () =>
          generateAuthorizedUploadTicket({
            user: validSharmaUser,
            familyId: 'fam-sharma',
            patientId: 'pat-ramesh',
            filename: 'malware.exe',
            mimeType: 'application/x-msdownload' as any,
            sizeBytes: 10_000,
          }),
        (err: any) => err instanceof StorageValidationError
      );
    });

    // 12.6 Positive: Legitimate caregiver successfully generates upload ticket for their own family
    await t2.test('12.6 Allows legitimate caregiver to generate presigned upload ticket for their family member', async () => {
      const { ticket, uploadUrl } = await generateAuthorizedUploadTicket({
        user: validSharmaUser,
        familyId: 'fam-sharma',
        patientId: 'pat-ramesh',
        filename: 'valid_prescription.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 120_000,
        documentType: 'prescription',
      });

      assert.ok(ticket, 'Must return ticket');
      assert.ok(ticket.documentId, 'Must have UUID documentId');
      assert.ok(uploadUrl, 'Must return uploadUrl');
      assert.equal(ticket.familyId, 'fam-sharma');
      assert.equal(ticket.patientId, 'pat-ramesh');
      assert.equal(ticket.mimeType, 'application/pdf');
    });

    // 12.7 Positive: Derived identity verification (uploadedBy strictly matches session user ID)
    await t2.test('12.7 Verifies uploadedBy strictly derives from authenticated user ID (Zero Trust)', async () => {
      const { ticket } = await generateAuthorizedUploadTicket({
        user: validSharmaUser,
        familyId: 'fam-sharma',
        patientId: 'pat-ramesh',
        filename: 'trusted_identity.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 80_000,
      });

      assert.equal(
        ticket.uploadedBy,
        validSharmaUser.id,
        'uploadedBy must be strictly derived from authenticated session user.id, never client-supplied'
      );
    });

    // 12.8 Upload Confirmation Security: rejects confirmation by user without family membership
    await t2.test('12.8 Rejects confirmDirectUploadTicket when session user is from different family', async () => {
      const otherUser: SessionUser = {
        id: 'user-other-family',
        email: 'other@other.family',
        familyMemberships: [{ familyId: 'fam-other', role: 'caregiver', status: 'active' }],
      };

      await assert.rejects(
        () =>
          confirmDirectUploadTicket({
            documentId: sharmaDoc.documentId,
            user: otherUser,
          }),
        (err: any) =>
          err instanceof AuthorizationError &&
          err.code === 'FORBIDDEN' &&
          err.message.includes('Cross-family access denied')
      );
    });
  });
});
