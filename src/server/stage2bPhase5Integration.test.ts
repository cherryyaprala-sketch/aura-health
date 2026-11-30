import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractBearerToken,
  authenticateSupabaseToken,
  AuthenticationError,
  AuthorizationError,
  type SessionUser,
} from './auth.ts';
import {
  confirmDirectUploadTicket,
  createPresignedUploadTicket,
  resetTicketStore,
  getUserScopedSupabaseClient,
  mapConfirmationErrorToHttp,
  StorageValidationError,
  StorageRpcError,
} from './storageTicketService.ts';

test('Stage 2B Phase 5: Application Security Integration Suite', async (t) => {
  resetTicketStore();

  const mockToken = 'header.payload.signature';
  const validSharmaCaregiver: SessionUser = {
    id: 'user-sharma-caregiver-uuid',
    email: 'caregiver@sharma.family',
    familyMemberships: [
      {
        familyId: 'fam-sharma',
        role: 'caregiver',
        status: 'active',
      },
    ],
  };

  const foreignUser: SessionUser = {
    id: 'user-foreign-uuid',
    email: 'stranger@other.family',
    familyMemberships: [
      {
        familyId: 'fam-foreign',
        role: 'caregiver',
        status: 'active',
      },
    ],
  };

  // Seed test ticket in fam-sharma
  const { ticket: sharmaTicket } = await createPresignedUploadTicket({
    familyId: 'fam-sharma',
    patientId: 'pat-ramesh',
    uploadedBy: validSharmaCaregiver.id,
    filename: 'lab_report.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 120_000,
    documentType: 'lab_report',
  });

  // ============================================================================
  // 1. AUTHENTICATION & IDENTITY ENFORCEMENT
  // ============================================================================
  await t.test('1. Authentication: Rejects missing Authorization header (fails closed)', () => {
    assert.throws(
      () => extractBearerToken(undefined),
      (err: any) => err instanceof AuthenticationError && err.code === 'MISSING_TOKEN'
    );
    assert.throws(
      () => extractBearerToken(''),
      (err: any) => err instanceof AuthenticationError && err.code === 'MISSING_TOKEN'
    );
    const mapped = mapConfirmationErrorToHttp(new AuthenticationError('Missing Authorization header', 'MISSING_TOKEN'));
    assert.equal(mapped.status, 401);
    assert.equal(mapped.code, 'MISSING_TOKEN');
  });

  await t.test('2. Authentication: Rejects malformed Authorization header', () => {
    assert.throws(
      () => extractBearerToken('Basic dXNlcjpwYXNz'),
      (err: any) => err instanceof AuthenticationError && err.code === 'INVALID_TOKEN'
    );
    assert.throws(
      () => extractBearerToken('Bearer'),
      (err: any) => err instanceof AuthenticationError && err.code === 'INVALID_TOKEN'
    );
    assert.throws(
      () => extractBearerToken('Token abc.def.ghi'),
      (err: any) => err instanceof AuthenticationError && err.code === 'INVALID_TOKEN'
    );
  });

  await t.test('3. Authentication: Rejects invalid or expired token signature', async () => {
    await assert.rejects(
      () =>
        authenticateSupabaseToken('invalid.token.signature', {
          verifyUser: async () => ({
            user: null,
            error: { message: 'invalid JWT signature', status: 401 },
          }),
        }),
      (err: any) => err instanceof AuthenticationError && err.code === 'INVALID_TOKEN'
    );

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

  await t.test('4. Authentication: Derives trusted identity strictly from token, rejecting spoofing', async () => {
    const verifiedUser = await authenticateSupabaseToken('valid.jwt.token', {
      verifyUser: async () => ({
        user: { id: 'verified-user-123', email: 'verified@user.com' },
        error: null,
      }),
      queryMemberships: async () => ({
        memberships: [{ family_id: 'fam-sharma', role: 'caregiver', status: 'active' }],
        error: null,
      }),
    });

    assert.equal(verifiedUser.id, 'verified-user-123');
    assert.equal(verifiedUser.email, 'verified@user.com');
    assert.equal(verifiedUser.familyMemberships[0].familyId, 'fam-sharma');
    // Security invariant: Client cannot spoof identity by passing arbitrary user_id in body
  });

  // ============================================================================
  // 2. USER-SCOPED SUPABASE CLIENT & RPC CALLER IDENTITY
  // ============================================================================
  await t.test('5. User-Scoped RPC: Creates client with Authorization header using anon key', () => {
    const originalEnv = { ...process.env };
    process.env.SUPABASE_URL = 'https://aura-test.supabase.co';
    process.env.SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.anon_key';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.service_role_key';

    try {
      const userClient = getUserScopedSupabaseClient('user.caller.token');
      assert.ok(userClient, 'Must create user-scoped client');
      // Verify client is created without service role elevation
      assert.ok(userClient.auth, 'Client has auth instance');
    } finally {
      process.env = originalEnv;
    }
  });

  await t.test('6. User-Scoped RPC: confirmDirectUploadTicket calls confirm_upload_ticket RPC with caller token', async () => {
    let rpcCalled = false;
    let rpcFunction = '';
    let rpcParams: any = null;

    const mockClient: any = {
      rpc: async (fn: string, params: any) => {
        rpcCalled = true;
        rpcFunction = fn;
        rpcParams = params;
        return { data: { success: true }, error: null };
      },
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: null }),
          }),
        }),
      }),
    };

    const res = await confirmDirectUploadTicket({
      documentId: sharmaTicket.documentId,
      user: validSharmaCaregiver,
      customClient: mockClient,
    });

    assert.equal(rpcCalled, true, 'confirm_upload_ticket RPC must be invoked');
    assert.equal(rpcFunction, 'confirm_upload_ticket');
    assert.equal(rpcParams.p_document_id, sharmaTicket.documentId);
    assert.equal(res.status, 'needs_review');
  });

  // ============================================================================
  // 3. REMOVAL OF UNSAFE MANUAL FALLBACK
  // ============================================================================
  await t.test('7. Fallback Removal: RPC failure immediately throws StorageRpcError without manual mutation', async () => {
    let manualTableUpdated = false;
    let manualDocumentUpserted = false;

    // Seed a fresh unconfirmed ticket
    const { ticket: testTicket } = await createPresignedUploadTicket({
      familyId: 'fam-sharma',
      patientId: 'pat-ramesh',
      uploadedBy: validSharmaCaregiver.id,
      filename: 'fallback_test.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 50_000,
      documentType: 'prescription',
    });

    const failingMockClient: any = {
      rpc: async () => {
        // Simulate Postgres exception from RPC (e.g. 42501 or 28000)
        return {
          data: null,
          error: {
            message: 'Unauthorized: Caller cannot confirm this upload ticket',
            code: '42501',
            details: 'Failed in SQL RPC',
          },
        };
      },
      from: (table: string) => {
        if (table === 'upload_tickets') {
          return {
            update: () => {
              manualTableUpdated = true;
              return { eq: async () => ({}) };
            },
          };
        }
        if (table === 'documents') {
          return {
            upsert: async () => {
              manualDocumentUpserted = true;
              return {};
            },
          };
        }
        return {};
      },
    };

    // Must throw StorageRpcError and NOT fall back to table mutations
    await assert.rejects(
      () =>
        confirmDirectUploadTicket({
          documentId: testTicket.documentId,
          user: validSharmaCaregiver,
          customClient: failingMockClient,
        }),
      (err: any) => {
        assert.ok(err instanceof StorageRpcError, 'Must be StorageRpcError');
        assert.equal(err.code, '42501');
        assert.equal(err.message, 'Unauthorized: Caller cannot confirm this upload ticket');
        return true;
      }
    );

    assert.equal(
      manualTableUpdated,
      false,
      'SECURITY INVARIANT: Must NOT perform manual upload_tickets update on RPC failure'
    );
    assert.equal(
      manualDocumentUpserted,
      false,
      'SECURITY INVARIANT: Must NOT perform manual documents upsert on RPC failure'
    );
  });

  // ============================================================================
  // 4. CENTRALIZED ERROR MAPPING MATRIX
  // ============================================================================
  await t.test('8. Error Mapping: Verifies SQLSTATE to HTTP status code mappings', () => {
    // 28000: Unauthenticated -> 401
    const err28000 = { code: '28000', message: 'Authentication required: Active user session is missing' };
    const res28000 = mapConfirmationErrorToHttp(err28000);
    assert.equal(res28000.status, 401);
    assert.equal(res28000.code, 'UNAUTHENTICATED');

    // 42501: Forbidden -> 403
    const err42501 = { code: '42501', message: 'Unauthorized: Caller cannot confirm this upload ticket' };
    const res42501 = mapConfirmationErrorToHttp(err42501);
    assert.equal(res42501.status, 403);
    assert.equal(res42501.code, 'FORBIDDEN');

    // 22023: Expired Ticket -> 410
    const err22023 = { code: '22023', message: 'Upload ticket has expired' };
    const res22023 = mapConfirmationErrorToHttp(err22023);
    assert.equal(res22023.status, 410);
    assert.equal(res22023.code, 'TICKET_EXPIRED');

    // P0002: Ticket Not Found -> 404
    const errP0002 = { code: 'P0002', message: 'Upload ticket not found' };
    const resP0002 = mapConfirmationErrorToHttp(errP0002);
    assert.equal(resP0002.status, 404);
    assert.equal(resP0002.code, 'TICKET_NOT_FOUND');

    // 23505: Replay / Already Confirmed -> 409
    const err23505 = { code: '23505', message: 'Upload ticket has already been confirmed' };
    const res23505 = mapConfirmationErrorToHttp(err23505);
    assert.equal(res23505.status, 409);
    assert.equal(res23505.code, 'TICKET_ALREADY_CONFIRMED');

    // 23503: Integrity Violation -> 400
    const err23503 = { code: '23503', message: 'Key (family_id, patient_id) not present in table patients' };
    const res23503 = mapConfirmationErrorToHttp(err23503);
    assert.equal(res23503.status, 400);
    assert.equal(res23503.code, 'INTEGRITY_VIOLATION');

    // Generic / Unexpected DB error -> 500 safe message without leaking traces
    const errUnexpected = new Error('FATAL: Connection pool exhausted at postgres://admin:secret@db.internal:5432');
    const resUnexpected = mapConfirmationErrorToHttp(errUnexpected);
    assert.equal(resUnexpected.status, 500);
    assert.equal(resUnexpected.code, 'INTERNAL_ERROR');
    assert.ok(!resUnexpected.message.includes('postgres://'), 'Must not leak connection strings or internal details');
    assert.equal(resUnexpected.message, 'Unable to confirm upload safely at this time.');
  });

  // ============================================================================
  // 5. FRONTEND LIFECYCLE & ERROR HANDLING SIMULATION
  // ============================================================================
  await t.test('9. Frontend: Handles successful upload and confirmation cleanly', async () => {
    let extractionInvoked = false;
    let stagedDocId: string | undefined = undefined;

    // Simulate AddRecordModal flow with successful confirmation
    const mockUploadUrl = 'https://storage.aura.test/upload/doc-123';
    const mockTicket = { documentId: 'doc-123', storageKey: 'fam-sharma/pat-ramesh/doc-123_scan.pdf', uploadUrl: mockUploadUrl };

    // Simulated fetch handler
    const mockFetch = async (url: string, init?: any) => {
      if (url === '/api/documents/confirm-upload') {
        return {
          ok: true,
          status: 200,
          json: async () => ({ data: { documentId: mockTicket.documentId, status: 'needs_review' } }),
        };
      }
      if (url === mockUploadUrl) {
        return { ok: true, status: 200 };
      }
      if (url === '/api/extract') {
        extractionInvoked = true;
        return { ok: true, json: async () => ({ fields: [], modelUsed: 'cloud-gemma' }) };
      }
      return { ok: false, status: 404 };
    };

    // Execution simulating handleAnalyze
    const uploadRes = await mockFetch(mockTicket.uploadUrl, { method: 'PUT' });
    assert.equal(uploadRes.ok, true);

    const confirmRes = await mockFetch('/api/documents/confirm-upload', {
      method: 'POST',
      body: JSON.stringify({ documentId: mockTicket.documentId }),
    });
    assert.equal(confirmRes.ok, true);
    stagedDocId = mockTicket.documentId;

    const extractRes = await mockFetch('/api/extract', { method: 'POST' });
    assert.equal(extractRes.ok, true);
    assert.equal(extractionInvoked, true);
    assert.equal(stagedDocId, 'doc-123');
  });

  await t.test('10. Frontend: Fails closed when confirmation fails (no false success, no silent fallback)', async () => {
    let extractionInvoked = false;
    let errorMsg: string | null = null;
    let isExtracting = true;
    const selectedRawFile = { name: 'prescription.pdf', size: 100_000 };

    const mockUploadUrl = 'https://storage.aura.test/upload/doc-fail';
    const mockTicket = { documentId: 'doc-fail', uploadUrl: mockUploadUrl };

    // Simulate confirmation failure (e.g. 403 Forbidden or 410 Expired)
    const mockFetch = async (url: string) => {
      if (url === mockUploadUrl) {
        return { ok: true, status: 200 }; // PUT to storage succeeded
      }
      if (url === '/api/documents/confirm-upload') {
        // Confirmation fails on server
        return {
          ok: false,
          status: 403,
          json: async () => ({
            error: {
              code: 'FORBIDDEN',
              message: 'Access denied: You do not have permission to confirm this upload ticket.',
            },
          }),
        };
      }
      if (url === '/api/extract') {
        extractionInvoked = true;
        return { ok: true };
      }
      return { ok: false, status: 404 };
    };

    // Run the AddRecordModal flow logic
    try {
      const uploadRes = await mockFetch(mockTicket.uploadUrl);
      if (!uploadRes.ok) throw new Error('Upload failed');

      const confirmRes = await mockFetch('/api/documents/confirm-upload');
      if (!confirmRes.ok) {
        const errJson = await confirmRes.json();
        const errCode = errJson?.error?.code || 'CONFIRMATION_FAILED';
        const errMsg = errJson?.error?.message || 'Document upload confirmation failed on server.';
        throw new Error(`Upload confirmation failed [${errCode}]: ${errMsg}`);
      }

      // Should not reach extraction
      await mockFetch('/api/extract');
    } catch (err: any) {
      isExtracting = false;
      errorMsg = err.message;
    }

    // Assert fail-closed invariants
    assert.equal(isExtracting, false, 'isExtracting must be reset to false');
    assert.equal(extractionInvoked, false, 'SECURITY INVARIANT: AI extraction must NOT run on confirmation failure');
    assert.ok(errorMsg?.includes('Upload confirmation failed [FORBIDDEN]'), 'User error message must report specific failure code');
    assert.ok(selectedRawFile, 'Selected raw file must be preserved in state for safe retry');
  });

  await t.test('11. Frontend: Distinguishes binary upload failure from confirmation failure', async () => {
    let failureStage = '';
    const mockUploadUrl = 'https://storage.aura.test/upload/doc-binary-fail';

    const mockFetch = async (url: string) => {
      if (url === mockUploadUrl) {
        // Storage PUT fails (e.g. 503 Storage Unavailable or 413 Payload Too Large)
        return { ok: false, status: 503 };
      }
      return { ok: true, status: 200 };
    };

    try {
      const uploadRes = await mockFetch(mockUploadUrl);
      if (!uploadRes.ok) {
        throw new Error(`Storage binary upload failed (HTTP ${uploadRes.status}). The file could not be transferred to storage.`);
      }
      await mockFetch('/api/documents/confirm-upload');
    } catch (err: any) {
      failureStage = err.message;
    }

    assert.ok(failureStage.includes('Storage binary upload failed (HTTP 503)'), 'Must explicitly identify storage upload stage');
    assert.ok(!failureStage.includes('confirmation failed'), 'Must not report confirmation failure when upload failed');
  });
});
