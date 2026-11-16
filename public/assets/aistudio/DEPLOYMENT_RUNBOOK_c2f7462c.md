# AURA Health — Deployment, Operations & Disaster Recovery Runbook

## 1. System Requirements & Architecture Prerequisites
- **Runtime Environment:** Node.js v20.x or v22.x LTS, npm v10+.
- **Database:** PostgreSQL 15+ / Supabase with Row-Level Security enabled.
- **Storage:** S3-compatible private object store (Supabase Storage / Cloudflare R2 / AWS S3).
- **Edge / CDN:** Cloudflare or equivalent with TLS 1.3 and HSTS preloading enabled.

---

## 2. Environment Configuration Matrix

```bash
# Core Application Ports & Host
PORT=3000
NODE_ENV=production
APP_URL=https://aura-health.app

# Cryptographic Session & Share Secrets (Must be >=32 characters of high-entropy random hex)
SESSION_SECRET=<256-bit-random-secret-key-at-least-32-chars>
STORAGE_SIGNING_SECRET=<256-bit-hmac-sha256-key>

# Supabase / PostgreSQL Connection
DATABASE_URL=postgresql://postgres:[PASSWORD]@[HOST]:5432/postgres?sslmode=require
SUPABASE_URL=https://[PROJECT-ID].supabase.co
SUPABASE_ANON_KEY=[PUBLIC_ANON_KEY]
SUPABASE_SERVICE_ROLE_KEY=[PRIVATE_SERVICE_ROLE_KEY]

# Distributed Rate Limiter (Upstash Redis REST)
UPSTASH_REDIS_REST_URL=https://[PROJECT-ID].upstash.io
UPSTASH_REDIS_REST_TOKEN=[UPSTASH_REST_TOKEN]

# Private Document Storage Bucket
STORAGE_BUCKET_PRIVATE=aura-health-documents

# Medical AI Gateway (Gemini 1.5 Pro / Flash)
GEMINI_API_KEY=[GOOGLE_AI_STUDIO_API_KEY]
AI_MODEL_NAME=gemini-1.5-flash
```

---

## 3. Step-by-Step Deployment Procedure

### 3.1 Pre-Flight Verification Gate
Execute the automated test suite and strict type check locally or in CI:
```bash
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```
*Gate Condition:* 100% test pass rate and zero TypeScript errors required before proceeding.

#### Test Execution Modes (Integration & Verification Suites)
The test suite supports three deterministic execution modes via `AURA_TEST_MODE`:
1. **Default / Auto Mode (`AURA_TEST_MODE=auto` or unset):**
   - Automatically executes all unit, component, AI safety evals, and security tests.
   - Executes the Upstash rate-limiter HTTP adapter contract tests against the local loopback emulator (`127.0.0.1`).
   - If local live services (PostgreSQL / Supabase Storage / Redis) are absent, live service tests are cleanly skipped and reported as `SKIPPED`.
2. **Strict Real-Service Mode (`AURA_TEST_MODE=strict-real`):**
   - **Enforces mandatory real-service execution.**
   - If local Supabase or Redis is not online, the gate **fails immediately with an assertion error**. Prevents accidental false positives in staging or release pipelines.
3. **Emulator-Only Mode (`AURA_TEST_MODE=emulator-only`):**
   - Runs exclusively hermetic and loopback emulator tests, skipping all live host daemon checks.

---

### 3.2 Deterministic Database Migration Deployment

All database schema changes are managed via immutable, forward-only migrations in `supabase/migrations/`:
1. `00001_initial_schema.sql`: Base relational schema, custom enumerations, tables, foreign keys, cascade safety.
2. `00002_row_level_security.sql`: 100% Table Row-Level Security (RLS) tenant isolation.
3. `00003_storage_security.sql`: Private storage bucket definition and base policies.
4. `00004_storage_upload_tickets.sql`: Storage upload tickets for pre-authorized direct uploads.
5. `00005_security_hardening.sql`: Security hardening (immutable search_path, execute privileges revoked from PUBLIC/anon, ticket-verified storage RLS, and confirmed document cleanup safeguards).

