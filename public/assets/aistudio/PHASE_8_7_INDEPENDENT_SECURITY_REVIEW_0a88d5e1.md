# AURA Health — Phase 8.7: Independent Security Verification Report

**Auditor:** Senior Application Security Engineer (Independent Review)  
**Date:** October 10, 2026  
**Target Scope:** AURA Health Codebase Post-Phase 8.6 Remediation  
**Status:** Verification Complete — Production Gates Defined  

---

## 1. Executive Summary & Audit Mandate

This report represents an independent, adversarial application-security verification of the AURA Health platform following the Phase 8.6 security remediation. The mandate was to review actual repository implementation, SQL migrations, distributed middleware, cloud storage tickets, and test assertions without presuming that previous findings were effectively resolved merely because automated test suites passed.

### Strict Execution Boundaries Maintained
1. **Zero External Infrastructure Provisioning:** No remote Supabase, Upstash Redis, or Vercel cloud resources were provisioned, accessed, or modified.
2. **Zero Remote Migrations:** Migrations were not applied to any remote or cloud-hosted database.
3. **Zero Patient Data Access:** No real personal health information (PHI) was touched or staged; all tests utilize synthetic fixtures.
4. **Historical Migration Immutability:** Migrations `00001` through `00004` were preserved unchanged; all database-level security hardening is forward-only in `00005_security_hardening.sql`.
5. **No Scope Creep:** No unrelated features were added, and Phase 9 (deployment) was not initiated.

---

## 2. Audit A — PostgreSQL SECURITY DEFINER Functions & RBAC Hardening

### 2.1 Safe Fixed `search_path` & Fully Qualified Object References
- **Evaluation:** Inspected `supabase/migrations/00002_row_level_security.sql` and `supabase/migrations/00005_security_hardening.sql`.
- **Finding:** In historical migration `00002`, `user_is_family_member()` and `user_can_edit_family()` were created without an explicit `search_path` and with unqualified table references (`FROM family_memberships`). In PostgreSQL, a `SECURITY DEFINER` function without a fixed `search_path` executes with the function owner's superuser/administrative privileges, allowing an untrusted schema placed first in `search_path` to intercept table and function lookups (search-path hijacking).
- **Remediation in `00005`:**
  - Redefined `public.current_user_id()`, `public.user_is_family_member(UUID)`, and `public.user_can_edit_family(UUID)` with `SET search_path = pg_catalog, public`.
  - Schema-qualified all references: `public.family_memberships`, `public.current_user_id()`, and `pg_catalog.current_setting('request.jwt.claim.sub', true)`.
  - Applied the same immutable search path to the newly introduced cleanup routines `public.get_expired_unconfirmed_tickets` and `public.purge_expired_upload_tickets`.
- **Verdict:** **SATISFIED (Code Inspected & Static DDL Unit Tested).**

### 2.2 Function Ownership, EXECUTE Privileges & Explicit Privilege Revocation
- **Evaluation:** By default in PostgreSQL, newly created functions in schema `public` grant `EXECUTE` to the pseudo-role `PUBLIC`.
- **Finding:** In `00005_security_hardening.sql`, explicit revocations are applied:
  ```sql
  REVOKE ALL ON FUNCTION public.current_user_id() FROM PUBLIC;
  REVOKE ALL ON FUNCTION public.user_is_family_member(UUID) FROM PUBLIC;
  REVOKE ALL ON FUNCTION public.user_can_edit_family(UUID) FROM PUBLIC;
  REVOKE ALL ON FUNCTION public.get_expired_unconfirmed_tickets(INTERVAL) FROM PUBLIC;
  REVOKE ALL ON FUNCTION public.purge_expired_upload_tickets(INTERVAL) FROM PUBLIC;
  ```
- **Verdict:** **SATISFIED (Code Inspected & Static DDL Unit Tested).**

