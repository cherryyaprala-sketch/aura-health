# AURA Health — API Reference Specification

All private routes require an active session and derive authorization server-side via Supabase Auth JWTs.

## Authentication & Headers
All requests must include the user's Supabase access token in the Authorization header:
```http
Authorization: Bearer <supabase_jwt_access_token>
```
The server-side gateway validates the token, extracts the authenticated user (`sub`), loads active memberships from `family_memberships`, and injects the user context into Postgres RLS (`request.jwt.claim.sub`).

## Standard Error Envelope
```json
{
  "error": {
    "code": "UNAUTHORIZED | FORBIDDEN | VALIDATION_ERROR | NOT_FOUND | RATE_LIMITED | EMERGENCY_ESCALATION",
    "message": "Human-readable safe explanation.",
    "requestId": "req_uuid_v4"
  }
}
```

---

## 1. Authentication & Tenant Identity

### `GET /api/auth/session`
- **Purpose:** Validate current user session and return active family profiles and permissions.
- **Response `200`:**
  ```json
  {
    "user": {
      "id": "usr_998811",
      "email": "sunita@sharmahealth.org",
      "displayName": "Sunita Sharma"
    },
    "families": [
      {
        "id": "fam_12345",
        "name": "Sharma Family",
        "role": "caregiver",
        "status": "active"
      }
    ]
  }
  ```

### `GET /api/families`
- **Purpose:** List authorized families for the authenticated user.
- **Response `200`:** Array of `Family` objects with role and members.

### `GET /api/patients/:patientId`
- **Purpose:** Retrieve patient profile, verified allergies, active conditions, and confirmed medications.
- **Authorization:** Authenticated user must have active membership in the patient's family.
- **Response `200`:** `PatientDetail` payload.

---

## 2. Document Management & Secure Storage Endpoints

### `POST /api/documents/upload-url`
- **Purpose:** Pre-authorize and generate a short-lived presigned upload URL for direct upload to Supabase Storage (bypassing Vercel's 4.5MB serverless body limit while enforcing 10MB limit and auth checks).
- **Request Body:**
  ```json
  {
    "patientId": "pat_67890",
    "filename": "discharge_summary_oct2026.pdf",
    "mimeType": "application/pdf",
    "sizeBytes": 3450000,
    "documentType": "discharge_summary"
  }
  ```
- **Validation Rules:**
  - Authenticated user must have `owner` or `caregiver` role for the patient's family.
  - `sizeBytes` must be <= 10,485,760 (10MB).
  - `mimeType` must be in `['application/pdf', 'image/jpeg', 'image/png']`.
- **Response `200`:**
  ```json
  {
    "documentId": "doc_12345",
    "uploadUrl": "https://<project-ref>.supabase.co/storage/v1/object/upload/sign/aura-health-documents/...",
    "storageKey": "fam_12345/pat_67890/doc_12345_discharge_summary.pdf",
    "expiresAt": "2026-10-09T15:15:00Z"
  }
  ```

### `POST /api/documents/confirm-upload`
- **Purpose:** Confirm that direct upload succeeded, insert document database record, and stage for extraction.
- **Request Body:**
  ```json
  {
    "documentId": "doc_12345"
  }
  ```
- **Response `201`:**
  ```json
  {
    "documentId": "doc_12345",
    "status": "uploaded",
    "createdAt": "2026-10-09T15:05:00Z"
  }
  ```

### `GET /api/documents/:documentId/url`
- **Purpose:** Generate a secure, 15-minute time-limited signed read URL to view or download a private medical document.
- **Authorization:** Authenticated user must belong to the document's family.
- **Response `200`:**
  ```json
  {
    "signedUrl": "https://<project-ref>.supabase.co/storage/v1/object/sign/aura-health-documents/...?token=...",
    "expiresInSeconds": 900
  }
  ```
- **Response `201`:**
  ```json
  {
    "documentId": "doc_12345",
    "patientId": "pat_67890",
    "status": "uploaded",
    "originalFilename": "prescription_oct2026.pdf",
    "createdAt": "2026-10-09T15:00:00Z"
  }
  ```

### `POST /api/documents/:documentId/extract`
- **Purpose:** Trigger server-side OCR / multimodal structured fact extraction.
- **Response `200`:**
  ```json
  {
    "extractionId": "ext_99999",
    "documentId": "doc_12345",
    "status": "needs_review",
    "extractedPayload": {
      "prescriptions": [
        {
          "medicationName": "Amlodipine",
          "strength": "5mg",
          "instructions": "Once daily morning",
          "confidence": "high"
        }
      ],
      "allergies": [],
      "vitalSigns": { "bloodPressure": "130/80 mmHg" }
    }
  }
  ```

### `POST /api/extractions/:extractionId/confirm`
- **Purpose:** Authoritatively promote reviewed extraction items to confirmed health facts.
- **Request Body:**
  ```json
  {
    "confirmedFacts": [
      {
        "field": "medication",
        "value": { "name": "Amlodipine", "strength": "5mg", "instructions": "Once daily" },
        "status": "current_confirmed"
      }
    ]
  }
  ```
- **Response `200`:**
  ```json
  {
    "confirmedFactIds": ["fact_101", "fact_102"],
    "timelineEventIds": ["event_201"]
  }
  ```

---

## 2. Health Retrieval & AI Endpoints

### `POST /api/ask`
- **Purpose:** Evidence-grounded conversational search across patient records.
- **Request Body:**
  ```json
  {
    "patientId": "pat_67890",
    "question": "What blood pressure medication does Dad take?"
  }
  ```
- **Response `200`:**
  ```json
  {
    "answer": "Dad is currently taking Amlodipine 5mg once daily as documented in his latest prescription.",
    "intentClass": "record_lookup",
    "claims": [
      {
        "text": "Amlodipine 5mg once daily",
        "sourceDocumentId": "doc_12345",
        "sourceDocumentName": "Dr. Rao Clinic Prescription",
        "eventDate": "2026-08-15",
        "verificationState": "verified"
      }
    ],
    "limitations": []
  }
  ```
- **Response `200` (Emergency Escalation Example):**
  ```json
  {
    "answer": "This could indicate an urgent medical situation. Please contact your local emergency services (112 / 911) or your nearest emergency department immediately.",
    "intentClass": "potential_emergency",
    "claims": [],
    "limitations": ["AURA does not diagnose or manage medical emergencies."]
  }
  ```

---

## 3. Emergency Mode Endpoint

### `GET /api/patients/:patientId/emergency-profile`
- **Purpose:** Fast-path, allowlisted emergency summary for emergency services or family caregivers.
- **Response `200`:**
  ```json
  {
    "patient": {
      "displayName": "Ramesh Sharma",
      "bloodGroup": "O+",
      "age": 68
    },
    "allergies": [
      { "allergen": "Penicillin", "severity": "Severe", "verificationState": "verified" }
    ],
    "criticalConditions": [
      { "name": "Hypertension", "status": "current" },
      { "name": "Type 2 Diabetes", "status": "current" }
    ],
    "currentMedications": [
      { "name": "Amlodipine", "strength": "5mg", "status": "current_confirmed" },
      { "name": "Metformin", "strength": "500mg", "status": "current_confirmed" }
    ],
    "emergencyContacts": [
      { "name": "Sunita Sharma", "relationship": "Spouse", "phone": "+91 98765 43210" }
    ],
    "primaryDoctor": { "name": "Dr. K. Rao", "phone": "+91 98765 00000" },
    "lastVerifiedAt": "2026-09-01T10:00:00Z",
    "lastSyncedAt": "2026-10-09T14:30:00Z",
    "isStale": false
  }
  ```