> [!IMPORTANT]
> **Historical Migrations Immutability:** Historical migrations `00001` through `00005` must NOT be renamed or modified. They are preserved to ensure cryptographic audit integrity, matching git logs, and test assertions.

#### Preferred Verification Environment: Local Supabase CLI Stack
The local Supabase CLI stack is the **required environment** for end-to-end integration testing because it runs PostgreSQL, GoTrue Auth (injecting `request.jwt.claim.sub`), and the private S3 Storage engine together.

**Prerequisite:** `supabase/config.toml` must exist before running `supabase start`. If not present, initialize it:
```powershell
# 1. Initialize local Supabase configuration if config.toml is missing
if (-not (Test-Path "supabase/config.toml")) {
    npx.cmd supabase init
    if ($LASTEXITCODE -ne 0) { throw "supabase init failed with exit code $LASTEXITCODE" }
}
```

**Local Migration Execution Workflow:**
1. **Start Local Supabase Stack:**
   ```powershell
   npx.cmd supabase start
   if ($LASTEXITCODE -ne 0) { throw "supabase start failed with exit code $LASTEXITCODE" }
   ```
   *Behavior:* Automatically applies all migrations `00001` through `00005` in forward order upon container initialization.
   *Single Point of Application Rule:* **Never** run manual `psql` or `db push` commands against a running local Supabase instance after `supabase start`. Doing so causes duplicate object collision errors (`type already exists`, `policy already exists`).

2. **Deterministic Clean Reset (Restartable from Scratch):**
   ```powershell
   npx.cmd supabase db reset
   if ($LASTEXITCODE -ne 0) { throw "supabase db reset failed with exit code $LASTEXITCODE" }
   ```
   *Behavior:* Drops local database schemas, recreates the database, applies migrations `00001` through `00005` exactly once, and runs `supabase/seed.sql`.

3. **Check Migration Status:**
   ```powershell
   npx.cmd supabase migration list
   ```

4. **Clean Teardown & Recovery:**
   ```powershell
   npx.cmd supabase stop --no-backup
   ```

#### Standalone Disposable PostgreSQL 15 Container (Option B: Database-Only CI)
If running a raw PostgreSQL 15 container without Supabase Storage or GoTrue Auth:
```powershell
# 1. Start disposable container strictly on loopback (127.0.0.1)
docker run --name aura-postgres-dev `
  -e POSTGRES_PASSWORD=postgres `
  -e POSTGRES_DB=aura_dev `
  -p 127.0.0.1:5432:5432 `
  -d postgres:15-alpine

if ($LASTEXITCODE -ne 0) { throw "Docker container failed to start" }

# 2. Wait for PostgreSQL engine readiness
docker exec aura-postgres-dev pg_isready -U postgres -h 127.0.0.1
if ($LASTEXITCODE -ne 0) { throw "PostgreSQL daemon not ready" }

# 3. Apply migrations in sequential order using valid PowerShell piping (no '<' operator)
$migrationFiles = @(
  "supabase/migrations/00001_initial_schema.sql",
  "supabase/migrations/00002_row_level_security.sql",
  "supabase/migrations/00003_storage_security.sql",
  "supabase/migrations/00004_storage_upload_tickets.sql",
  "supabase/migrations/00005_security_hardening.sql"
)

foreach ($file in $migrationFiles) {
  Write-Host "Applying $file..."
  Get-Content -Path $file -Raw | docker exec -i aura-postgres-dev psql -U postgres -d aura_dev
  if ($LASTEXITCODE -ne 0) { throw "Failed to apply $file (Exit code: $LASTEXITCODE)" }
}

# 4. Run verification suite
Get-Content -Path "supabase/tests/00005_security_hardening_verification.sql" -Raw | docker exec -i aura-postgres-dev psql -U postgres -d aura_dev
if ($LASTEXITCODE -ne 0) { throw "Security verification script failed" }

# 5. Clean Teardown
docker stop aura-postgres-dev
docker rm aura-postgres-dev
```

