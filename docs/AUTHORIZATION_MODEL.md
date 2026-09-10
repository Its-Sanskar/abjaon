# Health & Clinic Network Platform — Authorization Model (RBAC & ReBAC)

**Document Version:** 1.1.0  
**Status:** Mandatory Production Security Policy (Standardized)  
**Date:** August 2026

---

## 1. Core Philosophy: Zero-Trust Healthcare Authorization

In a clinical network platform handling Protected Health Information (PHI) and diagnostic data, **Role-Based Access Control (RBAC) alone is fundamentally inadequate**. A user possessing the `DOCTOR` role must NOT have unrestricted access to all patients in the platform.

The system enforces a **Dual-Layer Authorization Engine**:
1. **Layer 1: Role-Based Access Control (RBAC)** — Coarse validation of actor permissions against the 5 technical roles.
2. **Layer 2: Relationship-Based Access Control (ReBAC)** — Fine-grained validation of clinical, institutional, and temporal relationships between the actor and the requested healthcare resource.

```
                  ┌──────────────────────────────┐
                  │      Incoming API Request    │
                  └──────────────┬───────────────┘
                                 │
                 ┌───────────────▼───────────────┐
                 │    Authentication Middleware  │ ── Verified JWT & User Identity
                 └───────────────┬───────────────┘
                                 │
                 ┌───────────────▼───────────────┐
                 │     Layer 1: RBAC Guard       │ ── Is role allowed to invoke this endpoint?
                 └───────────────┬───────────────┘
                                 │ Pass
                 ┌───────────────▼───────────────┐
                 │     Layer 2: ReBAC Guard      │ ── Does active treatment / clinic scope exist?
                 └───────────────┬───────────────┘
                                 │ Pass
                 ┌───────────────▼───────────────┐
                 │    Execute Clinical Handler   │
                 └───────────────────────────────┘
```

---

## 2. Five Platform Roles & Permission Matrix (RBAC)

The technical platform enforces **5 technical roles**:

```text
PATIENT
DOCTOR
CLINIC_STAFF
CLINIC_ADMIN
MASTER_ADMIN
```

| Resource / Endpoint | `PATIENT` | `DOCTOR` | `CLINIC_STAFF` | `CLINIC_ADMIN` | `MASTER_ADMIN` |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **View Clinics & Availability** | ✅ Read All | ✅ Read All | ✅ Read Own Clinic | ✅ Read Own Clinic | ✅ Read/Write All |
| **Book Appointment** | ✅ Self Only | ❌ Denied | ✅ Walk-in (Own Clinic) | ✅ Walk-in (Own Clinic) | ❌ Denied |
| **Register Walk-In Patient** | ❌ Denied | ❌ Denied | ✅ Allowed (Own Clinic) | ✅ Allowed (Own Clinic) | ❌ Denied |
| **Manage Clinic Queue & Check-In** | ❌ Denied | ❌ Denied | ✅ Own Clinic | ✅ Own Clinic | ❌ Denied |
| **Manage Clinic Staff Accounts** | ❌ Denied | ❌ Denied | ❌ Denied | ✅ Own Clinic | ✅ All Clinics |
| **Join Video Consultation** | ✅ Own Appt | ✅ Assigned Appt | ❌ Denied (Facilitate Only) | ❌ Denied | ❌ Denied |
| **Write Diagnosis & Prescription**| ❌ Denied | ✅ Assigned Appt | ❌ Denied | ❌ Denied | ❌ Denied |
| **Order Diagnostic Tests** | ❌ Denied | ✅ Assigned Appt | ❌ Denied | ❌ Denied | ❌ Denied |
| **Upload Diagnostic Report** | ❌ Denied | ❌ Denied | ✅ Own Clinic | ✅ Own Clinic | ❌ Denied |
| **View Medical Reports / Signed URLs** | ✅ Self Only | ✅ Treated Patients Only | ✅ Own Clinic (Uploaded) | ✅ Own Clinic | 🔒 Audited Metadata Only |
| **View Audit Logs** | ❌ Denied | ❌ Denied | ❌ Denied | 🔒 Own Clinic Logs | ✅ All Network Logs |
| **Onboard Clinics & Doctors** | ❌ Denied | ❌ Denied | ❌ Denied | ❌ Denied | ✅ Full Control |

