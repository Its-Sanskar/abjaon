# Health & Clinic Network Platform — Database Design

**Document Version:** 1.0.0  
**Database Engine:** PostgreSQL 16  
**ORM / Migration Engine:** Prisma ORM / SQL Migrations  
**Date:** August 2026

---

## 1. Entity-Relationship Overview & Domain Model

The database schema is strictly normalized (3NF) for clinical integrity, with JSONB extensions for flexible diagnostic observations and vital signs.

```mermaid
erDiagram
    CITY ||--o{ CLINIC : "hosts"
    CITY ||--o{ PATIENT : "resides in"
    USER ||--o| PATIENT : "identifies"
    USER ||--o| DOCTOR : "identifies"
    USER ||--o| CLINIC_STAFF : "identifies"
    CLINIC ||--o{ CLINIC_STAFF : "employs"
    DOCTOR ||--o{ DOCTOR_CLINIC_ASSOC : "practices at"
    CLINIC ||--o{ DOCTOR_CLINIC_ASSOC : "partners with"
    DOCTOR ||--o{ DOCTOR_AVAILABILITY_SLOT : "configures"
    CLINIC ||--o{ DOCTOR_AVAILABILITY_SLOT : "allocates"
    
    PATIENT ||--o{ APPOINTMENT : "books"
    CLINIC ||--o{ APPOINTMENT : "receives"
    DOCTOR ||--o{ APPOINTMENT : "consults"
    DOCTOR_AVAILABILITY_SLOT ||--o| APPOINTMENT : "occupies"
    
    APPOINTMENT ||--o| CONSULTATION : "executes"
    CONSULTATION ||--o{ DIAGNOSIS : "produces"
    CONSULTATION ||--o| PRESCRIPTION : "generates"
    PRESCRIPTION ||--o{ PRESCRIPTION_ITEM : "contains"
    CONSULTATION ||--o{ DIAGNOSTIC_REQUEST : "orders"
    
    DIAGNOSTIC_REQUEST ||--o| MEDICAL_REPORT : "fulfills"
    APPOINTMENT ||--o| PAYMENT_INVOICE : "bills"
    USER ||--o{ NOTIFICATION : "receives"
    USER ||--o{ AUDIT_LOG : "triggers"
```

---

## 2. Table Specifications & Schema Definitions

### 2.1 Identity & Core Network Management

#### `users`
Central identity repository for all actors.
```sql
CREATE TYPE user_role AS ENUM ('PATIENT', 'DOCTOR', 'CLINIC_STAFF', 'CLINIC_ADMIN', 'MASTER_ADMIN');
CREATE TYPE user_status AS ENUM ('ACTIVE', 'INACTIVE', 'SUSPENDED', 'PENDING_VERIFICATION');

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE,
    phone VARCHAR(20) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role user_role NOT NULL,
    status user_status NOT NULL DEFAULT 'PENDING_VERIFICATION',
    is_phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
    is_email_verified BOOLEAN NOT NULL DEFAULT FALSE,
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_users_phone ON users(phone) WHERE deleted_at IS NULL;
CREATE INDEX idx_users_email ON users(email) WHERE deleted_at IS NULL;
CREATE INDEX idx_users_role_status ON users(role, status) WHERE deleted_at IS NULL;
```

#### `cities`
Geographical hubs for network scaling (e.g., Chhindwara, Jabalpur, Bhopal).
```sql
CREATE TABLE cities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    state VARCHAR(100) NOT NULL,
    country VARCHAR(100) NOT NULL DEFAULT 'India',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX uq_city_name_state ON cities(name, state);
```

