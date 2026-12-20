# Milestone 2 — Safe Development Checkpoint & Baseline

**Date:** September 2026  
**Milestone:** Milestone 2 — Production Foundation & Security Hardening  
**Status:** ESTABLISHED  

---

## 1. Baseline Git Commit & Repository State

- **Branch:** `master`
- **Baseline Commit Hash:** `897f9f54785d145de2c91d24501ad881d9fa9d3e`
- **Clean Checkpoint:** Created with `.gitignore` excluding `node_modules/`, `dist/`, `.env`, and logs.
- **Repository Scope:** `c:\Users\sanskar\OneDrive\Desktop\Health`

---

## 2. Baseline Test Suite Verification

- **Total Test Files:** 4
- **Total Tests:** 15
- **Status:** 15 Passed, 0 Failed, 0 Skipped
- **Breakdown:**
  - `tests/auth.test.ts`: 4 tests (patient register, doctor login, staff login, invalid password rejection)
  - `tests/authz.test.ts`: 4 tests (patient profile access, staff to admin rejection, patient to clinic ops rejection, unauthenticated 401)
  - `tests/clinical-flow.test.ts`: 6 tests (11-step master journey from booking to completed report upload and timeline)
  - `tests/concurrency.test.ts`: 1 test (4 concurrent requests on 1 slot -> 1 HTTP 201, 3 HTTP 409)

---

## 3. Current Database & Schema Baseline

- **Engine:** SQLite 3 (`prisma/dev.db`)
- **Datasource Provider:** `provider = "sqlite"` in `prisma/schema.prisma`
- **Migration System:** None (`prisma/migrations` missing; initialized via `prisma db push`)
- **Type Representation:**
  - Roles, statuses, urgencies represented as SQLite plain `String`
  - JSON structures (vitals, symptoms, allergies, services) represented as `String` containing serialized JSON strings
  - Timestamps stored as ISO strings / SQLite datetimes without PostgreSQL `TIMESTAMPTZ` semantics
  - No database-level partial indexes or PostgreSQL sequences

---

## 4. Current Environment & Runtime Requirements

- **Node.js:** v24.13.1 (Engine requirement: Node >= 18)
- **Package Manager:** npm 11.5.2
- **Port Allocations:**
  - API Server: `http://localhost:5000`
  - Client Application: `http://localhost:5173`
- **Environment Configuration:** Loaded from `.env` via `dotenv` in `src/server/config/env.ts` with fallback strings for secrets.

---

## 5. Application Startup & Execution Procedure

```powershell
# 1. Install Dependencies
npm install

# 2. Generate Prisma Client
npm run db:generate

# 3. Seed Deterministic Test Data
npm run db:seed

# 4. Run Automated Test Suite
npm test

# 5. Build Verification
npm run build

# 6. Start Development Servers (Concurrent Express + Vite)
npm run dev
```

---

## 6. Known Limitations at Milestone 2 Baseline

1. **Database Engine Divergence:** SQLite is used instead of production PostgreSQL 16.
2. **Missing Prisma Migrations:** No version-controlled SQL migration history exists.
3. **ReBAC Cross-Clinic Tenancy Flaw:** Clinic staff/admin can potentially access medical records of patients with no clinic relationship.
4. **Appointment Concurrency Vulnerability:** Concurrency protection relies on SQLite single-writer table locks rather than PostgreSQL atomic locks/CAS.
5. **Collision-Prone Number Generation:** `count + 1` logic is used for `appointmentNumber` and `invoiceNumber`.
6. **Insecure Env Defaults:** Fallback secrets exist in `env.ts` without runtime Zod schema validation.
7. **Monolithic Single Health Check:** Only `GET /healthz` exists; Kubernetes liveness (`/healthz/live`) and readiness (`/healthz/ready`) are missing.
8. **Mocked Subsystems:** Video tele-consultation (LiveKit) and private report storage (AWS S3) return simulated tokens/URLs.
9. **Misleading Dev UI:** `DevProgressPage.tsx` hardcodes 100% completion across all milestones.
