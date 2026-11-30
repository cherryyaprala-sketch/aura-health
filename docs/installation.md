# AURA Health 2.0 — Installation & Setup Guide

## 1. Prerequisites

- **Node.js:** v20.x or v22.x LTS
- **Package Manager:** npm or bun
- **Git**

---

## 2. Clone & Install Dependencies

```bash
git clone https://github.com/your-org/aura-health.git
cd aura-health
npm install
```

---

## 3. Runtime Modes

AURA Health 2.0 supports three execution modes:

### Mode A: Offline Synthetic Demonstration (Default)
Operates with zero cloud dependencies and zero external API keys. Ideal for evaluation, UI exploration, and offline usage.

1. Copy the example environment file:
   ```bash
   cp .env.example .env
   ```
2. Ensure `VITE_DATA_SOURCE="synthetic"` in `.env`.
3. Start the application:
   ```bash
   npm run dev
   ```
4. Access `http://localhost:3000`.

### Mode B: Local Gemma 4 Daemon (Zero-Key AI)
Provides local, private LLM extractions and conversational safety checks.

1. Install and run [Ollama](https://ollama.ai/):
   ```bash
   ollama pull gemma:latest
   ```
2. Configure `.env`:
   ```env
   GEMMA_BACKEND="ollama"
   GEMMA_LOCAL_URL="http://127.0.0.1:11434"
   GEMMA_MODEL="gemma:latest"
   ```
3. Start AURA Health: `npm run dev`.

### Mode C: Full Authenticated Supabase Cloud
Enables multi-user caregiver accounts, PostgreSQL persistence, and private document storage.

1. Configure your Supabase project credentials in `.env`:
   ```env
   VITE_DATA_SOURCE="supabase"
   VITE_SUPABASE_URL="https://your-project.supabase.co"
   VITE_SUPABASE_ANON_KEY="your-anon-publishable-key"
   SUPABASE_URL="https://your-project.supabase.co"
   SUPABASE_ANON_KEY="your-anon-publishable-key"
   ```
2. Apply the database migrations located in `supabase/migrations/` via the Supabase Dashboard SQL Editor or Supabase CLI.
3. Start AURA Health: `npm run dev`.

---

## 4. Running Verification Tests

Execute the automated test suite (216 tests covering clinical safety, auth UX, document security, idempotency, and RLS):

```bash
npm test
```

Run TypeScript compilation and production build checks:
```bash
npm run lint
npm run build
```