#### Environment Variable Management & Cleanup
When testing against local services in PowerShell, set and clean up environment variables explicitly:
```powershell
# Configure local service environment
$env:SUPABASE_URL = "http://127.0.0.1:54321"
$env:SUPABASE_ANON_KEY = "<anon_key_from_supabase_status>"
$env:SUPABASE_SERVICE_ROLE_KEY = "<service_role_key_from_supabase_status>"
$env:AURA_TEST_REAL_SERVICES = "true"

# Execute real-service integration suite
npm.cmd test tests/integration/real-service-verification.test.ts
if ($LASTEXITCODE -ne 0) { throw "Real-service integration tests failed" }

# Teardown / Cleanup Environment Variables
Remove-Item env:SUPABASE_URL -ErrorAction SilentlyContinue
Remove-Item env:SUPABASE_ANON_KEY -ErrorAction SilentlyContinue
Remove-Item env:SUPABASE_SERVICE_ROLE_KEY -ErrorAction SilentlyContinue
Remove-Item env:AURA_TEST_REAL_SERVICES -ErrorAction SilentlyContinue
Remove-Item env:AURA_TEST_MODE -ErrorAction SilentlyContinue
```


### 3.3 Scheduled Maintenance Jobs (Abandoned Upload Cleanup)
To run automated cleanup of expired, unconfirmed uploads (enforcing the 24-hour grace period and zero deletion of confirmed documents):

**Option A (Supabase pg_cron):**
```sql
-- Runs daily at 03:00 UTC
SELECT cron.schedule(
  'purge-abandoned-uploads',
  '0 3 * * *',
  $$SELECT public.purge_expired_upload_tickets(INTERVAL '24 hours');$$
);
```

**Option B (Vercel Cron Job):**
Configure `vercel.json` with a daily cron trigger to an internal API handler `/api/cron/cleanup-storage` secured with `Authorization: Bearer ${CRON_SECRET}` invoking `cleanupAbandonedUploads({ gracePeriodMs: 86400000 })`.

*Note:* External cron infrastructure is documented here and intentionally not provisioned during Phase 8.6.

### 3.4 Container Build & Execution
```dockerfile
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:alpine
COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
```

---

## 4. Rollback & Disaster Recovery Procedures

### 4.1 Zero-Downtime Application Rollback
If a critical issue occurs post-deployment:
1. Re-route CDN/Edge traffic to the previous known good immutable release hash.
2. In Vercel / Cloudflare: Trigger `Instant Rollback` to release tag `v1.3.0`.
3. Flush Cloudflare edge caches: `cf cache purge --everything`.

### 4.2 Database Rollback SOP
All schema changes are additive with cascade safety. In case of migration defect:
1. Restore point-in-time recovery (PITR) snapshot from Supabase dashboard (retained for 30 days).
2. All soft-deleted records remain intact for 14 days prior to purge.

---

## 5. Security Incident Response Protocols

### Protocol A: Suspected Cross-Tenant Data Access (IDOR Alert)
1. **Immediate Containment:** Revoke all active session tokens immediately via `SESSION_SECRET` rotation.
2. **Audit Inspection:** Query `audit_events` for `result = 'denied'` or anomalous `family_id` queries.
3. **Disclosure:** Identify affected families within 72 hours per GDPR/HIPAA breach notification standards.

### Protocol B: Emergency Bypass Dialer Degradation
1. If the direct dialer (`Call 112`) or Emergency Profile encounters client-side rendering exceptions:
2. The Service Worker fallback template will serve static emergency card HTML directly from cache.
3. Notify users via SMS/Push to rely on standard emergency phone services.
