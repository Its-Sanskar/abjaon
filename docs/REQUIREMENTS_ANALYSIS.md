# Health & Clinic Network Platform — Requirements Analysis

**Document Version:** 1.1.0  
**Status:** Approved Specification Baseline (Post-Review Standardized)  
**Primary Source of Truth:** `Health_Clinic_Network_Platform.pdf`  
**Date:** August 2026

---

## 1. Executive Summary & Product Vision

### 1.1 One-Line Vision
> *"Local clinics ko remote doctors aur digital healthcare infrastructure se connect karke quality healthcare ko patients ke nearest location tak lana."*  
> *(To connect local physical clinics with remote specialist doctors and digital healthcare infrastructure, delivering quality healthcare directly to patients at their nearest local clinic.)*

### 1.2 Core Product Philosophy
The platform is **not merely a video-calling application**. The core value chain of this healthcare delivery platform is:
$$\text{Appointment} \longrightarrow \text{Physical Clinic Visit} \longrightarrow \text{Remote Doctor Consultation} \longrightarrow \text{Physical Diagnostics} \longrightarrow \text{Digital Medical Records}$$

The system bridges the gap between rural/semi-urban physical healthcare points of care (partnered clinics) and specialized medical practitioners located anywhere, backed by integrated diagnostic sample collection, report verification, and lifelong longitudinal patient health records.

---

## 2. Stakeholders & Technical User Roles

The technical authorization and access control model strictly defines **five distinct roles**:

```text
PATIENT
DOCTOR
CLINIC_STAFF
CLINIC_ADMIN
MASTER_ADMIN
```

| Technical Role | Scope & Authority | Primary Responsibilities |
| :--- | :--- | :--- |
| **`PATIENT`** | Individual / End-Consumer | Discovers clinics, books appointments with specific doctors, visits physical clinic, receives remote consultation, views diagnosis, downloads digital prescriptions, accesses diagnostic reports, and tracks health timeline. |
| **`CLINIC_STAFF`** | Physical Facility Operator (Clinic-Scoped) | Manages daily clinic appointments, onboards on-site walk-in patients, verifies arrivals, checks in patients, records vitals, manages live queue, facilitates consultation terminal, coordinates diagnostics, uploads reports with metadata, and generates invoices. |
| **`CLINIC_ADMIN`** | Facility Lead / Manager (Clinic-Scoped) | Holds all `CLINIC_STAFF` permissions plus staff management, clinic profile/hours management, facility billing reports, and clinic-level audit reviews for their assigned clinic. |
| **`DOCTOR`** | Healthcare Provider (Remote / In-Person) | Configures availability slots, reviews assigned waiting patients, conducts secure video consultations, records clinical observations/diagnoses, issues structured digital prescriptions, recommends diagnostic tests, and reviews diagnostic reports for treated patients. |
| **`MASTER_ADMIN`** | Central Platform Operator | Manages cities and regional clusters, onboards and verifies clinics and doctors, monitors network appointments and operational metrics, audits platform security logs, oversees platform billing, and maintains system configurations. |

---

## 3. Comprehensive Feature Breakdown by Role

### 3.1 Patient Features
* **Authentication & Identity:**
  * Mobile number & Email registration.
  * Secure password authentication + OTP verification for mobile/email confirmation.
  * Forgot password / Password reset flow.
  * Profile verification & status badges.
  * Secure multi-device session management and logout.
* **Patient Profile Management:**
  * Core fields: Full Name, Date of Birth, Age, Gender, Mobile Number, Email, Address, City, Emergency Contact, Profile Photo.
  * Extended medical profile: Blood Group, Allergies, Existing Chronic Conditions, Emergency Medical Notes.
* **Location-Based Clinic Discovery:**
  * Geolocation & City-based clinic search.
  * Detailed clinic profile cards: Clinic Name, Address, Distance calculation, Opening hours, Available medical specialties & diagnostic services, Doctor availability, Contact info, Navigation / Maps link.
  * Filtering by location/city, service type, and earliest available time slot.
* **Appointment Booking Engine (Specific Doctor Selection):**
  * Step-by-step wizard: Health Problem / Reason $\rightarrow$ Target Date $\rightarrow$ Nearby Partner Clinic $\rightarrow$ Select Specific Available Doctor $\rightarrow$ Available Time Slot $\rightarrow$ Confirmation.
  * Instant booking confirmation with reference ID and digital receipt.
* **Appointment Status Tracking & Cancellation:**
  * Real-time 11-stage progress tracker.
  * Appointment cancellation & rescheduling permitted up to **2 hours before the scheduled appointment** (MVP default).
* **Notifications & Reminders:**
  * Multi-channel delivery: In-app notifications, Push notifications, SMS, Email.
  * Trigger points: Booking confirmation, 24-hour reminder, 1-hour clinic reminder, Clinic arrival verification, Doctor connected notification, Report ready alert.
