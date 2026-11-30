# AURA Health 2.0

> **"Your family's health, remembered."**  
> *Capture once. Remember continuously. Understand instantly. Act safely.*

[![Release](https://img.shields.io/badge/release-v0.1.0--alpha-teal.svg)](https://github.com/your-org/aura-health/releases)
[![Tests](https://img.shields.io/badge/tests-9%20suites%20passing-brightgreen.svg)]()
[![TypeScript](https://img.shields.io/badge/typescript-100%25-blue.svg)]()
[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![Privacy](https://img.shields.io/badge/privacy-Zero%20Real%20PHI-green.svg)]()
[![Status](https://img.shields.io/badge/status-alpha-orange.svg)]()

A modern, privacy-first family health memory and care-coordination platform. Engineered for caregivers managing multi-generational family health: chronic conditions, recurring clinical reports, complex medication regimens, and emergency contacts.

---

> [!IMPORTANT]
> **Clinical & Regulatory Disclaimer:**  
> AURA Health is strictly an information organization, clinical memory, and care-coordination platform. **It does not independently diagnose disease, prescribe medications, or recommend dosage adjustments.** All clinical data, prescriptions, and lab values in the default preview are synthetic demonstration records. AURA Health is currently in **Alpha (`v0.1.0-alpha`)** and is not certified as a medical device (SaMD).

---

## The Problem AURA Solves

Family caregivers carry an immense, fragmented administrative burden:
- **Scattered Clinical History:** Discharge summaries, lab reports, and prescriptions are dispersed across physical binders, WhatsApp PDFs, and patient portals.
- **Silent Prescription Omissions:** When a specialist consults on an acute illness, chronic maintenance medications (e.g., Metformin for diabetes) are often omitted from the new prescription slip without explicit discontinuation instructions, creating dangerous compliance gaps.
- **Emergency Panic:** During hospital admissions or acute crises, caregivers struggle to recall critical drug allergies, blood groups, and physician contacts under intense stress.
- **Privacy vs. Cloud AI Dilemma:** Cloud-only AI assistants require transmitting sensitive medical records to third-party endpoints. AURA resolves this with a **Dual-Mode Clinical AI** architecture supporting completely private, offline local models.

---

## Visual Showcase

| Family Care Dashboard | Prescription Safety & Omissions |
| :---: | :---: |
| ![Family Care Dashboard](docs/screenshots/01-home-dashboard.png) | ![Prescription Safety](docs/screenshots/02-prescriptions-safety.png) |

| Emergency Crisis Mode (WCAG AAA) | Human-in-the-Loop Extraction Staging |
| :---: | :---: |
| ![Emergency Crisis Mode](docs/screenshots/03-emergency-mode.png) | ![Extraction Staging](docs/screenshots/04-extraction-review.png) |

| Grounded Clinical AI Assistant (Ask AURA) |
| :---: |
| ![Ask AURA](docs/screenshots/05-ask-aura-gemma4.png) |

---

## Key Features (Implemented in Alpha)

- 👨‍👩‍👧‍👦 **Multi-Member Family Workspaces:** Profiles with blood types, verified drug allergies, chronic conditions, and emergency contacts.
- 💊 **Prescription Management:** Active vs. historical therapies, dosage instructions, and brand versus generic molecule tracking.
- 🛡️ **Prescription Omission Safeguard:** Deterministic clinical safety rule detecting when an acute specialist prescription omits an established chronic therapy without assuming discontinuation.
- 🚨 **Emergency Crisis Mode:** WCAG AAA high-contrast overlay with 1-tap ICE contact calling, local emergency routing (112), and offline medical profile caching.
- 📄 **Private Medical Record Intake:** Presigned upload tickets with magic-bytes binary sniffing rejecting non-medical files, executables, and scripts.
- 🔍 **Human-in-the-Loop Extraction Staging:** AI document extractions are quarantined in `needs_review` status until a caregiver reviews, edits, and confirms them before promotion to canonical health records.
- 💬 **Ask AURA (Grounded Q&A):** Answers caregiver health questions with supporting evidence chips and strict clinical refusal boundaries.
- 📋 **Doctor Brief:** Generates structured appointment consultation summaries for clinicians.
- 🔒 **Zero Trust Database Security:** PostgreSQL Row-Level Security active across all tables, enforcing tenant isolation per family.

---

## Architecture Overview

```mermaid
graph TD
    User["Caregiver / Family Member"] --> Frontend["React 19 + Vite 8 SPA"]
    
    subgraph Frontend_Layer ["Client Application"]
        Frontend --> AuthContext["AuthContext (Supabase Auth)"]
        Frontend --> Views["Views: Family, Profile, Timeline, Records, Meds, Ask, Emergency"]
        Frontend --> DataSvc["SupabaseDataService (Client Facade)"]
    end

    subgraph Backend_BFF ["Express Backend Gateway (Node.js)"]
        Frontend --> Express["Express Server (server.ts)"]
        Express --> AIGateway["AI Gateway (aiGateway.ts)"]
        Express --> StorageSvc["Storage Ticket Service (storageTicketService.ts)"]
        Express --> AuthMw["Bearer Auth Middleware (auth.ts)"]
    end

    subgraph AI_Intelligence ["Clinical Intelligence Engines"]
        AIGateway --> LocalGemma["Local Gemma 4 Daemon (Zero-Key Offline)"]
        AIGateway --> CloudGemini["Cloud Gemini 2.5 Flash (Multimodal OCR)"]
        AIGateway --> RuleSafety["Clinical Safety Engine (clinicalSafety.ts)"]
    end

    subgraph Persistence ["PostgreSQL Cloud (Supabase)"]
        DataSvc --> PostgREST["PostgREST REST API"]
        PostgREST --> PGRLS["Row-Level Security Engine"]
        PGRLS --> Tables["16 Relational Tables"]
        StorageSvc --> S3Storage["Private Object Storage (aura-health-documents)"]
    end
```

---

## Technology Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Motion, Lucide React.
- **Backend Gateway:** Node.js, Express, tsx.
- **Database & Storage:** Supabase PostgreSQL, Row-Level Security (RLS), GoTrue Auth, Storage Buckets.
- **Clinical AI (Dual-Mode):**
  - *Local Mode:* Private, offline Gemma 4 runtime via Ollama or llama.cpp (zero API keys).
  - *Cloud Mode:* Google Gemini 2.5 Flash via `@google/genai` for multimodal document OCR.
  - *In-Process Fallback:* Deterministic grounded engine for zero-dependency evaluations.

---

## Quick Start (Offline Demo Mode — Zero Keys Required)

You can explore the full application in under two minutes without setting up cloud accounts, databases, or API keys:

```bash
# 1. Clone the repository
git clone https://github.com/your-org/aura-health.git
cd aura-health

# 2. Install dependencies
npm install

# 3. Copy example environment (defaults to synthetic offline mode)
cp .env.example .env

# 4. Start the development server
npm run dev
```

Open **`http://localhost:3000`** in your browser. The application automatically loads the multi-generational synthetic Rao family with pre-populated records, prescriptions, and omission alerts.

---

## Connecting Supabase Cloud Persistence (Optional)

To enable cloud authentication, multi-tenant database synchronization, and private document storage:

1. Create a project at [Supabase](https://supabase.com).
2. Configure `.env`:
   ```env
   VITE_DATA_SOURCE="supabase"
   VITE_SUPABASE_URL="https://your-project.supabase.co"
   VITE_SUPABASE_ANON_KEY="your-anon-publishable-key"
   SUPABASE_URL="https://your-project.supabase.co"
   SUPABASE_ANON_KEY="your-anon-publishable-key"
   ```
3. Run the migrations in `supabase/migrations/` sequentially via the Supabase SQL Editor:
   - `00001_initial_schema.sql`
   - `00002_helper_functions_and_security.sql`
   - `00003_row_level_security.sql`
   - `00004_storage_security.sql`
4. Start the app: `npm run dev`.

---

## Automated Testing & Security

AURA Health maintains 9 automated regression test suites covering clinical safety invariants, upload security, and idempotency:

```bash
# Run all automated test suites
npm test

# Run TypeScript compilation check
npm run lint

# Run production build
npm run build
```

### Security Architecture Highlights:
- **Fail-Closed Authorization:** Every mutation verifies caregiver family membership before database writes.
- **Upload Ticket Isolation:** Storage keys enforce `<family_id>/<patient_id>/<document_id>_<filename>` paths with magic-bytes binary validation.
- **Defense-in-Depth RLS:** All 16 database tables enforce PostgreSQL Row-Level Security.
- **Database Integrity Hardening:** Advanced constraints for composite family/patient integrity (Migration 00014) and audit log immutability (Migration 00015 RC1) have been validated locally in disposable PostgreSQL environments.

---

## Current Status & Known Limitations (Alpha v0.1.0)

| Capability | Current State | Notes |
| :--- | :---: | :--- |
| **Offline Synthetic Demo** | **Stable** | 100% turnkey with zero external dependencies or API keys. |
| **Automated Test Suites** | **Passing** | 9 suites covering clinical safety, auth UX, data adapter, and document security. |
| **Supabase Cloud Sync** | **Functional** | Enabled by configuring `.env` and applying base migrations. |
| **Collaborative Invites** | **Planned (v0.2.0)** | Role switching works; outbound SMTP email invite dispatching is scheduled for beta. |
| **Doctor Brief Share Links** | **Prototype** | Consultation brief UI implemented; cryptographic 48h server token endpoint scheduled for Stage 2C. |
| **DICOM Imaging Viewer** | **Roadmap (v0.3.0)** | Current upload supports PDF, PNG, and JPEG. DICOM slice viewer is on the product roadmap. |

---

## Documentation

- [System Architecture](docs/architecture.md)
- [Security & Privacy Guide](docs/security.md)
- [Installation Guide](docs/installation.md)
- [Database Schema Reference](docs/database.md)
- [Product Roadmap](docs/roadmap.md)

---

## Contributing

We welcome community contributions! Please read our [Contributing Guide](CONTRIBUTING.md) and [Code of Conduct](CODE_OF_CONDUCT.md) before submitting pull requests.

For security concerns, please refer to our [Security Policy](SECURITY.md).

---

## License

AURA Health 2.0 is licensed under the [Apache License, Version 2.0](LICENSE).

