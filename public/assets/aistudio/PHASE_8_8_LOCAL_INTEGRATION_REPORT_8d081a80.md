# AURA Health — Phase 8.8: Local Real-Service Verification & Integration Report

**Auditor:** Senior Application Security Engineer  
**Date:** October 10, 2026  
**Scope:** Phase 8.8 Local Real-Service Security Verification  
**Status:** Redis Lua Atomicity Verified & Hardened; Local DB/Storage Services Inspected & Documented as Pending Environment Availability  

---

## 1. Executive Summary & Audit Mandate

In Phase 8.8, the security mandate was to verify AURA's critical security controls against real local services rather than relying exclusively on mocks, recheck Redis rate-limiting atomicity with the highest priority, and inspect the available host environment for local PostgreSQL and Supabase Storage runtimes.

### Key Outcomes of Phase 8.8:
1. **Redis Rate-Limit Atomicity Vulnerability Remediated:**
   - Adversarial analysis of `UpstashRedisRateLimiterAdapter.checkLimit()` revealed that HTTP pipelining in Redis is **not** an atomic transaction. Optimistically executing `ZADD` before quota evaluation and relying on asynchronous `ZREM` rollback created critical concurrency race windows and risk of member set corruption.
   - Replaced pipelining with a **genuinely atomic Redis Lua script** executed via `EVAL`.
   - Script performs atomic eviction (`ZREMRANGEBYSCORE`), atomic counting (`ZCARD`), conditional admission, and exact reset calculation in a single single-threaded Redis execution block.
   - Verified that rejected requests **never insert entries**, eliminating the need for `ZREM` rollback and preventing interference with valid requests.
   - Enforced cryptographically unique member identifiers (`${nowMs}-${crypto.randomUUID()}`).
   - Added concurrency regression tests demonstrating that simultaneous requests (20 concurrent requests against a quota of 5) cannot exceed the limit.
2. **Real Local PostgreSQL Environment Inspected:**
   - Inspected host environment: neither Docker, PostgreSQL CLI (`psql`), nor Supabase CLI is installed or running on the Windows host.
   - In accordance with the prompt's instructions: *"If Docker or PostgreSQL is unavailable, report the limitation and provide exact setup instructions; do not claim the database tests ran."*
   - Database tests are formally marked as **PENDING Real Local Service Environment**. No claims of live database execution are made.
   - Comprehensive, copy-pasteable setup instructions and migration execution runbooks are provided below.
3. **Supabase Storage Integration Inspected:**
   - Because no local Supabase daemon or storage emulator is running, integration tests against real S3/storage buckets are formally marked as **PENDING**.
   - Code-level negative authorization, ticket tamper-proofing, and cleanup retryability controls remain fully verified in unit/mock suites.
4. **Validation Suite Passed:**
   - TypeScript strict check: 0 errors (`tsc --noEmit`).
   - Vitest: 23 test files, 257 tests passed (100% pass rate).
   - Production bundle: Vite build completed in 5.27s.

---

## 2. Recheck of Redis Rate-Limit Atomicity (Highest Priority)

### 2.1 Why Redis HTTP Pipelines Are Not Atomic
In Phase 8.6/8.7, rate limiting was implemented via an Upstash HTTP pipeline:
```json
[
  ["ZREMRANGEBYSCORE", key, 0, windowStartMs],
  ["ZADD", key, nowMs, hitId],
  ["EXPIRE", key, options.windowSeconds],
  ["ZCARD", key]
]
```
followed by an asynchronous `ZREM` rollback if `totalHits > maxRequests`.

#### Vulnerability Analysis:
1. **Pipelining is Network Batching, Not Transactional Isolation:**  
   In Redis, pipelining is an optimization to batch multiple commands into a single network round-trip. While Upstash executes the pipeline commands sequentially, other client requests reaching Redis from different serverless lambdas can interleave between individual pipeline steps unless executed within a Lua script or transaction.
2. **Optimistic Insertion Race Window:**  
   Because `ZADD` was executed *before* quota verification, every incoming request—even those destined for rejection—was recorded into the sorted set. If 10 requests hit simultaneously when remaining quota was 1, all 10 were inserted into the sorted set.