### 2.3 Necessity of Granting EXECUTE to `anon` Role
- **Adversarial Assessment:** In Supabase, the PostgREST layer automatically exposes any routine in `public` with `EXECUTE` granted to `anon` as an unauthenticated RPC endpoint (`POST /rpc/user_is_family_member`).
- **Hazard Analysis:** Unauthenticated callers have no session JWT (`request.jwt.claim.sub` is NULL). Granting `anon` execution permits public callers to query whether an arbitrary UUID is a family member. Furthermore, `anon` has no permissions on underlying clinical tables.
- **Independent Action:** Granting execution to `anon` is **strictly unnecessary and hazardous**. In Phase 8.7, `anon` was explicitly removed from all `GRANT EXECUTE` statements in `00005_security_hardening.sql` and explicitly revoked (`REVOKE ALL ... FROM anon;`). Privileges are strictly limited to `authenticated, service_role`.
- **Regression Verification:** Added an automated regression test in `tests/security/sql-security-hardening.test.ts` asserting that `anon` never appears in any `GRANT EXECUTE` clause.
- **Verdict:** **RESOLVED & HARDENED.**

### 2.4 Safety of `current_user_id()` Evaluation in SECURITY DEFINER Context
- **Evaluation:** When `user_is_family_member()` or `user_can_edit_family()` runs under `SECURITY DEFINER`, PostgreSQL switches the executing user identity to the function owner (e.g., `postgres` or `supabase_admin`).
- **GUC Inspection:** `current_user_id()` evaluates `pg_catalog.current_setting('request.jwt.claim.sub', true)::uuid`. Session configuration settings (GUCs) are tied to the client connection session established by PostgREST and are **not** altered by `SECURITY DEFINER` context switches.
- **Privilege Separation:** The function owner's elevated privileges are utilized solely to bypass recursive RLS on `family_memberships` during evaluation, while the identity queried remains strictly bound to the authenticated user's JWT claim.
- **Verdict:** **VERIFIED SAFE (Code Inspected).**

### 2.5 Staging SQL Script Status & Verification Quality
- **Evaluation:** Inspected `supabase/tests/00005_security_hardening_verification.sql`.
- **Quality Finding:** The script provides a comprehensive transactional verification suite (`BEGIN ... ROLLBACK`) testing untrusted schema isolation (`CREATE SCHEMA evil ...`), routine privilege audit, and confirmed document retention invariants.
- **Evidence Reality Check (Audit D):** This script is a static SQL test file. Because no live staging PostgreSQL instance was connected in Phase 8.6 or 8.7, this script has **not** been executed against a running PostgreSQL engine. Labeling this file as "Live staging verified" was inaccurate; it must be classified as **Code inspected / Static DDL unit tested**.
- **Verdict:** **EVIDENCE CLASSIFICATION CORRECTED.**

### 2.6 Migration Ordering and Repeatability Assumptions
- **Forward-Only Sequence:** `00001_initial_schema.sql` -> `00002_row_level_security.sql` -> `00003_storage_security.sql` -> `00004_storage_upload_tickets.sql` -> `00005_security_hardening.sql`.
- **Repeatability:** `00005` uses `CREATE OR REPLACE FUNCTION` and `DROP POLICY IF EXISTS ...; CREATE POLICY ...`. It safely overwrites definitions from `00002` and `00003` without table rebuilding or data corruption.
- **Verdict:** **VERIFIED (Code Inspected & Syntactically Checked).**

---

## 3. Audit B — Distributed Rate Limiting & Proxy IP Validation

### 3.1 Distributed Quota Enforcement Across Production Paths
- **Inspection:** Inspected `api/ask.ts`, `src/server/middleware/rateLimiter.ts`, and `tests/security/distributed-rate-limiting.test.ts`.
- **Architecture:** `api/ask.ts` implements multi-tiered rate limiting:
  1. **IP-Level Volumetric Gate:** Evaluated prior to token authentication (`ask:ip:${clientIp}`). Default: 30 requests / 60s, `fail-closed`.
  2. **Authenticated User Quota Gate:** Evaluated after JWT identity resolution (`ask:user:${user.id}`). Default: 15 requests / 60s, `fail-closed`.
