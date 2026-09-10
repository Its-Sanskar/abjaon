# Health & Clinic Network Platform — Development Test Accounts

**Document Version:** 1.0.0  
**Environment:** Development & Staging Only  
**Disclaimer:** All data in this file consists strictly of synthetic test entities. Never use or commit real medical information, real personal identities, or production secrets.

---

## 1. Universal Development Password
For local testing simplicity, all seeded development test accounts share the standard password:
```text
DevPass123!
```

---

## 2. Seeded Test Accounts Matrix

### 2.1 Master Admin Accounts
| Role | Name | Email | Phone | Access Scope |
| :--- | :--- | :--- | :--- | :--- |
| **MASTER_ADMIN** | Super Admin | `admin@health.local` | `+919000000001` | Full network platform access across all cities |

---

### 2.2 Doctor Accounts
| Role | Name | Email | Phone | Specialization | Reg. Number | Associated Clinics |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **DOCTOR** | Dr. Amit Verma | `doctor.amit@health.local` | `+919000000011` | General Physician | `MCI-2015-8842` | Chhindwara Clinic 01, Jabalpur Clinic 01 |
| **DOCTOR** | Dr. Sneha Kulkarni | `doctor.sneha@health.local` | `+919000000012` | Pulmonologist | `MCI-2018-4419` | Chhindwara Clinic 02, Bhopal Clinic 01 |
| **DOCTOR** | Dr. Rajesh Mehta | `doctor.rajesh@health.local` | `+919000000013` | Cardiologist | `MCI-2012-1055` | Bhopal Clinic 01, Jabalpur Clinic 02 |

---

### 2.3 Clinic Staff & Clinic Admin Accounts
| Role | Name | Email | Phone | Assigned Clinic | City |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **CLINIC_STAFF** | Pooja Deshmukh | `staff.chhindwara@health.local` | `+919000000021` | Chhindwara Central Clinic | Chhindwara |
| **CLINIC_ADMIN** | Vikas Nair | `admin.chhindwara@health.local` | `+919000000022` | Chhindwara Central Clinic | Chhindwara |
| **CLINIC_STAFF** | Ramesh Gupta | `staff.jabalpur@health.local` | `+919000000023` | Jabalpur Model Health Hub | Jabalpur |
| **CLINIC_STAFF** | Sunita Rao | `staff.bhopal@health.local` | `+919000000024` | Bhopal City Care Clinic | Bhopal |

---

### 2.4 Patient Accounts
| Role | Name | Email | Phone | City | Age / Gender | Medical History |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **PATIENT** | Rahul Sharma | `patient.rahul@health.local` | `+919000000031` | Chhindwara | 34 / Male | No known allergies |
| **PATIENT** | Priya Singh | `patient.priya@health.local` | `+919000000032` | Chhindwara | 28 / Female | Penicillin Allergy |
| **PATIENT** | Anand Joshi | `patient.anand@health.local` | `+919000000033` | Jabalpur | 52 / Male | Hypertension, Type 2 Diabetes |
| **PATIENT** | Meera Verma | `patient.meera@health.local` | `+919000000034` | Bhopal | 45 / Female | Asthma |

---

## 3. Seeded Network Topology (Cities & Clinics)

```text
├── Chhindwara
│   ├── Chhindwara Central Clinic (Code: CHN-01) [Services: General Medicine, X-Ray, Blood Tests, ECG]
│   └── Satpura Health Center (Code: CHN-02) [Services: General Medicine, Ultrasound, Blood Tests]
├── Jabalpur
│   ├── Jabalpur Model Health Hub (Code: JBP-01) [Services: General Medicine, X-Ray, CT Scan, Pathology]
│   └── Narmada Care Clinic (Code: JBP-02) [Services: General Medicine, Pathology, ECG]
└── Bhopal
    └── Bhopal City Care Clinic (Code: BPL-01) [Services: General Medicine, X-Ray, MRI, Pathology]
```

---

## 4. Test Verification Quick-Start

1. **Test Doctor Consultation Flow:**
   * Login as `doctor.amit@health.local` / `DevPass123!`.
   * View live queue for Chhindwara Central Clinic.
2. **Test Clinic Queue & Check-In Flow:**
   * Login as `staff.chhindwara@health.local` / `DevPass123!`.
   * Check in patient `Rahul Sharma`.
3. **Test Patient Booking & Records Flow:**
   * Login as `patient.rahul@health.local` / `DevPass123!`.
   * View upcoming appointment or medical records timeline.
4. **Test Network Administration:**
   * Login as `admin@health.local` / `DevPass123!`.
   * Inspect multi-city clinic performance and audit logs.
