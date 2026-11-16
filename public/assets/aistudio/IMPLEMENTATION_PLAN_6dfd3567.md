# AURA Health — Implementation Plan

**Product Name:** AURA Health  
**Tagline:** Your family's health, remembered.  
**Core Promise:** Capture once. Remember continuously. Understand instantly. Act safely.

---

## 1. Staged Execution Status

| Stage | Name | Target Deliverable | Status |
| :--- | :--- | :--- | :--- |
| **Stage 0** | Discovery and Planning | Requirements audit, threat model, architecture selection, user approval | **COMPLETED** |
| **Stage 1** | Foundation & App Shell | Vite + React 19 + TypeScript + Tailwind CSS, Design System, Responsive Shell, Seed Data, Emergency Slice | **COMPLETED** |
| **Stage 2** | Functional Product Flows | Verification of all interactive state transitions, document staging, Doctor Brief | **COMPLETED** |
| **Stage 3** | Secure Backend & DB | PostgreSQL schema, RLS policies, Session Auth, Private Storage, Audit logging | **COMPLETED** |
| **Stage 4** | Document Intelligence | HealthAIProvider interface, Zod schemas, Extraction Staging, Human Review Flow | **COMPLETED** |
| **Stage 5** | Ask AURA (Evidence RAG) | Authorized retrieval, Grounded answers with citations, Emergency intent escalation | **COMPLETED** |
| **Stage 6** | Hardening & Verification | Security audit, WCAG AA accessibility, AI eval suite (20 fixtures), Offline emergency Service Worker | **COMPLETED** |
| **Stage 7** | Controlled Beta Prep | Deployment runbooks, Privacy disclosures, Go/No-Go report | **COMPLETED** |
| **Stage 8** | Backend Foundation (Vercel + Supabase) | Serverless API routes, Supabase Auth integration, RLS policy enforcement, Server-only Gemini gateway, Presigned document storage | **PLANNED (Awaiting Approval)** |

---

## 2. Stage 1 & 2 Execution Summary

### Completed Milestones
1. **Application Foundation & Strict TypeScript:**
   - React 19 + Vite + TypeScript (strict mode enabled with zero errors) + Tailwind CSS with calm healthcare tokens and Aceternity-inspired tactile cards, bento grids, and pill tabs.
2. **Synthetic Family Health Memory Store:**
   - Realistic multi-member dataset (`Sharma Family`: Ramesh, Sunita, Aarav) with verified allergies, active conditions, confirmed and historical medications, care contacts, and primary clinicians.
3. **Emergency Mode (≤10-Second Access):**
   - High-contrast, friction-free overlay accessible via persistent red emergency button.
   - 1-tap patient switching, verified allergies, blood group, confirmed medications, direct dial emergency contact (`Call 112`), and visible `Last verified` and `Last synced` timestamps.
4. **Prescription Reconciliation & Omission Safety Invariant:**
   - Distinct sections for Confirmed Current, Needs Confirmation, and Historical medications.
   - Prescriptions difference inspector enforcing that omission from a newer document strictly means *"Not listed in this document"*, never "discontinued".
5. **Document Staging & Human Review:**
   - Staging table review editor allowing caregivers to edit candidate extracted facts, promote them to active health records, or reject them.
6. **Ask AURA Evidence-Grounded Search:**
   - Conversational query interface with safety intent classifiers (potential emergency escalation with immediate call button, dosage change refusal, and record citations).
7. **Doctor Brief Generator:**
   - Print-optimized appointment summary with customizable category toggles and caregiver questions.
8. **Automated Verification:**
   - 88/88 unit and component tests passing in Vitest (`npm.cmd run test`).
   - TypeScript compiler check passing cleanly (`tsc --noEmit`).
   - Production bundle build passing cleanly in 5.96s (`npm.cmd run build`).
   - Local dev server running live at `http://localhost:3000/`.

---

## 3. Stage 8: Vercel + Supabase Backend Foundation Plan

### Target Architecture
A hybrid **Vite SPA + Vercel Serverless Functions (`/api/*`) + Supabase Backend**:
1. **Authentication Consolidation:**
   - Native Supabase Auth (`@supabase/supabase-js` / `@supabase/ssr`).
   - JWT tokens passed via `Authorization: Bearer <jwt>` or secure HTTP-only cookies.
   - `request.jwt.claim.sub` automatically populates PostgreSQL RLS contexts in migrations `00001` through `00003`.
2. **Server-Side Authorization & Multi-Tenant Isolation:**
   - Serverless route middleware resolves active user family memberships from `family_memberships`.
   - Route-level gating via `authorizeAccess(user, action, resource)`.
   - PostgreSQL RLS enforces zero cross-family leakage as secondary defense in depth.