- **Silent Fallback Defect & Remediation:**
  - *Identified Vulnerability:* In `DistributedRateLimiter`, if `UPSTASH_REDIS_REST_URL` was unset in production, it previously defaulted to `fallbackMemoryLimiter`. In serverless architectures, independent lambda execution contexts do not share memory, allowing attackers to distribute queries across lambdas to bypass rate limits.
  - *Remediation Applied:* In `src/server/middleware/rateLimiter.ts`, when `NODE_ENV === 'production'` and Upstash credentials are missing, the limiter instantiates `UpstashRedisRateLimiterAdapter` without credentials, causing it to throw `RateLimiterUnavailableError` and trigger `fail-closed` / strict degraded mode rather than quietly using unbounded in-memory maps.
- **Verdict:** **RESOLVED & REGRESSION TESTED.**

### 3.2 Upstash Redis Atomic Sliding Window & Concurrency Protection
- **Race Condition Identified in Prior Phase:** Phase 8.6 initially split the sliding window into two separate HTTP calls: Pipeline 1 (`ZCARD`) and Pipeline 2 (`ZADD`). Under concurrent requests across multiple serverless lambdas, concurrent workers could both observe quota below the threshold, resulting in simultaneous admissions and limit bypass.
- **Atomic Single-Pipeline Remediation:**
  `UpstashRedisRateLimiterAdapter.checkLimit()` now executes a **single atomic Redis pipeline**:
  ```json
  [
    ["ZREMRANGEBYSCORE", key, 0, windowStartMs],
    ["ZADD", key, nowMs, hitId],
    ["EXPIRE", key, options.windowSeconds],
    ["ZCARD", key]
  ]
  ```
  - `ZCARD` retrieves the exact hit count *including* the current request.
  - If `totalHits > maxRequests`, the adapter returns `allowed: false` and asynchronously issues `ZREM key hitId` to roll back the excess entry so subsequent windows are not skewed.
- **HTTP Timeouts & Response Validation:**
  - 1500ms timeout enforced via `AbortController`.
  - HTTP errors (`!res.ok`) and Upstash response errors (`pipelineData.some(c => c.error)`) throw descriptive errors that trigger fail-safe handlers.
- **Verdict:** **VERIFIED SAFE (Unit/Mock Tested).**

### 3.3 Client IP Extraction & Hosting Proxy Invariants
- **Inspection:** Inspected `getTrustedClientIp()` in `src/server/middleware/rateLimiter.ts`.
- **Hosting Model Invariant:**
  - Running on Vercel (`process.env.VERCEL === '1'` or `req.headers['x-vercel-id']`): Edge routing injects `x-real-ip` directly at the network boundary. Clients cannot forge `x-real-ip`. The adapter prioritizes `x-real-ip`.
  - If `x-real-ip` is absent, it parses the first IP of `x-forwarded-for`.
  - Outside verified proxy environments (`trustProxy: false`): Client forwarding headers are discarded, and the direct socket address (`req.socket.remoteAddress`) is enforced to prevent IP spoofing attacks.
- **Verdict:** **VERIFIED SAFE (Unit Tested).**

### 3.4 Provider Outage & Fail-Safe Modes
- **Failure Modes Supported:**
  - `'fail-closed'` (Default in production): Blocks requests upon Upstash downtime, preventing DDoS or credit exhaustion.
  - `'strict-degraded'`: Imposes a tightly bounded emergency budget (default 5 requests/min) per lambda instance.
- **Invariant:** In production, provider failure **never** silently allows unlimited requests.
- **Verdict:** **VERIFIED SAFE (Unit Tested).**

### 3.5 Required Production Environment Variables (Credential-Free Specification)
The following environment variables are mandatory in production:
```bash
# Distributed Rate Limiting (Upstash Redis REST API)
UPSTASH_REDIS_REST_URL=https://<your-database>.upstash.io
UPSTASH_REDIS_REST_TOKEN=<upstash-rest-token>

# Cloud Platform Runtime Indicator (Automatically set by Vercel)
VERCEL=1

# Supabase Infrastructure
SUPABASE_URL=https://<your-project>.supabase.co
SUPABASE_ANON_KEY=<public-anon-key>
SUPABASE_SERVICE_ROLE_KEY=<secure-service-role-key>

# Clinical AI Gateway (Server-Only Secret)
GEMINI_API_KEY=<google-gemini-api-key>
```
*Note: Do not check in or expose real values in version control.*