---

## 3. Relationship-Based Access Control (ReBAC) Rules

### 3.1 Patient Context Rules
* A `PATIENT` can **ONLY** read and mutate their own profile, appointments, prescriptions, and medical reports.
* Rule: `resource.patient_id === authenticated_user.patient_id`.
* Any attempt by Patient A to pass `patientId = Patient B` is rejected with `HTTP 403 Forbidden` and logged in `audit_logs`.

### 3.2 Doctor Context Rules
* A `DOCTOR` can access a patient's medical records (past consultations, diagnoses, prescriptions, diagnostic reports) **ONLY IF**:
  1. The doctor has an **active appointment today** with the patient (state: `CHECKED_IN`, `WAITING`, `DOCTOR_CONNECTED`, `CONSULTATION_STARTED`, `CONSULTATION_COMPLETED`, `DIAGNOSTICS_PENDING`).
  2. **OR** the doctor was the **primary treating doctor** in a historically completed consultation with that patient.
* Any unassigned Doctor B attempting to query Patient X's records is rejected with `HTTP 403 Forbidden`.

### 3.3 Clinic Staff & Clinic Admin Context Rules
* `CLINIC_STAFF` and `CLINIC_ADMIN` can only view appointments, patient arrivals, waiting queues, and diagnostic orders originating from their **assigned `clinic_id`**.
* Rule: `resource.clinic_id === authenticated_user.clinic_id`.
* Clinic Staff / Admin at Clinic 01 cannot view queues or reports uploaded by Clinic 02.
* `CLINIC_ADMIN` has additional authority to manage staff members and clinic settings strictly within their assigned `clinic_id`.

### 3.4 Master Admin Context Rules
* Master Admin has platform-wide operational authority (managing cities, approving clinic licenses, verifying doctor credentials, viewing appointment throughput metrics).
* **PHI Separation:** Master Admin does NOT have automated access to read patient clinical diagnosis text or view diagnostic images without explicit audited emergency protocol activation.

---

## 4. Authorization Test Matrix

| Test ID | Scenario | Actor | Target Resource | Expected Response |
| :--- | :--- | :--- | :--- | :---: |
| **AUTHZ-001** | Patient requests own prescription | `PATIENT_01` | Prescription for `PATIENT_01` | `200 OK` |
| **AUTHZ-002** | Patient requests another patient's report | `PATIENT_01` | Report for `PATIENT_02` | `403 Forbidden` |
| **AUTHZ-003** | Doctor requests record for assigned queue patient | `DOCTOR_01` | Record for `PATIENT_01` (Active Appt) | `200 OK` |
| **AUTHZ-004** | Unassigned Doctor requests unassigned patient | `DOCTOR_02` | Record for `PATIENT_01` (No Appt) | `403 Forbidden` |
| **AUTHZ-005** | Clinic Staff views own clinic's waiting queue | `STAFF_CLINIC_01`| Queue for `CLINIC_01` | `200 OK` |
| **AUTHZ-006** | Clinic Staff views another clinic's queue | `STAFF_CLINIC_01`| Queue for `CLINIC_02` | `403 Forbidden` |
| **AUTHZ-007** | Clinic Admin views other clinic's reports | `ADMIN_CLINIC_01`| Reports for `CLINIC_02` | `403 Forbidden` |
| **AUTHZ-008** | Clinic Staff attempts to access Master Admin API | `STAFF_CLINIC_01`| `POST /api/v1/admin/cities` | `403 Forbidden` |
| **AUTHZ-009** | Patient attempts to upload diagnostic report | `PATIENT_01` | `POST /api/v1/reports` | `403 Forbidden` |
| **AUTHZ-010** | Unauthenticated user attempts to book slot | Anonymous | `POST /api/v1/appointments` | `401 Unauthorized` |