3. **Server-Only Gemini Gateway:**
   - `GEMINI_API_KEY` stored exclusively in Vercel project environment secrets.
   - Zero exposure in client bundles or browser network requests.
   - Pre-flight deterministic safety classification (`classifyHealthIntent`).
   - Untrusted clinical text quarantine (`quarantineUntrustedText`).
4. **Presigned Direct Document Storage:**
   - Bypasses Vercel Serverless 4.5MB request body limit.
   - 2-step presigned flow: `/api/documents/upload-url` validates family membership, MIME type, and <=10MB size, then generates Supabase Storage presigned upload URL.
   - Download URLs enforce 15-minute (900s) TTL with family membership verification.
5. **Staged Implementation Phases:**
   - **Phase 8.1: Dependency Installation & Runtime Verification** — **COMPLETED**
     - Installed `@supabase/supabase-js` (^2.117.3), `@supabase/ssr` (^0.12.7), `@google/genai` (^2.28.0), and devDependency `@vercel/node` (^23.0.0).
     - Verified Node runtime (v24.11.1), npm (11.6.2), and lockfile preservation.
     - Strict typecheck passing (`tsc --noEmit`: 0 errors).
     - Vitest suite passing (15/15 test files, 88/88 tests passed).
     - Production build passing cleanly in 5.05s.
   - **Phase 8.2: Auth & Client Infrastructure Scaffolding** — **COMPLETED**
     - Authored `src/server/db/supabaseClient.ts` with `createUserScopedSupabaseClient()` (attaching JWT Bearer header to preserve PostgreSQL RLS) and protected `createServerAdminSupabaseClient()` (guarded against browser execution with explicit security exception).
     - Authored `src/server/auth/supabaseAuth.ts` with `authenticateSupabaseToken()` validating JWTs via official Supabase Auth (`getUser()`), failing closed on all missing/invalid/expired tokens, and querying active `family_memberships` under RLS.
     - Preserved existing `SessionUser` and `authorizeFamilyAccess` / `authorizeCaregiverAction` contracts without breaking changes.
     - Authored `tests/security/supabase-auth.test.ts` with 20 new tests (108/108 tests passing total).
     - Strict typecheck passing (`tsc --noEmit`: 0 errors). Production build passing in 5.13s.
   - **Phase 8.3: Core Serverless API Routes** — **COMPLETED**
     - Authored `api/auth/session.ts` to validate Supabase JWT tokens, return permitted user identity and active family memberships under RLS.
     - Authored `api/families/index.ts` to query authorized families and memberships under Postgres RLS with server-side authorization gating.
     - Authored `api/patients/[patientId].ts` enforcing UUID parameter validation, server-side family membership authorization, non-disclosing 404 on cross-family attempts, 403 on revoked memberships, and returning verified clinical facts without synthetic fallbacks.
     - Implemented `src/server/utils/apiResponse.ts` providing standardized error envelopes (`code`, `message`, `requestId`) and OWASP security headers.
     - Configured `vercel.json` rewrites and `vite.config.ts` dev server plugin (`apiDevServerPlugin`) for local and production operability.
     - Authored `tests/security/core-api-routes.test.ts` with 26 comprehensive security and negative tests (134/134 tests passing total).
     - Strict typecheck passing (`tsc --noEmit`: 0 errors). Production build passing in 5.12s.
   - **Phase 8.4: Document Storage & Presigned Upload Routes** — **COMPLETED**
     - Authored `api/documents/upload-url.ts` issuing presigned upload URLs (bypassing Vercel 4.5MB limit, enforcing 10MB limit and PDF/JPEG/PNG MIME restrictions, caregiver authorization, and scoped unguessable storage paths).
     - Authored `api/documents/confirm-upload.ts` verifying storage object existence, validating magic byte file signatures on server, enforcing idempotency against duplicate calls, and recording document metadata in pending-review state (`needs_review`) without auto-extraction.
     - Authored `api/documents/[documentId]/url.ts` issuing short-lived (15-min) signed read URLs for authorized family members.
     - Authored `supabase/migrations/00004_storage_upload_tickets.sql` defining pre-authorization upload tickets with PostgreSQL RLS policies.
     - Implemented `src/server/storage/storageTicketService.ts` for safe ticket lifecycle management.
     - Added local dev routing for all document endpoints in `vite.config.ts`.
     - Authored `tests/security/document-storage.test.ts` with 28 comprehensive security and negative tests (162/162 tests passing total).
     - Strict typecheck passing (`tsc --noEmit`: 0 errors). Production build passing in 5.46s.
   - **Phase 8.5: Ask AURA Serverless AI Gateway** — **COMPLETED**
     - Authored `api/ask.ts` implementing `POST /api/ask` using Vercel serverless conventions, authenticating every request via Supabase Auth and enforcing PostgreSQL RLS tenant isolation.
     - Enforced rate limiting via `SlidingWindowRateLimiter` (429 with `Retry-After` header) and input validation via `askAuraRequestSchema` (length 3..500 characters, UUID parameter).
     - Enforced deterministic medical safety pre-flight checks: acute emergency symptoms (chest pain, slurred speech, shortness of breath, heavy bleeding) receive immediate emergency protocol guidance (200 with `emergencyActionRequired: true`, dial 112) without calling LLM.
     - Strictly refused medication dosage changes, prescriptions, and diagnostic requests with safe alternatives (reviewing records, preparing clinician questions, Doctor Brief).
     - Integrated official `@google/genai` SDK (`GoogleGenAI`) in `src/server/ai/providers/geminiProvider.ts` with server-only `GEMINI_API_KEY` access, fail-closed handling on unconfigured/failing provider, and robust prompt quarantine against indirect prompt injection.
     - Grounded answers strictly in retrieved family records under RLS, explicitly distinguishing verified facts, extracted facts, unconfirmed facts, and treating historical prescriptions strictly as historical.
     - Added local dev routing for `/api/ask` in `vite.config.ts`.
     - Authored `tests/security/ask-aura-api.test.ts` with 26 comprehensive security and safety tests (188/188 tests passing total across 19 test files).
     - Strict typecheck passing (`tsc --noEmit`: 0 errors). Production build passing in 5.30s.
   - **Phase 8.6: Backend Automated Verification & Negative Security Tests** — **COMPLETED**
     - Authored 	ests/security/backend-verification-matrix.test.ts covering 36 comprehensive verification and negative security test cases across 7 critical test domains.
     - Tested cross-family tenant isolation across ALL 7 serverless API endpoints with 100% fail-closed non-disclosing 404/403 responses.
     - Tested authentication session revocation, expired tokens, malformed schemes, revoked membership states, and viewer vs caregiver privilege boundaries.
     - Tested storage ticket tampering, past-TTL ticket rejection, replay idempotency, magic byte verification (executable MZ, corrupted files, HTML/script injections), and file size limits (10 MiB limit).
     - Tested Ask AURA prompt injection quarantine, acute emergency escalation (chest pain, stroke / FAST protocol -> 112 emergency routing), medication adjustment refusal, missing record grounding, and provider failure fail-closed semantics (503 / 500).
     - Verified production-mode behavior when required environment variables are absent, and verified zero leak of SUPABASE_SERVICE_ROLE_KEY or GEMINI_API_KEY into the client production bundle.
     - Tested sliding window concurrent rate limiting boundaries, HTTP 429 response, and Retry-After headers.
     - Tested malformed inputs, oversized payloads (>500 chars), invalid UUID parameters, SQL injection resilience, and database failure isolation.
     - Full test suite passing: 20 test files, 224 tests passing (100% pass rate). Strict TypeScript check passing (	sc --noEmit: 0 errors). Production build passing in 5.23s.

    - **Phase 8.6 Security Remediation (Audit Findings Resolution)** — **COMPLETED**
      - **Finding 1: PostgreSQL SECURITY DEFINER Functions Hardened**
        - Inspected definitions and dependencies of `user_is_family_member()` and `user_can_edit_family()`.
        - Created forward-only migration `supabase/migrations/00005_security_hardening.sql` preserving immutability of migrations 00001–00004.
        - Pinned explicit immutable search path: `SET search_path = pg_catalog, public`.
        - Fully schema-qualified all referenced objects: `public.family_memberships`, `public.current_user_id()`, `pg_catalog.current_setting`.
        - Revoked EXECUTE privileges from `PUBLIC` on all security functions and granted strictly to `authenticated`, `service_role`, and `anon`.
        - Provided reproducible staging verification check in `supabase/tests/00005_security_hardening_verification.sql` simulating untrusted `evil` shadow schema attacks and demonstrating hijacking immunity.
        - Added automated code-level verification in `tests/security/sql-security-hardening.test.ts` (6 tests).
      - **Finding 2: Distributed Rate Limiting (Serverless & Ephemeral Memory Isolation)**
        - Replaced production reliance on process-local memory with a shared distributed rate limiter (`DistributedRateLimiter`).
        - Implemented stateless HTTP REST adapter `UpstashRedisRateLimiterAdapter` compatible with Vercel serverless functions without TCP socket exhaustion.
        - Implemented `MemoryRateLimiterAdapter` with controllable mock clock for deterministic local testing.
        - Enforced two separate, appropriately scoped tiers in `api/ask.ts`:
          - IP-level volumetric tier (`ask:ip:${ip}`, 30 req/min) evaluated pre-auth to thwart abusive traffic before token parsing.
          - Authenticated user quota tier (`ask:user:${userId}`, 15 req/min) evaluated post-auth to bound LLM token costs.
        - Implemented trusted proxy IP extraction in `getTrustedClientIp()`: trusts edge-injected `x-real-ip` when running in verified Vercel hosting (`VERCEL=1`), and discards client-supplied proxy headers when untrusted to prevent header spoofing bypasses.
        - Implemented strict fail-safe handling: on distributed outage, fails closed or strict degraded, never silently falling back to unlimited requests in production.
        - Added comprehensive tests in `tests/security/distributed-rate-limiting.test.ts` (14 tests).
      - **Finding 3: Storage Object Insertion Policy & Abandoned Upload Cleanup**
        - Inspected Supabase signed-upload semantics and replaced permissive `storage_insert_family_caregiver` policy on `storage.objects` with `storage_insert_ticket_authorized` in migration `00005`.
        - Enforced that storage object creation is restricted to clients possessing an active, unexpired, unconfirmed `upload_tickets` record matching the exact object name, uploader ID, and family caregiver permissions.
        - Designed and implemented safe cleanup for expired unconfirmed uploads (`cleanupAbandonedUploads` and SQL function `purge_expired_upload_tickets`).
        - Enforced strict safeguards: 24-hour safety grace period and immutable check against the core `documents` table (`NOT EXISTS (SELECT 1 FROM public.documents d WHERE d.storage_key = ut.storage_key)`) ensuring permanent patient records are never deleted.
        - Added negative test suite covering unauthorized direct uploads, arbitrary paths, cross-family attempts, expired upload permissions, and cleanup safeguards in `tests/security/storage-policy-negative.test.ts` (9 tests).
      - **Full Verification Status:**
        - All 253 automated tests passing across 23 test files (100% pass rate).
        - TypeScript strict check passing (`tsc --noEmit`: 0 errors).
        - Vite production build packaging cleanly in 5.09s.