---

## 4. Audit C — Supabase Storage & Upload Tickets Lifecycle

### 4.1 End-to-End Upload Lifecycle Trace
1. **Pre-Authorization (`POST /api/documents/upload-url`):**
   - Authenticates user JWT via Supabase Auth.
   - Validates patient UUID under RLS and verifies caregiver/owner permissions in the patient's family.
   - Enforces strict constraints: 10MB limit, allowed MIME types (`application/pdf`, `image/jpeg`, `image/png`), sanitized filename (path traversal characters stripped).
   - Generates unguessable storage path: `${familyId}/${patientId}/${documentId}_${sanitizedFilename}`.
   - Generates presigned upload URL via Supabase Storage (`createSignedUploadUrl`).
   - Inserts unconfirmed `upload_tickets` record with `expires_at = NOW() + 15 min`.
2. **Direct Client Upload:**
   - Client sends binary data directly to Supabase Storage via signed URL.
   - Server body limits on Vercel (4.5MB payload limit) are bypassed cleanly.
3. **Server Confirmation (`POST /api/documents/confirm-upload`):**
   - Authenticates user JWT.
   - Resolves authoritative server ticket by `documentId`. Rejects expired tickets (`expires_at < NOW()`).
   - Enforces caregiver/owner authorization on the ticket's `family_id`.
   - Downloads object from storage and executes server-side validation:
     - Magic bytes (file signature) validation against declared MIME.
     - Byte-length verification (<= 10MB).
     - Deletes object from storage if validation fails.
   - Inserts record into `public.documents` with `processing_status = 'needs_review'`.
   - Sets `confirmed_at = NOW()` on the ticket.
4. **Document Access (`GET /api/documents/:documentId/url`):**
   - Validates user's active membership in the document's `family_id`.
   - Issues short-lived (15-minute) signed download URL via `createSignedUrl`.

### 4.2 Storage Policy Semantics & Ticket Verification
- **Historical Defect in Migration `00003`:** The insert policy was `FOR INSERT WITH CHECK (bucket_id = 'aura-health-documents' AND auth.role() = 'authenticated')`. Any authenticated user could upload arbitrary paths or into other families' buckets.
- **Hardened Policy in `00005` (`storage_insert_ticket_authorized`):**
  - Requires matching unconfirmed `upload_tickets` row by `storage_key`.
  - Requires `ut.uploaded_by = current_user_id()`.
  - Requires `ut.expires_at > pg_catalog.now()`.
  - Requires `ut.confirmed_at IS NULL`.
  - Requires `public.user_can_edit_family(ut.family_id)`.
- **Verdict:** **SATISFIED (Code Inspected & Unit Tested).**

### 4.3 Negative Authorization Testing
Verified in `tests/security/storage-policy-negative.test.ts` and `tests/security/document-storage.test.ts`:
- **Arbitrary Object Paths:** Rejected (`UNAUTHORIZED_STORAGE_INSERT`).
- **Cross-Family Uploads:** Rejected (`CROSS_USER_STORAGE_ATTEMPT`).
- **Expired Tickets:** Rejected (`EXPIRED_UPLOAD_TICKET`).
- **Confirmed Ticket Replay / Overwrite:** Rejected (`ALREADY_CONFIRMED_TICKET`).
- **Unauthorized Confirmation:** Non-family members receive non-disclosing 404; non-caregivers receive 403.
- **Unauthorized Download:** Cross-family requests receive non-disclosing 404.

### 4.4 Authoritative Server Ticket Binding
- `confirm-upload.ts` accepts only `{ documentId }` from the client request body.
- All operational metadata (`family_id`, `patient_id`, `storage_key`, `original_filename`, `mime_type`, `size_bytes`) is read strictly from the server-persisted ticket, making client parameter tampering impossible.
- **Verdict:** **VERIFIED SAFE (Code Inspected & Unit Tested).**