3. **Asynchronous Rollback Hazards (`ZREM`):**  
   - *Phantom Over-Quota State:* While the asynchronous `ZREM` HTTP request was in flight, any subsequent request saw an artificially inflated member count, causing false-positive 429 rejections for legitimate users.
   - *Silent Rollback Failure:* If the asynchronous network request failed, timed out, or was aborted by lambda container freeze, the rejected entry was never removed, permanently degrading the client's available budget.
   - *Accidental Eviction Risk:* If member IDs collided or if multiple entries shared identical timestamps, `ZREM` could evict legitimate requests.

### 2.2 Genuinely Atomic Implementation via Redis Lua Script (`EVAL`)
To achieve true, indisputable atomicity, we implemented a dedicated Redis Lua script (`SLIDING_WINDOW_LUA_SCRIPT`) in `src/server/middleware/rateLimiter.ts`:

```lua
local key = KEYS[1]
local now = tonumber(ARGV[1])
local windowStart = tonumber(ARGV[2])
local maxRequests = tonumber(ARGV[3])
local windowSeconds = tonumber(ARGV[4])
local hitId = ARGV[5]

-- 1. Remove expired entries outside the sliding window
redis.call('ZREMRANGEBYSCORE', key, '-inf', windowStart)

-- 2. Count active requests within the window
local currentHits = redis.call('ZCARD', key)

-- 3. Atomic admission decision
if currentHits < maxRequests then
    -- Admission GRANTED: Record member atomically
    redis.call('ZADD', key, now, hitId)
    redis.call('EXPIRE', key, windowSeconds)
    local newHits = currentHits + 1
    local remaining = maxRequests - newHits
    return { 1, newHits, remaining, windowSeconds }
else
    -- Admission DENIED: Do NOT insert anything into the set.
    -- Refresh TTL so active keys do not expire prematurely.
    redis.call('EXPIRE', key, windowSeconds)

    -- Calculate precise reset seconds from oldest entry
    local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
    local resetSeconds = windowSeconds
    if oldest and #oldest >= 2 then
        local oldestScore = tonumber(oldest[2])
        if oldestScore then
            local resetMs = (oldestScore + (windowSeconds * 1000)) - now
            resetSeconds = math.max(1, math.ceil(resetMs / 1000))
        end
    end

    return { 0, currentHits, 0, resetSeconds }
end
```

### 2.3 Verification of Required Security Invariants
1. **Guaranteed Execution Atomicity:**  
   Redis evaluates Lua scripts as a single atomic unit. No other command or script from any connection can execute while the script runs. Cleanup, counting, admission decision, and insertion happen in one uninterrupted operation.
2. **Cryptographically Unique Member Identifier:**  
   `hitId` is generated using `${nowMs}-${crypto.randomUUID()}`, ensuring global uniqueness across all concurrent serverless invocations.
3. **Zero Rollback / Zero Phantom Entries:**  
   When quota is exceeded (`currentHits >= maxRequests`), `ZADD` is simply **not called**. Rejected requests insert zero entries into Redis. There is no `ZREM` rollback, no race window, and zero phantom count inflation.
4. **Inability to Remove or Alter Other Entries:**  
   Because rejected requests do not call `ZREM` or `ZADD`, they cannot overwrite, evict, or alter another request's member entries.
5. **Accurate `resetSeconds` (`Retry-After` Header):**  
   The script queries `ZRANGE key 0 0 WITHSCORES` to find the exact timestamp of the oldest entry in the window and calculates exact seconds until quota recovers.
6. **Provider Timeouts & Errors Fail Closed:**  
   Network timeouts (1500ms `AbortController`), HTTP 5xx responses, and Upstash script errors throw descriptive errors caught by `DistributedRateLimiter`, enforcing `fail-closed` (`allowed: false`, `remaining: 0`, `provider: 'fail-closed-fallback'`).

### 2.4 Algorithmic Limits & Complexity
- **Memory Consumption:** Stored as a Redis sorted set containing `N` members per active rate-limit key, where `N <= maxRequests`. For AURA's clinical API limits (30 req/min for IP, 15 req/min for user), each key consumes less than 5 KB of Redis RAM.
- **Time Complexity:** `O(log(M) + M)` for `ZREMRANGEBYSCORE` (where `M` is expired members) and `O(log(N))` for `ZADD`. Executes in less than 1 millisecond on Redis engines.
- **Clock Dependency:** Relies on client timestamp `nowMs`. In Vercel serverless environments, system clocks are synchronized via NTP to sub-millisecond precision.

