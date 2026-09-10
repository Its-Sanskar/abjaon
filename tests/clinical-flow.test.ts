import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/server/app';
import prisma from '../src/server/config/prisma';

const app = createApp();

let patientPriyaToken: string;
let doctorAmitToken: string;
let staffChhindwaraToken: string;
let clinicId: string;
let doctorId: string;
let slotId: string;
let createdAppointmentId: string;
let consultationId: string;
let diagnosticRequestId: string;

describe('Master 11-Step Clinical Journey Test', () => {
  beforeAll(async () => {
    // 1. Authenticate Actors
    const resPriya = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'patient.priya@health.local', password: 'DevPass123!' });
    patientPriyaToken = resPriya.body.data.accessToken;

    const resAmit = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'doctor.amit@health.local', password: 'DevPass123!' });
    doctorAmitToken = resAmit.body.data.accessToken;

    const resStaff = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'staff.chhindwara@health.local', password: 'DevPass123!' });
    staffChhindwaraToken = resStaff.body.data.accessToken;

    // 2. Discover Clinic & Unbooked Slot
    const clinicsRes = await request(app).get('/api/v1/clinics');
    clinicId = clinicsRes.body.data[0].id;
    doctorId = clinicsRes.body.data[0].doctors[0].id;

    const slotsRes = await request(app)
      .get(`/api/v1/clinics/${clinicId}/slots`)
      .query({ doctorId });
    slotId = slotsRes.body.data[0].slotId;
  });

  it('Step 1: Patient books an appointment (Status: BOOKED)', async () => {
    const res = await request(app)
      .post('/api/v1/appointments')
      .set('Authorization', `Bearer ${patientPriyaToken}`)
      .send({
        clinicId,
        doctorId,
        slotId,
        reasonForVisit: 'Persistent fever and acute chest pain',
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('BOOKED');
    createdAppointmentId = res.body.data.id;
  });

  it('Step 2: Patient arrives & Clinic Staff checks in with live vitals (Status: WAITING)', async () => {
    const res = await request(app)
      .post('/api/v1/clinic-operations/check-in')
      .set('Authorization', `Bearer ${staffChhindwaraToken}`)
      .send({
        appointmentId: createdAppointmentId,
        vitals: {
          bp: '125/85',
          pulse: 82,
          temperature: '101.4 F',
          spo2: 97,
          weightKg: 62,
        },
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.appointment.status).toBe('WAITING');
    expect(res.body.data.queueToken).toBeGreaterThan(0);
  });

  it('Step 3: Doctor joins room & generates WebRTC token', async () => {
    const res = await request(app)
      .post(`/api/v1/consultations/${createdAppointmentId}/token`)
      .set('Authorization', `Bearer ${doctorAmitToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toBeDefined();
    expect(res.body.data.roomName).toBeDefined();
  });

  it('Step 4: Doctor records diagnosis, issues prescription & orders Chest X-Ray (Status: DIAGNOSTICS_PENDING)', async () => {
    const res = await request(app)
      .post(`/api/v1/consultations/${createdAppointmentId}/finalize`)
      .set('Authorization', `Bearer ${doctorAmitToken}`)
      .send({
        chiefComplaint: 'Acute chest pain with high fever',
        symptoms: ['Chest pain', 'Fever'],
        clinicalObservations: 'Right basal crepitations noted.',
        diagnoses: [
          {
            diagnosisTitle: 'Lobar Pneumonia',
            icd10Code: 'J18.1',
            severity: 'MODERATE',
            isChronic: false,
          },
        ],
        prescriptions: [
          {
            medicineName: 'Azithromycin 500mg',
            dosage: '1 Tab',
            frequency: '1-0-0',
            duration: '3 Days',
            timingRelation: 'AFTER_FOOD',
          },
        ],
        diagnosticRequests: [
          {
            category: 'IMAGING',
            testName: 'Chest X-Ray (PA View)',
            urgency: 'ROUTINE',
            clinicalNotes: 'Evaluate right lower lobe infiltrate',
          },
        ],
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.appointmentStatus).toBe('DIAGNOSTICS_PENDING');
    expect(res.body.data.prescriptionCode).toBeDefined();

    // Fetch the diagnostic request id for step 5
    const diagReq = await prisma.diagnosticRequest.findFirst({
      where: { appointmentId: createdAppointmentId },
    });
    diagnosticRequestId = diagReq!.id;
  });

  it('Step 5: Clinic conducts test and uploads report (Status: COMPLETED)', async () => {
    const res = await request(app)
      .post('/api/v1/diagnostics/upload-report')
      .set('Authorization', `Bearer ${staffChhindwaraToken}`)
      .send({
        diagnosticRequestId,
        testName: 'Chest X-Ray (PA View)',
        testType: 'IMAGING',
        fileName: 'Priya_Chest_XRay.pdf',
        technicianNotes: 'Infiltrate confirmed in right lower zone.',
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.storageKey).toBeDefined();
  });

  it('Step 6: Patient views longitudinal medical timeline & accesses report', async () => {
    const res = await request(app)
      .get('/api/v1/appointments/my')
      .set('Authorization', `Bearer ${patientPriyaToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    const myAppt = res.body.data.find((a: any) => a.id === createdAppointmentId);
    expect(myAppt).toBeDefined();
    expect(myAppt.status).toBe('COMPLETED');
    expect(myAppt.medicalReports.length).toBe(1);
  });
});