#### `clinics`
Partnered physical healthcare facilities.
```sql
CREATE TABLE clinics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    city_id UUID NOT NULL REFERENCES cities(id) ON DELETE RESTRICT,
    name VARCHAR(255) NOT NULL,
    clinic_code VARCHAR(50) UNIQUE NOT NULL,
    address_line TEXT NOT NULL,
    postal_code VARCHAR(20) NOT NULL,
    latitude DECIMAL(9,6),
    longitude DECIMAL(9,6),
    phone VARCHAR(20) NOT NULL,
    email VARCHAR(255),
    opening_time TIME NOT NULL DEFAULT '08:00:00',
    closing_time TIME NOT NULL DEFAULT '20:00:00',
    services_offered TEXT[] DEFAULT '{}',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    is_verified BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_clinics_city_active ON clinics(city_id, is_active) WHERE deleted_at IS NULL;
CREATE INDEX idx_clinics_geo ON clinics(latitude, longitude);
```

#### `clinic_staff`
Staff members associated with physical clinics.
```sql
CREATE TABLE clinic_staff (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    clinic_id UUID NOT NULL REFERENCES clinics(id) ON DELETE RESTRICT,
    full_name VARCHAR(255) NOT NULL,
    designation VARCHAR(100) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_clinic_staff_clinic ON clinic_staff(clinic_id, is_active);
```

#### `patients`
Patient profiles with medical demographics.
```sql
CREATE TYPE gender_type AS ENUM ('MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY');

CREATE TABLE patients (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    city_id UUID REFERENCES cities(id) ON DELETE SET NULL,
    full_name VARCHAR(255) NOT NULL,
    date_of_birth DATE,
    age INT,
    gender gender_type,
    address TEXT,
    emergency_contact VARCHAR(20),
    profile_photo_url TEXT,
    blood_group VARCHAR(10),
    allergies TEXT[] DEFAULT '{}',
    existing_conditions TEXT[] DEFAULT '{}',
    emergency_medical_notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_patients_user_id ON patients(user_id);
CREATE INDEX idx_patients_city ON patients(city_id);
```

#### `doctors`
Remote and visiting specialist physicians.
```sql
CREATE TABLE doctors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    full_name VARCHAR(255) NOT NULL,
    registration_number VARCHAR(100) UNIQUE NOT NULL,
    medical_council VARCHAR(150) NOT NULL,
    qualifications VARCHAR(255) NOT NULL,
    specialization VARCHAR(150) NOT NULL,
    experience_years INT NOT NULL DEFAULT 0,
    consultation_fee DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    profile_photo_url TEXT,
    bio TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    is_verified BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_doctors_specialization ON doctors(specialization, is_active) WHERE deleted_at IS NULL;
```

#### `doctor_clinic_associations`
Many-to-many relationship between doctors and physical clinic network nodes.
```sql
CREATE TABLE doctor_clinic_associations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    doctor_id UUID NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
    clinic_id UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(doctor_id, clinic_id)
);
```

---

### 2.2 Appointment & Scheduling Engine

#### `doctor_availability_slots`
Discrete time slots configured for appointment booking.
```sql
CREATE TABLE doctor_availability_slots (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    doctor_id UUID NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
    clinic_id UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
    slot_date DATE NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    is_booked BOOLEAN NOT NULL DEFAULT FALSE,
    is_cancelled BOOLEAN NOT NULL DEFAULT FALSE,
    version INT NOT NULL DEFAULT 1, -- Optimistic concurrency helper
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_doctor_clinic_timeslot UNIQUE(doctor_id, clinic_id, slot_date, start_time)
);

CREATE INDEX idx_slots_search ON doctor_availability_slots(clinic_id, slot_date, is_booked, is_cancelled);
CREATE INDEX idx_slots_doctor_date ON doctor_availability_slots(doctor_id, slot_date);
```