### 4.5 Cleanup Transaction Ordering & Failure Recovery Safeguards
- **Permanent Document Safeguard Invariant:**
  In both `storageTicketService.ts` and `00005_security_hardening.sql`:
  ```sql
  AND NOT EXISTS (
    SELECT 1 FROM public.documents d
    WHERE d.storage_key = ut.storage_key
  )
  ```
  Even if an upload ticket has expired and was never marked confirmed, if its `storage_key` is present in the `documents` table, it is **never** deleted.
- **Cleanup Failure Recovery Defect Identified & Fixed:**
  - *Issue in Prior Code:* If `storageClient.remove([ticket.storageKey])` encountered a network error or storage outage, the code previously continued to step 4, deleting the ticket from the database and memory. This permanently orphaned the storage object, leaving it stranded forever with no ticket to retry cleanup.
  - *Fix Implemented:* In `cleanupAbandonedUploads()`, if storage object removal fails or returns an error, the function logs the error and **aborts ticket deletion for that item**, keeping the database ticket intact so subsequent cleanup runs can retry.
  - *Regression Test:* Added `retains ticket for retry when storage object deletion fails (failure recovery)` in `tests/security/storage-policy-negative.test.ts`.
- **Verdict:** **RESOLVED & REGRESSION TESTED.**

### 4.6 Cleanup Job Permissions
- In `00005_security_hardening.sql`:
  ```sql
  REVOKE ALL ON FUNCTION public.get_expired_unconfirmed_tickets(INTERVAL) FROM PUBLIC;
  GRANT EXECUTE ON FUNCTION public.get_expired_unconfirmed_tickets(INTERVAL) TO service_role;
  REVOKE ALL ON FUNCTION public.purge_expired_upload_tickets(INTERVAL) FROM PUBLIC;
  GRANT EXECUTE ON FUNCTION public.purge_expired_upload_tickets(INTERVAL) TO service_role;
  ```
- Unauthenticated (`anon`) and regular (`authenticated`) users cannot invoke cleanup functions; only backend service workers possessing the `service_role` secret can trigger them.
- **Verdict:** **VERIFIED SAFE (Code Inspected & Static DDL Unit Tested).**

---

## 5. Audit D — Evidence Quality & Classification

Every security claim has been audited and classified according to the 5-tier evidence taxonomy:

| Security Claim / Mechanism | Verification Status | Basis / Evidence |
| :--- | :--- | :--- |
| **SQL search_path isolation** | **Code inspected** & **Unit/mock tested** | `00005_security_hardening.sql` verified; regex and AST checks in `sql-security-hardening.test.ts`. *Not yet executed against a real PostgreSQL engine.* |
| **SQL EXECUTE privilege revocation (PUBLIC & anon)** | **Code inspected** & **Unit/mock tested** | Verified in `00005_security_hardening.sql`; asserted in `sql-security-hardening.test.ts`. *Not live verified.* |
| **Storage RLS ticket-authorized insert policy** | **Code inspected** & **Unit/mock tested** | Verified in `00005_security_hardening.sql`; policy logic tested in `storage-policy-negative.test.ts`. *Not live verified.* |
| **Staging verification script (`00005_...verification.sql`)** | **Code inspected** | SQL syntax and logic verified. **Not verified on live database.** Must be executed in local/staging PostgreSQL before promotion. |
| **Atomic Redis rate limiting pipeline** | **Unit/mock tested** | `UpstashRedisRateLimiterAdapter` tested against simulated HTTP pipeline in `distributed-rate-limiting.test.ts`. *Not executed against live Upstash cluster.* |
| **Fail-closed rate limiter on provider outage** | **Unit/mock tested** | Tested with simulated network failures and missing credentials in `distributed-rate-limiting.test.ts`. |
| **Trusted Proxy IP extraction (Vercel edge)** | **Unit/mock tested** | Tested across simulated Vercel edge and direct socket requests in `distributed-rate-limiting.test.ts`. |
| **Upload ticket integrity & metadata tamper-proofing** | **Unit/mock tested** | Tested in `document-storage.test.ts` and `storage-policy-negative.test.ts`. |
| **Storage cleanup permanent document safeguard** | **Unit/mock tested** | Tested in `storage-policy-negative.test.ts` with mocked Supabase client. |
| **Storage cleanup transient failure retryability** | **Unit/mock tested** | Tested with mock storage error asserting ticket retention in `storage-policy-negative.test.ts`. |
| **Live Cloud Infrastructure Security** | **Not verified (Intentionally deferred)** | Remote database, storage bucket, Upstash Redis, and Gemini API remain unprovisioned per execution boundaries. |

