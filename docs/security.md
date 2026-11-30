# AURA Health 2.0 — Security & Privacy Architecture

## 1. Threat Model & Tenant Isolation

AURA Health 2.0 manages sensitive family clinical information. The platform uses a multi-layered security defense:

1. **Database Row-Level Security (RLS):** All 16 relational tables in PostgreSQL have Row-Level Security active. Access is checked on every query via `public.user_is_family_member(family_id)`.
2. **Strict Fail-Closed Behavior:** Missing tokens, unconfirmed sessions, expired credentials, or unmapped family IDs fail closed immediately.
3. **Defense-in-Depth:** Application-level tenant checks (`verifyUserFamilyMembership`) execute before database mutations, accompanied by PostgreSQL RLS enforcement at the storage layer.

---

## 2. File Upload & Storage Security

All medical records (PDFs, images) are stored in the private Supabase bucket `aura-health-documents`.

- **Direct Presigned Upload Tickets:** Direct client uploads require a server-issued upload ticket with a strict 900-second (15-minute) expiry.
- **Magic Bytes Validation:** Uploaded binaries are inspected at the byte level to prevent MIME-spoofing and executable script uploads (rejects Windows PE, ELF, HTML, scripts).
- **Storage Key Isolation:** Keys follow `<familyId>/<patientId>/<documentId>_<filename>`. Cross-tenant retrieval attempts are rejected with HTTP 403 Forbidden.
- **Short-Lived Signed URLs:** Download links are signed with a maximum 900-second expiration.

---

## 3. Database Function Security (CWE-426 Defense)

Helper functions that execute with elevated permissions (`SECURITY DEFINER`) enforce strict security controls:
- **Locked Search Path:** Every helper defines `SET search_path = pg_catalog, public` to prevent search-path hijacking attacks.
- **Least-Privilege Execution:** Execute privileges on `user_is_family_member(uuid)` are granted strictly to `authenticated` and `service_role`. Execution is revoked from `PUBLIC` and `anon`.
- **Null Safety:** Input values are verified; null inputs return `FALSE` immediately.

---

## 4. Privacy & Data Protection Compliance

- **DPDPA / HIPAA Alignment:** All caregiver actions, document promotions, and data modifications produce immutable audit events in `audit_events`.
- **Zero Real PHI in Repository:** All repository demonstration records, profiles, and test cases use synthetic data only (e.g., Ramesh Rao, Siddharth Sharma).
- **Expiring Clinician Share Links:** The Doctor Brief share links utilize cryptographically secure 48-hour expiring tokens, revokable by the caregiver at any time.
