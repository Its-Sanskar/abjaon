# Health & Clinic Network Platform — Technical Architecture

**Document Version:** 1.1.0  
**Status:** Production Design Baseline (Standardized)  
**Date:** August 2026

---

## 1. System Overview & Architectural Topology

The **Health & Clinic Network Platform** is built using a clean, high-concurrency, modular architecture designed for multi-city, multi-clinic scale.

```
                                    ┌────────────────────────┐
                                    │    CloudFlare / WAF    │ (DDoS Protection, SSL/TLS)
                                    └───────────┬────────────┘
                                                │
                                    ┌───────────▼────────────┐
                                    │ Reverse Proxy / Nginx  │ (SSL Termination, Rate Limit)
                                    └───────────┬────────────┘
                                                │
                 ┌──────────────────────────────┼──────────────────────────────┐
                 │                              │                              │
     ┌───────────▼───────────┐      ┌───────────▼───────────┐      ┌───────────▼───────────┐
     │  Patient Web / Mobile │      │   Clinic Workstation  │      │    Doctor Portal      │
     │  (React + Vite + TS)  │      │  (React + Vite + TS)  │      │  (React + Vite + TS)  │
     └───────────┬───────────┘      └───────────┬───────────┘      └───────────┬───────────┘
                 │                              │                              │
                 └──────────────────────────────┼──────────────────────────────┘
                                                │ REST APIs + Socket.IO WebSockets
                                    ┌───────────▼────────────┐
                                    │  API Gateway / Express │
                                    │  Auth & ReBAC Guards   │
                                    └───────────┬────────────┘
                                                │
     ┌──────────────────────────────────────────┼──────────────────────────────────────────┐
     │                                          │                                          │
┌────▼─────────────────┐            ┌───────────▼────────────┐                ┌────────────▼────────────┐
│ Core Clinical Engine │            │ Appointment & Queue Svc│                │  Telehealth WebRTC Svc  │
│ (Patient, Rx, Diag)  │            │ (Pessimistic Locking)  │                │   (LiveKit SFU Relay)   │
└────┬─────────────────┘            └───────────┬────────────┘                └────────────┬────────────┘
     │                                          │                                          │
     └──────────────────────────────────────────┼──────────────────────────────────────────┘
                                                │
        ┌───────────────────────┬───────────────┴───────────────┬───────────────────────┐
        │                       │                               │                       │
┌───────▼────────┐      ┌───────▼────────┐              ┌───────▼────────┐      ┌───────▼────────┐
│ PostgreSQL 16  │      │ Redis 7        │              │ Secure Object  │      │ BullMQ Worker  │
│ Prisma ORM     │      │ (Cache/Queues) │              │ Storage (S3)   │      │ (Reminders/PDF)│
└────────────────┘      └────────────────┘              └────────────────┘      └────────────────┘
```

---

## 2. Standardized Technology Stack Selection & Rationale

| Layer | Standardized Technology | Rationale for Selection |
| :--- | :--- | :--- |
| **Frontend Framework** | **React 18 + Vite + TypeScript** | High-performance SPA with instant reactive state updates for clinic queues and doctor clinical charting. Strict typing shared across DTOs. |
| **State Management** | **TanStack Query v5 + Zustand** | TanStack Query manages server state, automated background re-fetching, cache invalidation, and optimistic queue updates. Zustand provides lightweight global auth & UI state. |
| **Styling & UI Tokens** | **Tailwind CSS + Lucide Icons** | Utility-first design tokens with custom healthcare color palette, high contrast, and responsive layout primitives. |
| **Backend Runtime** | **Node.js (v20 LTS) + TypeScript + Express** | Battle-tested, stable runtime with rich ecosystem for WebSockets, WebRTC signaling, PDF generation, and middleware orchestration. |
| **Database Engine** | **PostgreSQL 16** | Robust ACID transaction support, native row-level locking (`SELECT ... FOR UPDATE`) critical for preventing slot double-booking, and native JSONB for clinical vitals. |
| **ORM & Migrations** | **Prisma ORM** | Type-safe query generation, deterministic SQL migrations, robust connection pooling, and automated TypeScript schema derivation. |
| **Cache & Background Queue** | **Redis 7 + BullMQ** | Ultra-low latency in-memory data store for live waiting queue counters, token revocation blocklist, sliding-window rate limiting, and asynchronous appointment reminder processing. |
| **Real-Time Communication**| **Socket.IO** | Bi-directional event transport for real-time queue updates, arrival notifications, and doctor connection triggers with automatic reconnect. |
| **Video Tele-Consultation**| **LiveKit / WebRTC** | Media server (SFU) providing WebRTC transport encryption (DTLS-SRTP), adaptive bitrate for fluctuating clinic bandwidth, and server-generated JWT access tokens. |
| **Object Storage** | **AWS S3 / S3-Compatible Storage** | Private bucket storage with zero public access. Files are retrieved strictly via short-lived (15-minute) HMAC pre-signed URLs after backend ReBAC verification. |
| **Testing Frameworks** | **Vitest, Supertest, Playwright** | Vitest for blazing fast unit tests, Supertest for API and authorization matrix integration tests, Playwright for end-to-end clinical journey verification. |
| **Container & CI/CD** | **Docker & GitHub Actions** | Multi-stage container builds and automated lint, type check, test, and build pipelines. |

