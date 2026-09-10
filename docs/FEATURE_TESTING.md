# Health & Clinic Network Platform — Feature Testing Manual & Checklists

**Document Version:** 1.0.0  
**Purpose:** Living feature-by-feature manual test procedures for verifying each milestone build.  
**Date:** August 2026

---

## 1. Feature Test Template

```text
Feature: [Feature Name]
Status: [PASS / FAIL / BLOCKED]
Phase: [Phase Number]
Implementation Date: [Date]

Prerequisites:
- Backend running (http://localhost:5000)
- Frontend running (http://localhost:5173)
- Database running with seed data
- Environment variables configured

Test Steps:
1. [Step 1]
2. [Step 2]
3. [Step 3]

Expected Result:
[Detailed expected outcome]

Actual Result:
[Observed outcome during verification]

Status:
[ ] PASS
[ ] FAIL
[ ] BLOCKED

Known Issues:
[Any minor non-blocking items]

Notes:
[Additional context]
```

---

## 2. Phase-Specific Test Scenarios

### 2.1 Module: Authentication & Session Management (`PHASE 4`)

#### `TEST-AUTH-001` — Patient Registration
* **Prerequisites:** Open `http://localhost:5173/register`.
* **Steps:**
  1. Fill Full Name: "Sanjay Patel", Phone: "+919811223344", Email: "sanjay@example.com", Password: "Password123!".
  2. Select City: "Chhindwara", Gender: "Male", DOB: "1990-01-01".
  3. Click "Create Account".
* **Expected Result:** Registration succeeds, simulated OTP modal opens displaying test OTP (`123456`), entering OTP verifies account, and user lands on `/patient/dashboard`.

#### `TEST-AUTH-002` — Multi-Role Login Verification
* **Steps:**
  1. Test logging in as Patient (`patient@health.local`).
  2. Test logging in as Doctor (`doctor.amit@health.local`).
  3. Test logging in as Clinic Staff (`staff.chhindwara@health.local`).
  4. Test logging in as Master Admin (`admin@health.local`).
* **Expected Result:** Each user is redirected strictly to their respective dashboard (`/patient`, `/doctor`, `/clinic`, `/admin`) with appropriate navigation elements.

#### `TEST-AUTH-003` — Invalid Credentials Rejection
* **Steps:** Enter valid email with incorrect password.
* **Expected Result:** Displays "Invalid credentials", keeps input intact, no crash or console error.

#### `TEST-AUTH-004` — Session Expiry & Logout
* **Steps:** Click "Logout" button on top navigation.
* **Expected Result:** Auth token cleared, redirected to `/login`, attempting to go back to `/patient/dashboard` redirects back to `/login`.

---

### 2.2 Module: Clinic Discovery & Appointment Booking (`PHASE 9`)

#### `TEST-APPT-001` — Search Nearby Clinics
* **Steps:**
  1. As logged-in patient, navigate to `/patient/clinics`.
  2. Filter by City: "Chhindwara" and Service: "X-Ray".
* **Expected Result:** Displays "Chhindwara Central Health Clinic" with distance, address, opening hours, and available services.

#### `TEST-APPT-002` — End-to-End Appointment Booking
* **Steps:**
  1. On clinic card, click "Book Appointment".
  2. Select Reason: "Severe throat pain and high fever".
  3. Select Date: Tomorrow, Doctor: "Dr. Amit Verma (General Physician)".
  4. Select Slot: "10:00 AM - 10:20 AM".
  5. Click "Confirm Booking".
* **Expected Result:** Booking completes successfully. Displays Confirmation Card with Appointment Number (e.g. `APT-202608-0001`). Appointment appears under "Upcoming Appointments" in Patient Dashboard.

#### `TEST-APPT-003` — Double-Booking Prevention (Concurrency Test)
* **Steps:**
  1. Open two separate browser tabs with two different patient accounts.
  2. Both select the exact same slot at the exact same second and click "Confirm".
* **Expected Result:** Exactly one patient receives confirmed booking (`201 Created`). The second patient receives error message "This slot was just booked by another patient" (`409 Conflict`) and is prompted to pick another slot.

---

### 2.3 Module: Clinic Check-In & Live Queue (`PHASE 10`)

#### `TEST-QUEUE-001` — Patient Arrival & Check-In
* **Steps:**
  1. Log in as Clinic Staff (`staff.chhindwara@health.local`).
  2. Locate patient appointment `APT-202608-0001` in Today's list.
  3. Click "Check-In Patient".
  4. Input Vitals: BP: `120/80`, Pulse: `78 bpm`, Temp: `100.4 F`, SpO2: `98%`, Weight: `72 kg`.
  5. Click "Confirm Check-In".
* **Expected Result:** Appointment status transitions to `WAITING`, assigned Token #1 in the live queue.

---

### 2.4 Module: Remote Video Consultation (`PHASE 11`)

#### `TEST-VIDEO-001` — Doctor Joins Consultation Room
* **Steps:**
  1. Log in as Doctor (`doctor.amit@health.local`).
  2. In "Live Waiting Queue", click "Start Consultation" on Token #1.
  3. Allow camera and microphone permissions.
* **Expected Result:** Video consultation screen initializes, room status changes to `DOCTOR_CONNECTED` and then `CONSULTATION_STARTED`.

#### `TEST-VIDEO-002` — Clinic Consultation Room Terminal Connects
* **Steps:**
  1. On Clinic Staff dashboard, click "Join Patient Room" for Token #1.
* **Expected Result:** Doctor and Patient/Clinic streams connect with two-way audio/video, mute/unmute controls, and latency display.

---

### 2.5 Module: Diagnosis, Prescription & Test Orders (`PHASE 12, 13, 14`)

#### `TEST-CLINICAL-001` — Record Diagnosis & Prescribe Medication
* **Steps:**
  1. On the Doctor Consultation console, enter:
     * Chief Complaint: "High fever and sore throat"
     * Diagnosis: "Acute Pharyngitis"
     * Add Medicine 1: "Azithromycin 500mg", 1-0-0, 3 Days, After Food.
     * Add Medicine 2: "Paracetamol 650mg", SOS, 3 Days, After Food.
     * Order Diagnostic Test: Category "Pathology", Test "Complete Blood Count (CBC)".
  2. Click "Finalize Consultation & Generate Rx".
* **Expected Result:** Consultation completes, appointment status changes to `DIAGNOSTICS_PENDING`, structured prescription code is issued, and CBC order appears in Clinic Diagnostics queue.

---

### 2.6 Module: Clinic Report Upload & Medical Records (`PHASE 15, 16`)

#### `TEST-REPORT-001` — Clinic Uploads Lab Report
* **Steps:**
  1. As Clinic Staff, navigate to `/clinic/diagnostics`.
  2. Select pending CBC order for patient Rahul.
  3. Upload sample test report `CBC_Report.pdf` (or PNG).
  4. Enter technician notes: "Normal WBC count, mild ESR elevation".
  5. Click "Upload & Complete Test".
* **Expected Result:** Report uploads successfully, appointment status updates to `REPORT_UPLOADED` $\rightarrow$ `COMPLETED`. Notification sent to Patient and Doctor.

#### `TEST-RECORDS-001` — Patient Medical Timeline Review
* **Steps:**
  1. Log in as Patient Rahul.
  2. Navigate to `/patient/medical-records`.
* **Expected Result:** Medical timeline shows the consultation, diagnosis ("Acute Pharyngitis"), viewable prescription, and test report with functioning secure download button.