#### `appointments`
Master appointment record driving the entire healthcare delivery pipeline.
```sql
CREATE TYPE appointment_status AS ENUM (
    'BOOKED',
    'CONFIRMED',
    'PATIENT_ARRIVED',
    'CHECKED_IN',
    'WAITING',
    'DOCTOR_CONNECTED',
    'CONSULTATION_STARTED',
    'CONSULTATION_COMPLETED',
    'DIAGNOSTICS_PENDING',
    'REPORT_UPLOADED',
    'COMPLETED',
    'CANCELLED',
    'NO_SHOW'
);

CREATE TABLE appointments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    appointment_number VARCHAR(50) UNIQUE NOT NULL,
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
    clinic_id UUID NOT NULL REFERENCES clinics(id) ON DELETE RESTRICT,
    doctor_id UUID NOT NULL REFERENCES doctors(id) ON DELETE RESTRICT,
    slot_id UUID UNIQUE NOT NULL REFERENCES doctor_availability_slots(id) ON DELETE RESTRICT,
    reason_for_visit TEXT NOT NULL,
    status appointment_status NOT NULL DEFAULT 'BOOKED',
    queue_number INT,
    
    booked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    confirmed_at TIMESTAMPTZ,
    arrived_at TIMESTAMPTZ,
    checked_in_at TIMESTAMPTZ,
    consultation_started_at TIMESTAMPTZ,
    consultation_ended_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    cancelled_at TIMESTAMPTZ,
    cancellation_reason TEXT,
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_appointments_patient ON appointments(patient_id, status);
CREATE INDEX idx_appointments_clinic_date ON appointments(clinic_id, created_at, status);
CREATE INDEX idx_appointments_doctor_date ON appointments(doctor_id, created_at, status);
CREATE INDEX idx_appointments_queue ON appointments(clinic_id, status) WHERE status IN ('CHECKED_IN', 'WAITING');
```

---

### 2.3 Clinical Tele-Consultation & Medical Records

#### `consultations`
Encounter record capturing clinical charting, live vitals, and physician notes.
```sql
CREATE TABLE consultations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    appointment_id UUID UNIQUE NOT NULL REFERENCES appointments(id) ON DELETE RESTRICT,
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
    doctor_id UUID NOT NULL REFERENCES doctors(id) ON DELETE RESTRICT,
    clinic_id UUID NOT NULL REFERENCES clinics(id) ON DELETE RESTRICT,
    
    room_session_id VARCHAR(100) UNIQUE NOT NULL,
    vitals JSONB DEFAULT '{}'::jsonb, -- { bp: "120/80", pulse: 72, temp: "98.6 F", spo2: 99, weight_kg: 68 }
    chief_complaint TEXT NOT NULL,
    symptoms TEXT[] DEFAULT '{}',
    clinical_observations TEXT,
    doctor_notes TEXT,
    follow_up_instructions TEXT,
    follow_up_date DATE,
    
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_consultations_patient ON consultations(patient_id);
CREATE INDEX idx_consultations_doctor ON consultations(doctor_id);
```

#### `diagnoses`
Structured clinical diagnoses attached to a consultation.
```sql
CREATE TABLE diagnoses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    consultation_id UUID NOT NULL REFERENCES consultations(id) ON DELETE CASCADE,
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
    doctor_id UUID NOT NULL REFERENCES doctors(id) ON DELETE RESTRICT,
    icd10_code VARCHAR(20),
    diagnosis_title VARCHAR(255) NOT NULL,
    clinical_description TEXT,
    severity VARCHAR(50) DEFAULT 'MODERATE', -- MILD, MODERATE, SEVERE, CRITICAL
    is_chronic BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_diagnoses_patient ON diagnoses(patient_id);
```