---

## 3. Detailed Component Architecture

### 3.1 Frontend Architecture
* **Role-Based Portals:** Five distinct user contexts served through dedicated routing views:
  * `/patient/*` — Patient Portal (Mobile-friendly, appointment booking, medical timeline).
  * `/clinic/*` — Clinic Operations Desk (Queue management, walk-in registration, check-in, diagnostics).
  * `/doctor/*` — Clinical Tele-Consult Console (Split-screen video + electronic health record editor).
  * `/admin/*` — Master Admin Command Center (Multi-city topology, network oversight, audit trails).
* **Resilient Network Layer:**
  * Centralized Axios client with automatic JWT token refresh interceptors, request timeout handling, and correlation ID (`X-Correlation-ID`) propagation.

### 3.2 Backend Service Layer Pattern
The backend enforces a strict **Controller-Service-Repository** clean architectural pattern:

```
[HTTP / Socket.IO Request]
           │
     [Rate Limiter]
           │
   [Authentication Guard (JWT)]
           │
   [RBAC & ReBAC Authorization Guard]
           │
   [Zod Schema Validation Guard]
           │
    [Controller Layer] ── (Extracts validated input & context)
           │
     [Service Layer]   ── (Executes business logic, transactions, events)
           │
   [Repository Layer]  ── (Prisma Data Access)
           │
      [PostgreSQL Database]
```

---

## 4. Authentication & Authorization Architecture

### 4.1 Authentication Engine
* **Five Technical Roles:** `PATIENT`, `DOCTOR`, `CLINIC_STAFF`, `CLINIC_ADMIN`, `MASTER_ADMIN`.
* **Token Strategy:**
  * **Access Token:** Short-lived JWT (15 minutes), containing `{ userId, role, clinicId (if clinic staff/admin), doctorId (if doctor), patientId (if patient) }`. Stored in memory or Secure, HttpOnly, SameSite=Strict cookie.
  * **Refresh Token:** Long-lived opaque token (7 days), stored in database with token rotation.
* **Revocation List:** Redis blocklist for immediate token invalidation on logout or security events.

### 4.2 Two-Tier Authorization Architecture
1. **Tier 1: Role-Based Access Control (RBAC):**
   * Coarse-grained endpoint filtering based on the 5 technical roles.
2. **Tier 2: Relationship-Based Access Control (ReBAC):**
   * Fine-grained clinical ownership verification:
   * **Patient:** `resource.patient_id === authenticated_user.patient_id`.
   * **Doctor:** Doctor can only access records for patients with an active appointment today or a prior completed consultation.
   * **Clinic Staff / Admin:** Scoped strictly to `resource.clinic_id === authenticated_user.clinic_id`.
   * **Master Admin:** Operational administration; clinical free-text notes require specific audited escalation.

---

## 5. Telehealth Video Architecture & Encryption Clarification

```
┌─────────────────────────┐                            ┌─────────────────────────┐
│ Clinic Consultation Room│                            │ Remote Doctor Workstation│
│ (Patient + Camera/Mic)  │                            │    (Doctor + Headset)   │
└────────────┬────────────┘                            └────────────┬────────────┘
             │                                                      │
             │ 1. Request Join Token (Appointment ID)               │ 1. Request Join Token
             ▼                                                      ▼
    ┌────────────────────────────────────────────────────────────────────────┐
    │                 Express Backend Signaling & Auth Server                │
    │  - Verifies Appointment is in CHECKED_IN / IN_CONSULTATION state       │
    │  - Validates Doctor is assigned to Appointment                         │
    │  - Issues Cryptographic LiveKit Room Token (Exp: 60 mins)              │
    └──────────────────────────────────┬─────────────────────────────────────┘
                                       │
                                       ▼
                     ┌───────────────────────────────────┐
                     │ LiveKit SFU / WebRTC Media Server │
                     │   - DTLS-SRTP Transport Encrypted │
                     │   - Adaptive Bitrate Stream       │
                     │   - Hardware Fallback Relay       │
                     └───────────────────────────────────┘
```

> [!NOTE]
> **Video Encryption Clarification:**  
> All video signaling occurs over TLS 1.3. Media streams between browser clients and the LiveKit SFU are encrypted in transit using standard **DTLS-SRTP transport encryption**. In standard SFU architecture, media packets are decrypted and routed by the media server, rather than full client-to-client E2EE.

---

## 6. Secure Diagnostic & Medical Report Storage Architecture

* All uploaded files undergo magic-byte signature validation and are stored in private S3-compatible storage with randomized UUID storage keys.
* Report access requires ReBAC permission verification, returning a short-lived (15-minute) HMAC pre-signed URL.
