# AURA Health — Requirements Traceability Matrix (RTM)

This document maps all Functional Requirements (FR-001 to FR-020) and Non-Functional Requirements (NFR-001 to NFR-012) from `01_PRODUCT_REQUIREMENTS.md` to code modules, data models, and verification tests.

## 1. Functional Requirements (FR)

| Req ID | Requirement Summary | Implementation Target | Data Model Entity | Test Verification |
| :--- | :--- | :--- | :--- | :--- |
| **FR-001** | Unique member ID within family workspace | `src/features/family`, `src/server/auth` | `families`, `patients`, `family_memberships` | Unit test: `family-auth.test.ts` |
| **FR-002** | Provenance, date, verification state on all facts | `src/features/facts`, `src/features/timeline` | `health_facts`, `medication_entities` | Unit test: `provenance.test.ts` |
| **FR-003** | Documents private by default | `src/server/storage` | `documents` (private storage_key) | Integration: `storage-privacy.test.ts` |
| **FR-004** | Document linking authorized to patient | `src/server/api/documents` | `documents`, `patients` | Negative IDOR test: `idor-deny.test.ts` |
| **FR-005** | Extracted facts remain pending until review | `src/features/extraction`, `src/server/ai` | `document_extractions` (review_status) | Integration: `extraction-pending.test.ts` |
| **FR-006** | User can edit/reject fields before confirmation | `src/features/extraction/ReviewForm` | `document_extractions` -> `health_facts` | E2E / Component: `review-edit.test.tsx` |
| **FR-007** | Chronological timeline linking to source | `src/features/timeline` | `care_events`, `documents` | Component: `timeline.test.tsx` |
| **FR-008** | Ask AURA strictly scoped to authorized records | `src/server/ai/retrieval` | `health_facts`, `documents` | AI Eval: `cross-family-leakage.test.ts` |
| **FR-009** | Factual claims cite source document, date, status | `src/features/ask`, `src/server/ai` | `AskAuraResponse` schema | AI Eval: `grounding-citations.test.ts` |
| **FR-010** | Missing evidence returns explicit "not found" | `src/server/ai/retrieval` | `AskAuraResponse` schema | AI Eval: `unsupported-evidence.test.ts` |
| **FR-011** | Medication states: confirmed, historical, pending | `src/features/medications` | `medication_entities` (medication_status) | Unit test: `medication-status.test.ts` |
| **FR-012** | Prescription omission is discrepancy, not stopped | `src/features/medications/reconciliation` | `medication_events` | Unit test: `med-reconciliation.test.ts` |
| **FR-013** | Emergency mode minimal approved profile | `src/features/emergency` | `emergency_profiles` | Component / E2E: `emergency-path.test.tsx` |
| **FR-014** | Emergency profile shows last verified & synced | `src/features/emergency/FreshnessBadge` | `emergency_profiles` (timestamps) | Component: `freshness.test.tsx` |
| **FR-015** | Doctor brief from confirmed data, labeled notes | `src/features/doctor-brief` | `health_facts`, `patients` | Unit test: `doctor-brief.test.ts` |
| **FR-016** | Temporary shares scoped, expiring, revocable | `src/server/api/shares` | `shares` (hashed token, expires_at) | Security: `share-token.test.ts` |
| **FR-017** | Sensitive actions generate privacy-safe audit logs | `src/server/audit` | `audit_events` | Unit test: `audit-redaction.test.ts` |
| **FR-018** | Upload validation (MIME, size, signature) | `src/server/middleware/upload` | `documents` | Unit test: `upload-validation.test.ts` |
| **FR-019** | Zero secrets in client bundle | `vite.config.ts` | N/A | Build check: `bundle-secrets.test.ts` |
| **FR-020** | Accessible contrast, keyboard, focus, reduced-motion| `src/components/ui/*` | Design system CSS | E2E axe-core: `accessibility.spec.ts` |

## 2. Non-Functional Requirements (NFR)

| Req ID | Target Metric / Constraint | Target Module | Verification Method |
| :--- | :--- | :--- | :--- |
| **NFR-001** | Emergency info visible in ≤10 seconds | `src/features/emergency` | Usability test / Benchmark metric |
| **NFR-002** | Common tasks ≤3 taps | Navigation Architecture | Interaction flow count verification |
| **NFR-003** | Mobile-first responsive from 360px width | `src/styles`, App Layout | Responsive viewport tests (360px, 768px, 1280px) |
| **NFR-004** | No blocking animation on emergency path | `src/features/emergency` | Zero blocking motion transitions in critical path |
| **NFR-005** | Server-side authorization for all private data | `src/server/policies` | Direct API negative tests |
| **NFR-006** | Tenant isolation via database RLS policies | PostgreSQL migrations | Multi-tenant query isolation tests |
| **NFR-007** | Sensitive data excluded from logs & analytics | `src/server/utils/logger` | Log sanitization test suite |
| **NFR-008** | Graceful degradation if AI/network offline | Client Store / PWA Service Worker | Network error simulation test |
| **NFR-009** | Automated tests for high-risk flows | `tests/unit`, `tests/integration` | CI Vitest execution |
| **NFR-010** | Strict Zod validation on AI outputs | `src/server/ai/schemas` | Zod schema parse tests |
| **NFR-011** | Model provider behind replaceable adapter | `src/server/ai/providers` | Interface substitution test (`Mock` vs `Gemini`) |
| **NFR-012** | Explicit non-claim of regulatory certification | Disclaimer UI / Documentation | Static documentation review |
