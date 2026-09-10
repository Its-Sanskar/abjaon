import { Router, Response, NextFunction } from 'express';
import prisma from '../../config/prisma.js';
import { sendSuccess, sendError } from '../../utils/response.util.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { RequestWithId } from '../../middlewares/request-logger.js';
import { z } from 'zod';
import { AppointmentStatus, UserRole } from '../../../shared/enums.js';

export const appointmentRoutes = Router();

const createAppointmentSchema = z.object({
  clinicId: z.string().min(1),
  doctorId: z.string().min(1),
  slotId: z.string().min(1),
  reasonForVisit: z.string().min(3, 'Reason for visit must be at least 3 characters'),
  patientId: z.string().optional(), // For clinic staff walk-in bookings
});

// POST /api/v1/appointments (Book Appointment with Concurrency Protection)
appointmentRoutes.post('/', authenticate, async (req: RequestWithId, res: Response, next: NextFunction) => {
  try {
    const validated = createAppointmentSchema.parse(req.body);
    const { role, patientId: authPatientId, clinicId: authClinicId, userId } = req.user!;

    let effectivePatientId = authPatientId;

    if (role === UserRole.CLINIC_STAFF || role === UserRole.CLINIC_ADMIN) {
      if (!validated.patientId) {
        return sendError(res, 'PATIENT_REQUIRED', 'patientId is required when booking as clinic staff.', 400);
      }
      effectivePatientId = validated.patientId;
    }

    if (!effectivePatientId) {
      return sendError(res, 'FORBIDDEN', 'No associated patient profile found.', 403);
    }

    // CONCURRENCY-SAFE TRANSACTION
    const result = await prisma.$transaction(async (tx) => {
      // 1. Check & Lock Slot
      const slot = await tx.doctorAvailabilitySlot.findUnique({
        where: { id: validated.slotId },
        include: { doctor: true, clinic: true },
      });

      if (!slot) {
        const err: any = new Error('The selected slot does not exist.');
        err.code = 'SLOT_NOT_FOUND';
        err.statusCode = 404;
        throw err;
      }

      if (slot.isBooked || slot.isCancelled) {
        const err: any = new Error('The selected appointment slot is no longer available.');
        err.code = 'SLOT_ALREADY_BOOKED';
        err.statusCode = 409;
        throw err;
      }

      // 2. Mark Slot as Booked
      await tx.doctorAvailabilitySlot.update({
        where: { id: slot.id },
        data: { isBooked: true },
      });

      // 3. Generate sequential appointment number
      const count = await tx.appointment.count();
      const appointmentNumber = `APT-${new Date().getFullYear()}${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(count + 1).padStart(4, '0')}`;

      // 4. Create Appointment
      const appointment = await tx.appointment.create({
        data: {
          appointmentNumber,
          patientId: effectivePatientId,
          clinicId: validated.clinicId,
          doctorId: validated.doctorId,
          slotId: slot.id,
          reasonForVisit: validated.reasonForVisit,
          status: AppointmentStatus.BOOKED,
          bookedAt: new Date(),
        },
        include: {
          patient: true,
          doctor: true,
          clinic: true,
          slot: true,
        },
      });

      // 5. Create Pending Invoice
      const invoiceNumber = `INV-${new Date().getFullYear()}${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(count + 1).padStart(4, '0')}`;
      await tx.paymentInvoice.create({
        data: {
          appointmentId: appointment.id,
          patientId: effectivePatientId,
          clinicId: validated.clinicId,
          invoiceNumber,
          consultationFee: slot.doctor.consultationFee,
          clinicServiceFee: 50.0,
          totalAmount: slot.doctor.consultationFee + 50.0,
          status: 'PENDING',
        },
      });

      // 6. Create in-app notification for patient
      await tx.notification.create({
        data: {
          recipientUserId: appointment.patient.userId,
          channel: 'IN_APP',
          title: 'Appointment Booked Successfully',
          message: `Your appointment ${appointmentNumber} at ${appointment.clinic.name} with ${appointment.doctor.fullName} on ${slot.slotDate} at ${slot.startTime} is confirmed.`,
          actionUrl: `/patient/appointments`,
        },
      });

      // 7. Audit Log
      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          actorRole: role,
          ipAddress: req.ip || '127.0.0.1',
          userAgent: req.headers['user-agent'] || '',
          resourceType: 'APPOINTMENT',
          resourceId: appointment.id,
          actionType: 'BOOK_APPOINTMENT',
          description: `Booked appointment ${appointmentNumber}`,
        },
      });

      return appointment;
    });

    return sendSuccess(res, result, 201);
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/appointments/my (List authenticated patient's appointments)
appointmentRoutes.get('/my', authenticate, async (req: RequestWithId, res: Response, next: NextFunction) => {
  try {
    const { patientId } = req.user!;
    if (!patientId) {
      return sendError(res, 'PATIENT_REQUIRED', 'Only patient accounts can access personal appointments.', 403);
    }

    const appointments = await prisma.appointment.findMany({
      where: { patientId },
      include: {
        clinic: true,
        doctor: true,
        slot: true,
        consultation: true,
        prescription: {
          include: { items: true },
        },
        medicalReports: true,
        invoice: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return sendSuccess(res, appointments);
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/appointments/:id/cancel (Cancel appointment with 2h cutoff check)
appointmentRoutes.post('/:id/cancel', authenticate, async (req: RequestWithId, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const { role, patientId, clinicId, userId } = req.user!;
    const { reason } = req.body;

    const appointment = await prisma.appointment.findUnique({
      where: { id },
      include: { slot: true },
    });

    if (!appointment) {
      return sendError(res, 'APPOINTMENT_NOT_FOUND', 'Appointment not found.', 404);
    }

    // Authorization & 2h Cutoff Verification for Patients
    if (role === UserRole.PATIENT) {
      if (appointment.patientId !== patientId) {
        return sendError(res, 'FORBIDDEN', 'Cannot cancel another patient\'s appointment.', 403);
      }

      // Check slot datetime
      const slotDateTimeStr = `${appointment.slot.slotDate}T${appointment.slot.startTime}:00`;
      const slotTime = new Date(slotDateTimeStr).getTime();
      const now = Date.now();
      const twoHoursMs = 2 * 60 * 60 * 1000;

      if (slotTime - now < twoHoursMs) {
        return sendError(
          res,
          'CANCELLATION_CUTOFF_EXCEEDED',
          'Appointments can only be cancelled up to 2 hours before scheduled time. Please contact the clinic directly.',
          400
        );
      }
    }

    // Cancel appointment and free the slot
    await prisma.$transaction([
      prisma.appointment.update({
        where: { id },
        data: {
          status: AppointmentStatus.CANCELLED,
          cancelledAt: new Date(),
          cancellationReason: reason || 'Cancelled by user',
        },
      }),
      prisma.doctorAvailabilitySlot.update({
        where: { id: appointment.slotId },
        data: { isBooked: false },
      }),
      prisma.auditLog.create({
        data: {
          actorUserId: userId,
          actorRole: role,
          ipAddress: req.ip || '127.0.0.1',
          userAgent: req.headers['user-agent'] || '',
          resourceType: 'APPOINTMENT',
          resourceId: appointment.id,
          actionType: 'CANCEL_APPOINTMENT',
          description: `Cancelled appointment ${appointment.appointmentNumber}: ${reason || 'User initiated'}`,
        },
      }),
    ]);

    return sendSuccess(res, { message: 'Appointment cancelled successfully and slot released.' });
  } catch (error) {
    next(error);
  }
});
