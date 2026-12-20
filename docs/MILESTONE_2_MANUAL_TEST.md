# Milestone 2 — Manual Verification Guide

This guide provides step-by-step instructions to manually test and verify the changes introduced in Milestone 2.

---

## 1. Prerequisites

1. Ensure the PostgreSQL database is running:
   ```bash
   # If using embedded local PostgreSQL
   npx tsx scripts/local-pg.ts
   # OR if using Docker Compose
   docker compose up -d
   ```
2. Start the backend development server:
   ```bash
   npm run dev:server
   ```
   Server will start on `http://localhost:5000`.

3. In another terminal, start the frontend development server:
   ```bash
   npm run dev:client
   ```
   Client will start on `http://localhost:3000` (or `http://localhost:5173`).

---

## 2. Step 1: Health Probes Verification

### 2.1 Test Liveness Probe
Execute via terminal or Postman:
```bash
curl -i http://localhost:5000/healthz/live
```
**Expected Response:**
* HTTP Status: `200 OK`
* Response Body:
  ```json
  {
    "status": "alive",
    "uptime": 12.34,
    "timestamp": "2026-09-11T..."
  }
  ```

### 2.2 Test Readiness Probe
Execute:
```bash
curl -i http://localhost:5000/healthz/ready
```
**Expected Response:**
* HTTP Status: `200 OK`
* Response Body:
  ```json
  {
    "status": "ready",
    "timestamp": "2026-09-11T...",
    "components": {
      "postgres": {
        "status": "healthy",
        "latencyMs": 2
      },
      "redis": {
        "status": "connected" | "degraded",
        "latencyMs": 1
      }
    }
  }
  ```

---

## 3. Step 2: Clinic Cross-Tenant ReBAC Isolation Verification

### 3.1 Authenticate as Clinic B Staff Member
```bash
curl -s -X POST http://localhost:5000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email": "staff.clinic2@healthnetwork.test", "password": "Password123!"}' \
  -c clinic2_cookies.txt
```

### 3.2 Attempt to Access Medical Records of Patient at Clinic A
Obtain the patient ID for Patient 1 (who only visited Clinic A) from seed:
`727bd378-7a0f-4402-883c-9469320fdb6e`

```bash
curl -i -X GET http://localhost:5000/api/v1/medical-records/727bd378-7a0f-4402-883c-9469320fdb6e/timeline \
  -b clinic2_cookies.txt
```
**Expected Response:**
* HTTP Status: `403 Forbidden`
* Response Body:
  ```json
  {
    "success": false,
    "error": {
      "code": "FORBIDDEN",
      "message": "Access denied: Patient has no records or appointments with your clinic."
    }
  }
  ```
* Confirms ReBAC cross-tenant data leakage is completely blocked.

---

## 4. Step 3: Concurrency Race Condition Verification

### 4.1 Check Slot Booking Race
Run the automated concurrency verification script:
```bash
npx vitest run tests/concurrency.test.ts
```
**Expected Result:**
* 2 concurrent requests targeting the same open slot `slot-concurrent-test-1`.
* Exactly 1 request succeeds with `201 Created`.
* Second request fails with `409 Conflict` ("This appointment slot has already been booked").
* Database unique index on `Appointment.slotId` guarantees zero orphaned double bookings.

---

## 5. Step 4: Visual Progress Verification on Developer Dashboard

1. Open your browser and navigate to:
   ```
   http://localhost:5000/dev/progress
   ```
   (or `http://localhost:3000/dev/progress` if running client dev server).

2. **Verify Metrics Display:**
   * Audit Baseline vs Milestone 2 status cards.
   * Functional Completion: Verified at **59.1%**.
   * Tested Completion: Verified at **68.2%** (28 passing tests).
   * Production-Ready Completion: Verified at **46.8%** (PostgreSQL 16, migrations, CAS concurrency, Zod env, ReBAC fixed).
   * Notice that the misleading hardcoded "100%" values from the prototype have been completely replaced with honest, audited progress tracking.
   * Verify all 10 feature category badges, progress bars, and status descriptions correctly reflect actual implemented code.
