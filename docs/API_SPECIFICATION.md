# Health & Clinic Network Platform — API Specification

**Document Version:** 1.1.0  
**Base URL:** `/api/v1`  
**Standard Response Envelope:**
```json
{
  "success": true,
  "data": {},
  "meta": { "requestId": "req_12345", "timestamp": "2026-08-23T23:30:00Z" }
}
```
**Standard Error Envelope:**
```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE_STRING",
    "message": "Human-readable error explanation",
    "details": []
  },
  "meta": { "requestId": "req_12345", "timestamp": "2026-08-23T23:30:00Z" }
}
```

---

## 1. Authentication & Identity (`/api/v1/auth`)

### 1.1 Patient Self-Registration
* **Endpoint:** `POST /api/v1/auth/register`
* **Auth:** None (Public)
* **Request Body:**
  ```json
  {
    "phone": "+919876543210",
    "email": "patient@example.com",
    "password": "SecurePassword123!",
    "fullName": "Rahul Sharma",
    "cityId": "c4b3a1d2-0000-0000-0000-000000000001",
    "dateOfBirth": "1992-05-14",
    "gender": "MALE"
  }
  ```
* **Response (201 Created):**
  ```json
  {
    "success": true,
    "data": {
      "user": { "id": "u1", "phone": "+919876543210", "role": "PATIENT", "status": "PENDING_VERIFICATION" },
      "patient": { "id": "p1", "fullName": "Rahul Sharma" },
      "otpSent": true
    }
  }
  ```

### 1.2 User Login
* **Endpoint:** `POST /api/v1/auth/login`
* **Auth:** None
* **Request Body:**
  ```json
  {
    "identifier": "+919876543210", // phone or email
    "password": "SecurePassword123!"
  }
  ```
* **Response (200 OK):** Returns JWT access token and user role (`PATIENT`, `DOCTOR`, `CLINIC_STAFF`, `CLINIC_ADMIN`, `MASTER_ADMIN`).

---

## 2. Walk-In Patient Registration (`/api/v1/clinic-operations/walk-in`)

### 2.1 On-Site Walk-In Patient Registration (MVP Confirmed)
* **Endpoint:** `POST /api/v1/clinic-operations/walk-in`
* **Auth:** `CLINIC_STAFF`, `CLINIC_ADMIN`
* **Request Body:**
  ```json
  {
    "phone": "+919811223344",
    "fullName": "Suresh Patel",
    "age": 45,
    "gender": "MALE",
    "cityId": "c4b3a1d2-0000-0000-0000-000000000001",
    "address": "Village Bamhori, Near Chhindwara",
    "emergencyContact": "+919811223399"
  }
  ```
* **Behavior:** Checks if patient with phone already exists to prevent duplicate identities. If not, creates basic user + patient profile and returns `patientId` for immediate appointment booking.

---

## 3. Clinics & Doctor Discovery (`/api/v1/clinics`, `/api/v1/doctors`)

### 3.1 Search Nearby Clinics
* **Endpoint:** `GET /api/v1/clinics`
* **Auth:** Public / Authenticated
* **Query Parameters:** `cityId`, `lat`, `lng`, `service`, `search`, `page`, `limit`

### 3.2 Get Available Time Slots for Specific Doctor at Clinic
* **Endpoint:** `GET /api/v1/clinics/:clinicId/slots`
* **Query Parameters:** `date` (YYYY-MM-DD), `doctorId` (Required for MVP direct doctor booking)
* **Response (200 OK):** Array of available, unbooked slots for the selected doctor.

---

## 4. Appointment Booking & Cancellation Engine (`/api/v1/appointments`)

### 4.1 Book New Appointment
* **Endpoint:** `POST /api/v1/appointments`
* **Auth:** `PATIENT` (Self) or `CLINIC_STAFF` / `CLINIC_ADMIN` (Walk-in)
* **Request Body:**
  ```json
  {
    "clinicId": "c1",
    "doctorId": "doc-01",
    "slotId": "slot-101",
    "reasonForVisit": "High fever and dry cough",
    "patientId": "p1" // Required if booked by Clinic Staff for walk-in
  }
  ```
