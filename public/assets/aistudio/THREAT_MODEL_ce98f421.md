# AURA Health — Application Threat Model

## 1. System Assets & Sensitivity
- **Tier 1 (Highest Sensitivity):** Patient health records (allergies, medical conditions, medications, lab values, doctor visit notes).
- **Tier 2:** Medical document files (original uploaded PDFs, camera scans, discharge summaries).
- **Tier 3:** Family relationships, guardian assignments, emergency contact telephone numbers.
- **Tier 4:** Authentication sessions, CSRF tokens, temporary share tokens, upload tickets.

## 2. Threat Actors & Vectors
1. **Malicious Authenticated Family Member:** Attempts to elevate privileges (e.g. `viewer` attempting to delete or edit records, or upload unauthorized documents).
2. **External Tenant (Cross-Family Attacker):** Attempts BOLA / IDOR attacks by mutating `family_id` or `patient_id` in API calls or storage keys.
3. **Database Schema Hijacker (Search Path Injection):** Attempts to override SQL object resolution in `SECURITY DEFINER` functions by creating untrusted schemas or manipulating `search_path`.
4. **Volumetric & Distributed DoS Attacker:** Attempts to exhaust serverless compute, abuse costly Gemini LLM tokens, or bypass process-local rate limiters across concurrent lambda invocations.
5. **Storage Direct Insertion Attacker:** Attempts direct insertion into private Supabase Storage buckets, bypassing API pre-authorization, MIME checks, and size validation.
6. **Malicious Document Injection:** Malicious PDF containing prompt-injection payloads designed to override system prompt rules and leak other patients' records.
7. **Network Snooper / Man-in-the-Middle:** Tries to intercept unencrypted traffic or stale tokens.
8. **Physical Device Finder / Shared Device User:** Tries to view emergency profiles or full medical vaults on a lost, stolen, or shared household device.

## 3. Threat Mitigation Controls

| Threat | Impact | Technical Control & Mitigation |
| :--- | :--- | :--- |
| **BOLA / IDOR** | Severe (Cross-family breach) | Server derives authority strictly from verified Supabase JWT (`sub`). PostgreSQL RLS policies enforce tenant boundaries on 100% of tables via `user_is_family_member()`. |
| **Search-Path Hijacking in Security Definer Functions** | Critical (Privilege Escalation / DB Takeover) | Hardened in `00005_security_hardening.sql`: All `SECURITY DEFINER` functions (`user_is_family_member`, `user_can_edit_family`, `current_user_id`) explicitly pin `SET search_path = pg_catalog, public`, schema-qualify all referenced tables (`public.family_memberships`), and revoke `EXECUTE` privileges from `PUBLIC`. Verified via staging test suite against shadow schema attacks. |
| **Distributed Denial of Service & LLM Cost Abuse** | High (Service disruption & runaway compute cost) | Multi-tiered distributed rate limiter (`DistributedRateLimiter`) backed by Upstash Redis (stateless HTTP REST). Separate tiers: volumetric IP tier (30 req/min) enforced pre-auth, and per-user quota (15 req/min) enforced post-auth. In outages, fails safe (`fail-closed` or tight degraded limit) and strictly prevents silent unlimited requests in production. |
| **IP Spoofing Rate Limit Bypass** | Medium (Rate limiter circumvention) | `getTrustedClientIp()` validates hosting environment. In Vercel (`VERCEL=1`), prefers edge-injected immutable `x-real-ip`. Discards client-supplied proxy headers when running outside verified hosting boundaries to prevent header manipulation bypasses. |
| **Direct Storage Insertion & Bucket Pollution** | High (Storage quota abuse / unverified files) | Hardened in `00005_security_hardening.sql`: Permissive `storage_insert_family_caregiver` policy replaced by `storage_insert_ticket_authorized`. Direct uploads are blocked unless an active, unconfirmed, unexpired pre-authorization ticket exists for the exact storage key with matching uploader and caregiver permissions. |
| **Abandoned Upload File Accumulation** | Medium (Storage pollution & orphaned data) | Automated safe cleanup design (`cleanupAbandonedUploads` / `purge_expired_upload_tickets`). Enforces 24-hour safety grace period and STRICT invariant: NEVER deletes any storage key present in the core `documents` table (`NOT EXISTS (SELECT 1 FROM documents d WHERE d.storage_key = ut.storage_key)`). |
| **Client-Side AI Key Exposure** | Critical (Credential theft / abuse) | `GEMINI_API_KEY` is restricted exclusively to Vercel Serverless environment variables. Zero client-side AI SDK calls; browser queries `/api/ask` proxy only. |
| **Document Prompt Injection** | High (Safety bypass) | Documents are parsed purely as data. System prompt strictly isolates document text as untrusted context via `quarantineUntrustedText()`. Model has zero direct SQL or tool execution capability. Output is strictly validated against Zod schema. |
| **Malicious File Upload & SSRF** | High (Server compromise) | Upload allowlist: `application/pdf`, `image/jpeg`, `image/png`. Max size 10MB. Magic byte signature verification. Presigned upload URLs avoid Vercel 4.5MB limits and prevent server filesystem storage. |
| **Unauthorized Document Access** | Severe (PII / Health data breach) | Storage bucket `aura-health-documents` is strictly private (`public = false`). Direct reads require 15-minute time-limited signed URLs generated after checking family membership. |
| **Public Link Enumeration** | High (Unauthorized access) | Share links use 256-bit cryptographically random tokens stored as SHA-256 hashes. Time-limited expiry (default 48 hours). Immediate revocation endpoint. |
| **PII in Logs / Crash Reports** | High (Privacy violation) | Structured logging utility with automated redaction regex for names, medications, conditions, and auth tokens. |
| **Shared Device Exposure** | Medium | Emergency Mode caches only an allowlisted minimal profile (Allergies, Meds, Contacts) with explicit opt-out. Full health history requires active authenticated session. |

---

## 4. Vercel Serverless & Supabase Security Architecture
1. **Stateless API Gateway:** Vercel functions execute in isolated ephemeral containers. No long-lived credentials or user health records are retained in function memory across invocations.
2. **Dual-Layer Defense:**
   - **Layer 1 (Application Route Gate):** In `/api/*`, the server checks user session and role (`owner`, `caregiver`, `member`, `viewer`) via `authorizeAccess()`.
   - **Layer 2 (PostgreSQL Engine Gate):** In Supabase Postgres, queries run with the user's JWT context. Even if an application route bug occurs, Postgres RLS blocks cross-family rows at the database engine level.
3. **Emergency Safeguards:** The AI gateway deterministically evaluates emergency queries in <1ms without calling external LLM APIs, returning immediate EMS escalation instructions.
4. **Fail-Closed Distributed Rate Limiting:** High-cost gateways (Ask AURA `/api/ask`) enforce distributed rate limits backed by Upstash Redis via REST. Fail-safe degradation policy ensures no request spike can exhaust resources during infrastructure degradation.
