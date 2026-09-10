# Health & Clinic Network Platform — Master Testing Strategy

**Document Version:** 1.0.0  
**Testing Frameworks:** Vitest / Jest (Unit & Integration), Supertest (API), Playwright (E2E)  
**Date:** August 2026

---

## 1. Testing Philosophy & Test Pyramid

Testing in this healthcare platform is mission-critical. A failure in authorization, appointment concurrency, or diagnostic report delivery can directly affect patient health outcomes and regulatory compliance.

```
                         ▲
                        / \
                       /E2E\      ◄ Full Clinical Journey (Playwright)
                      /-----\
                     / Authz \    ◄ RBAC & ReBAC Matrix Boundary Tests
                    /---------\
                   /Integration\  ◄ API Contracts & Multi-Step Transactions
                  /-------------\
                 /  Unit Tests   \◄ Business Logic, Validation & State Machines
                /-----------------\
```

---

## 2. Master End-to-End Clinical Journey Test

The following automated & manual workflow must pass flawlessly before the platform can be considered MVP complete:

```mermaid
sequenceDiagram
    autonumber
    actor P as Patient (Rahul)
    actor CS as Clinic Staff (Pooja)
    actor D as Doctor (Dr. Amit)
    participant Platform as Health Platform API & UI

    P->>Platform: 1. Register & Login as Patient
    P->>Platform: 2. Discover Clinic "Chhindwara Central Clinic"
    P->>Platform: 3. Select Symptom "High Fever", Date & Slot (10:00 AM)
    P->>Platform: 4. Confirm Appointment (Status: BOOKED)
    
    CS->>Platform: 5. Clinic Staff logs into Clinic Dashboard
    CS->>Platform: 6. Patient arrives at clinic -> Staff clicks "Check-In"
    CS->>Platform: 7. Staff records Vitals (BP 120/80, Temp 101.2 F) -> (Status: WAITING)
    
    D->>Platform: 8. Doctor logs into Doctor Console -> Views Waiting Queue
    D->>Platform: 9. Doctor clicks "Start Consultation" (Status: CONSULTATION_STARTED)
    D->>Platform: 10. WebRTC Video Room connects between Doctor & Clinic Terminal
    D->>Platform: 11. Doctor records Diagnosis ("Acute Bronchitis")
    D->>Platform: 12. Doctor prescribes "Amoxicillin" & "Paracetamol"
    D->>Platform: 13. Doctor orders "Chest X-Ray" (Status: DIAGNOSTICS_PENDING)
    
    CS->>Platform: 14. Clinic receives X-Ray order -> Conducts scan
    CS->>Platform: 15. Staff uploads "Chest_XRay.pdf" with metadata (Status: REPORT_UPLOADED)
    
    Platform-->>P: 16. Notification: "Your X-Ray Report is ready"
    Platform-->>D: 17. Notification: "Diagnostic Report uploaded for Rahul"
    
    P->>Platform: 18. Patient opens Medical Records -> Views Consultation & Timeline
    P->>Platform: 19. Patient clicks "Download Report" -> Receives Signed S3 URL
    D->>Platform: 20. Doctor reviews X-Ray -> Marks Appointment COMPLETED
```

---

## 3. Test Suites Breakdown

### 3.1 Unit Testing
* **Validation Schemas:** Comprehensive Zod schema tests covering phone formats, password strength, medical slot time ranges, and vital sign boundaries.
* **State Machine Guards:** Unit tests verifying valid and illegal appointment state transitions (e.g., verifying an appointment cannot jump directly from `BOOKED` to `REPORT_UPLOADED`).
* **Prescription & Calculation Logic:** Unit tests for medication dosage calculation, clinic invoicing formulas, and tax/fee breakdowns.

### 3.2 API & Integration Testing (Supertest)
* **Authentication Suite:**
  * Valid registration and OTP generation.
  * Valid login returning signed JWT.
  * Invalid password rejection.
  * Expired token rejection.
* **Appointment Engine Suite:**
  * Query available slots by clinic and date.
  * Single slot booking success.
  * **Pessimistic Locking Test:** Spawn 10 concurrent requests attempting to book the identical slot; assert exactly 1 succeeds with `201 Created` and 9 fail with `409 Conflict`.
* **Clinic Operations Suite:**
  * Verify patient check-in updates queue position.
  * Validate vitals payload validation.

### 3.3 Strict Authorization Suite (RBAC + ReBAC)
* Test matrix evaluating all role permutations against medical data endpoints:
  * Patient A querying Patient B's records $\rightarrow$ `403 Forbidden`.
  * Doctor A querying Patient A's records (with appointment) $\rightarrow$ `200 OK`.
  * Doctor B querying Patient A's records (no appointment) $\rightarrow$ `403 Forbidden`.
  * Clinic Staff querying different clinic's diagnostic orders $\rightarrow$ `403 Forbidden`.
  * Unauthenticated request to clinical endpoints $\rightarrow$ `401 Unauthorized`.

### 3.4 File Upload & Security Testing
* **File Upload Tests:**
  * Valid PDF upload succeeds and returns sanitized metadata.
  * Executable `.exe` renamed as `.pdf` rejected via magic byte inspection.
  * File exceeding 15MB rejected with `413 Payload Too Large`.
  * Attempt to fetch report without authorization returns `403 Forbidden`.
  * Pre-signed URL generates valid expiring HMAC signature.

---

## 4. Test Execution Commands

```bash
# Run all unit and integration tests
npm test

# Run authorization test matrix specifically
npm run test:authz

# Run appointment concurrency test
npm run test:concurrency

# Run end-to-end Playwright tests
npm run test:e2e

# Run security and vulnerability audit
npm run test:security
```