#### `prescriptions` & `prescription_items`
Structured digital prescription with full pharmacological dosage details.
```sql
CREATE TABLE prescriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    consultation_id UUID UNIQUE NOT NULL REFERENCES consultations(id) ON DELETE RESTRICT,
    appointment_id UUID UNIQUE NOT NULL REFERENCES appointments(id) ON DELETE RESTRICT,
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
    doctor_id UUID NOT NULL REFERENCES doctors(id) ON DELETE RESTRICT,
    clinic_id UUID NOT NULL REFERENCES clinics(id) ON DELETE RESTRICT,
    prescription_code VARCHAR(50) UNIQUE NOT NULL,
    general_instructions TEXT,
    follow_up_date DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE prescription_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    prescription_id UUID NOT NULL REFERENCES prescriptions(id) ON DELETE CASCADE,
    medicine_name VARCHAR(255) NOT NULL,
    generic_name VARCHAR(255),
    dosage VARCHAR(100) NOT NULL, -- e.g. 500 mg, 1 tablet
    frequency VARCHAR(50) NOT NULL, -- e.g. 1-0-1, 3 times daily
    duration VARCHAR(50) NOT NULL, -- e.g. 5 days, 1 month
    timing_relation VARCHAR(50) NOT NULL, -- BEFORE_FOOD, AFTER_FOOD, WITH_FOOD
    special_instructions TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_prescription_items_rx ON prescription_items(prescription_id);
```

---

### 2.4 Diagnostic Requisition & Medical Reports

#### `diagnostic_requests`
Diagnostic tests ordered by doctor during consultation.
```sql
CREATE TYPE diagnostic_category AS ENUM ('PATHOLOGY', 'IMAGING', 'OTHER');
CREATE TYPE diagnostic_status AS ENUM ('REQUESTED', 'SAMPLE_COLLECTED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');
CREATE TYPE diagnostic_urgency AS ENUM ('ROUTINE', 'URGENT', 'STAT');

CREATE TABLE diagnostic_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    consultation_id UUID NOT NULL REFERENCES consultations(id) ON DELETE RESTRICT,
    appointment_id UUID NOT NULL REFERENCES appointments(id) ON DELETE RESTRICT,
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
    doctor_id UUID NOT NULL REFERENCES doctors(id) ON DELETE RESTRICT,
    clinic_id UUID NOT NULL REFERENCES clinics(id) ON DELETE RESTRICT,
    
    category diagnostic_category NOT NULL,
    test_name VARCHAR(255) NOT NULL, -- e.g. CBC, ESR, Chest X-Ray, Ultrasound
    urgency diagnostic_urgency NOT NULL DEFAULT 'ROUTINE',
    clinical_notes TEXT,
    status diagnostic_status NOT NULL DEFAULT 'REQUESTED',
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_diagnostic_requests_clinic ON diagnostic_requests(clinic_id, status);
CREATE INDEX idx_diagnostic_requests_patient ON diagnostic_requests(patient_id);
```

#### `medical_reports`
Securely stored report files uploaded by clinic technicians.
```sql
CREATE TABLE medical_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    diagnostic_request_id UUID UNIQUE NOT NULL REFERENCES diagnostic_requests(id) ON DELETE RESTRICT,
    appointment_id UUID NOT NULL REFERENCES appointments(id) ON DELETE RESTRICT,
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
    doctor_id UUID NOT NULL REFERENCES doctors(id) ON DELETE RESTRICT,
    clinic_id UUID NOT NULL REFERENCES clinics(id) ON DELETE RESTRICT,
    
    test_name VARCHAR(255) NOT NULL,
    test_type VARCHAR(100) NOT NULL,
    original_file_name VARCHAR(255) NOT NULL,
    storage_key VARCHAR(500) UNIQUE NOT NULL, -- Nonce-based private S3 key
    file_mime_type VARCHAR(100) NOT NULL,
    file_size_bytes BIGINT NOT NULL,
    file_checksum_sha256 VARCHAR(64) NOT NULL,
    technician_notes TEXT,
    uploaded_by_user_id UUID NOT NULL REFERENCES users(id),
    
    report_date DATE NOT NULL DEFAULT CURRENT_DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_medical_reports_patient ON medical_reports(patient_id);
CREATE INDEX idx_medical_reports_doctor ON medical_reports(doctor_id);
CREATE INDEX idx_medical_reports_clinic ON medical_reports(clinic_id);
```

