# Health & Clinic Network Platform — Security Architecture & Hardening

**Document Version:** 1.1.0  
**Security Classification:** Highly Confidential / Healthcare Protected Health Information (PHI)  
**Date:** August 2026

---

## 1. Threat Model & Security Principles

The platform handles sensitive health data, medical diagnoses, doctor-patient video streams, and diagnostic imagery. The system enforces the **Principle of Least Privilege (PoLP)** and a **Zero-Trust Network Model**.

```
                           DEFENSE-IN-DEPTH LAYERS
┌────────────────────────────────────────────────────────────────────────┐
│ 1. Perimeter: TLS 1.3, Cloudflare WAF, DDoS Protection, IP Rate Limits │
├────────────────────────────────────────────────────────────────────────┤
│ 2. Network: Helmet Security Headers, Strict CORS, Sliding Rate Limiting│
├────────────────────────────────────────────────────────────────────────┤
│ 3. Identity: Argon2id Hashing, Short-Lived JWTs, Redis Token Blocklist │
├────────────────────────────────────────────────────────────────────────┤
│ 4. Authorization: Two-Tier RBAC (5 Roles) + ReBAC Clinical Guard Engine│
├────────────────────────────────────────────────────────────────────────┤
│ 5. Application: Zod Input Validation, Anti-XSS Sanitization, ORM Param │
├────────────────────────────────────────────────────────────────────────┤
│ 6. Storage: Private S3 Buckets, Magic Byte Validation, Pre-Signed URLs │
├────────────────────────────────────────────────────────────────────────┤
│ 7. Audit: Immutable Forensic Audit Ledger of all PHI Access & Mutations│
└────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Authentication & Identity Hardening

* **Password Security:**
  * Hashed using **Argon2id** (memory cost: 64MB, time cost: 3 iterations, parallelism: 4) or Bcrypt (work factor 12).
  * Enforces minimum 8 characters, requiring uppercase, lowercase, numeric, and special characters.
* **OTP Rate Limiting & Anti-Brute Force:**
  * Maximum 3 OTP verification attempts per OTP generation.
  * Maximum 1 OTP request every 60 seconds per phone number.
  * Expiration time: 5 minutes.
  * High-entropy 6-digit cryptographically secure pseudorandom numbers (`crypto.randomInt`).
* **Session Management:**
  * Access Tokens: Short-lived (15 minutes), signed with high-entropy JWT secret.
  * Refresh Tokens: Stored in an `HttpOnly`, `Secure`, `SameSite=Strict` cookie with automated token rotation.
  * Instant Token Revocation: Logouts immediately push the Access Token's `jti` to a fast Redis blacklist with TTL matching the token's remaining lifetime.

---

## 3. Two-Tier Authorization & ReBAC Integrity

* **Five Technical Roles Enforced:** `PATIENT`, `DOCTOR`, `CLINIC_STAFF`, `CLINIC_ADMIN`, `MASTER_ADMIN`.
* **No Frontend Trust:** The backend NEVER relies on client-supplied role claims or ownership flags.
* **Relationship Verification Middleware:** Every clinical route verifies that a valid relationship exists between doctor, clinic, and patient before rendering or updating clinical data.
* **Scoped Multi-Tenancy:** Clinic staff and clinic admin queries automatically enforce `WHERE clinic_id = $auth_clinic_id` at the repository layer.
* **Administrative Separation of Concerns:** Master Administrators cannot view clinical free-text notes or diagnostic images without triggering an audited emergency protocol.

---

## 4. Telehealth Stream Security & Transport Encryption

* **Signaling Channel:** Encrypted via **TLS 1.3** WebSocket connection (`wss://`).
* **Media Streams:** Audio and video streams between client endpoints and the LiveKit SFU media server are encrypted in transit using **DTLS-SRTP (Datagram Transport Layer Security / Secure Real-time Transport Protocol)**.
* **Access Tokens:** Room participation requires server-signed, short-lived JWT tokens embedding the participant's verified role and appointment identifier.
* *(Note: In standard SFU video architectures, media is decrypted in memory on the media server for routing; this provides transport encryption rather than client-to-client end-to-end encryption).*

---

## 5. File Upload & Medical Report Storage Hardening

Uploading diagnostic reports is an untrusted file ingestion vector. The system enforces strict defense:

```
[Incoming File Upload]
         │
         ▼
[1. File Size Verification] ──── Max 15 MB allowed. (Reject > 15MB immediately)
         │
         ▼
[2. MIME & Extension Check] ──── Allowed: `application/pdf`, `image/jpeg`, `image/png`
         │
         ▼
[3. Magic Byte Inspection]  ──── Reads first 8 bytes (e.g., `%PDF-`, `\xFF\xD8\xFF`, `\x89PNG`)
         │                       Rejects disguised executable binaries regardless of extension.
         ▼
[4. File Name Sanitization] ──── User-supplied filename discarded.
         │                       Storage key generated as: `reports/{clinicId}/{year}/{uuidv4}.{ext}`
         ▼
[5. Private Object Storage] ──── Zero public read access on bucket.
         │                       Server-Side Encryption with AWS KMS (SSE-KMS) or S3-managed keys.
         ▼
[6. Authorized Retrieval]   ──── On-demand, time-limited (15 mins) HMAC Pre-Signed URL
                                 issued ONLY after passing ReBAC permission checks.
```

---

## 6. Network & API Protection

* **HTTP Security Headers (via Helmet):**
  * `Content-Security-Policy`: Restricts scripts, frames, and connect origins.
  * `Strict-Transport-Security`: Enforces `max-age=31536000; includeSubDomains; preload`.
  * `X-Frame-Options`: `DENY` (Prevents clickjacking).
  * `X-Content-Type-Options`: `nosniff`.
* **CORS Policy:** Strict whitelist limited only to the registered client frontend domain.
* **Rate Limiting:**
  * Global API: 100 requests per minute per IP.
  * Authentication (`/auth/login`, `/auth/verify-otp`): 5 requests per minute per IP.
  * Report Downloads: 30 requests per minute per user.
* **Injection Prevention:** Parameterized queries via Prisma ORM eliminate SQL injection risks.

---

## 7. Audit Logging & Regulatory Compliance Tracking

* **Forensic Audit Logging:** Every read and write to medical records, appointments, prescriptions, and reports creates an immutable record in `audit_logs`:
  * `actor_user_id`, `actor_role`, `ip_address`, `user_agent`, `resource_type`, `resource_id`, `action_type`, `timestamp`.
* **Compliance Validation Boundaries:**
  * Technical controls (encryption, audit logging, RBAC, signed URLs) are implemented directly in the software.
  * Formal regulatory sign-offs (DPDP Act 2023 consent workflows, NMC Telemedicine adherence, and statutory health data retention periods) require independent legal and compliance validation prior to commercial production deployment.
