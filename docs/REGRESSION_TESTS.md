# Health & Clinic Network Platform — Regression Test Suite

**Document Version:** 1.0.0  
**Purpose:** Mandatory regression verification suite executed before completing any development phase to guarantee zero regressions.  
**Date:** August 2026

---

## 1. Automated Regression Test Matrix

| Suite ID | Subsystem | Test Description | Command | Baseline Status |
| :--- | :--- | :--- | :--- | :---: |
| **REG-AUTH-01** | Authentication | User registration with valid phone & password | `npm test auth.reg` | `[ ] PASS` |
| **REG-AUTH-02** | Authentication | Password hashing & verification with Argon2id | `npm test auth.hash` | `[ ] PASS` |
| **REG-AUTH-03** | Authentication | JWT issuance, expiration, and refresh rotation | `npm test auth.jwt` | `[ ] PASS` |
| **REG-AUTH-04** | Authentication | Redis token blacklist revocation on logout | `npm test auth.revoke` | `[ ] PASS` |
| **REG-AUTHZ-01**| Authorization | RBAC enforcement across 4 primary roles | `npm test authz.rbac` | `[ ] PASS` |
| **REG-AUTHZ-02**| Authorization | ReBAC: Doctor unauthorized patient access rejected | `npm test authz.doctor` | `[ ] PASS` |
| **REG-AUTHZ-03**| Authorization | ReBAC: Patient cross-account access rejected | `npm test authz.patient` | `[ ] PASS` |
| **REG-AUTHZ-04**| Authorization | Clinic multi-tenant scope isolation | `npm test authz.clinic` | `[ ] PASS` |
| **REG-APPT-01** | Appointments | Slot search by city, date, and doctor | `npm test appt.search` | `[ ] PASS` |
| **REG-APPT-02** | Appointments | Concurrency lock: double-booking race condition prevention | `npm test appt.lock` | `[ ] PASS` |
| **REG-APPT-03** | Appointments | Full 11-step appointment lifecycle state transitions | `npm test appt.states` | `[ ] PASS` |
| **REG-QUEUE-01**| Clinic Operations| Patient check-in, vitals ingestion, and queue position | `npm test queue.checkin` | `[ ] PASS` |
| **REG-VIDEO-01**| Telehealth | WebRTC room token generation & participant scoping | `npm test video.token` | `[ ] PASS` |
| **REG-CLIN-01** | Clinical Records| Structured diagnosis creation with ICD-10 codes | `npm test clin.diag` | `[ ] PASS` |
| **REG-CLIN-02** | Clinical Records| Digital prescription itemization and PDF formatting | `npm test clin.rx` | `[ ] PASS` |
| **REG-DIAG-01** | Diagnostics | Requisition ordering and clinic queue delivery | `npm test diag.order` | `[ ] PASS` |
| **REG-DIAG-02** | Diagnostics | Report file upload, MIME & magic byte validation | `npm test diag.upload` | `[ ] PASS` |
| **REG-DIAG-03** | Diagnostics | Pre-signed URL generation with 15-minute expiry | `npm test diag.signedurl`| `[ ] PASS` |
| **REG-RECD-01** | Medical Records | Longitudinal timeline assembly & sorting | `npm test recd.timeline`| `[ ] PASS` |
| **REG-SEC-01**  | Security | SQL injection & parameter tampering tests | `npm test sec.sqli` | `[ ] PASS` |
| **REG-SEC-02**  | Security | XSS sanitization in clinical notes and reasons | `npm test sec.xss` | `[ ] PASS` |
| **REG-SEC-03**  | Security | Sliding-window API rate limiter | `npm test sec.ratelimit`| `[ ] PASS` |

---

## 2. Regression Execution Protocol

1. Prior to committing code for any new phase, execute:
   ```bash
   npm run test:regression
   ```
2. If any test in the regression suite fails:
   * **HALT** forward development.
   * Debug and resolve the breaking change immediately.
   * Re-run the regression suite until all items report `PASS`.
3. Update this document with date and commit hash of the verified regression run.