* **Centralized Digital Medical Records:**
  * Interactive chronological **Healthcare Timeline**.
  * Consultation history (Date, Doctor, Clinic, Symptoms, Diagnosis, Prescription).
  * Diagnostic history (Test name, Date, Clinic, Lab status, PDF report viewer/downloader).
  * Prescriptions archive (Medicine details, dosage, frequency, dietary instructions).

---

### 3.2 Clinic Features (`CLINIC_STAFF` & `CLINIC_ADMIN`)
* **Clinic Operations & Dashboard:**
  * High-level operational summary: Today's appointments count, Checked-in count, In-consultation count, Diagnostics pending count, Reports uploaded.
* **Walk-In Patient Registration (MVP Confirmed):**
  * Clinic staff can create a basic profile for walk-in patients who do not own a smartphone or existing account.
  * Verification checks on mobile number to prevent duplicate patient profiles.
  * Immediate booking of the walk-in patient into available clinic slots.
* **Appointment Management:**
  * Real-time list of daily and upcoming bookings with status badges.
  * Filtering by date, doctor, status, and patient search.
  * Actions: Check-in, Mark arrived, Add to queue, Initiate consultation, Reschedule, Cancel.
* **Patient Arrival & Live Queue Handling:**
  * On-site appointment verification via Appointment ID / Mobile number.
  * Instant Check-In status update and automated addition to Doctor's active waiting queue.
  * Capture of live vital signs (Blood Pressure, Pulse, Temperature, SpO2, Weight) during check-in.
  * Token / Queue position assignment for smooth on-site patient flow.
* **Remote Video Consultation Facilitation:**
  * Clinic-side consultation room interface with camera/mic hardware checks.
  * One-click "Connect Doctor" action when the patient is seated in the clinic consultation room.
  * Real-time audio/video stream with session state synchronization.
* **Diagnostic Test Management & Report Upload:**
  * Incoming test requests feed generated by doctors during consultations (Pathology & Imaging).
  * Test execution tracking: *Requested $\rightarrow$ Sample Collected / Scan Performed $\rightarrow$ Processing $\rightarrow$ Report Ready*.
  * Secure report uploader supporting PDF, JPG, PNG.
  * Compulsory metadata attachment: Patient ID, Appointment ID, Ordering Doctor ID, Clinic ID, Test Type, Test Date, Upload Date/Time, Technician notes.
* **Clinic Billing & Invoicing:**
  * Invoice generation combining Doctor Consultation Fee + Clinic Diagnostic Charges + Facility Fees.
  * Payment status tracking (*Pending, Paid, Partial, Refunded*).
  * Print and export receipts for physical handover to patients.
* **Clinic Analytics (`CLINIC_ADMIN`):**
  * Daily patient throughput, consultation completion rate, test turnaround times, and daily revenue breakdown.

---

### 3.3 Doctor Features (`DOCTOR`)
* **Doctor Dashboard & Schedule:**
  * Daily consultation schedule and time-slot overview.
  * Live waiting queue indicator with elapsed wait time per patient.
  * Doctor availability and vacation/unavailability calendar configuration.
* **Strict Relationship-Based Patient Access:**
  * Access limited strictly to assigned patients with active appointments today or previously treated patients.
  * Patient history review prior to or during the consultation.
* **Tele-Consultation Console:**
  * WebRTC video/audio interface (LiveKit client integration).
  * Simultaneous side-by-side clinical charting: Chief Complaint, Symptoms, Vitals (captured by clinic staff), Clinical Observations, Diagnosis.
  * Doctor private clinical notes.
* **Digital Prescription Module:**
  * Structured multi-item prescription builder:
    * Medicine Name (Generic / Brand)
    * Dosage (e.g., 500mg, 1 tablet)
    * Frequency (e.g., 1-0-1, Once Daily, TID)
    * Duration (e.g., 5 days, 1 month)
    * Timing relative to food (Before food, After food, With food)
    * Specific patient instructions & warnings.
* **Diagnostic Test Recommendation:**
  * Pathology tests: Complete Blood Count (CBC), ESR, Fasting/PP Blood Sugar, Liver Function Tests (LFT), Kidney Function Tests (KFT), Lipid Profile, Urine Routine, etc.
  * Imaging modalities: X-Ray, Ultrasound / Sonography, CT Scan, MRI, ECG.
  * Clinical urgency flags and special diagnostic instructions.
* **Report Review & Follow-Up:**
  * Incoming notification when a clinic uploads a requested test report.
  * Side-by-side report viewer with previous consultation context.
  * Follow-up consultation scheduling and advice.

---

### 3.4 Master Admin Features (`MASTER_ADMIN`)
* **Multi-City & Regional Network Management:**
  * Create, activate, and manage City hubs (e.g., Chhindwara, Jabalpur, Bhopal, etc.).
  * Assign clinics and regional doctor clusters to specific cities.
* **Clinic Lifecycle Management:**
  * Onboard partner clinics, verify physical registration/license credentials, configure diagnostic facilities available at clinic, activate/deactivate clinics, assign operating hours.
* **Doctor Network Management:**
  * Onboard doctors, verify medical registration council IDs (NMC / State Medical Council), manage specialties, assign services/cities, set consultation rates, and review tele-consult activity.