* **Concurrency Protection:** Uses PostgreSQL `SELECT FOR UPDATE` on slot row inside an isolated transaction.
* **Success (201 Created):** Returns appointment details and number.
* **Failure (409 Conflict):**
  ```json
  {
    "success": false,
    "error": { "code": "SLOT_ALREADY_BOOKED", "message": "The selected time slot has just been reserved by another patient." }
  }
  ```

### 4.2 Cancel Appointment
* **Endpoint:** `POST /api/v1/appointments/:id/cancel`
* **Auth:** `PATIENT` (Self) or `CLINIC_STAFF` / `CLINIC_ADMIN`
* **Validation:** For patients, validates that the cancellation is requested at least **2 hours before the scheduled appointment start time**.
* **Response (200 OK):** Appointment status updated to `CANCELLED`, slot released.

---

## 5. Clinic Operations & Live Queue (`/api/v1/clinic-operations`)

### 5.1 Patient Check-In & Vital Signs
* **Endpoint:** `POST /api/v1/clinic-operations/check-in`
* **Auth:** `CLINIC_STAFF`, `CLINIC_ADMIN`
* **Request Body:**
  ```json
  {
    "appointmentId": "apt-501",
    "vitals": {
      "bp": "120/80",
      "pulse": 76,
      "temperature": "101.2 F",
      "spo2": 98,
      "weightKg": 70
    }
  }
  ```
* **Response (200 OK):** Status updated to `WAITING`, queue token assigned.

---

## 6. Telehealth Video Consultation (`/api/v1/consultations`)

### 6.1 Generate LiveKit Room Token
* **Endpoint:** `POST /api/v1/consultations/:appointmentId/token`
* **Auth:** `DOCTOR` (assigned), `PATIENT` (assigned), or `CLINIC_STAFF` / `CLINIC_ADMIN` (assigned clinic)
* **Response (200 OK):** Returns LiveKit room token, server URL, and role permissions.

### 6.2 Complete Consultation & Submit Diagnosis, Rx & Diagnostic Orders
* **Endpoint:** `POST /api/v1/consultations/:appointmentId/finalize`
* **Auth:** `DOCTOR` (Assigned to appointment)
* **Response (200 OK):** Creates diagnosis, generates structured prescription, creates diagnostic requisitions, and sets appointment status to `DIAGNOSTICS_PENDING` (or `COMPLETED` if no tests ordered).

---

## 7. Diagnostic Requisitions & Secure Reports (`/api/v1/diagnostics`, `/api/v1/reports`)

### 7.1 Upload Diagnostic Report File
* **Endpoint:** `POST /api/v1/diagnostics/:diagnosticRequestId/report`
* **Auth:** `CLINIC_STAFF`, `CLINIC_ADMIN` (Own clinic scope)
* **Content-Type:** `multipart/form-data`
* **Validation:** File max 15MB, MIME `application/pdf`, `image/jpeg`, `image/png`, magic-byte signature checked.

### 7.2 Get Secure Temporary Download Link for Report
* **Endpoint:** `GET /api/v1/reports/:reportId/download`
* **Auth:** `PATIENT` (Own report), `DOCTOR` (Treated patient), `CLINIC_STAFF` / `CLINIC_ADMIN` (Own clinic)
* **Response (200 OK):** Returns time-limited (15-minute) HMAC pre-signed S3 URL.

---

## 8. Master Admin Oversight (`/api/v1/admin`)

* `GET /api/v1/admin/analytics` — Platform metrics by city, clinic, doctor.
* `POST /api/v1/admin/cities` — Create city hub.
* `POST /api/v1/admin/clinics` — Onboard and verify clinic.
* `POST /api/v1/admin/doctors` — Onboard and verify doctor credentials.
* `GET /api/v1/admin/audit-logs` — Forensic security audit log query.