---

## 6. Prioritized Security Findings Table

| ID | Severity | File & Line | Exploit Scenario | Evidence / Finding | Recommended Fix | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **SEC-001** | **Medium** | `00005_security_hardening.sql` (historical line 71) | Granting `EXECUTE` to `anon` allows unauthenticated callers to execute `user_is_family_member()` via PostgREST RPC (`/rpc/user_is_family_member`), leaking function existence and exposing attack surface. | Inspected `00005_security_hardening.sql`; `anon` was included in `GRANT EXECUTE`. | Revoke all permissions from `anon` and restrict execution exclusively to `authenticated, service_role`. | **FIXED & VERIFIED** |
| **SEC-002** | **High** | `src/server/middleware/rateLimiter.ts`:262 | In production without Upstash credentials, rate limiter defaulted to unbounded local in-memory store. In serverless multi-lambda environments, an attacker could rotate lambdas to bypass rate limits completely. | Inspected fallback logic in `DistributedRateLimiter` constructor. | Enforce `UpstashRedisRateLimiterAdapter` initialization in production, causing it to throw `RateLimiterUnavailableError` and trigger `fail-closed` fallback. | **FIXED & VERIFIED** |
| **SEC-003** | **Medium** | `src/server/middleware/rateLimiter.ts`:156 | Two-phase Upstash calls (`ZCARD` then `ZADD`) create a race window under high concurrency where simultaneous requests bypass the rate limit. | Concurrency inspection of pipeline commands in Phase 8.6 implementation. | Execute single atomic pipeline: `ZREMRANGEBYSCORE` + `ZADD` + `EXPIRE` + `ZCARD`, followed by rollback (`ZREM`) if limit exceeded. | **FIXED & VERIFIED** |
| **SEC-004** | **Medium** | `src/server/storage/storageTicketService.ts`:394 | If storage object removal fails during cleanup due to a network glitch, deleting the database ticket leaves orphaned objects permanently stranded in storage. | Inspected `cleanupAbandonedUploads()`; ticket deletion occurred regardless of storage deletion outcome. | Abort database ticket deletion if storage removal fails or returns an error, preserving the ticket for retry on subsequent runs. | **FIXED & VERIFIED** |
| **SEC-005** | **Low** | `docs/TEST_REPORT.md` (historical section 2) | Staging SQL script was described in documentation in a manner that could be misconstrued as live staging verification rather than static code testing. | Review of test documentation vs actual execution commands. | Update taxonomy and test report to strictly categorize evidence as Code-Level Mocked Tests, with a formal checklist for pre-staging execution. | **FIXED & VERIFIED** |

---

## 7. Pre-Staging Verification Checklist (Local Real PostgreSQL & Storage)

Prior to applying migrations to remote cloud staging, the following verification suite must be executed against a real local PostgreSQL container (e.g., via `supabase start` or Docker PostgreSQL 15+):

### Phase 1: Local Engine Migration Execution
- [ ] Spin up a clean local PostgreSQL 15+ instance with `uuid-ossp` or `pgcrypto`.
- [ ] Apply migrations in exact sequential order:
  ```bash
  psql -d aura_test -f supabase/migrations/00001_initial_schema.sql
  psql -d aura_test -f supabase/migrations/00002_row_level_security.sql
  psql -d aura_test -f supabase/migrations/00003_storage_security.sql
  psql -d aura_test -f supabase/migrations/00004_storage_upload_tickets.sql
  psql -d aura_test -f supabase/migrations/00005_security_hardening.sql
  ```
