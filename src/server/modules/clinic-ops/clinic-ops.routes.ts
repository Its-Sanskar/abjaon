import { Router, Response, NextFunction } from 'express';
import prisma from '../../config/prisma.js';
import { sendSuccess, sendError } from '../../utils/response.util.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { requireRole } from '../../middlewares/authz.middleware.js';
import { RequestWithId } from '../../middlewares/request-logger.js';
import { UserRole, AppointmentStatus, Gender } from '../../../shared/enums.js';
import { z } from 'zod';
import { hashPassword } from '../../utils/password.util.js';
import { getClinicTodayDateString, isSlotInFuture } from '../../utils/date-time.util.js';
import { authService } from '../auth/auth.service.js';
import { registerDoctorSchema } from '../auth/auth.schemas.js';

export const clinicOpsRoutes = Router();

// Apply auth + clinic staff/admin check to all operations
clinicOpsRoutes.use(authenticate, requireRole([UserRole.CLINIC_STAFF, UserRole.CLINIC_ADMIN, UserRole.MASTER_ADMIN]));

function resolveClinicScope(req: RequestWithId): { clinicId?: string; error?: { code: string; message: string; status: number } } {
  const { clinicId, role } = req.user!;
  const queryClinicId = typeof req.query.clinicId === 'string' ? req.query.clinicId : undefined;

  if (role !== UserRole.MASTER_ADMIN && queryClinicId && queryClinicId !== clinicId) {
    return {
      error: {
        code: 'CLINIC_SCOPE_MISMATCH',
        message: 'Access denied. You cannot access operations for another clinic.',
        status: 403,
      },
    };
  }

  const targetClinicId = role === UserRole.MASTER_ADMIN && queryClinicId ? queryClinicId : clinicId;
  if (!targetClinicId) {
    return {
      error: {
        code: 'CLINIC_REQUIRED',
        message: 'Clinic ID is required.',
        status: 400,
      },
    };
  }

  return { clinicId: targetClinicId };
}

const walkInPatientSchema = z.object({
  phone: z.string().min(10, 'Phone must be at least 10 digits'),
  fullName: z.string().min(2, 'Full name is required'),
  age: z.number().int().positive().optional().nullable(),
  gender: z.nativeEnum(Gender).optional().nullable(),
  address: z.string().optional().nullable(),
  emergencyContact: z.string().optional().nullable(),
  cityId: z.string().optional().nullable(),
});

