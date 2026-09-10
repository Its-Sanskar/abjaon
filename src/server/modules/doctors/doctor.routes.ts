import { Router, Request, Response, NextFunction } from 'express';
import prisma from '../../config/prisma.js';
import { sendSuccess, sendError } from '../../utils/response.util.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { requireRole } from '../../middlewares/authz.middleware.js';
import { RequestWithId } from '../../middlewares/request-logger.js';
import { UserRole, AppointmentStatus } from '../../../shared/enums.js';

export const doctorRoutes = Router();

// GET /api/v1/doctors (List all active doctors)
doctorRoutes.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { specialization, cityId } = req.query;

    const doctors = await prisma.doctor.findMany({
      where: {
        isActive: true,
        deletedAt: null,
        ...(specialization ? { specialization: String(specialization) } : {}),
      },
      include: {
        clinicAssocs: {
          where: { isActive: true },
          include: { clinic: true },
        },
      },
    });

    const formatted = doctors.map((d) => ({
      id: d.id,
      fullName: d.fullName,
      specialization: d.specialization,
      qualifications: d.qualifications,
      experienceYears: d.experienceYears,
      consultationFee: d.consultationFee,
      registrationNumber: d.registrationNumber,
      bio: d.bio,
      clinics: d.clinicAssocs.map((ca) => ({
        id: ca.clinic.id,
        name: ca.clinic.name,
      })),
    }));

    return sendSuccess(res, formatted);
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/doctors/queue (Doctor views live waiting patients for today)
doctorRoutes.get(
  '/queue',
  authenticate,
  requireRole([UserRole.DOCTOR]),
  async (req: RequestWithId, res: Response, next: NextFunction) => {
    try {
      const { doctorId } = req.user!;
      const todayStr = new Date().toISOString().split('T')[0];

      const appointments = await prisma.appointment.findMany({
        where: {
          doctorId,
          slot: { slotDate: todayStr },
        },
        include: {
          patient: true,
          clinic: true,
          slot: true,
          consultation: true,
          diagnosticRequests: true,
        },
        orderBy: [{ queueNumber: 'asc' }, { slot: { startTime: 'asc' } }],
      });

      const waiting = appointments.filter(
        (a) => a.status === AppointmentStatus.WAITING || a.status === AppointmentStatus.CHECKED_IN || a.status === AppointmentStatus.CONSULTATION_STARTED
      );
      const completed = appointments.filter((a) => a.status === AppointmentStatus.COMPLETED || a.status === AppointmentStatus.DIAGNOSTICS_PENDING);

      return sendSuccess(res, {
        todayAppointments: appointments,
        waitingQueue: waiting,
        completedToday: completed,
      });
    } catch (error) {
      next(error);
    }
  }
);
