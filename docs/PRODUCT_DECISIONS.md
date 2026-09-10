# Health & Clinic Network Platform — Confirmed Product & Architectural Decisions

**Document Version:** 1.0.0  
**Status:** Approved & Frozen for MVP Baseline  
**Date:** August 2026

---

## 1. Confirmed MVP Decisions Baseline

| Decision Item | Confirmed Decision | Architectural / Functional Implementation |
| :--- | :--- | :--- |
| **1. Walk-In Patient Registration** | **YES (Included in MVP)** | Clinic staff (`CLINIC_STAFF` / `CLINIC_ADMIN`) can register on-site walk-in patients via `POST /api/v1/clinic-operations/walk-in`. Duplicate accounts are avoided by checking mobile numbers before creation. |
| **2. Appointment Cancellation Cutoff** | **2 Hours (MVP Default)** | Patients can cancel or reschedule appointments up to **2 hours before the scheduled slot start time**. After the 2-hour window, only clinic staff or system administrators can override/cancel. |
| **3. Doctor Assignment Mode** | **Specific Doctor Selection (MVP)** | The booking engine follows: `Patient → Select Problem → Select Date → Select Clinic → Select Available Doctor → Select Available Slot → Confirm`. (Automated specialty-queue doctor routing is deferred to post-MVP). |
| **4. Technical User Roles** | **5 Technical Roles** | `PATIENT`, `DOCTOR`, `CLINIC_STAFF`, `CLINIC_ADMIN`, `MASTER_ADMIN`. `CLINIC_STAFF` and `CLINIC_ADMIN` are clinic-scoped. Master Admin has platform oversight with audited clinical data barriers. |
| **5. Backend Framework** | **Node.js + TypeScript + Express** | High-performance, mature, clean architecture (Controller $\rightarrow$ Service $\rightarrow$ Repository) with Zod validation. |
| **6. Database & ORM** | **PostgreSQL 16 + Prisma ORM** | ACID transactions, pessimistic row-level locking (`SELECT FOR UPDATE`) for appointment concurrency, JSONB for vitals, and version-controlled SQL migrations. |
| **7. Cache & Background Queue** | **Redis 7 + BullMQ** | Fast in-memory queue management, token revocation blocklists, sliding-window rate limiting, and asynchronous reminder jobs. |
| **8. Real-Time Transport** | **Socket.IO** | Bi-directional event broadcasting for live queue updates, arrival pings, and tele-consult room connection state triggers. |
| **9. Video Consultation** | **LiveKit / WebRTC** | Media SFU architecture with DTLS-SRTP transport encryption and server-generated JWT access tokens. |
| **10. File Storage** | **Private AWS S3 or S3-Compatible** | Zero public access buckets. Report files stored under random UUID keys; accessed strictly via short-lived (15-minute) HMAC pre-signed URLs after backend ReBAC verification. |

---

## 2. Distinction: MVP Scope vs. Future Platform Roadmap

### 2.1 MVP Scope (Guaranteed in Initial Release)
* Complete 5-role authentication with JWT, OTP, and session rotation.
* Multi-city network topology (Chhindwara, Jabalpur, Bhopal).
* Clinic discovery and specific-doctor slot booking engine with concurrency locking.
* On-site walk-in patient registration by clinic staff.
* Clinic check-in, vital signs recording (BP, Pulse, Temp, SpO2, Weight), and live queue.
* Remote video tele-consultation via WebRTC / LiveKit.
* Clinical charting, ICD-10 diagnosis recording, and structured digital prescription generation.
* Diagnostic test requisition (Pathology & Imaging) and secure report upload.
* Private file storage with magic-byte verification and expiring pre-signed URLs.
* Centralized Patient Medical Records timeline.
* Master Admin management for cities, clinics, doctors, and forensic audit logs.

### 2.2 Future Roadmap (Deferred to Subsequent Phases)
* Automated specialty-based doctor queue load balancing.
* Online payment gateway integration (Razorpay / UPI webhooks).
* Insurance / TPA claim processing.
* Integrated pharmacy inventory management and doorstep medicine delivery.
* Third-party diagnostic lab network API aggregation.
* AI clinical decision support, symptom triage, and auto-transcription.
* ABDM (Ayushman Bharat Digital Mission) ABHA ID integration.
* Multilingual UI localization (Hindi, Marathi, etc.).
* Automated WhatsApp Business notification bots.