// POST /api/v1/clinic-operations/walk-in (On-Site Walk-In Patient Registration)
clinicOpsRoutes.post('/walk-in', async (req: RequestWithId, res: Response, next: NextFunction) => {
  try {
    const scope = resolveClinicScope(req);
    if (scope.error) {
      return sendError(res, scope.error.code, scope.error.message, scope.error.status);
    }

    const validated = walkInPatientSchema.parse(req.body);
    const { userId, role } = req.user!;

    // 1. Check if user with this phone already exists to avoid duplicates / role collisions
    const existingUser = await prisma.user.findUnique({
      where: { phone: validated.phone },
      include: { patient: true },
    });

    if (existingUser && !existingUser.patient) {
      return sendError(
        res,
        'ACCOUNT_ROLE_CONFLICT',
        'This phone number is already linked to a staff, doctor, or admin account. Please enter the patient\'s own phone number.',
        409
      );
    }

    let patient;
    let isExisting = false;

    if (existingUser && existingUser.patient) {
      patient = existingUser.patient;
      isExisting = true;
    } else {
      // Create new user + patient profile atomically
      const defaultPasswordHash = await hashPassword('WalkInPass123!');
      patient = await prisma.$transaction(async (tx) => {
        const newUser = await tx.user.create({
          data: {
            phone: validated.phone,
            passwordHash: defaultPasswordHash,
            role: UserRole.PATIENT,
            status: 'ACTIVE',
            isPhoneVerified: true,
          },
        });

        const createdPatient = await tx.patient.create({
          data: {
            userId: newUser.id,
            fullName: validated.fullName,
            age: validated.age || null,
            gender: validated.gender || null,
            address: validated.address || null,
            emergencyContact: validated.emergencyContact || null,
            cityId: validated.cityId || null,
          },
        });

        await tx.auditLog.create({
          data: {
            actorUserId: userId,
            actorRole: role,
            ipAddress: req.ip || '127.0.0.1',
            userAgent: req.headers['user-agent'] || '',
            resourceType: 'PATIENT',
            resourceId: createdPatient.id,
            actionType: 'REGISTER_WALKIN_PATIENT',
            description: `Registered walk-in patient ${createdPatient.fullName} (${validated.phone})`,
          },
        });

        return createdPatient;
      });
    }

    return sendSuccess(res, { patient, isExisting }, 201);
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/clinic-operations/today (Get Today's Appointments & Live Queue)
clinicOpsRoutes.get('/today', async (req: RequestWithId, res: Response, next: NextFunction) => {
  try {
    const { clinicId, role } = req.user!;
    const requestedClinicId = (role === UserRole.MASTER_ADMIN && req.query.clinicId)
      ? (req.query.clinicId as string)
      : clinicId;

    if (role !== UserRole.MASTER_ADMIN && req.query.clinicId && req.query.clinicId !== clinicId) {
      return sendError(res, 'CLINIC_SCOPE_MISMATCH', 'Access denied. You cannot access operations for another clinic.', 403);
    }

    if (!requestedClinicId) {
      return sendError(res, 'CLINIC_REQUIRED', 'Clinic ID is required.', 400);
    }

    const todayStr = getClinicTodayDateString();
    const requestedDate = typeof req.query.date === 'string' && req.query.date.trim()
      ? req.query.date.trim()
      : null;

    const appointments = await prisma.appointment.findMany({
      where: {
        clinicId: requestedClinicId,
        ...(requestedDate
          ? { slot: { slotDate: requestedDate } }
          : {
              OR: [
                { slot: { slotDate: { gte: todayStr } } },
                {
                  status: {
                    in: [
                      AppointmentStatus.CHECKED_IN,
                      AppointmentStatus.WAITING,
                      AppointmentStatus.DOCTOR_CONNECTED,
                      AppointmentStatus.CONSULTATION_STARTED,
                      AppointmentStatus.DIAGNOSTICS_PENDING,
                      AppointmentStatus.REPORT_UPLOADED,
                    ],
                  },
                },
              ],
            }),
      },
      include: {
        patient: {
          include: { user: true },
        },
        doctor: true,
        slot: true,
        consultation: true,
        diagnosticRequests: true,
      },
      orderBy: [{ slot: { slotDate: 'asc' } }, { queueNumber: 'asc' }, { slot: { startTime: 'asc' } }],
    });

    const activeAppointments = appointments.filter(
      (a) => a.status !== AppointmentStatus.CANCELLED && a.status !== AppointmentStatus.NO_SHOW
    );
    const todayAppointments = activeAppointments.filter((a) => a.slot?.slotDate === todayStr);
    const upcomingCount = activeAppointments.filter(
      (a) => a.slot && a.slot.slotDate > todayStr
    ).length;

    const summary = {
      todayStr,
      totalToday: todayAppointments.length,
      totalUpcoming: upcomingCount,
      totalSchedule: appointments.length,
      checkedIn: activeAppointments.filter(
        (a) => a.status === AppointmentStatus.CHECKED_IN || a.status === AppointmentStatus.WAITING
      ).length,
      inConsultation: activeAppointments.filter(
        (a) => a.status === AppointmentStatus.CONSULTATION_STARTED || a.status === AppointmentStatus.DOCTOR_CONNECTED
      ).length,
      completed: todayAppointments.filter(
        (a) =>
          a.status === AppointmentStatus.COMPLETED ||
          a.status === AppointmentStatus.CONSULTATION_COMPLETED ||
          a.status === AppointmentStatus.REPORT_UPLOADED
      ).length,
      pendingDiagnostics: activeAppointments.filter((a) => a.status === AppointmentStatus.DIAGNOSTICS_PENDING).length,
    };

    return sendSuccess(res, { summary, appointments });
  } catch (error) {
    next(error);
  }
});

const checkInSchema = z.object({
  appointmentId: z.string().min(1),
  vitals: z.object({
    bp: z.string().optional(),
    pulse: z.number().optional(),
    temperature: z.string().optional(),
    spo2: z.number().optional(),
    weightKg: z.number().optional(),
    heightCm: z.number().optional(),
  }).optional(),
});

// POST /api/v1/clinic-operations/check-in (Check-in patient, record vitals, assign queue token)
clinicOpsRoutes.post('/check-in', async (req: RequestWithId, res: Response, next: NextFunction) => {
  try {
    const validated = checkInSchema.parse(req.body);
    const { clinicId, userId, role } = req.user!;

    const appointment = await prisma.appointment.findUnique({
      where: { id: validated.appointmentId },
      include: { clinic: true, patient: true, doctor: true, slot: true },
    });

    if (!appointment) {
      return sendError(res, 'NOT_FOUND', 'Appointment not found.', 404);
    }

    if (role !== UserRole.MASTER_ADMIN && clinicId && appointment.clinicId !== clinicId) {
      return sendError(res, 'CLINIC_SCOPE_MISMATCH', 'Access denied. Appointment belongs to another clinic.', 403);
    }

    const allowedCheckInStatuses = new Set<string>([
      AppointmentStatus.BOOKED,
      AppointmentStatus.CONFIRMED,
      AppointmentStatus.PATIENT_ARRIVED,
    ]);
    if (!allowedCheckInStatuses.has(appointment.status)) {
      return sendError(
        res,
        'INVALID_APPOINTMENT_STATE',
        `Cannot check in an appointment currently in status "${appointment.status}".`,
        400
      );
    }

    const targetDateStr = appointment.slot?.slotDate || getClinicTodayDateString();
    const vitalsPayload = validated.vitals ?? {};

    // Compute queue token & update appointment atomically inside transaction
    const { updated, nextToken } = await prisma.$transaction(async (tx) => {
      const dateAppointments = await tx.appointment.findMany({
        where: {
          clinicId: appointment.clinicId,
          slot: { slotDate: targetDateStr },
          queueNumber: { not: null },
        },
        select: { queueNumber: true },
      });

      const currentMaxToken = dateAppointments.reduce((max, a) => Math.max(max, a.queueNumber || 0), 0);
      const tokenNumber = currentMaxToken + 1;

      const guard = await tx.appointment.updateMany({
        where: {
          id: appointment.id,
          status: {
            in: [
              AppointmentStatus.BOOKED,
              AppointmentStatus.CONFIRMED,
              AppointmentStatus.PATIENT_ARRIVED,
            ],
          },
        },
        data: {
          status: AppointmentStatus.WAITING,
          arrivedAt: new Date(),
          checkedInAt: new Date(),
          queueNumber: tokenNumber,
        },
      });

      if (guard.count === 0) {
        const conflict: any = new Error('Appointment state changed concurrently before check-in completed.');
        conflict.code = 'CONCURRENT_CHECKIN_CONFLICT';
        conflict.statusCode = 409;
        throw conflict;
      }

      const apt = await tx.appointment.findUnique({ where: { id: appointment.id } });

      // Upsert consultation session with recorded vitals (JSON object)
      const roomSessionId = `room_${appointment.clinicId.substring(0, 6)}_${appointment.id.substring(0, 8)}`;
      await tx.consultation.upsert({
        where: { appointmentId: appointment.id },
        update: { vitalsJson: vitalsPayload },
        create: {
          appointmentId: appointment.id,
          patientId: appointment.patientId,
          doctorId: appointment.doctorId,
          clinicId: appointment.clinicId,
          roomSessionId,
          vitalsJson: vitalsPayload,
          chiefComplaint: appointment.reasonForVisit,
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          actorRole: role,
          ipAddress: req.ip || '127.0.0.1',
          userAgent: req.headers['user-agent'] || '',
          resourceType: 'APPOINTMENT',
          resourceId: appointment.id,
          actionType: 'PATIENT_CHECKIN',
          description: `Checked in patient ${appointment.patient.fullName}, assigned Token #${tokenNumber}`,
        },
      });

      return { updated: apt, nextToken: tokenNumber };
    });

    const io = req.app.get('io');
    if (io) {
      const eventPayload = { appointmentId: appointment.id, status: AppointmentStatus.WAITING, queueToken: nextToken };
      io.to(`clinic_${appointment.clinicId}`).emit('queue:updated', eventPayload);
      io.to(`doctor_${appointment.doctorId}`).emit('queue:updated', eventPayload);
      io.to(`patient_${appointment.patientId}`).emit('queue:updated', eventPayload);
    }

    return sendSuccess(res, { appointment: updated, queueToken: nextToken });
  } catch (error) {
    next(error);
  }
});

// =========================================================================
// CLINIC DOCTORS MANAGEMENT & SLOT SCHEDULING
// =========================================================================

// GET /api/v1/clinic-operations/doctors (List doctors associated with this clinic)
clinicOpsRoutes.get('/doctors', async (req: RequestWithId, res: Response, next: NextFunction) => {
  try {
    const scope = resolveClinicScope(req);
    if (scope.error) {
      return sendError(res, scope.error.code, scope.error.message, scope.error.status);
    }

    const todayStr = getClinicTodayDateString();
    const now = new Date();

    const associations = await prisma.doctorClinicAssociation.findMany({
      where: {
        clinicId: scope.clinicId!,
        doctor: { deletedAt: null },
      },
      include: {
        doctor: {
          include: {
            user: {
              select: {
                email: true,
                phone: true,
                status: true,
              },
            },
            slots: {
              where: {
                clinicId: scope.clinicId!,
                slotDate: { gte: todayStr },
                isCancelled: false,
              },
              orderBy: [{ slotDate: 'asc' }, { startTime: 'asc' }],
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const formatted = associations.map((assoc) => {
      const futureSlots = assoc.doctor.slots.filter((s) => isSlotInFuture(s.slotDate, s.startTime, now));
      return {
        associationId: assoc.id,
        associationActive: assoc.isActive,
        id: assoc.doctor.id,
        fullName: assoc.doctor.fullName,
        registrationNumber: assoc.doctor.registrationNumber,
        medicalCouncil: assoc.doctor.medicalCouncil,
        qualifications: assoc.doctor.qualifications,
        specialization: assoc.doctor.specialization,
        experienceYears: assoc.doctor.experienceYears,
        consultationFee: assoc.doctor.consultationFee,
        bio: assoc.doctor.bio,
        isVerified: assoc.doctor.isVerified,
        isActive: assoc.doctor.isActive,
        email: assoc.doctor.user?.email || null,
        phone: assoc.doctor.user?.phone || null,
        accountStatus: assoc.doctor.user?.status || 'UNKNOWN',
        upcomingSlotsCount: futureSlots.filter((s) => !s.isBooked).length,
        upcomingSlots: futureSlots.slice(0, 6).map((s) => ({
          id: s.id,
          slotDate: s.slotDate,
          startTime: s.startTime,
          endTime: s.endTime,
          isBooked: s.isBooked,
        })),
      };
    });

    return sendSuccess(res, formatted);
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/clinic-operations/available-doctors (Verified network doctors not yet linked to this clinic)
clinicOpsRoutes.get('/available-doctors', async (req: RequestWithId, res: Response, next: NextFunction) => {
  try {
    const scope = resolveClinicScope(req);
    if (scope.error) {
      return sendError(res, scope.error.code, scope.error.message, scope.error.status);
    }

    const existingAssocs = await prisma.doctorClinicAssociation.findMany({
      where: { clinicId: scope.clinicId! },
      select: { doctorId: true },
    });
    const linkedIds = existingAssocs.map((a) => a.doctorId);

    const availableDoctors = await prisma.doctor.findMany({
      where: {
        isVerified: true,
        isActive: true,
        deletedAt: null,
        id: { notIn: linkedIds.length > 0 ? linkedIds : [''] },
      },
      select: {
        id: true,
        fullName: true,
        registrationNumber: true,
        medicalCouncil: true,
        qualifications: true,
        specialization: true,
        experienceYears: true,
        consultationFee: true,
      },
      orderBy: { fullName: 'asc' },
    });

    return sendSuccess(res, availableDoctors);
  } catch (error) {
    next(error);
  }
});

const assignDoctorSchema = z.object({
  doctorId: z.string().min(1, 'Please select a doctor to assign'),
});

// POST /api/v1/clinic-operations/doctors/assign (Link an existing verified doctor to this clinic)
clinicOpsRoutes.post('/doctors/assign', async (req: RequestWithId, res: Response, next: NextFunction) => {
  try {
    const scope = resolveClinicScope(req);
    if (scope.error) {
      return sendError(res, scope.error.code, scope.error.message, scope.error.status);
    }

    const validated = assignDoctorSchema.parse(req.body);
    const doctor = await prisma.doctor.findFirst({
      where: {
        id: validated.doctorId,
        isVerified: true,
        isActive: true,
        deletedAt: null,
      },
    });

    if (!doctor) {
      return sendError(
        res,
        'DOCTOR_NOT_FOUND',
        'Verified active doctor not found.',
        404
      );
    }

    const assoc = await prisma.doctorClinicAssociation.upsert({
      where: {
        doctorId_clinicId: {
          doctorId: doctor.id,
          clinicId: scope.clinicId!,
        },
      },
      update: { isActive: true },
      create: {
        doctorId: doctor.id,
        clinicId: scope.clinicId!,
        isActive: true,
      },
    });

    try {
      await prisma.auditLog.create({
        data: {
          actorUserId: req.user!.userId,
          actorRole: req.user!.role,
          ipAddress: req.ip || '127.0.0.1',
          userAgent: req.headers['user-agent'] || '',
          resourceType: 'DOCTOR',
          resourceId: doctor.id,
          actionType: 'CLINIC_DOCTOR_ASSIGNED',
          description: `Assigned doctor "${doctor.fullName}" (${doctor.specialization}) to clinic`,
          metadataJson: {
            clinicId: scope.clinicId,
            doctorId: doctor.id,
          },
        },
      });
    } catch {}

    return sendSuccess(
      res,
      {
        association: assoc,
        doctor,
        message: `${doctor.fullName.startsWith('Dr.') ? doctor.fullName : `Dr. ${doctor.fullName}`} assigned to your clinic successfully.`,
      },
      201
    );
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/clinic-operations/doctors (Onboard a new clinic doctor directly; queued for Master Admin verification)
clinicOpsRoutes.post('/doctors', async (req: RequestWithId, res: Response, next: NextFunction) => {
  try {
    const scope = resolveClinicScope(req);
    if (scope.error) {
      return sendError(res, scope.error.code, scope.error.message, scope.error.status);
    }

    const validated = registerDoctorSchema.parse({
      ...req.body,
      clinicId: scope.clinicId!,
    });

    const result = await authService.registerDoctor({
      ...validated,
      clinicId: scope.clinicId!,
    });

    return sendSuccess(res, result, 201);
  } catch (error) {
    next(error);
  }
});

const toggleDoctorStatusSchema = z.object({
  isActive: z.boolean(),
});

// PATCH /api/v1/clinic-operations/doctors/:doctorId/status (Enable/disable doctor at this clinic)
clinicOpsRoutes.patch('/doctors/:doctorId/status', async (req: RequestWithId, res: Response, next: NextFunction) => {
  try {
    const scope = resolveClinicScope(req);
    if (scope.error) {
      return sendError(res, scope.error.code, scope.error.message, scope.error.status);
    }

    const { doctorId } = req.params;
    const { isActive } = toggleDoctorStatusSchema.parse(req.body);

    const assoc = await prisma.doctorClinicAssociation.findUnique({
      where: {
        doctorId_clinicId: {
          doctorId,
          clinicId: scope.clinicId!,
        },
      },
      include: { doctor: true },
    });

    if (!assoc) {
      return sendError(res, 'ASSOCIATION_NOT_FOUND', 'Doctor is not associated with this clinic.', 404);
    }

    if (isActive && !assoc.doctor.isVerified) {
      return sendError(
        res,
        'DOCTOR_NOT_VERIFIED',
        'This doctor is awaiting Master Admin medical license verification before activation.',
        400
      );
    }

    const updated = await prisma.doctorClinicAssociation.update({
      where: { id: assoc.id },
      data: { isActive },
    });

    return sendSuccess(res, {
      association: updated,
      message: `Doctor ${isActive ? 'activated' : 'paused'} for this clinic.`,
    });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/v1/clinic-operations/doctors/:doctorId (Remove doctor association from this clinic)
clinicOpsRoutes.delete('/doctors/:doctorId', async (req: RequestWithId, res: Response, next: NextFunction) => {
  try {
    const scope = resolveClinicScope(req);
    if (scope.error) {
      return sendError(res, scope.error.code, scope.error.message, scope.error.status);
    }

    const { doctorId } = req.params;
    const assoc = await prisma.doctorClinicAssociation.findUnique({
      where: {
        doctorId_clinicId: {
          doctorId,
          clinicId: scope.clinicId!,
        },
      },
    });

    if (!assoc) {
      return sendError(res, 'ASSOCIATION_NOT_FOUND', 'Doctor is not associated with this clinic.', 404);
    }

    await prisma.doctorClinicAssociation.delete({
      where: { id: assoc.id },
    });

    return sendSuccess(res, { message: 'Doctor removed from this clinic.' });
  } catch (error) {
    next(error);
  }
});

const createSlotSchema = z.object({
  slotDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Slot date must be YYYY-MM-DD'),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Start time must be HH:MM'),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, 'End time must be HH:MM'),
});

const batchSlotSchema = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Start date must be YYYY-MM-DD'),
  days: z.number().int().min(1).max(14).default(5),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Start time must be HH:MM'),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, 'End time must be HH:MM'),
  slotDurationMinutes: z.number().int().min(10).max(120).default(30),
});

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function toHHMM(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function addDaysToYMD(ymd: string, daysToAdd: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + daysToAdd));
  return dt.toISOString().split('T')[0];
}

// POST /api/v1/clinic-operations/doctors/:doctorId/slots (Create single consultation availability slot)
clinicOpsRoutes.post('/doctors/:doctorId/slots', async (req: RequestWithId, res: Response, next: NextFunction) => {
  try {
    const scope = resolveClinicScope(req);
    if (scope.error) {
      return sendError(res, scope.error.code, scope.error.message, scope.error.status);
    }

    const { doctorId } = req.params;
    const validated = createSlotSchema.parse(req.body);

    if (toMinutes(validated.endTime) <= toMinutes(validated.startTime)) {
      return sendError(res, 'INVALID_TIME_RANGE', 'End time must be after start time.', 400);
    }

    if (!isSlotInFuture(validated.slotDate, validated.startTime)) {
      return sendError(
        res,
        'PAST_SLOT_NOT_ALLOWED',
        `Cannot schedule a slot in the past (${validated.slotDate} ${validated.startTime}). Choose a future date or time.`,
        400
      );
    }

    const assoc = await prisma.doctorClinicAssociation.findUnique({
      where: {
        doctorId_clinicId: {
          doctorId,
          clinicId: scope.clinicId!,
        },
      },
      include: { doctor: true },
    });

    if (!assoc || !assoc.isActive || !assoc.doctor.isVerified || !assoc.doctor.isActive) {
      return sendError(
        res,
        'DOCTOR_UNAVAILABLE',
        'Doctor must be verified and active at your clinic before scheduling slots.',
        400
      );
    }

    const existing = await prisma.doctorAvailabilitySlot.findFirst({
      where: {
        doctorId,
        clinicId: scope.clinicId!,
        slotDate: validated.slotDate,
        startTime: validated.startTime,
      },
    });

    if (existing && !existing.isCancelled) {
      return sendError(
        res,
        'SLOT_ALREADY_EXISTS',
        `A slot at ${validated.startTime} on ${validated.slotDate} already exists for this doctor.`,
        409
      );
    }

    const slot = existing
      ? await prisma.doctorAvailabilitySlot.update({
          where: { id: existing.id },
          data: {
            isCancelled: false,
            isBooked: false,
            endTime: validated.endTime,
          },
        })
      : await prisma.doctorAvailabilitySlot.create({
          data: {
            doctorId,
            clinicId: scope.clinicId!,
            slotDate: validated.slotDate,
            startTime: validated.startTime,
            endTime: validated.endTime,
          },
        });

    return sendSuccess(res, {
      slot,
      message: `Slot ${validated.slotDate} (${validated.startTime} - ${validated.endTime}) added.`,
    }, 201);
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/clinic-operations/doctors/:doctorId/slots/batch (Generate multi-day consultation schedule)
clinicOpsRoutes.post('/doctors/:doctorId/slots/batch', async (req: RequestWithId, res: Response, next: NextFunction) => {
  try {
    const scope = resolveClinicScope(req);
    if (scope.error) {
      return sendError(res, scope.error.code, scope.error.message, scope.error.status);
    }

    const { doctorId } = req.params;
    const validated = batchSlotSchema.parse(req.body);

    const startMin = toMinutes(validated.startTime);
    const endMin = toMinutes(validated.endTime);
    if (endMin <= startMin) {
      return sendError(res, 'INVALID_TIME_RANGE', 'End time must be after start time.', 400);
    }

    const assoc = await prisma.doctorClinicAssociation.findUnique({
      where: {
        doctorId_clinicId: {
          doctorId,
          clinicId: scope.clinicId!,
        },
      },
      include: { doctor: true },
    });

    if (!assoc || !assoc.isActive || !assoc.doctor.isVerified || !assoc.doctor.isActive) {
      return sendError(
        res,
        'DOCTOR_UNAVAILABLE',
        'Doctor must be verified and active at your clinic before scheduling slots.',
        400
      );
    }

    const now = new Date();
    const slotsToCreate: Array<{
      doctorId: string;
      clinicId: string;
      slotDate: string;
      startTime: string;
      endTime: string;
    }> = [];

    for (let dayIdx = 0; dayIdx < validated.days; dayIdx++) {
      const slotDate = addDaysToYMD(validated.startDate, dayIdx);
      for (let t = startMin; t + validated.slotDurationMinutes <= endMin; t += validated.slotDurationMinutes) {
        const startHHMM = toHHMM(t);
        if (!isSlotInFuture(slotDate, startHHMM, now)) continue;
        slotsToCreate.push({
          doctorId,
          clinicId: scope.clinicId!,
          slotDate,
          startTime: startHHMM,
          endTime: toHHMM(t + validated.slotDurationMinutes),
        });
      }
    }

    if (slotsToCreate.length === 0) {
      return sendError(
        res,
        'NO_SLOTS_GENERATED',
        'All generated slots are in the past or the time window is shorter than the slot duration.',
        400
      );
    }

    const result = await prisma.doctorAvailabilitySlot.createMany({
      data: slotsToCreate,
      skipDuplicates: true,
    });

    return sendSuccess(
      res,
      {
        createdCount: result.count,
        attemptedCount: slotsToCreate.length,
        message: `Published ${result.count} consultation slot(s) across ${validated.days} day(s).`,
      },
      201
    );
  } catch (error) {
    next(error);
  }
});
