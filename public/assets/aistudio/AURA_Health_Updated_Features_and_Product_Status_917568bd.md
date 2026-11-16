# AURA Health

## Updated Features & Product Status Document

**Tagline:** Your family's health, remembered.\
**Prepared:** 16 November 2026\
**Document type:** Working product document

> **Product purpose**\
> AURA Health is designed as a family health memory and
> care-coordination platform. It helps people organize health documents,
> retain important health facts, understand medication information from
> records, and coordinate access with trusted family caregivers. It is
> not intended to diagnose or prescribe treatment.

------------------------------------------------------------------------

# 1. Product vision and principles

AURA Health aims to give a family a dependable, organized memory of its
health information---so records can be captured once, revisited over
time, and understood more easily when care decisions arise.

**Core product promise:**\
**Capture once. Remember continuously. Understand instantly. Act
safely.**

### Product principles

-   **Family-first organization:** Health information is organized
    around a family and its individual members.
-   **Evidence-aware information:** Distinguish what a record says from
    what a person has confirmed.
-   **Human confirmation:** Extracted information remains reviewable; AI
    does not silently turn uncertain text into confirmed health facts.
-   **Privacy by design:** Family and document access must be enforced
    by backend authorization, not only by hiding UI controls.
-   **Safety over automation:** AURA supports understanding and
    organization; it does not diagnose, prescribe, or change medication
    doses.
-   **Clear uncertainty:** Missing information must not be interpreted
    as proof that a condition or medication does not exist.

# 2. Main feature areas

## 2.1 Caregiver authentication and account

-   Email-and-password caregiver registration and sign-in through
    Supabase Auth.
-   Email confirmation and password-recovery flows are part of the
    intended account lifecycle.
-   The first caregiver user record was created in Supabase;
    confirmation was sent but the account was still unconfirmed in the
    latest supplied dashboard details.
-   Supabase email provider is enabled. Dedicated SMTP and end-to-end
    email verification remain outstanding.

## 2.2 Family and patient profiles

-   Create a family space as the tenant boundary for shared health
    information.
-   Maintain individual patient profiles within the family.
-   Support family memberships and role-aware access for caregivers.
-   Family creation, member onboarding, invitations, and access-control
    flows still need browser testing.

## 2.3 Health document vault

-   Store health documents in a private Supabase Storage bucket named
    `aura-health-documents`.
-   The bucket is reported as private, with a 10 MiB file-size limit and
    PDF, JPEG, and PNG allowed.
-   Upload tickets and document records are designed to associate files
    with the correct family, uploader, and storage key.
-   Upload/download flows and authorization edge cases still require
    end-to-end testing with synthetic documents.

## 2.4 Document intelligence and extraction

-   Extract information from uploaded health documents for user review.
-   The medicine extraction provider was updated to use Gemini
    multimodal input for PDF/image content.
-   The application is designed not to fabricate fallback extraction
    results when the AI provider is unavailable.
-   Extraction caching/state management and a frontend/backend
    response-envelope mismatch were reportedly corrected.
-   A fresh end-to-end extraction using a synthetic document has not yet
    been confirmed after the latest fixes.

## 2.5 Medicine intelligence

-   Identify possible medicine names, active ingredients, brands,
    strengths, and packaging details from records.
-   Keep brand name separate from generic/active ingredient.
-   Reference lookups are integrated/reported for NLM DailyMed, FDA, and
    WHO sources where available.
-   Identity outcomes include exact, probable, unmatched, ambiguous, and
    reference unavailable.
-   Keep OCR confidence, field-extraction confidence, medicine-identity
    confidence, and reference status distinct.
-   Extracted candidates require human review and caregiver confirmation
    before becoming confirmed medication facts.
-   Historical prescriptions must remain historical unless a user
    confirms the medicine is currently being taken.

## 2.6 Health facts and care timeline

-   Maintain structured health facts and care events linked to the
    relevant patient and source document.
-   Preserve source/provenance so users can distinguish extracted
    information from confirmed information.
-   Support a longitudinal family health memory rather than a
    folder-only document repository.
-   The schema includes health facts, medication entities/events, care
    events, and document extractions; complete user-facing workflows
    need validation.

## 2.7 Emergency information and contacts

-   Provide a place for emergency profiles and emergency contacts.
-   Organize emergency information by the relevant patient/family
    context.
-   The schema includes `emergency_profiles` and `emergency_contacts`;
    UI behavior and emergency-access scenarios remain to be tested.

## 2.8 Family sharing, consent, and audit

-   Use family memberships and sharing records to control access to
    family health information.
-   Record consent-related information and audit events.
-   Use backend Row Level Security (RLS) and storage policies to enforce
    access.
-   Do not rely on frontend-only checks for privacy or authorization.

# 3. Privacy, security, and safety

-   Supabase PostgreSQL is used for structured data; RLS is reported
    enabled across the application tables.
-   The document Storage bucket is private; policies are intended to
    authorize access through family membership and
    upload-ticket/document relationships.
-   The project includes upload-ticket handling and server-side
    confirmation/purge functions.
-   Service-role credentials and AI provider keys must remain
    server-side and must never appear in browser bundles.
-   The frontend uses the public/anonymous Supabase key; authorization
    must still be enforced by RLS.
-   Use synthetic or de-identified test documents until security
    validation and production readiness checks are complete.
-   Do not use AURA output as a substitute for a clinician, pharmacist,
    emergency service, or official medication instructions.

