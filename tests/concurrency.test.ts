import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/server/app';
import prisma from '../src/server/config/prisma';
import { generateAppointmentNumber, generateInvoiceNumber } from '../src/server/modules/appointments/appointment-number.util';

const app = createApp();

let patientTokens: string[] = [];
let clinicId: string;
let doctorId: string;
let targetSlotId: string;

describe('Appointment Concurrency & Pessimistic Locking Test', { timeout: 20000 }, () => {
  beforeAll(async () => {
    // 1. Create 4 distinct patients for concurrent booking attempt
    patientTokens = [];
    for (let i = 1; i <= 4; i++) {
      const phone = `+9197${Date.now().toString().slice(-6)}${i}`;
      const res = await request(app)
        .post('/api/v1/auth/register')
        .send({
          phone,
          password: 'DevPass123!',
          fullName: `Concurrent Patient ${i}`,
          gender: 'MALE',
        });
      patientTokens.push(res.body.data.accessToken);
    }

    // 2. Discover target clinic and an available unbooked slot
    const clinicsRes = await request(app).get('/api/v1/clinics');
    const targetClinic =
      clinicsRes.body.data.find((c: any) => c.upcomingSlotsCount > 0) ||
      clinicsRes.body.data[0];
    clinicId = targetClinic.id;
    const targetDoctor =
      targetClinic.doctors.find((d: any) => (d.upcomingSlotsCount || 0) > 0) ||
      targetClinic.doctors[0];
    doctorId = targetDoctor.id;

    // Find an unbooked slot
    const slotsRes = await request(app)
      .get(`/api/v1/clinics/${clinicId}/slots`)
      .query({ doctorId });

    // Pick an unbooked slot
    const availableSlots = slotsRes.body.data.filter((s: any) => !s.isBooked);
    targetSlotId = availableSlots[availableSlots.length - 1].slotId;
  });

  it('PREVENT DOUBLE-BOOKING: Concurrent booking requests on identical slot result in exactly 1 Success and rest Conflict (409)', async () => {
    // Fire all requests simultaneously with Promise.all
    const bookingPromises = patientTokens.map((token) =>
      request(app)
        .post('/api/v1/appointments')
        .set('Authorization', `Bearer ${token}`)
        .send({
          clinicId,
          doctorId,
          slotId: targetSlotId,
          reasonForVisit: 'Concurrent stress test booking',
        })
    );

    const responses = await Promise.all(bookingPromises);

    const successResponses = responses.filter((r) => r.status === 201);
    const conflictResponses = responses.filter((r) => r.status === 409);

    // Exactly 1 must succeed
    expect(successResponses.length).toBe(1);
    expect(successResponses[0].body.success).toBe(true);

    // All others must be rejected with 409 SLOT_ALREADY_BOOKED
    expect(conflictResponses.length).toBe(patientTokens.length - 1);
    conflictResponses.forEach((r) => {
      expect(r.body.success).toBe(false);
      expect(r.body.error.code).toBe('SLOT_ALREADY_BOOKED');
    });

    // Verify in database that slot is marked as booked and only 1 appointment exists
    const appointmentsInDb = await prisma.appointment.findMany({
      where: { slotId: targetSlotId },
    });
    expect(appointmentsInDb.length).toBe(1);
    expect(appointmentsInDb[0].appointmentNumber).toMatch(/^APT-\d{6}-[A-Z0-9]+$/);
  });

  it('APPOINTMENT IDENTIFIER UNIQUENESS: Rapid generation produces 100% collision-free human-readable codes', () => {
    const generatedAptNumbers = new Set<string>();
    const generatedInvNumbers = new Set<string>();
    const sampleSize = 100;

    for (let i = 0; i < sampleSize; i++) {
      const aptNo = generateAppointmentNumber();
      const invNo = generateInvoiceNumber();

      expect(aptNo).toMatch(/^APT-\d{6}-[A-Z0-9]+$/);
      expect(invNo).toMatch(/^INV-\d{6}-[A-Z0-9]+$/);

      generatedAptNumbers.add(aptNo);
      generatedInvNumbers.add(invNo);
    }

    expect(generatedAptNumbers.size).toBe(sampleSize);
    expect(generatedInvNumbers.size).toBe(sampleSize);
  });
});

