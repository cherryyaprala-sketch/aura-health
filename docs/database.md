# AURA Health 2.0 — Database Architecture & Schema Reference

## 1. Relational Entity Overview

The AURA Health 2.0 database is structured around family workspaces and clinical memory entities:

| Table Name | Primary Key | Description | RLS Policy |
| :--- | :--- | :--- | :---: |
| `families` | `id (UUID)` | Family workspace tenant record | Active |
| `family_memberships` | `id (UUID)` | User-to-family authorization link (`owner`, `caregiver`, `member`, `viewer`) | Active |
| `profiles` | `id (UUID)` | Caregiver user profile linked to `auth.users` | Active |
| `patients` | `id (UUID)` | Clinical patient record within a family | Active |
| `emergency_contacts` | `id (UUID)` | Primary and secondary ICE contacts | Active |
| `emergency_profiles` | `id (UUID)` | Crisis mode cache state and verification timestamps | Active |
| `documents` | `id (UUID)` | Ingested medical records and storage references | Active |
| `document_extractions` | `id (UUID)` | AI extraction candidate staging area | Active |
| `medication_entities` | `id (UUID)` | Active and historical prescriptions with normalized names | Active |
| `medication_events` | `id (UUID)` | Prescription omission audit log and status transitions | Active |
| `health_facts` | `id (UUID)` | Clinical facts (allergies, chronic conditions, labs) | Active |
| `care_events` | `id (UUID)` | Longitudinal chronological care events | Active |
| `upload_tickets` | `document_id (UUID)` | Pre-signed upload authorization tickets | Active |
| `shares` | `id (UUID)` | Expiring 48h clinician share links | Active |
| `audit_events` | `id (UUID)` | Immutable privacy and compliance log | Active |
| `user_consents` | `id (UUID)` | Caregiver DPDPA consent records | Active |

---

## 2. Helper Functions & Permissions

### `public.user_is_family_member(family_id UUID) -> BOOLEAN`
- **Security Mode:** `SECURITY DEFINER`
- **Search Path:** `SET search_path = pg_catalog, public`
- **Privileges:** Granted strictly to `authenticated` and `service_role`. Revoked from `PUBLIC` and `anon`.
- **Purpose:** Used in table RLS policies to verify that the active session (`auth.uid()`) belongs to `family_id`.

### `public.user_can_edit_family(family_id UUID) -> BOOLEAN`
- **Security Mode:** `SECURITY DEFINER`
- **Privileges:** Granted to `authenticated` and `service_role`.
- **Purpose:** Verifies that the authenticated caller holds an `owner` or `caregiver` role before permitting data mutations.

---

## 3. Migration Sequence

The migration scripts in `supabase/migrations/` must be executed sequentially:
1. `00001_initial_schema.sql` — Base relational schema, constraints, and enums.
2. `00002_helper_functions_and_security.sql` — Security definer helper functions and initial execute grants.
3. `00003_row_level_security.sql` — Row-level security policies across all 16 tables.
4. `00004_storage_security.sql` — Private document bucket and storage policies.
5. `00005_remediate_sec_aura_01_membership_authorization.sql` — Historical baseline remediation for membership authorization.
6. `00006_remediate_sec_aura_01_membership_authorization.sql` — Production-reconciled forward-only migration remediating SEC-AURA-01, resolving helper function EXECUTE permissions, and reconciling policy drift.
