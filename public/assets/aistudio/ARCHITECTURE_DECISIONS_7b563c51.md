# AURA Health — Architecture Decisions Records (ADR)

## ADR-001: Framework and Client Runtime Selection
- **Status:** Accepted
- **Context:** Need a responsive, mobile-first PWA that loads in <2 seconds, supports offline emergency caching, and enforces a strict physical boundary between client code and server-side AI/storage secrets.
- **Decision:** React 19 + TypeScript + Vite + Tailwind CSS with dedicated Node/Express API Server.
- **Consequences:** Eliminates risks of SSR credential leakage; enables seamless Service Worker PWA caching for Emergency Mode; delivers sub-second HMR and instant Vitest testing.

## ADR-002: Visual System & Aesthetic Direction
- **Status:** Accepted
- **Context:** The product must feel calm, human, editorial, and trustworthy (not a generic AI startup template, no neon blobs, no fake health scores). The user also provided https://ui.aceternity.com/components as a modern design reference.
- **Decision:** Combine warm editorial healthcare tokens (`#F7F7F4` background, `#176B61` deep teal, `#1E2725` charcoal) with Aceternity-inspired tactile cards, bento grids, subtle border highlights (`border-neutral-200/80`), and refined pill tabs. Emergency mode strictly adopts high-contrast red (`#DC2626`) with zero distracting animations.
- **Consequences:** Creates a state-of-the-art, premium first impression while adhering strictly to healthcare accessibility and clarity.

## ADR-003: Human-in-the-Loop Extraction Staging
- **Status:** Accepted
- **Context:** OCR and multimodal AI models can hallucinate dosages, misread handwriting, or invent allergies.
- **Decision:** Extracted records are saved strictly to a staging table (`document_extractions`) with status `pending_review`. Extracted fields are never written to `health_facts` or `medication_entities` without explicit user review, edit, and confirmation.
- **Consequences:** Eliminates false clinical records in patient health identities.

## ADR-004: Medication Reconciliation & Prescription Omission
- **Status:** Accepted
- **Context:** When a patient receives a new prescription that omits a medication listed on a previous prescription, naive systems mark the drug as "discontinued." In clinical reality, prescriptions often only cover acute or specialty medications, or the physician simply did not re-list all chronic drugs.
- **Decision:** An omission from a newer document is strictly classified as *"Not listed in this document"* and flagged as a possible discrepancy for human review, never automatically changing active status.
- **Consequences:** Prevents dangerous accidental medication discontinuations.

## ADR-005: AI Provider Abstraction (`HealthAIProvider`)
- **Status:** Accepted
- **Context:** We need to support local offline synthetic evaluations and development without incurring costs or leaking patient data, while allowing a seamless transition to Google Gemini Flash/Pro when configured.
- **Decision:** Define a server-side `HealthAIProvider` interface. Ship with a built-in deterministic `MockHealthAIProvider` for all local tests, and a `GeminiHealthAIProvider` that activates only when `GEMINI_API_KEY` is present.
- **Consequences:** 100% deterministic testing, zero external data leakage during development.

## ADR-006: Authentication System Consolidation — Adoption of Supabase Auth
- **Status:** Proposed (Ready for Backend Foundation Implementation)
- **Context:** The prototype codebase contained a custom HMAC SHA-256 session token generator (`SessionAuthService`) alongside three PostgreSQL migrations explicitly structured around native Supabase Auth (`request.jwt.claim.sub`, `auth.role()`, and `auth.users`). Running both would create an architectural conflict: custom HMAC tokens cannot be passed to Supabase PostgREST or Supabase Storage RLS, which would require bypassing RLS using the master `service_role` key.
- **Decision:** Standardize on Supabase Auth natively as the single source of truth for user identities, JWTs, and session lifecycle. Retire the standalone HMAC session token minter. Map the verified Supabase JWT user (`sub`) to family memberships via the relational `family_memberships` table, preserving the existing `SessionUser` and role-based authorization policies (`authorization.ts`).
- **Consequences:** Eliminates competing authentication systems. Leverages Supabase Auth's battle-tested token refresh and passwordless/OAuth flows. Guarantees that all RLS policies in `00002_row_level_security.sql` and `00003_storage_security.sql` execute with native user context rather than insecure service role bypasses.

## ADR-007: Vercel Serverless Architecture & Presigned Direct Document Uploads
- **Status:** Proposed (Ready for Backend Foundation Implementation)
- **Context:** The target hosting environment is Vercel + Supabase. Vercel Serverless Functions impose a 4.5MB request body size limit and 10s–60s execution timeouts. Requirement NFR-018 specifies up to 10MB medical document uploads (multi-page PDF records, lab scans). Uploading 10MB files directly through a Vercel serverless function body would fail with HTTP 413 (Payload Too Large).
- **Decision:** Use Vercel Serverless API routes (`/api/*`) for auth session resolution, metadata CRUD, Ask AURA AI queries, and extraction orchestration. Implement a two-step direct presigned upload pattern for medical files:
  1. Client calls `POST /api/documents/upload-url` with file metadata (filename, size <= 10MB, mimeType).
  2. Server verifies patient authorization, validates size & mime constraints, and generates a short-lived signed upload URL directly to Supabase Storage `aura-health-documents`.
  3. Client uploads the raw binary directly to Supabase Storage via `PUT/POST`.
  4. Client notifies `POST /api/documents/confirm-upload` to record the document and trigger async staging.
- **Consequences:** Avoids Vercel body size limits and function execution timeouts, avoids double-hop bandwidth, and enforces strict authorization and size limits.
