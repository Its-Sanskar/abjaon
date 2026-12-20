# Milestone 2 — Production Foundation & Security Hardening Implementation Report

## 1. Overview & Objectives
Milestone 2 established the core production infrastructure, database foundation, concurrency control, and security hardening for the Health & Clinic Network Platform. This milestone eliminates prototype shortcuts (such as SQLite, in-memory concurrency, predictable sequential identifiers, missing tenant checks, and unvalidated environment variables) and establishes an enterprise-grade base for subsequent feature milestones.

---

## 2. Key Architectural Decisions

### 2.1 Database Migration from SQLite to PostgreSQL 16
* **Motivation:** SQLite lacks native row-level locking, enum support, proper concurrent transaction semantics, and native JSON querying capabilities needed for an enterprise healthcare network.
* **Schema Modernization:**
  * Configured `datasource db { provider = "postgresql" url = env("DATABASE_URL") }`.
  * Introduced 8 native PostgreSQL enums:
    * `UserRole` (`PATIENT`, `DOCTOR`, `CLINIC_STAFF`, `CLINIC_ADMIN`, `MASTER_ADMIN`)
    * `UserStatus` (`ACTIVE`, `INACTIVE`, `SUSPENDED`, `PENDING_VERIFICATION`)
    * `GenderType` (`MALE`, `FEMALE`, `OTHER`, `PREFER_NOT_TO_SAY`)
    * `AppointmentStatus` (`PENDING_PAYMENT`, `CONFIRMED`, `CHECKED_IN`, `IN_CONSULTATION`, `COMPLETED`, `CANCELLED`, `NO_SHOW`)
    * `DiagnosticCategory` (`LAB`, `IMAGING`, `CARDIOLOGY`, `PATHOLOGY`, `OTHER`)
    * `DiagnosticStatus` (`ORDERED`, `SAMPLE_COLLECTED`, `PROCESSING`, `COMPLETED`, `CANCELLED`)
    * `DiagnosticUrgency` (`ROUTINE`, `URGENT`, `STAT`)
    * `PaymentStatus` (`PENDING`, `PAID`, `FAILED`, `REFUNDED`)
  * Converted stringified JSON columns (`vitalsJson`, `symptomsJson`, `allergies`, `existingConditions`, `servicesOffered`) to native PostgreSQL `Json` (`JSONB`).
  * Enforced `@unique` database constraint on `Appointment.slotId` to guarantee at the database level that no doctor availability slot can ever be double-booked.
  * Added database indexes for high-frequency queries:
    * `Appointment`: `[patientId]`, `[doctorId]`, `[clinicId]`, `[status]`, `[slotId]`
    * `MedicalRecord`: `[patientId]`, `[doctorId]`, `[clinicId]`
    * `DoctorAvailabilitySlot`: `[doctorId, startTime, endTime]`
    * `Clinic`: `[code]`, `[city]`
    * `AuditLog`: `[actorId]`, `[entity, entityId]`, `[createdAt]`

### 2.2 Version-Controlled Database Migrations
* Initialized versioned migrations under `prisma/migrations/`:
  * `20260911000000_init/migration.sql` (15 tables, 8 enums, foreign keys with referential actions, unique constraints, and B-tree indexes).
  * `migration_lock.toml` locking provider to `postgresql`.
* Seed data script (`prisma/seed.ts`) was executed successfully against PostgreSQL 16, populating test doctors, clinics, slots, staff, and admin accounts.

### 2.3 Containerized Infrastructure (`docker-compose.yml`)
* Provided a production-ready `docker-compose.yml` service definition containing:
  * **PostgreSQL 16-alpine:** With persistent volume `postgres_data`, environment variables, custom healthcheck (`pg_isready -U postgres`), and port mapping `5432:5432`.
  * **Redis 7-alpine:** With persistent volume `redis_data`, password protection, appendonly persistence, memory limit (`maxmemory 256mb maxmemory-policy allkeys-lru`), healthcheck (`redis-cli ping`), and port mapping `6379:6379`.