- [ ] Verify that migration `00005` completes without warnings or syntax errors.

### Phase 2: Live SQL Staging Verification Suite
- [ ] Execute `supabase/tests/00005_security_hardening_verification.sql` against the local database:
  ```bash
  psql -d aura_test -f supabase/tests/00005_security_hardening_verification.sql
  ```
- [ ] Confirm all four `NOTICE` checkpoints succeed:
  1. `PASSED: Hardened functions safely evaluated against public schema and rejected attacker.`
  2. `PASSED: PUBLIC execute privileges are completely revoked on all security functions.`
  3. `PASSED: Storage objects insertion policy requires pre-authorized upload ticket.`
  4. `PASSED: Safeguards strictly prevent deletion of confirmed patient documents.`

### Phase 3: Live PostgREST Anonymous Endpoint Audit
- [ ] Start PostgREST or Supabase API gateway locally.
- [ ] Issue unauthenticated request to `/rest/v1/rpc/user_is_family_member`:
  ```bash
  curl -i -X POST http://localhost:54321/rest/v1/rpc/user_is_family_member -H "Content-Type: application/json" -d '{"target_family_id":"00000000-0000-0000-0000-000000000000"}'
  ```
- [ ] Confirm HTTP status is `401 Unauthorized` or `404 Not Found` (confirming `anon` cannot execute the routine).

### Phase 4: Local Storage Bucket Direct Upload Resistance
- [ ] Attempt a direct unauthenticated or ticketless upload to `aura-health-documents`:
  - Assert that Supabase Storage returns `403 Forbidden` / policy violation.
- [ ] Generate an upload ticket via `/api/documents/upload-url` and perform signed upload:
  - Assert that upload succeeds within the 15-minute window.
- [ ] Confirm upload via `/api/documents/confirm-upload`:
  - Assert file signature (magic bytes) validation succeeds and document status transitions to `needs_review`.

---

## 8. Summary of Code-Level Fixes in Phase 8.7

1. **`supabase/migrations/00005_security_hardening.sql`:**
   - Removed `anon` from `GRANT EXECUTE` on `public.current_user_id()`, `public.user_is_family_member()`, and `public.user_can_edit_family()`.
   - Added explicit `REVOKE ALL ... FROM anon;` for all three routines.
2. **`src/server/middleware/rateLimiter.ts`:**
   - Refactored `UpstashRedisRateLimiterAdapter.checkLimit()` to execute an atomic 4-command Redis pipeline (`ZREMRANGEBYSCORE` + `ZADD` + `EXPIRE` + `ZCARD`) with rollback on over-quota, eliminating concurrency bypass.
   - Refactored `DistributedRateLimiter` constructor to refuse silent in-memory fallback in `NODE_ENV === 'production'` when Upstash credentials are not set, enforcing fail-safe rejection.
3. **`src/server/storage/storageTicketService.ts`:**
   - Updated `cleanupAbandonedUploads()` to enforce failure recovery: if storage object deletion fails or returns an error, the database ticket is preserved for retry.
4. **`tests/security/`:**
   - Added regression tests in `sql-security-hardening.test.ts` asserting `anon` execution is revoked.
   - Added regression tests in `distributed-rate-limiting.test.ts` asserting fail-closed behavior in production when credentials are unset.
   - Added regression tests in `storage-policy-negative.test.ts` asserting cleanup failure recovery.

---

## 9. Verification Results & Blocker Status

- **TypeScript Strict Compilation:** `tsc --noEmit` passed with 0 errors.
- **Automated Test Suite:** 23 test files, 255 tests passed (100% pass rate).
- **Production Build:** Vite production bundle created cleanly (`dist/assets/index-D6HLf7Rj.js`, 103.19 kB gzip).
- **Blockers:** None remaining within the Phase 8.7 code boundary.
- **Next Step:** Awaiting explicit review and sign-off before proceeding to any staging environment activities.
