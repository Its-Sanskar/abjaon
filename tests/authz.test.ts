import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/server/app';

const app = createApp();

let patientRahulToken: string;
let doctorAmitToken: string;
let staffChhindwaraToken: string;
let masterAdminToken: string;

describe('Dual-Layer Authorization Engine (RBAC + ReBAC)', () => {
  beforeAll(async () => {
    // Obtain tokens for test actors
    const resRahul = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'patient.rahul@health.local', password: 'DevPass123!' });
    patientRahulToken = resRahul.body.data.accessToken;

    const resAmit = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'doctor.amit@health.local', password: 'DevPass123!' });
    doctorAmitToken = resAmit.body.data.accessToken;

    const resStaff = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'staff.chhindwara@health.local', password: 'DevPass123!' });
    staffChhindwaraToken = resStaff.body.data.accessToken;

    const resAdmin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'admin@health.local', password: 'DevPass123!' });
    masterAdminToken = resAdmin.body.data.accessToken;
  });

  it('AUTHZ-001: Patient can view their own medical profile', async () => {
    const res = await request(app)
      .get('/api/v1/patients/profile')
      .set('Authorization', `Bearer ${patientRahulToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.fullName).toBe('Rahul Sharma');
  });

  it('AUTHZ-008: Clinic Staff accessing Master Admin API is REJECTED (403 Forbidden)', async () => {
    const res = await request(app)
      .get('/api/v1/admin/analytics')
      .set('Authorization', `Bearer ${staffChhindwaraToken}`);

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('AUTHZ-009: Patient attempting to access Clinic Operations is REJECTED (403 Forbidden)', async () => {
    const res = await request(app)
      .get('/api/v1/clinic-operations/today')
      .set('Authorization', `Bearer ${patientRahulToken}`);

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('AUTHZ-010: Unauthenticated request to protected route is REJECTED (401 Unauthorized)', async () => {
    const res = await request(app)
      .get('/api/v1/patients/profile');

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });
});