* For Windows local development environments without Docker installed, embedded PostgreSQL 16 was configured as a devDependency (`scripts/local-pg.ts`) to ensure 100% real PostgreSQL execution in tests and development.

### 2.4 Redis Infrastructure & Graceful Degradation
* Implemented `src/server/config/redis.ts` using `ioredis`.
* Features:
  * Singleton client accessor `getRedisClient()`.
  * Exponential backoff retry strategy (`Math.min(times * 100, 3000)`).
  * Structured logging of connection, error, and reconnect events.
  * `checkRedisHealth()` probe returning status, ping latency, and error message.
  * Safe degradation: When Redis is temporarily unavailable in local dev, services do not crash; warning logs are emitted and readiness probe reports degraded status without terminating process.

### 2.5 ReBAC Cross-Tenant Authorization Hardening
* **Flaw Identified:** In Milestone 1, `CLINIC_STAFF` and `CLINIC_ADMIN` could access medical records and appointments of patients who had never visited their clinic, or could tamper with `clinicId` query parameters.
* **Fix Implemented (`src/server/middlewares/authz.middleware.ts`):**
  * When `req.user.role` is `CLINIC_STAFF` or `CLINIC_ADMIN`, the middleware checks if the requested appointment is for their assigned clinic (`req.user.clinicId`).
  * If checking timeline records, it queries database to verify that the patient has at least one confirmed/completed appointment at the user's clinic. If no clinical relationship exists, HTTP 403 Forbidden is returned.
  * Explicit audit logging was added when `MASTER_ADMIN` accesses records across clinics.
  * Strict route guards were added in `diagnostic.routes.ts` and `clinic-ops.routes.ts` to prevent staff from overriding their tenant scope via `req.query.clinicId`.

### 2.6 Concurrency & Double-Booking Prevention (Atomic CAS)
* **Flaw Identified:** Previous appointment booking performed a separate slot read and write. Under concurrent requests, two patients could book the same slot simultaneously.
* **Fix Implemented (`src/server/modules/appointments/appointment.routes.ts`):**
  * Implemented an atomic Compare-And-Swap (CAS) update within a PostgreSQL interactive transaction:
    ```typescript
    const updatedSlot = await tx.doctorAvailabilitySlot.updateMany({
      where: { id: slotId, isBooked: false, isCancelled: false },
      data: { isBooked: true }
    });
    if (updatedSlot.count === 0) {
      throw new ConflictError('This appointment slot has already been booked by another patient or is no longer available.');
    }
    ```
  * Backed by database `@unique` constraint on `Appointment.slotId` which raises PostgreSQL error code `P2002` if a race condition ever bypasses application logic.

### 2.7 Collision-Free Identifier Generation
* **Flaw Identified:** Appointment numbers and invoices used `count + 1` sequential generation, which creates duplicate keys under concurrent traffic.
* **Fix Implemented (`src/server/modules/appointments/appointment-number.util.ts`):**
  * Implemented cryptographically secure timestamp + random nanoid/hex generator:
    * Format: `APT-YYYYMM-XXXXX` and `INV-YYYYMM-XXXXX`.
  * Verified across 100 rapid concurrent executions with 0 collisions.

### 2.8 Runtime Environment Validation (Zod)
* **Implementation (`src/server/config/env.ts`):**
  * Built Zod validation schema parsing `DATABASE_URL`, `JWT_SECRET`, `NODE_ENV`, `PORT`, `REDIS_URL`, `CORS_ORIGIN`, and security settings.
  * In production (`NODE_ENV === 'production'`), any missing required variable or insecure default immediately halts process startup with detailed diagnostic messages.
  * In development/test, provides sensible isolated defaults.

