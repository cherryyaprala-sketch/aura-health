# AURA Health — Data Dictionary

## 1. Core Enumerations

### `verification_state`
- `verified`: Confirmed by authorized caregiver/clinician with primary document proof.
- `from_record`: Extracted directly from a document source, awaiting human review or confirmation.
- `user_reported`: Entered manually by a family member or patient without an attached official medical document.
- `needs_confirmation`: Flagged for review due to conflicting sources or ambiguity.
- `outdated`: Freshness threshold exceeded; requires re-verification.

### `medication_status`
- `current_confirmed`: Actively taken, verified by user or recent clinical document.
- `historical`: Prescribed or taken in the past; no longer part of active regimen.
- `needs_confirmation`: Extracted or changed in a recent record, awaiting user review.
- `unknown`: Documented in history with ambiguous duration or conflicting end dates.

### `document_type`
- `prescription`: Doctor prescription or medication order.
- `lab_report`: Diagnostic laboratory test results (blood, urine, pathology).
- `discharge_summary`: Hospital admission and discharge notes.
- `visit_note`: Clinical consultation summary or outpatient clinic note.
- `imaging`: Radiology reports (X-ray, MRI, CT, Ultrasound).
- `vaccination`: Immunization record.
- `other`: Miscellaneous health documentation.

### `fact_type`
- `allergy`: Documented allergy or adverse reaction (substance, severity, reaction).
- `condition`: Diagnosed chronic or acute medical condition.
- `blood_group`: Recorded ABO and Rh factor.
- `vital`: Physiological measurement (Blood Pressure, Heart Rate, SpO2, Temperature).
- `lab_result`: Specific test marker value with units and reference range.
- `procedure`: Surgical or medical procedure performed.

---

## 2. Table Specifications

### `families`
- `id` (UUID, PK): Unique family workspace identifier.
- `name` (TEXT): Family space title (e.g. "Sharma Family").
- `created_by` (UUID, FK -> users): User who established the family workspace.
- `created_at` (TIMESTAMPTZ): Creation timestamp (UTC).

### `patients`
- `id` (UUID, PK): Unique patient/family member identifier.
- `family_id` (UUID, FK -> families): Family space ownership.
- `display_name` (TEXT): Given name or preferred moniker.
- `relationship` (TEXT): Relationship to primary caregiver (e.g. "Father", "Mother", "Self").
- `date_of_birth` (DATE, Nullable): Date of birth if provided.
- `blood_group` (TEXT, Nullable): Blood group code (e.g. "O+", "B-").
- `emergency_profile_enabled` (BOOLEAN): Whether Emergency Mode is activated for this patient.
- `created_at`, `updated_at` (TIMESTAMPTZ): Record maintenance timestamps.

### `health_facts`
- `id` (UUID, PK): Unique fact identifier.
- `family_id` (UUID, FK -> families)
- `patient_id` (UUID, FK -> patients)
- `fact_type` (ENUM fact_type)
- `value` (JSONB): Structured payload (e.g., `{ allergen: "Penicillin", severity: "Severe", reaction: "Anaphylaxis" }`).
- `effective_date` (DATE, Nullable): Date the fact occurred or was documented.
- `status` (ENUM: current, historical, unknown, pending_confirmation, disputed).
- `verification_state` (ENUM verification_state).
- `source_document_id` (UUID, Nullable, FK -> documents).
- `source_extraction_id` (UUID, Nullable, FK -> document_extractions).
- `confirmed_by` (UUID, Nullable, FK -> users).
- `confirmed_at` (TIMESTAMPTZ, Nullable).
- `supersedes_fact_id` (UUID, Nullable, FK -> health_facts).

### `medication_entities`
- `id` (UUID, PK): Unique medication entity identifier.
- `family_id` (UUID, FK -> families)
- `patient_id` (UUID, FK -> patients)
- `recorded_name` (TEXT): Exact medication name as written in source document.
- `normalized_name` (TEXT, Nullable): Generic or canonical drug name.
- `strength` (TEXT, Nullable): Formulation strength (e.g., "5mg", "500mg").
- `form` (TEXT, Nullable): Formulation format (e.g., "Tablet", "Inhaler", "Syrup").
- `instructions_as_recorded` (TEXT, Nullable): Literal dosing directions.
- `start_date`, `end_date` (DATE, Nullable).
- `medication_status` (ENUM medication_status).
- `verification_state` (ENUM verification_state).
- `source_document_id` (UUID, Nullable, FK -> documents).
