# AURA Health 2.0 — System Architecture

## 1. Overview & Core Mission
AURA Health 2.0 is a family health memory and care-coordination platform designed around the principle:
> **"Your family's health, remembered."**  
> *Capture once. Remember continuously. Understand instantly. Act safely.*

AURA Health is strictly an information organization, clinical memory, and care-coordination tool. **It does not independently diagnose conditions, prescribe medications, or alter medical dosages.**

---

## 2. Architecture Diagram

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
        AIGateway --> LocalGemma["Local Gemma 4 Daemon (Zero-Key Fallback)"]
        AIGateway --> CloudGemini["Cloud Gemini 2.5 Flash (Multimodal Intake)"]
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

## 3. Key Design Invariants

### 3.1. Zero Trust Frontend Invariant
Client-side code loads strictly public/publishable credentials (`sb_publishable_...`). Under no circumstances is the Supabase `service_role` key loaded into the browser bundle.

### 3.2. Human-in-the-Loop Extraction Staging
AI document extractions are **never** directly promoted into canonical health tables (`medication_entities`, `health_facts`). Extractions are staged in `document_extractions` with status `needs_review` until a caregiver reviews, edits, and confirms or rejects them.

### 3.3. Prescription Omission Safety Invariant
When an acute prescription omits a chronic maintenance medication (e.g., Metformin omitted during an acute cardiology consult), AURA **flags the discrepancy** without assuming the chronic therapy was discontinued.

### 3.4. Dual-Mode Clinical AI
The platform operates in two modes:
1. **Local Mode:** Offline, private, local Gemma 4 runtime via Ollama/llama.cpp (zero external API keys).
2. **Cloud Multimodal Mode:** Google Gemini 2.5 Flash for high-fidelity OCR and document classification.
