export type ProgressStatus =
  | 'NOT_STARTED'
  | 'IN_PROGRESS'
  | 'IMPLEMENTED'
  | 'TESTED'
  | 'VERIFIED'
  | 'PRODUCTION_READY';

export interface MilestonePhase {
  name: string;
  status: ProgressStatus;
  notes: string;
}

export interface MilestoneProgress {
  id: string;
  title: string;
  status: ProgressStatus;
  progressPercent: number;
  description: string;
  phases: MilestonePhase[];
}

export interface PlatformAuditScorecard {
  functionalCompletion: number;
  testedCompletion: number;
  productionReadyCompletion: number;
  lastAuditedDate: string;
}

export const PLATFORM_AUDIT_SCORECARD: PlatformAuditScorecard = {
  functionalCompletion: 62.0, // Core workflow working; video & file storage mocked
  testedCompletion: 61.5,     // 28 automated integration/security tests passing
  productionReadyCompletion: 38.5, // Migrated to PostgreSQL 16 schema, migrations, Redis foundation, ReBAC fix, CAS concurrency, Zod env
  lastAuditedDate: 'September 2026',
};

export const MILESTONES_DATA: MilestoneProgress[] = [
  {
    id: 'M1',
    title: 'Milestone 1 — Clinical Core Architecture & Prototype',
    status: 'VERIFIED',
    progressPercent: 100,
    description: 'Core 11-step clinical consultation journey, initial SQLite database, and basic RBAC.',
    phases: [
      { name: 'Phase 1.1: Multi-Role Actor Foundation (5 Roles)', status: 'VERIFIED', notes: 'Patient, Doctor, Clinic Staff, Clinic Admin, Master Admin models.' },
      { name: 'Phase 1.2: Authentication & Password Hashing', status: 'VERIFIED', notes: 'Bcrypt hashing and JWT tokens.' },
      { name: 'Phase 1.3: Clinic Discovery & Search', status: 'VERIFIED', notes: 'Filter by city and medical services.' },
      { name: 'Phase 1.4: 11-Step Clinical Journey (Booking to Diagnosis)', status: 'VERIFIED', notes: 'Complete outpatient consultation workflow verified.' },
    ],
  },
  {
    id: 'M2',
    title: 'Milestone 2 — Production Foundation & Security Hardening',
    status: 'VERIFIED',
    progressPercent: 100,
    description: 'Production PostgreSQL 16 schema, versioned migrations, Redis foundation, ReBAC security, and appointment concurrency.',
    phases: [
      { name: 'Phase 2.1: Safe Development Checkpoint & Baseline', status: 'VERIFIED', notes: 'Git snapshot created, 15 baseline tests verified.' },
      { name: 'Phase 2.2: ReBAC & Clinic Tenancy Security Isolation', status: 'VERIFIED', notes: 'Cross-clinic patient record bypass fixed. 5 regression tests passing.' },
      { name: 'Phase 2.3: PostgreSQL 16 Schema Migration', status: 'VERIFIED', notes: 'Migrated datasource provider to PostgreSQL with strict relations.' },
      { name: 'Phase 2.4: Database Type Correction & ENUMs', status: 'VERIFIED', notes: 'Native PostgreSQL ENUMs, JSONB, and unique slotId constraint.' },
      { name: 'Phase 2.5: Version-Controlled Prisma Migrations', status: 'VERIFIED', notes: 'Generated migration.sql and migration_lock.toml in prisma/migrations.' },
      { name: 'Phase 2.6: Docker Compose Environment', status: 'VERIFIED', notes: 'Configured PostgreSQL 16 and Redis 7 services with healthchecks.' },
      { name: 'Phase 2.7: Redis Foundation & Health Check', status: 'VERIFIED', notes: 'ioredis service, ping healthcheck, and graceful degradation.' },
      { name: 'Phase 2.8: Appointment Concurrency Protection', status: 'VERIFIED', notes: 'Atomic Compare-And-Swap (CAS) slot locking with DB unique constraint.' },
      { name: 'Phase 2.9: Collision-Free Identifier Generation', status: 'VERIFIED', notes: 'Replaced count + 1 with cryptographic human-readable IDs.' },
      { name: 'Phase 2.10: Runtime Environment Security (Zod)', status: 'VERIFIED', notes: 'Fail-fast validation for production, isolated dev defaults.' },
      { name: 'Phase 2.11: Health Architecture (/healthz/live & /healthz/ready)', status: 'VERIFIED', notes: 'Kubernetes-style liveness and dependency readiness probes.' },
      { name: 'Phase 2.12: Security Hardening Baseline', status: 'VERIFIED', notes: 'Helmet security headers, strict CORS, and secure cookies.' },
      { name: 'Phase 2.13: Automated Regression Testing Suite', status: 'VERIFIED', notes: '28 automated integration tests passing across 7 test files.' },
      { name: 'Phase 2.14: Clinical Workflow Preservation', status: 'VERIFIED', notes: 'All 11 clinical workflow steps continue working without regression.' },
      { name: 'Phase 2.15: Audited Progress Tracking', status: 'VERIFIED', notes: 'Removed hardcoded 100% metrics in DevProgressPage.' },
      { name: 'Phase 2.16: Technical Documentation', status: 'VERIFIED', notes: 'Generated baseline, implementation, test, and audit docs.' },
      { name: 'Phase 2.17: Milestone Gate Review', status: 'VERIFIED', notes: 'Ready for user review and milestone sign-off.' },
    ],
  },
  {
    id: 'M3',
    title: 'Milestone 3 — Real Video Tele-Consultation (LiveKit SFU & WebRTC)',
    status: 'IMPLEMENTED',
    progressPercent: 100,
    description: 'Real-time multi-party tele-consultation video via LiveKit SFU JWT grants + Socket.IO WebRTC signaling across Doctor, Clinic Booth, and Patient portals.',
    phases: [
      { name: 'Phase 3.1: LiveKit Server SDK & Webhook Receiver', status: 'IMPLEMENTED', notes: 'AccessToken JWT signing & WebhookReceiver audit verification in consultation.routes.ts.' },
      { name: 'Phase 3.2: WebRTC Room Token & Socket.IO Signaling', status: 'IMPLEMENTED', notes: 'Multi-peer WebRTC SDP/ICE signaling + real-time clinic/patient call alerts.' },
      { name: 'Phase 3.3: Doctor, Clinic Booth & Patient Video UI', status: 'IMPLEMENTED', notes: 'TeleConsultVideoRoom integrated across DoctorConsultationRoom, ClinicDashboard, and PatientAppointmentsPage.' },
      { name: 'Phase 3.4: Screen Share, Audio Fallback & Reconnect', status: 'IMPLEMENTED', notes: 'Mic/cam/screen-share controls, ICE restart, and audio/listen-only hardware fallback.' },
    ],
  },
  {
    id: 'M4',
    title: 'Milestone 4 — Medical File Storage & Private Cloudinary Integration',
    status: 'IMPLEMENTED',
    progressPercent: 100,
    description: 'Real multipart file upload with magic-byte inspection, private Cloudinary object storage + persistent PostgreSQL fallback, and 15-minute signed URLs.',
    phases: [
      { name: 'Phase 4.1: Multer Multipart Upload Pipeline', status: 'IMPLEMENTED', notes: 'Memory-buffered multipart upload (15 MB limit) in diagnostic.routes.ts & ClinicDashboard.' },
      { name: 'Phase 4.2: File Magic-Byte & Malware Validation', status: 'IMPLEMENTED', notes: 'Verifies true PDF, JPEG, PNG, WebP headers + computes SHA-256 checksum.' },
      { name: 'Phase 4.3: Private Cloudinary Storage Integration', status: 'IMPLEMENTED', notes: 'Uploads privately to Cloudinary (type: private) with persistent PostgreSQL binary fallback.' },
      { name: 'Phase 4.4: 15-Minute Expiring Pre-Signed Download URLs', status: 'IMPLEMENTED', notes: 'ReBAC-checked 15-min signed Cloudinary or HMAC URLs for Patient, Doctor & Clinic.' },
    ],
  },
  {
    id: 'M5',
    title: 'Milestone 5 — Real-Time WebSockets & Background Reminder Queue',
    status: 'NOT_STARTED',
    progressPercent: 0,
    description: 'Wire Socket.IO backend event emission to eliminate HTTP polling; configure BullMQ reminder worker.',
    phases: [
      { name: 'Phase 5.1: Socket.IO Server-Side Emission', status: 'NOT_STARTED', notes: 'Currently 0 occurrences of io.to or socket.emit.' },
      { name: 'Phase 5.2: Replace Frontend HTTP Polling', status: 'NOT_STARTED', notes: 'Replace 4s/5s polling intervals with socket listeners.' },
      { name: 'Phase 5.3: BullMQ Background Job Worker', status: 'NOT_STARTED', notes: 'Automated 24-hour and 1-hour appointment reminders.' },
      { name: 'Phase 5.4: SMS & Email Notification Providers', status: 'NOT_STARTED', notes: 'Twilio / AWS SNS integration for real OTP and alerts.' },
    ],
  },
  {
    id: 'M6',
    title: 'Milestone 6 — Master Admin Operations, Doctor Scheduling & Billing Desk',
    status: 'NOT_STARTED',
    progressPercent: 0,
    description: 'Full CRUD management for clinics, doctors, patient accounts, scheduling editor, and cash/UPI billing desk.',
    phases: [
      { name: 'Phase 6.1: Clinic Onboarding & Verification CRUD', status: 'NOT_STARTED', notes: 'Currently dashboard analytics only.' },
      { name: 'Phase 6.2: Doctor Onboarding & Clinic Assignment', status: 'NOT_STARTED', notes: 'Medical council verification and scheduling.' },
      { name: 'Phase 6.3: Doctor Availability Schedule Editor', status: 'NOT_STARTED', notes: 'Dynamic slot publishing engine.' },
      { name: 'Phase 6.4: Clinic Billing Desk (Cash/UPI Payment Receipts)', status: 'NOT_STARTED', notes: 'Invoices exist in DB, payment collection UI missing.' },
    ],
  },
];