* **Patient & Operational Oversight:**
  * Search patients across the network by ID/Mobile.
  * Monitor appointment volume, bottlenecks, and system uptime.
  * Medical privacy barrier: Master Admin has administrative view (metadata, appointment status, support logs) and cannot view raw medical notes or diagnoses without explicit audited emergency consent.
* **Platform Analytics & Reporting:**
  * Network-wide metrics: Total Patients, Total Clinics, Total Doctors, Total Appointments, Total Consultations Completed.
  * City-level performance: Active clinics, appointment load, doctor availability.
  * Clinic-level performance: Patient throughput, test volumes, cancellation rates, revenue.
  * Doctor-level metrics: Consultations completed, average consultation duration.
* **Comprehensive Audit Trail & Security Logs:**
  * Immutable logging of all identity, authentication, record access, report upload, and admin configuration events.

---

## 4. End-to-End Core Workflows

### 4.1 Master Appointment Lifecycle (11 States)

```mermaid
stateDiagram-v2
    [*] --> BOOKED: Patient books specific Doctor slot
    BOOKED --> CONFIRMED: System / Clinic auto-confirms
    CONFIRMED --> PATIENT_ARRIVED: Patient reaches clinic
    PATIENT_ARRIVED --> CHECKED_IN: Clinic staff verifies & records vitals
    CHECKED_IN --> WAITING: Added to Doctor Live Queue
    WAITING --> DOCTOR_CONNECTED: Doctor joins room
    DOCTOR_CONNECTED --> CONSULTATION_STARTED: Video & mic established
    CONSULTATION_STARTED --> CONSULTATION_COMPLETED: Doctor finalizes diagnosis & Rx
    CONSULTATION_COMPLETED --> DIAGNOSTICS_PENDING: Tests ordered by Doctor
    CONSULTATION_COMPLETED --> COMPLETED: No tests ordered
    DIAGNOSTICS_PENDING --> REPORT_UPLOADED: Clinic uploads lab/imaging reports
    REPORT_UPLOADED --> COMPLETED: Doctor reviews report & completes case
    
    BOOKED --> CANCELLED: Patient cancels (>= 2h prior) / Clinic cancels
    CONFIRMED --> CANCELLED: Patient cancels (>= 2h prior) / Clinic cancels
    CONFIRMED --> NO_SHOW: Patient fails to arrive
```

---

## 5. Scope Management: MVP vs. Future Roadmap

### 5.1 MVP Deliverables (Phase Baseline)
* 5-role authentication model (`PATIENT`, `DOCTOR`, `CLINIC_STAFF`, `CLINIC_ADMIN`, `MASTER_ADMIN`) with RBAC & Relationship-Based Access Control.
* On-site Walk-In Patient Registration by Clinic Staff.
* City and Clinic discovery engine with specific doctor availability filtering.
* Concurrency-safe appointment booking engine with pessimistic row-level locking (`SELECT FOR UPDATE`).
* 2-hour appointment cancellation window.
* Clinic check-in, vital signs recording, and live waiting queue manager.
* Remote video consultation via WebRTC (LiveKit) with secure room authorization tokens.
* Clinical diagnosis editor, structured digital prescription generator, and diagnostic test requisition.
* Secure multi-format report uploader with metadata, magic byte validation, and time-limited (15-min) signed URLs.
* Centralized Patient Medical Records and chronological timeline.
* Real-time notifications and activity audit logging.
* Master Admin dashboard for City, Clinic, Doctor, and Appointment management.

### 5.2 Future Roadmap (Post-MVP Enhancements)
* Automatic specialty-based doctor queue assignment.
* Online payment gateway integration (Razorpay / Stripe / UPI auto-settlement).
* Insurance claim processing & TPA portal.
* Integrated pharmacy inventory and door-step medicine delivery tracking.
* External third-party diagnostic lab aggregator APIs.
* AI-assisted clinical decision support, symptom checkers, and automated transcription.
* ABDM (Ayushman Bharat Digital Mission) M1, M2, M3 compliance with ABHA ID integration.
* Multilingual UI (Hindi, Marathi, Gujarati, etc.).
* Automated WhatsApp Business API interactive chatbot for booking and report delivery.

---

## 6. Regulatory & Compliance Boundaries

> [!IMPORTANT]
> The engineering controls implemented (encryption, access controls, audit logging, signed URLs) provide technical safeguards. Full formal compliance with the following frameworks requires administrative, organizational, and legal validation prior to production deployment:

1. **Digital Personal Data Protection (DPDP) Act 2023 (India):** Explicit patient consent tracking, strict purpose limitation, data minimization, and verified data retention/erasure policies.
2. **Telemedicine Practice Guidelines (NMC, India):** Mandatory verification of registered medical practitioner (RMP) credentials, standard prescription format adherence, and consultation auditability.
3. **Medical Record Retention Policies:** Legal requirements governing minimum retention periods for clinical diagnostic records and prescriptions.
