# AURA Health — Known Limitations & Architectural Scope (Pre-Deployment Audit)

## 1. Clinical Safety Boundaries
- **No Diagnostic Capability (NFR-012):** AURA is a health memory organizer and retrieval tool, not a diagnostic engine. It does not calculate disease risk scores or suggest medical treatments. All medical inquiries require consultation with licensed healthcare professionals.
- **No Automated Dosage Adjustments:** AURA strictly refuses to recommend modifying medication doses, starting new pharmaceuticals, or stopping prescribed regimens.
- **Prescription Omission Invariant (FR-012):** AURA explicitly treats omission from a newer prescription note as "not listed on this note," requiring clinician verification before any conclusion of drug cessation.
- **Mandatory Human Verification Gate (FR-005):** OCR and AI extractions remain provisional in staging until reviewed and confirmed by an authorized family caregiver.

## 2. Technical & Architectural Reality in Current State
- **Database Architecture:** The frontend application currently operates **entirely in-memory via React state** initialized with synthetic fixtures (`src/data/syntheticFamily.ts`). It does **NOT** yet contain a live Supabase client, `@supabase/supabase-js`, or PostgreSQL driver in the React codebase. The 7 migration files in `supabase/migrations/` (00001 through 00007) are applied locally to the containerized Supabase PostgreSQL database (`supabase_db_agents` on port 54322), but have **NOT** been applied to any remote or hosted Supabase project.
- **Environment Variables:**
  - `DATABASE_URL` is **not consumed by application code**; it is only documented for future server/database deployment.
  - `SESSION_SECRET` is used in `sessionAuth.ts` with a local dev fallback.
  - `GEMINI_API_KEY` is optional in `geminiProvider.ts`, falling back to `MockHealthAIProvider` when omitted.
- **Consent Modal Status:** `PrivacyConsentModal.tsx` exists and renders correctly, but is currently **standalone and not wired into `App.tsx`**. Acceptance is not persisted (no localStorage or database record), and users can access all features without seeing the modal. The presence of the modal does not constitute legal or clinical consent compliance in the current build.
- **Synthetic Data Baseline:** All testing and local evaluation run strictly on synthetic multi-member fixtures (`The Sharma Family`) to guarantee zero patient data leakage.
- **Offline Emergency Cache:** Service Worker pre-caches the critical emergency shell (`/sw.js`) for rapid discovery (≤10s path) under degraded connectivity, but live cloud updates require an active internet connection.
- **Standalone Redis Daemon:** The standalone native Redis engine test (port 6379) is skipped in local testing; rate limiting is validated locally via the loopback HTTP emulator.
- **Testing & Deployment Scope:** All testing (310 passed, 1 skipped) was performed strictly against the local development environment. No hosted Supabase instance or production deployment infrastructure has been provisioned or connected.
- **Local Version Control:** Git command-line utility is currently not registered in the system PATH; repository versioning is tracked locally.