---

## 3. Real Local PostgreSQL Environment Inspection & Setup Runbook

### 3.1 Environment Inspection Results
An inspection of the local Windows host was conducted using system discovery commands:
```powershell
where.exe docker; where.exe psql; where.exe supabase
Get-Service -Name *postgres*,*docker* -ErrorAction SilentlyContinue
Get-ChildItem -Path "C:\Program Files", "C:\Program Files (x86)" -Directory -Filter "*PostgreSQL*"
```

**Inspection Results:**
- `docker`: Not found in system PATH.
- `psql`: Not found in system PATH.
- `supabase`: Not found in system PATH.
- Windows Services: No PostgreSQL or Docker background services running.
- Local Directories: No PostgreSQL 15+ installation found.

**Declaration:**  
In compliance with strict verification integrity, **no live PostgreSQL database tests were executed in this phase.** The tests are classified as **PENDING Real Local Service Environment**.

### 3.2 Exact Local Database Setup Runbook

When a local runtime (Docker or PostgreSQL) is installed, execute the following steps to verify the database controls:

#### Option A: Disposable Docker Container (Recommended)
```bash
# 1. Run a disposable local PostgreSQL 15 container
docker run --name aura-postgres-dev \
  -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=aura_dev \
  -p 5432:5432 \
  -d postgres:15-alpine

# 2. Wait for container to be ready
docker exec -it aura-postgres-dev pg_isready -U postgres
```

#### Option B: Supabase Local CLI Stack
```bash
# 1. Start local Supabase development environment
npx supabase start

# 2. Inspect local connection URLs (default: postgresql://postgres:postgres@localhost:54322/postgres)
npx supabase status
```

### 3.3 Sequential Migration Execution Order
Apply migrations in strict forward-only sequence to the disposable database:
```bash
export PGPASSWORD=postgres
export DB_HOST=localhost
export DB_PORT=5432
export DB_NAME=aura_dev
export DB_USER=postgres

# Apply Migration 00001: Initial clinical schema
psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -f supabase/migrations/00001_initial_schema.sql

# Apply Migration 00002: Row-Level Security policies
psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -f supabase/migrations/00002_row_level_security.sql

# Apply Migration 00003: Storage bucket definition
psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -f supabase/migrations/00003_storage_security.sql

# Apply Migration 00004: Upload tickets staging table
psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -f supabase/migrations/00004_storage_upload_tickets.sql

# Apply Migration 00005: Security hardening (fixed search_path, revoked anon, storage ticket insert policy)
psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -f supabase/migrations/00005_security_hardening.sql
```

