import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/server/app';

const app = createApp();

describe('Authentication & Session Engine', () => {
  it('TEST-AUTH-001: should register a new patient successfully', async () => {
    const phone = `+9198${Date.now().toString().slice(-8)}`;
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({
        phone,
        email: `test_${Date.now()}@example.com`,
        password: 'SecurePassword123!',
        fullName: 'Test Patient Registration',
        gender: 'MALE',
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user).toBeDefined();
    expect(res.body.data.accessToken).toBeDefined();
    expect(res.body.data.user.role).toBe('PATIENT');
  });

  it('TEST-AUTH-002: should login successfully with seeded Doctor account', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({
        identifier: 'doctor.amit@health.local',
        password: 'DevPass123!',
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.role).toBe('DOCTOR');
    expect(res.body.data.user.doctorId).toBeDefined();
  });

  it('TEST-AUTH-003: should login successfully with seeded Clinic Staff account', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({
        identifier: 'staff.chhindwara@health.local',
        password: 'DevPass123!',
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.role).toBe('CLINIC_STAFF');
    expect(res.body.data.user.clinicId).toBeDefined();
  });

  it('TEST-AUTH-004: should reject login with invalid password', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({
        identifier: 'patient.rahul@health.local',
        password: 'WrongPassword!',
      });

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
  });
});