### 2.9 Kubernetes Health Probes
* **Implementation (`src/server/app.ts`):**
  * `/healthz/live` (Liveness probe): Returns `200 OK` if Express event loop and process are responsive.
  * `/healthz/ready` (Readiness probe): Actively validates connectivity to PostgreSQL (`SELECT 1`) and Redis (`PING`). Returns `200` with component breakdown `{ postgres: { status: 'healthy', latencyMs }, redis: { status, latencyMs } }`.
  * Preserved backward compatibility for `/healthz`.

### 2.10 Security Hardening
* **Helmet:** Configured Content Security Policy (CSP), DNS prefetch control, frameguard, hide powered by, HSTS, no sniff, and referrer policy.
* **CORS:** Strict origin validation supporting comma-separated `CORS_ORIGIN` list.
* **Cookies:** `httpOnly: true`, `secure: NODE_ENV === 'production'`, `sameSite: 'lax'`.

---

## 3. Files Created & Modified

| File | Status | Description |
|---|---|---|
| `prisma/schema.prisma` | Modified | Switched to PostgreSQL, 8 native enums, JSONB, unique slotId, indexes |
| `prisma/migrations/20260911000000_init/migration.sql` | Created | PostgreSQL initial migration DDL |
| `prisma/migrations/migration_lock.toml` | Created | Migration lock file |
| `docker-compose.yml` | Created | PostgreSQL 16 & Redis 7 container specifications |
| `.env.example` | Modified | Production-ready environment variable templates |
| `.gitignore` | Modified | Added `.pgdata/`, `*.db`, and log files to ignore list |
| `src/server/config/env.ts` | Modified | Zod environment validation with fail-fast production rules |
| `src/server/config/redis.ts` | Created | ioredis client manager, health checker, and graceful degradation |
| `src/server/middlewares/authz.middleware.ts` | Modified | ReBAC cross-tenant clinic isolation logic & audit logging |
| `src/server/modules/appointments/appointment.routes.ts` | Modified | Atomic CAS slot locking and safe error handling |
| `src/server/modules/appointments/appointment-number.util.ts` | Created | Collision-free appointment and invoice number generator |
| `src/server/modules/clinic-ops/clinic-ops.routes.ts` | Modified | Guarded clinicId against tenant tampering |
| `src/server/modules/diagnostics/diagnostic.routes.ts` | Modified | Guarded clinicId against tenant tampering |
| `src/server/modules/clinics/clinic.routes.ts` | Modified | Safe JSON parsing for PostgreSQL JSONB |
| `src/server/modules/medical-records/medical-record.routes.ts` | Modified | Safe JSON parsing for PostgreSQL JSONB |
| `src/server/modules/patients/patient.routes.ts` | Modified | Safe JSON parsing and GenderType enum casting |
| `src/server/modules/auth/auth.service.ts` | Modified | GenderType enum casting |
| `src/server/app.ts` | Modified | `/healthz/live` & `/healthz/ready` probes, Helmet CSP, strict CORS |
| `src/shared/progress-data.ts` | Created | Audited feature, test, and production-readiness progress data |
| `src/client/pages/shared/DevProgressPage.tsx` | Modified | Rewritten to display honest, audited progress metrics |
| `tests/authz-clinic.test.ts` | Created | Regression test suite (AUTHZ-CLINIC-001 through 005) |
| `tests/concurrency.test.ts` | Modified | PostgreSQL atomic CAS booking and collision-free ID tests |
| `tests/env.test.ts` | Created | Zod environment validation test suite |
| `tests/health.test.ts` | Created | Health probe verification test suite |
| `docs/MILESTONE_2_BASELINE.md` | Created | Documented pre-Milestone 2 baseline state |
| `docs/MILESTONE_2_IMPLEMENTATION.md` | Created | Detailed technical implementation report |
| `docs/MILESTONE_2_TEST_RESULTS.md` | Created | Comprehensive test suite execution log |
| `docs/MILESTONE_2_MANUAL_TEST.md` | Created | Manual testing guide for verification |
| `docs/MILESTONE_2_AUDIT.md` | Created | Recalculated completion metrics audit |
