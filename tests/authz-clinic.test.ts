import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/server/app';
import prisma from '../src/server/config/prisma';

const app = createApp();

let staffChhindwaraToken: string;
let adminChhindwaraToken: string;
let staffJabalpurToken: string;
let patientRahulToken: string;
let patientRahulId: string;
let patientJabalpurToken: string;
let patientJabalpurId: string;
let doctorRajeshToken: string;

describe('ReBAC & Clinic Tenancy Security Regression Suite', () => {
  beforeAll(async () => {
    // 1. Authenticate Staff & Admin from Clinic A (Chhindwara)
    const staffRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'staff.chhindwara@health.local', password: 'DevPass123!' });
    staffChhindwaraToken = staffRes.body.data.accessToken;

    const adminRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'admin.chhindwara@health.local', password: 'DevPass123!' });
    adminChhindwaraToken = adminRes.body.data.accessToken;

    // 2. Authenticate Staff from Clinic B (Jabalpur)
    const staffJbpRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'staff.jabalpur@health.local', password: 'DevPass123!' });
    staffJabalpurToken = staffJbpRes.body.data.accessToken;

    // 3. Authenticate Patient A (Rahul Sharma - has appointment at Clinic A)
    const rahulRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'patient.rahul@health.local', password: 'DevPass123!' });
    patientRahulToken = rahulRes.body.data.accessToken;
    patientRahulId = rahulRes.body.data.user.patientId;

    // 4. Register and book Patient B (Jabalpur Clinic only - no relationship with Clinic A)
    const phoneB = `+9196${Date.now().toString().slice(-8)}`;
    const regRes = await request(app)
      .post('/api/v1/auth/register')
      .send({
        phone: phoneB,
        password: 'DevPass123!',
        fullName: 'Jabalpur Exclusive Patient',
        gender: 'MALE',
      });
    patientJabalpurToken = regRes.body.data.accessToken;
    patientJabalpurId = regRes.body.data.user.patientId;

    // Find Jabalpur clinic and slot, then book for Patient B
    const clinicsRes = await request(app).get('/api/v1/clinics');
    const jabalpurClinic = clinicsRes.body.data.find((c: any) => c.clinicCode === 'JBP-01');
    
    // Create an unbooked slot at Jabalpur clinic if needed
    const doctors = jabalpurClinic.doctors;
    const docId = doctors.length > 0 ? doctors[0].id : (await prisma.doctor.findFirst())!.id;
    
    const randomMinute = (Date.now() % 50) + 10;
    const slot = await prisma.doctorAvailabilitySlot.create({
      data: {
        doctorId: docId,
        clinicId: jabalpurClinic.id,
        slotDate: `2099-12-${String((Date.now() % 25) + 1).padStart(2, '0')}`,
        startTime: `${String((Date.now() % 10) + 10).padStart(2, '0')}:${String(randomMinute).padStart(2, '0')}`,
        endTime: '23:59',
        isBooked: false,
      },
    });

    // Book appointment for Patient B at Jabalpur Clinic
    await request(app)
      .post('/api/v1/appointments')
      .set('Authorization', `Bearer ${patientJabalpurToken}`)
      .send({
        clinicId: jabalpurClinic.id,
        doctorId: docId,
        slotId: slot.id,
        reasonForVisit: 'Jabalpur local checkup',
      });

    // 5. Authenticate Doctor without clinical relationship (e.g. Dr. Rajesh Mehta or newly created doctor)
    // Register or find doctor with no appointment with Patient A
    const doctorUser = await prisma.user.findFirst({
      where: { email: 'doctor.sneha@health.local' },
      include: { doctor: true },
    });
    
    const docRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'doctor.sneha@health.local', password: 'DevPass123!' });
    doctorRajeshToken = docRes.body.data.accessToken;
  });

  it('AUTHZ-CLINIC-001: Clinic Staff A → Patient from Clinic A → ALLOWED (200 OK)', async () => {
    const res = await request(app)
      .get(`/api/v1/medical-records/${patientRahulId}/timeline`)
      .set('Authorization', `Bearer ${staffChhindwaraToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  it('AUTHZ-CLINIC-002: Clinic Staff A → Patient from Clinic B with no Clinic A relationship → DENIED (403 Forbidden)', async () => {
    const res = await request(app)
      .get(`/api/v1/medical-records/${patientJabalpurId}/timeline`)
      .set('Authorization', `Bearer ${staffChhindwaraToken}`);

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('AUTHZ-CLINIC-003: Clinic Admin A → Clinic B medical records → DENIED (403 Forbidden)', async () => {
    const res = await request(app)
      .get(`/api/v1/medical-records/${patientJabalpurId}/timeline`)
      .set('Authorization', `Bearer ${adminChhindwaraToken}`);

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('AUTHZ-CLINIC-004: Patient A → Patient B medical records → DENIED (403 Forbidden)', async () => {
    const res = await request(app)
      .get(`/api/v1/medical-records/${patientJabalpurId}/timeline`)
      .set('Authorization', `Bearer ${patientRahulToken}`);

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('AUTHZ-CLINIC-005: Doctor without clinical relationship → Patient records → DENIED (403 Forbidden)', async () => {
    // Dr. Sneha has no appointment history with Rahul Sharma (Rahul was treated by Dr. Amit)
    const res = await request(app)
      .get(`/api/v1/medical-records/${patientRahulId}/timeline`)
      .set('Authorization', `Bearer ${doctorRajeshToken}`);

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('NO_CLINICAL_RELATIONSHIP');
  });
});