---

### 2.5 Billing, Notifications & Audit Logging

#### `payment_invoices`
Invoicing and fee settlement.
```sql
CREATE TYPE payment_status AS ENUM ('PENDING', 'PAID', 'PARTIALLY_PAID', 'REFUNDED', 'FAILED');

CREATE TABLE payment_invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    appointment_id UUID UNIQUE NOT NULL REFERENCES appointments(id) ON DELETE RESTRICT,
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
    clinic_id UUID NOT NULL REFERENCES clinics(id) ON DELETE RESTRICT,
    invoice_number VARCHAR(50) UNIQUE NOT NULL,
    
    consultation_fee DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    diagnostic_charges DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    clinic_service_fee DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    total_amount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    
    status payment_status NOT NULL DEFAULT 'PENDING',
    payment_method VARCHAR(50), -- CASH, UPI, CARD, NETBANKING
    transaction_ref VARCHAR(100),
    paid_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### `notifications`
Real-time & multi-channel notifications dispatched to users.
```sql
CREATE TYPE notification_channel AS ENUM ('IN_APP', 'SMS', 'EMAIL', 'PUSH');

CREATE TABLE notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    recipient_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    channel notification_channel NOT NULL DEFAULT 'IN_APP',
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    action_url TEXT,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    read_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_notifications_recipient ON notifications(recipient_user_id, is_read, created_at);
```

#### `audit_logs`
Immutable healthcare compliance audit ledger.
```sql
CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    actor_role VARCHAR(50) NOT NULL,
    ip_address VARCHAR(50) NOT NULL,
    user_agent TEXT,
    resource_type VARCHAR(100) NOT NULL, -- APPOINTMENT, CONSULTATION, REPORT, PRESCRIPTION
    resource_id UUID NOT NULL,
    action_type VARCHAR(100) NOT NULL, -- VIEW_REPORT, CREATE_RX, CHECKIN_PATIENT
    description TEXT NOT NULL,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_resource ON audit_logs(resource_type, resource_id);
CREATE INDEX idx_audit_actor ON audit_logs(actor_user_id, created_at);
CREATE INDEX idx_audit_time ON audit_logs(created_at);
```

---

## 3. Concurrency Protection & Transactional Locks

To guarantee **zero double-booking** under high load, slot reservation enforces database row-level locking:

```sql
-- ATOMIC APPOINTMENT RESERVATION TRANSACTION
BEGIN;

-- 1. Lock slot row exclusively
SELECT id, is_booked 
FROM doctor_availability_slots 
WHERE id = 'TARGET_SLOT_UUID' 
  AND is_booked = FALSE 
  AND is_cancelled = FALSE 
FOR UPDATE;

-- If no row returned or is_booked = true, ROLLBACK & throw HTTP 409 CONFLICT

-- 2. Mark slot as booked
UPDATE doctor_availability_slots 
SET is_booked = TRUE, updated_at = NOW() 
WHERE id = 'TARGET_SLOT_UUID';

-- 3. Create appointment
INSERT INTO appointments (
    id, appointment_number, patient_id, clinic_id, doctor_id, slot_id, reason_for_visit, status
) VALUES (
    gen_random_uuid(), 'APT-202608-0001', 'PATIENT_UUID', 'CLINIC_UUID', 'DOCTOR_UUID', 'TARGET_SLOT_UUID', 'Fever & Cough', 'BOOKED'
);

-- 4. Create initial pending invoice
INSERT INTO payment_invoices (
    id, appointment_id, patient_id, clinic_id, invoice_number, consultation_fee, total_amount, status
) VALUES (
    gen_random_uuid(), 'NEW_APT_UUID', 'PATIENT_UUID', 'CLINIC_UUID', 'INV-202608-0001', 500.00, 500.00, 'PENDING'
);

COMMIT;
```
