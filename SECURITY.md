# Security Policy — AURA Health 2.0

## 1. Supported Versions

Security updates are actively maintained for the following versions:

| Version | Supported |
| :--- | :---: |
| `v0.1.x-alpha` | Yes |
| `< 0.1.0` | No |

---

## 2. Reporting a Vulnerability

AURA Health 2.0 handles family health information. We take security and privacy seriously.

If you discover a security vulnerability, **do not open a public issue.**

Please report security issues via email to:
**security@aurahealth.org** (or your designated security contact).

Include the following in your report:
- Description of the vulnerability.
- Steps to reproduce or proof-of-concept.
- Potential impact on tenant isolation or patient privacy.
- Any suggested remediations.

We will acknowledge receipt of your report within 48 hours and provide an assessment and timeline for a patch.

---

## 3. Security Invariants for Contributors

When submitting pull requests, ensure adherence to our core security invariants:
1. **Zero Client Secrets:** The Supabase `service_role` key must **never** be loaded into frontend client bundles.
2. **Tenant Isolation:** All database tables must have Row-Level Security active, validated through `public.user_is_family_member()`.
3. **Fail-Closed Principle:** Unauthenticated or unauthorized calls must fail closed immediately.
4. **Synthetic Data Only:** Under no circumstances should real personal health information (PHI) or real patient records be committed to the repository.