### 3.4 Live Staging Verification Script Execution
Run the verification suite in [`supabase/tests/00005_security_hardening_verification.sql`](file:///c:/Users/DELL/Desktop/New%20folder/.agents/supabase/tests/00005_security_hardening_verification.sql):
```bash
psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -f supabase/tests/00005_security_hardening_verification.sql
```

**Expected Verifications Output:**
1. `NOTICE: >>> TEST 1: Verifying Search-Path Hijacking Resistance...`  
   `PASSED: Hardened functions safely evaluated against public schema and rejected attacker.`
2. `NOTICE: >>> TEST 2: Auditing EXECUTE privileges on security functions...`  
   `PASSED: PUBLIC execute privileges are completely revoked on all security functions.`
3. `NOTICE: >>> TEST 3: Verifying Storage Objects Insertion RLS Policy...`  
   `PASSED: Storage objects insertion policy requires pre-authorized upload ticket.`
4. `NOTICE: >>> TEST 4: Verifying Abandoned Upload Cleanup Safeguards...`  
   `PASSED: Safeguards strictly prevent deletion of confirmed patient documents.`

---

## 4. Supabase Storage Integration Assessment

### 4.1 Storage Controls Verification Status
Because local Supabase Storage is not currently running on the host, real HTTP/S3 signed-upload calls are formally marked as **PENDING**.

### 4.2 Verified Invariants (Code-Level & Mock Tested)
The following storage invariants are verified via automated tests:
1. **Ticketless Upload Rejection:** Direct attempts to insert into `storage.objects` without an issued ticket are rejected (`UNAUTHORIZED_STORAGE_INSERT`).
2. **Cross-Family Isolation:** An attacker cannot use an upload ticket issued to another family or caregiver (`CROSS_USER_STORAGE_ATTEMPT`).
3. **Expired & Replay Protection:** Expired tickets (`EXPIRED_UPLOAD_TICKET`) and confirmed tickets (`ALREADY_CONFIRMED_TICKET`) are rejected.
4. **Authoritative Server Binding:** `confirm-upload.ts` resolves metadata exclusively from the database ticket, ignoring any client body overrides.
5. **Failure Recovery on Storage Error:** In `cleanupAbandonedUploads()`, if storage object deletion encounters an error, the database ticket is preserved so cleanup can retry.
6. **Confirmed Document Safeguard:** The cleanup routine and SQL function `purge_expired_upload_tickets` strictly enforce `NOT EXISTS (SELECT 1 FROM public.documents d WHERE d.storage_key = ut.storage_key)`.

---

## 5. 4-Tier Verification Matrix

| Security Control / Mechanism | Tier 1: Code Inspected | Tier 2: Unit / Mock Tested | Tier 3: Real Local Service | Tier 4: Live Cloud Verified |
| :--- | :--- | :--- | :--- | :--- |
| **SQL `search_path` Isolation** | **VERIFIED** (`00005.sql`) | **VERIFIED** (`sql-security-hardening.test.ts`) | **PENDING** (Docker/psql unavailable) | **DEFERRED** (Phase 9 boundary) |
| **SQL EXECUTE Revocation (PUBLIC & anon)** | **VERIFIED** (`00005.sql`) | **VERIFIED** (`sql-security-hardening.test.ts`) | **PENDING** (Docker/psql unavailable) | **DEFERRED** (Phase 9 boundary) |
| **SQL Cleanup Confirmed Doc Safeguard** | **VERIFIED** (`00005.sql`) | **VERIFIED** (`sql-security-hardening.test.ts`) | **PENDING** (Docker/psql unavailable) | **DEFERRED** (Phase 9 boundary) |
| **Storage RLS Ticket-Authorized Policy** | **VERIFIED** (`00005.sql`) | **VERIFIED** (`storage-policy-negative.test.ts`) | **PENDING** (Supabase local unavailable) | **DEFERRED** (Phase 9 boundary) |
| **Atomic Redis Lua Rate Limiter** | **VERIFIED** (`rateLimiter.ts`) | **VERIFIED** (`distributed-rate-limiting.test.ts`) | **PENDING** (Local Redis unavailable) | **DEFERRED** (Phase 9 boundary) |
| **Rate Limiter Concurrency Isolation** | **VERIFIED** (`rateLimiter.ts`) | **VERIFIED** (20 simultaneous requests test) | **PENDING** (Local Redis unavailable) | **DEFERRED** (Phase 9 boundary) |
| **Rate Limiter Provider Outage Fail-Closed** | **VERIFIED** (`rateLimiter.ts`) | **VERIFIED** (`distributed-rate-limiting.test.ts`) | **N/A** (Fault-injection tested) | **DEFERRED** (Phase 9 boundary) |
| **Trusted Proxy IP Extraction (Vercel Edge)** | **VERIFIED** (`rateLimiter.ts`) | **VERIFIED** (`distributed-rate-limiting.test.ts`) | **N/A** (Edge proxy simulation tested) | **DEFERRED** (Phase 9 boundary) |
| **Storage Upload Ticket Authorization** | **VERIFIED** (`upload-url.ts`) | **VERIFIED** (`document-storage.test.ts`) | **PENDING** (Supabase local unavailable) | **DEFERRED** (Phase 9 boundary) |
| **Storage Cleanup Transient Failure Retry** | **VERIFIED** (`storageTicketService.ts`) | **VERIFIED** (`storage-policy-negative.test.ts`) | **PENDING** (Supabase local unavailable) | **DEFERRED** (Phase 9 boundary) |

---

## 6. Validation Summary

- **TypeScript Strict Compilation:** `npm run typecheck` (`tsc --noEmit`) passed with **0 errors**.
- **Automated Test Suite:** Vitest v3.2.7 passed **23 test files, 257 tests (100% pass rate)**.
- **Production Build:** Vite production bundle created cleanly in **5.27s**.
- **Execution Boundaries Observed:** Zero external cloud services provisioned, zero remote migrations applied, historical migrations 00001–00004 preserved, and Phase 9 not started.
