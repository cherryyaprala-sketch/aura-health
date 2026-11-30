# Changelog — AURA Health 2.0

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0-alpha] - 2026-11-23

### Added
- **Dual-Mode Runtime Architecture:** Support for Offline Synthetic Demonstration (zero-key) and Authenticated Supabase Cloud.
- **Family Workspace & Patient Management:** Creation and editing of family members, emergency profiles, ICE contacts, and primary care providers.
- **Emergency Mode:** High-contrast AAA crisis overlay with 1-tap ICE contact calling, 112 emergency routing, and offline medical profile caching.
- **Clinical Safety Engine:** Prescription Omission Safety Invariant detection, red-flag emergency classification, and grounded Ask AURA answers.
- **Private Document Intake Pipeline:** Magic bytes file inspection, direct presigned upload tickets, and 900-second signed URL download expirations.
- **Human-in-the-Loop Extraction Staging:** Document extractions staged in `document_extractions` with field-by-field acceptance, editing, or rejection.
- **Concurrency & Idempotency Safeguards:** In-process Promise mutex locks on draft promotion and natural key deduplication.
- **Automated Regression Suite:** 216 automated tests covering unit, clinical safety, document security, and RLS tenant boundaries.

### Fixed
- **Legacy Fallback Leakage:** Removed silent fallback to `'fam-rao'` in `resolveActiveFamilyId()`, ensuring authenticated paths fail closed.
- **Tenant Auto-Provisioning:** Automatic initialization of `Caregiver Family` workspace and owner membership on empty accounts.
- **Security Definer Function Hardening:** Resolved PostgreSQL 42501 function permission errors by providing hardened `user_is_family_member()` migration with fixed search path.