### Information-status labels

  -----------------------------------------------------------------------
  Label                               Meaning in AURA
  ----------------------------------- -----------------------------------
  **Verified**                        Explicitly checked/confirmed
                                      through the product's defined
                                      verification process.

  **From record**                     Present in a source document; not
                                      necessarily confirmed as current.

  **Needs confirmation**              Extracted candidate requiring a
                                      person to review.

  **Historical**                      Relates to a past event or
                                      prescription; do not assume it is
                                      current.

  **Unknown**                         Available information does not
                                      establish the fact.

  **Outdated**                        Previously recorded information
                                      that may no longer be current.
  -----------------------------------------------------------------------

# 4. Technical foundation

  -----------------------------------------------------------------------
  Layer                               Current design / configuration
  ----------------------------------- -----------------------------------
  Frontend                            React + TypeScript + Vite.

  Backend/data                        Supabase PostgreSQL, Auth, and
                                      private Storage.

  AI extraction                       Gemini multimodal integration
                                      through the application's provider
                                      layer.

  Medicine references                 Reference-service integration
                                      reported for NLM DailyMed, FDA, and
                                      WHO sources.

  Local development                   Windows PowerShell; Vite
                                      development server; project-local
                                      Supabase CLI 2.120.0.

  Cloud project                       Dedicated Supabase project in Tokyo
                                      region; cloud URL configured in the
                                      frontend according to the latest
                                      development report.
  -----------------------------------------------------------------------

The migration history was reported synchronized through migration
`00012`. The reported 16 application tables are:

1.  `profiles`
2.  `families`
3.  `family_memberships`
4.  `patients`
5.  `documents`
6.  `document_extractions`
7.  `health_facts`
8.  `medication_entities`
9.  `medication_events`
10. `care_events`
11. `emergency_profiles`
12. `emergency_contacts`
13. `shares`
14. `audit_events`
15. `upload_tickets`
16. `user_consents`

# 5. Current implementation status

Status is based on the development logs and Supabase dashboard details
shared in the project conversation. Antigravity-reported results are
marked as reported; they have not all been independently re-tested here.

  -----------------------------------------------------------------------
  Area                    Status                  Evidence / next check
  ----------------------- ----------------------- -----------------------
  Local app / Vite        Working in browser      AURA
                                                  sign-in/registration UI
                                                  loaded at
                                                  `localhost:3000`.

  Cloud URL in frontend   Fixed; reported         Vite
                          verified                environment-variable
                                                  access corrected to
                                                  static
                                                  `import.meta.env`
                                                  access.

  Component tests         Reported passed         38 tests passed across
                                                  5 suites.

  Security and unit tests Reported passed         357 passed; 10 skipped
                                                  across 27 suites.

  TypeScript              Reported passed         No errors reported.

  Production build        Reported passed         Cloud URL present in
                                                  compiled bundle; no
                                                  credentials reported in
                                                  bundle.

  Caregiver account       Created; confirmation   Supabase showed user
                          pending                 created 9 Nov 2026;
                                                  confirmation sent; not
                                                  confirmed; no sign-in
                                                  recorded.

  Email delivery          Needs work /            Supabase email rate
                          verification            limit reached;
                                                  dedicated SMTP
                                                  recommended.

  Family onboarding       Not yet verified        Create family and add
                                                  patient flows need
                                                  browser testing.

  Private document upload Configured; not         Private bucket and
                          end-to-end verified     policies reported;
                                                  synthetic
                                                  upload/download tests
                                                  pending.

  Medicine extraction     Implemented; live       Multimodal and
                          retest pending          response-handling fixes
                                                  reported; fresh
                                                  end-to-end validation
                                                  pending.

  Production deployment   Not started             Vercel deployment and
                                                  production security
                                                  review not complete.
  -----------------------------------------------------------------------

# 6. Immediate next steps

1.  Complete confirmation of the existing caregiver account. Avoid
    repeated confirmation requests while rate-limited.
2.  Configure a dedicated SMTP provider and verify sender/domain
    settings; retain email confirmation and sensible rate limits.
3.  Sign in successfully and verify session persistence and sign-out.
4.  Create a family space and add a synthetic patient profile.
5.  Test role-based access using separate test accounts; verify that a
    user outside the family cannot access records.
6.  Upload a synthetic PDF or image and verify private storage, document
    metadata, authorized download, and unauthorized denial.
7.  Run synthetic medicine-document extraction; inspect candidates,
    confidence dimensions, source references, confirmation, and
    historical/current status.
8.  Perform a security review before using real health data or deploying
    publicly.

# 7. Open decisions and limitations

-   The current Supabase project is in Tokyo. Revisit region choice
    before production, considering geography, data residency, latency,
    and migration implications.
-   Dedicated SMTP is not yet confirmed as configured.
-   The first caregiver account existed but was unconfirmed in the
    latest dashboard information.
-   Family onboarding, document workflows, and medicine extraction need
    fresh end-to-end browser verification.
-   Gemma 4 hosting is a future architecture option, not a deployed
    feature. The current medicine AI path uses the Gemini integration
    reported in the project.
-   Vercel production deployment has not been completed.

# 8. Product safety statement

AURA Health is a health-information organization and care-coordination
tool. It may help users retrieve, summarize, and review information
contained in their records. It must not independently diagnose disease,
prescribe medicines, recommend starting or stopping treatment, or change
dosage. Medication and health facts must retain their source, date,
uncertainty, and confirmation status. Users should consult qualified
healthcare professionals for clinical decisions.

------------------------------------------------------------------------

*End of document.*
