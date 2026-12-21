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

    // 2. Discover Chhindwara Clinic & Unbooked Slot for Dr. Amit
    const clinicsRes = await request(app).get('/api/v1/clinics');
    const targetClinic =
      clinicsRes.body.data.find((c: any) => c.clinicCode === 'CHN-01' && c.upcomingSlotsCount > 0) ||
      clinicsRes.body.data.find((c: any) => c.upcomingSlotsCount > 0) ||
      clinicsRes.body.data[0];
    clinicId = targetClinic.id;
    const targetDoctor =
      targetClinic.doctors.find((d: any) => (d.upcomingSlotsCount || 0) > 0 && d.fullName.includes('Amit')) ||
      targetClinic.doctors.find((d: any) => (d.upcomingSlotsCount || 0) > 0) ||
      targetClinic.doctors[0];
    doctorId = targetDoctor.id;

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

  let uploadedReportId: string;
  let uploadedStorageProvider: string;

  it('Step 5: Clinic rejects spoofed file and uploads real PDF report (Status: COMPLETED)', async () => {
    const spoofedRes = await request(app)
      .post('/api/v1/diagnostics/upload-report')
      .set('Authorization', `Bearer ${staffChhindwaraToken}`)
      .field('diagnosticRequestId', diagnosticRequestId)
      .field('testName', 'Chest X-Ray (PA View)')
      .field('testType', 'IMAGING')
      .attach('file', Buffer.from('MZ-not-a-valid-medical-file'), {
        filename: 'spoofed.pdf',
        contentType: 'application/pdf',
      });

    expect(spoofedRes.status).toBe(400);
    expect(spoofedRes.body.error?.code).toBe('INVALID_FILE_FORMAT');

    const pdfPayload = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF');
    const res = await request(app)
      .post('/api/v1/diagnostics/upload-report')
      .set('Authorization', `Bearer ${staffChhindwaraToken}`)
      .field('diagnosticRequestId', diagnosticRequestId)
      .field('testName', 'Chest X-Ray (PA View)')
      .field('testType', 'IMAGING')
      .field('technicianNotes', 'Infiltrate confirmed in right lower zone.')
      .attach('file', pdfPayload, {
        filename: 'Priya_Chest_XRay.pdf',
        contentType: 'application/pdf',
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.storageKey).toBeDefined();
    expect(res.body.data.fileMimeType).toBe('application/pdf');
    expect(res.body.data.fileChecksumSha256).toHaveLength(64);
    expect(['postgres', 'cloudinary']).toContain(res.body.data.storageProvider);

    uploadedReportId = res.body.data.id;
    uploadedStorageProvider = res.body.data.storageProvider;
  });

  it('Step 6: Patient views longitudinal medical timeline & downloads report via signed URL', async () => {
    const res = await request(app)
      .get('/api/v1/appointments/my')
      .set('Authorization', `Bearer ${patientPriyaToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    const myAppt = res.body.data.find((a: any) => a.id === createdAppointmentId);
    expect(myAppt).toBeDefined();
    expect(myAppt.status).toBe('COMPLETED');
    expect(myAppt.medicalReports.length).toBe(1);
    expect(myAppt.medicalReports[0].id).toBe(uploadedReportId);
    expect(myAppt.medicalReports[0].fileData).toBeUndefined();

    const dlRes = await request(app)
      .get(`/api/v1/diagnostics/reports/${uploadedReportId}/download`)
      .set('Authorization', `Bearer ${patientPriyaToken}`);

    expect(dlRes.status).toBe(200);
    expect(dlRes.body.success).toBe(true);
    expect(dlRes.body.data.signedDownloadUrl).toBeDefined();
    expect(dlRes.body.data.expiresInSeconds).toBe(900);

    if (uploadedStorageProvider === 'postgres') {
      const signedUrl = new URL(dlRes.body.data.signedDownloadUrl);
      const fileRes = await request(app).get(`${signedUrl.pathname}${signedUrl.search}`);
      expect(fileRes.status).toBe(200);
      expect(fileRes.headers['content-type']).toContain('application/pdf');
      expect(Buffer.from(fileRes.body).toString('utf8')).toContain('%PDF-1.4');
    }
  });
});
