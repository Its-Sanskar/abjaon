import { Router, Response, NextFunction } from 'express';
import prisma from '../../config/prisma.js';
import { sendSuccess, sendError } from '../../utils/response.util.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { RequestWithId } from '../../middlewares/request-logger.js';
import { z } from 'zod';
import { AppointmentStatus, UserRole } from '../../../shared/enums.js';
import { generateAppointmentNumber, generateInvoiceNumber } from './appointment-number.util.js';
import { isSlotInFuture, parseClinicSlotTimestamp } from '../../utils/date-time.util.js';
import { SAFE_MEDICAL_REPORT_SELECT } from '../../services/report-storage.service.js';

export const appointmentRoutes = Router();

const createAppointmentSchema = z.object({
  clinicId: z.string().min(1),
  doctorId: z.string().min(1),
  slotId: z.string().min(1),
  reasonForVisit: z.string().trim().min(3, 'Reason for visit must be at least 3 characters'),
  patientId: z.string().optional(), // For clinic staff walk-in bookings
});

// POST /api/v1/appointments (Book Appointment with Concurrency, Clinic-Doctor & Past-Slot Protection)
appointmentRoutes.post('/', authenticate, async (req: RequestWithId, res: Response, next: NextFunction) => {
  try {
    const validated = createAppointmentSchema.parse(req.body);
    const { role, patientId: authPatientId, clinicId: authClinicId, userId } = req.user!;

    let effectivePatientId = authPatientId;

    if (role === UserRole.CLINIC_STAFF || role === UserRole.CLINIC_ADMIN) {
      if (authClinicId && validated.clinicId !== authClinicId) {
        return sendError(res, 'CLINIC_SCOPE_MISMATCH', 'Clinic staff can only book appointments for their own clinic.', 403);
      }
      if (!validated.patientId) {
        return sendError(res, 'PATIENT_REQUIRED', 'patientId is required when booking as clinic staff.', 400);
      }
      effectivePatientId = validated.patientId;
    }

    if (!effectivePatientId) {
      return sendError(res, 'FORBIDDEN', 'No associated patient profile found.', 403);
    }

    // Verify clinic is active & verified, doctor is active & verified, and doctor is actively linked to this clinic
    const [clinic, association] = await Promise.all([
      prisma.clinic.findFirst({
        where: {
          id: validated.clinicId,
          isActive: true,
          isVerified: true,
          deletedAt: null,
        },
        select: { id: true, name: true },
      }),
      prisma.doctorClinicAssociation.findUnique({
        where: {
          doctorId_clinicId: {
            doctorId: validated.doctorId,
            clinicId: validated.clinicId,
          },
        },
        include: {
          doctor: {
            select: { id: true, isActive: true, isVerified: true, deletedAt: true, fullName: true },
          },
        },
      }),
    ]);

    if (!clinic) {
      return sendError(res, 'CLINIC_UNAVAILABLE', 'Selected clinic is not active or verified.', 404);
    }

    if (
      !association ||
      !association.isActive ||
      !association.doctor.isActive ||
      !association.doctor.isVerified ||
      association.doctor.deletedAt
    ) {
      return sendError(
        res,
        'DOCTOR_UNAVAILABLE',
        'Selected doctor is not verified or currently available at this clinic.',
        400
      );
    }

    // ATOMIC CONCURRENCY-SAFE TRANSACTION (PostgreSQL & Multi-Process Safe)
    const result = await prisma.$transaction(async (tx) => {
      // 1. Atomic Compare-And-Swap (CAS) update on slot scoped strictly to clinicId + doctorId
      const slotUpdate = await tx.doctorAvailabilitySlot.updateMany({
        where: {
          id: validated.slotId,
          clinicId: validated.clinicId,
          doctorId: validated.doctorId,
          isBooked: false,
          isCancelled: false,
        },
        data: {
          isBooked: true,
        },
      });

      if (slotUpdate.count === 0) {
        const existingSlot = await tx.doctorAvailabilitySlot.findUnique({
          where: { id: validated.slotId },
        });

        if (!existingSlot) {
          const err: any = new Error('The selected slot does not exist.');
          err.code = 'SLOT_NOT_FOUND';
          err.statusCode = 404;
          throw err;
        }

        if (existingSlot.clinicId !== validated.clinicId || existingSlot.doctorId !== validated.doctorId) {
          const err: any = new Error('The selected slot does not belong to the chosen clinic and doctor.');
          err.code = 'SLOT_MISMATCH';
          err.statusCode = 400;
          throw err;
        }

        const err: any = new Error('The selected appointment slot is no longer available.');
        err.code = 'SLOT_ALREADY_BOOKED';
        err.statusCode = 409;
        throw err;
      }

      // Fetch slot and doctor metadata for validation and invoice creation
      const slot = await tx.doctorAvailabilitySlot.findUniqueOrThrow({
        where: { id: validated.slotId },
        include: { doctor: true, clinic: { include: { city: true } } },
      });

      // 2. Reject booking slots that have already elapsed
      if (!isSlotInFuture(slot.slotDate, slot.startTime)) {
        const err: any = new Error('Cannot book a time slot that has already passed. Please select an upcoming slot.');
        err.code = 'SLOT_IN_PAST';
        err.statusCode = 400;
        throw err;
      }

      // 3. Prevent patient double-booking at the exact same date & start time
      const conflictingAppointment = await tx.appointment.findFirst({
        where: {
          patientId: effectivePatientId,
          status: {
            notIn: [AppointmentStatus.CANCELLED, AppointmentStatus.NO_SHOW],
          },
          slot: {
            slotDate: slot.slotDate,
            startTime: slot.startTime,
          },
        },
        select: { id: true, appointmentNumber: true },
      });

      if (conflictingAppointment) {
        const err: any = new Error(
          `You already have an active booking (${conflictingAppointment.appointmentNumber}) at ${slot.startTime} on ${slot.slotDate}.`
        );
        err.code = 'DOUBLE_BOOKING_CONFLICT';
        err.statusCode = 409;
        throw err;
      }

      // 4. Generate collision-free, human-readable identifiers
      const appointmentNumber = generateAppointmentNumber();
      const invoiceNumber = generateInvoiceNumber();

      // 5. Create Appointment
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
          clinic: { include: { city: true } },
          slot: true,
        },
      });

      // 6. Create Pending Invoice
      const invoice = await tx.paymentInvoice.create({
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

      // 7. Create in-app notification for patient
      await tx.notification.create({
        data: {
          recipientUserId: appointment.patient.userId,
          channel: 'IN_APP',
          title: 'Appointment Booked Successfully',
          message: `Your appointment ${appointmentNumber} at ${appointment.clinic.name} with ${appointment.doctor.fullName} on ${slot.slotDate} at ${slot.startTime} is confirmed.`,
          actionUrl: `/patient/appointments`,
        },
      });

      // 8. Audit Log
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

      return { ...appointment, invoice };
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
        clinic: { include: { city: true } },
        doctor: true,
        slot: true,
        consultation: true,
        prescription: {
          include: { items: true },
        },
        diagnosticRequests: {
          include: {
            report: { select: SAFE_MEDICAL_REPORT_SELECT },
          },
        },
        medicalReports: { select: SAFE_MEDICAL_REPORT_SELECT },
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
    const { reason } = req.body || {};

    const appointment = await prisma.appointment.findUnique({
      where: { id },
      include: { slot: true },
    });

    if (!appointment) {
      return sendError(res, 'APPOINTMENT_NOT_FOUND', 'Appointment not found.', 404);
    }

    if (appointment.status === AppointmentStatus.CANCELLED) {
      return sendError(res, 'ALREADY_CANCELLED', 'This appointment has already been cancelled.', 400);
    }

    if (appointment.status === AppointmentStatus.COMPLETED || appointment.status === AppointmentStatus.CONSULTATION_STARTED) {
      return sendError(res, 'CANNOT_CANCEL_ACTIVE', 'Completed or in-progress consultations cannot be cancelled.', 400);
    }

    if ((role === UserRole.CLINIC_ADMIN || role === UserRole.CLINIC_STAFF) && appointment.clinicId !== clinicId) {
      return sendError(res, 'FORBIDDEN', 'Cannot cancel appointments belonging to another clinic.', 403);
    }

    // Authorization & 2h Cutoff Verification for Patients
    if (role === UserRole.PATIENT) {
      if (appointment.patientId !== patientId) {
        return sendError(res, 'FORBIDDEN', 'Cannot cancel another patient\'s appointment.', 403);
      }

      const slotTime = parseClinicSlotTimestamp(appointment.slot.slotDate, appointment.slot.startTime);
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
