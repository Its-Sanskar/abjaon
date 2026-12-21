# Future Feature Roadmap: EmbeddingGemma-Biomed Integration (`google/embeddinggemma-biomed`)

**Status:** Planned for Future Milestone (Deferred until after live deployment & WebRTC video consultation testing)  
**Reference:** https://blog.google/innovation-and-ai/technology/health/embeddinggemma-biomed/  
**Model Family:** Google Health AI Developer Foundations (HAI-DEF) — `google/embeddinggemma-biomed`

---

## 1. Planned Product Features

1. **Smart Symptom-to-Doctor & Clinic Matching (`DoctorSearchModal.tsx`, `ClinicDiscoveryPage.tsx`)**
   - Allow patients to describe symptoms in plain natural language (e.g., *"burning chest pain while climbing stairs"*) and rank matching clinic specialists and diagnostic facilities semantically using vector similarity.
2. **ICD-10 Code Auto-Suggestion (`DoctorConsultationRoom.tsx`)**
   - Replace static ICD-10 placeholder values with live semantic ICD-10 diagnosis suggestions as the doctor enters chief complaints and clinical observations.
3. **Unified Multimodal Patient Record & Scan Search (`DoctorConsultationRoom.tsx`, `MedicalRecordsPage.tsx`)**
   - Embed finalized clinical notes, e-prescriptions, and 2D diagnostic images (X-ray, dermatology, pathology) into a shared 768-dim (or 256/512-dim MRL) vector space so doctors can search a patient's longitudinal text + imaging records in one query.
4. **Private Clinical Protocol / Guideline RAG**
   - Index verified ICMR / WHO / clinic protocols locally for grounded clinician decision support during consultations.

---

## 2. Target Architecture

```text
[React Client] ──> [Express API on Render] ──> [Neon PostgreSQL + pgvector]
                            │
                            └──(HTTP / Async Queue)──> [Python FastAPI AI Worker]
                                                       (google/embeddinggemma-biomed)
```

- **Database (`Neon PostgreSQL`):** Enable `CREATE EXTENSION IF NOT EXISTS vector;` and store `DoctorEmbedding`, `Icd10Embedding`, and `PatientRecordEmbedding` tables alongside `prisma/schema.prisma`.
- **AI Microservice (`ai-service/`):** Dedicated Python FastAPI worker exposing `/embed/text` and `/embed/image` (hosted outside Render's 512 MB free tier — e.g., Modal serverless credits, Google Cloud Run 4 GiB, or dedicated VPS/GPU).
- **Backend API (`src/server/modules/ai/ai.routes.ts`):**
  - `POST /api/v1/ai/match-doctors`
  - `POST /api/v1/ai/suggest-icd10`
  - `POST /api/v1/ai/search-patient-records` (RBAC + `requireDoctorPatientRelationship` + `AuditLog`)
  - Safe fallback to keyword matching when `BIOMED_AI_URL` is not configured.

---

## 3. Compliance & Clinical Safety Rules

- All retrieved suggestions must be labeled strictly as **Clinician Decision Support / Search Assistance** (never autonomous medical diagnosis).
- Doctors retain full authority over final diagnosis and e-prescription issuance.
- Every patient record vector query must enforce `requireDoctorPatientRelationship` and record an immutable `AuditLog` entry.
- Accept and comply with Google's HAI-DEF license & terms prior to deploying `google/embeddinggemma-biomed`.