### Unresolved Issues & Operational Constraints
- **Zero Secrets In Git / Workspace:** All Supabase and Gemini configurations continue to support local offline mock mode when environment variables are omitted.
- **External Cron Infrastructure:** The scheduled cleanup job for abandoned uploads (`purge_expired_upload_tickets`) is documented in `DEPLOYMENT_RUNBOOK.md` (e.g. pg_cron or Vercel Cron) and not provisioned in this phase.
- **Upstash Redis Provisioning:** Redis cluster credentials are documented but intentionally not provisioned in this remediation phase.

---

## 2. Stage 1 & 2 Execution Summary

### Completed Milestones
1. **Application Foundation & Strict TypeScript:**
   - React 19 + Vite + TypeScript (strict mode enabled with zero errors) + Tailwind CSS with calm healthcare tokens and Aceternity-inspired tactile cards, bento grids, and pill tabs.
2. **Synthetic Family Health Memory Store:**
   - Realistic multi-member dataset (`Sharma Family`: Ramesh, Sunita, Aarav) with verified allergies, active conditions, confirmed and historical medications, care contacts, and primary clinicians.
3. **Emergency Mode (≤10-Second Access):**
   - High-contrast, friction-free overlay accessible via persistent red emergency button.
   - 1-tap patient switching, verified allergies, blood group, confirmed medications, direct dial emergency contact (`Call 112`), and visible `Last verified` and `Last synced` timestamps.
4. **Prescription Reconciliation & Omission Safety Invariant:**
   - Distinct sections for Confirmed Current, Needs Confirmation, and Historical medications.
   - Prescriptions difference inspector enforcing that omission from a newer document strictly means *"Not listed in this document"*, never "discontinued".
5. **Document Staging & Human Review:**
   - Staging table review editor allowing caregivers to edit candidate extracted facts, promote them to active health records, or reject them.
6. **Ask AURA Evidence-Grounded Search:**
   - Conversational query interface with safety intent classifiers (potential emergency escalation with immediate call button, dosage change refusal, and record citations).
7. **Doctor Brief Generator:**
   - Print-optimized appointment summary with customizable category toggles and caregiver questions.
8. **Automated Verification:**
   - 12/12 unit and component tests passing in Vitest (`npm.cmd run test`).
   - TypeScript compiler check passing cleanly (`tsc --noEmit`).
   - Production bundle build passing cleanly in 5.96s (`npm.cmd run build`).
   - Local dev server running live at `http://localhost:3000/`.
