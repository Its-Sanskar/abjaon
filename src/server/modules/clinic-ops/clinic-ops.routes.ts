import { Router, Response, NextFunction } from 'express';
import prisma from '../../config/prisma.js';
import { sendSuccess, sendError } from '../../utils/response.util.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { requireRole } from '../../middlewares/authz.middleware.js';
import { RequestWithId } from '../../middlewares/request-logger.js';
import { UserRole, AppointmentStatus } from '../../../shared/enums.js';
import { z } from 'zod';
import { hashPassword } from '../../utils/password.util.js';

export const clinicOpsRoutes = Router();

// Apply auth + clinic staff/admin check to all operations
clinicOpsRoutes.use(authenticate, requireRole([UserRole.CLINIC_STAFF, UserRole.CLINIC_ADMIN, UserRole.MASTER_ADMIN]));

const walkInPatientSchema = z.object({
  phone: z.string().min(10, 'Phone must be at least 10 digits'),
  fullName: z.string().min(2, 'Full name is required'),
  age: z.number().int().positive().optional().nullable(),
  gender: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  emergencyContact: z.string().optional().nullable(),
  cityId: z.string().optional().nullable(),
});

// POST /api/v1/clinic-operations/walk-in (On-Site Walk-In Patient Registration)
clinicOpsRoutes.post('/walk-in', async (req: RequestWithId, res: Response, next: NextFunction) => {
  try {
    const validated = walkInPatientSchema.parse(req.body);
    const { clinicId, userId, role } = req.user!;

    // 1. Check if patient with this phone already exists to avoid duplicates
    const existingUser = await prisma.user.findUnique({
      where: { phone: validated.phone },
      include: { patient: true },
    });

    let patient;
    let isExisting = false;

    if (existingUser && existingUser.patient) {
      patient = existingUser.patient;
      isExisting = true;
    } else {
      // Create new user + patient profile
      const defaultPasswordHash = await hashPassword('WalkInPass123!');
      const newUser = await prisma.user.create({
        data: {
          phone: validated.phone,
          passwordHash: defaultPasswordHash,
          role: UserRole.PATIENT,
          status: 'ACTIVE',
          isPhoneVerified: true,
        },
      });

      patient = await prisma.patient.create({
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

      await prisma.auditLog.create({
        data: {
          actorUserId: userId,
          actorRole: role,
          ipAddress: req.ip || '127.0.0.1',
          userAgent: req.headers['user-agent'] || '',
          resourceType: 'PATIENT',
          resourceId: patient.id,
          actionType: 'REGISTER_WALKIN_PATIENT',
          description: `Registered walk-in patient ${patient.fullName} (${validated.phone})`,
        },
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
    const { clinicId } = req.user!;
    const requestedClinicId = (req.query.clinicId as string) || clinicId;

    if (!requestedClinicId) {
      return sendError(res, 'CLINIC_REQUIRED', 'Clinic ID is required.', 400);
    }

    const todayStr = new Date().toISOString().split('T')[0];

    const appointments = await prisma.appointment.findMany({
      where: {
        clinicId: requestedClinicId,
        slot: {
          slotDate: todayStr,
        },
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
      orderBy: [{ queueNumber: 'asc' }, { slot: { startTime: 'asc' } }],
    });

    const summary = {
      totalToday: appointments.length,
      checkedIn: appointments.filter((a) => a.status === AppointmentStatus.CHECKED_IN || a.status === AppointmentStatus.WAITING).length,
      inConsultation: appointments.filter((a) => a.status === AppointmentStatus.CONSULTATION_STARTED || a.status === AppointmentStatus.DOCTOR_CONNECTED).length,
      completed: appointments.filter((a) => a.status === AppointmentStatus.COMPLETED).length,
      pendingDiagnostics: appointments.filter((a) => a.status === AppointmentStatus.DIAGNOSTICS_PENDING).length,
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
      include: { clinic: true, patient: true, doctor: true },
    });

    if (!appointment) {
      return sendError(res, 'NOT_FOUND', 'Appointment not found.', 404);
    }

    // Determine current max queue number today for this clinic
    const todayStr = new Date().toISOString().split('T')[0];
    const todayAppointments = await prisma.appointment.findMany({
      where: {
        clinicId: appointment.clinicId,
        slot: { slotDate: todayStr },
        queueNumber: { not: null },
      },
      select: { queueNumber: true },
    });

    const currentMaxToken = todayAppointments.reduce((max, a) => Math.max(max, a.queueNumber || 0), 0);
    const nextToken = currentMaxToken + 1;

    const vitalsJson = validated.vitals ? JSON.stringify(validated.vitals) : '{}';

    // Update appointment status to WAITING and create placeholder consultation with vitals
    const updated = await prisma.$transaction(async (tx) => {
      const apt = await tx.appointment.update({
        where: { id: appointment.id },
        data: {
          status: AppointmentStatus.WAITING,
          arrivedAt: new Date(),
          checkedInAt: new Date(),
          queueNumber: nextToken,
        },
      });

      // Upsert consultation session with recorded vitals
      const roomSessionId = `room_${appointment.clinicId.substring(0, 6)}_${appointment.id.substring(0, 8)}`;
      await tx.consultation.upsert({
        where: { appointmentId: appointment.id },
        update: { vitalsJson },
        create: {
          appointmentId: appointment.id,
          patientId: appointment.patientId,
          doctorId: appointment.doctorId,
          clinicId: appointment.clinicId,
          roomSessionId,
          vitalsJson,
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
          description: `Checked in patient ${appointment.patient.fullName}, assigned Token #${nextToken}`,
        },
      });

      return apt;
    });

    return sendSuccess(res, { appointment: updated, queueToken: nextToken });
  } catch (error) {
    next(error);
  }
});
