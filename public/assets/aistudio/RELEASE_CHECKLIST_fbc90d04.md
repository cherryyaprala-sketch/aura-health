# AURA Health — Controlled Beta Release Checklist (Pre-Deployment Audit)

This checklist records the pre-deployment infrastructure verification results, reconciling documentation claims against actual code implementation.

---

## 1. Release Gate Verification Matrix

| Release Gate Domain | Requirement & Scope | Status | Evidence & Code Reality |
| :--- | :--- | :---: | :--- |
| **1. Auth & Server Authorization** | Strict JWT HMAC SHA-256 session tokens, timing-safe checks, deny-by-default server guards. | **VERIFIED** | `tests/security/session-auth.test.ts` (8/8 passed), `sessionAuth.ts`. Verified in isolated test environment with synthetic users. |
| **2. Cross-Family Isolation (Logic)** | Server-side deny-by-default family tenant boundary scoping. | **VERIFIED** | `tests/security/authorization-negative.test.ts` (4/4 passed). Logic rejects foreign family access. Cross-family isolation verified on live local Supabase storage in `tests/integration/real-service-verification.test.ts`. |
| **3. Database Architecture (Supabase)** | Application connects to live Supabase PostgreSQL database. | **LOCAL ONLY / NOT DEPLOYED** | **Reality:** The frontend currently operates **100% in-memory via React state** (`syntheticFamily.ts`). `@supabase/supabase-js` is not installed or imported in the React app. Migrations 00001–00007 are applied strictly to the local Docker database container (`supabase_db_agents`), not to any hosted/remote project. |
| **4. Database Migrations (SQL Files)** | Migrations 00001 through 00007 exist, are syntactically valid, ordered properly, and applied locally. | **VERIFIED (Local Stack)** | All 7 SQL files exist in `supabase/migrations/` (00001–00007), covering initial schema, RLS, storage policies, upload tickets, security hardening, atomic upload confirmation, and service-role RPC restrictions. Applied and verified in local PostgreSQL container (`supabase_db_agents`). |
| **5. Remote Migration Execution** | Migrations executed on live hosted Supabase instance. | **NOT TESTED / DEFERRED** | Deliberately not executed per safety instructions (requires user approval and live project credentials; testing conducted strictly on local Supabase container). |
| **6. Private Document Uploads** | Magic byte validation (`%PDF`, `FF D8 FF`, `89 50 4E 47`), 10MB limit, scoped UUID paths, 15-min HMAC signed URLs, service-role atomic confirmation with actual byte size. | **VERIFIED** | `tests/security/upload-validation.test.ts` (6/6 passed), `tests/security/atomic-confirm-upload.test.ts` (18/18 passed), `storageService.ts`, `confirm-upload.ts`. Verified in local test runner and live local Supabase storage test. |
| **7. Data Export & Deletion** | Bulk JSON export with SHA-256 checksum; Right-to-be-Forgotten deletion with owner confirmation phrase. | **VERIFIED** | `tests/security/data-lifecycle.test.ts` (8/8 passed), `dataLifecycleService.ts`. |
| **8. Privacy Consent Gating** | User consent collected, persisted, and gates access to application features. | **FAILED** | **Reality:** `PrivacyConsentModal.tsx` exists as a standalone component, but is **NOT rendered in `App.tsx`**. Acceptance is not persisted, and users currently have unhindered access to all views. Presence of the modal does not constitute compliance. |
| **9. AI Evidence Grounding & Safety** | Emergency bypass (`Call 112`), prescribing refusal, prompt injection defense (20 attack vectors quarantined), citations. | **VERIFIED** | `tests/ai-evals/safety-intents.test.ts` (19/19 passed), `tests/ai-evals/prompt-injection.test.ts` (8/8 passed). Tested with synthetic fixtures and deterministic mock provider. |
| **10. Emergency Mode & Freshness** | ≤10s friction-free access, 1-tap member switch, direct dial `Call 112`, stale data (>180d) warning pill, offline cache worker. | **VERIFIED** | `tests/component/emergency.test.tsx` (4/4 passed), `freshness.test.ts` (4/4 passed), `service-worker.test.ts` (4/4 passed). |
| **11. Environment Variable Integration** | `SESSION_SECRET`, `GEMINI_API_KEY`, `DATABASE_URL` verified against usage. | **VERIFIED** | `SESSION_SECRET` is used with dev fallback. `GEMINI_API_KEY` is optional with mock fallback. `DATABASE_URL` is **not consumed** by application code. |
| **12. Security Headers & Rate Limiting** | CSP, HSTS, X-Frame DENY headers, sliding-window rate limiting. | **VERIFIED (Local Emulator)** | `tests/security/security-middleware.test.ts` (5/5 passed), `securityHeaders.ts`, `rateLimiter.ts`. Rate limiter verified locally via Upstash HTTP loopback emulator; standalone native Redis daemon (port 6379) test was skipped. |
| **13. Accessibility & Structure** | WCAG AA contrast (≥4.5:1), keyboard ESC dismissal, dialog semantics, assertive live regions, mobile 360px+ responsive shell. | **VERIFIED** | `tests/component/accessibility.test.tsx` (3/3 passed), `app.test.tsx` (3/3 passed). |

---

## 2. Beta Release Recommendation

- **Current Status:** **NO-GO FOR PRODUCTION / LIVE DEPLOYMENT; VERIFIED FOR LOCAL SYNTHETIC DEMO**
- **Blockers Before Live Deployment:**
  1. Frontend is an in-memory synthetic app; live Supabase client (`@supabase/supabase-js`) is not yet integrated.
  2. `PrivacyConsentModal.tsx` is not wired into `App.tsx` and does not persist consent.
  3. Supabase migrations must be executed against a real remote hosted project by the operator (currently applied strictly to local development container).
  4. Standalone Redis daemon test was skipped; live cloud Redis cluster is unconfigured.
  5. All verification (310 passed, 1 skipped) was performed in a local sandbox; no cloud hosting or production infrastructure has been provisioned or deployed.
