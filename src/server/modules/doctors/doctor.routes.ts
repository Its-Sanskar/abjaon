import { Router, Request, Response, NextFunction } from 'express';
import prisma from '../../config/prisma.js';
import { sendSuccess, sendError } from '../../utils/response.util.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { requireRole } from '../../middlewares/authz.middleware.js';
import { RequestWithId } from '../../middlewares/request-logger.js';
import { UserRole, AppointmentStatus } from '../../../shared/enums.js';
import { getClinicTodayDateString } from '../../utils/date-time.util.js';
import { SAFE_MEDICAL_REPORT_SELECT } from '../../services/report-storage.service.js';

export const doctorRoutes = Router();

// GET /api/v1/doctors (List all active doctors)
doctorRoutes.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { specialization, cityId } = req.query;

    const doctors = await prisma.doctor.findMany({
      where: {
        isActive: true,
        isVerified: true,
        deletedAt: null,
        ...(specialization ? { specialization: String(specialization) } : {}),
        ...(cityId
          ? {
              clinicAssocs: {
                some: {
                  isActive: true,
                  clinic: {
                    cityId: String(cityId),
                    isActive: true,
                    isVerified: true,
                    deletedAt: null,
                  },
                },
              },
            }
          : {}),
      },
      include: {
        clinicAssocs: {
          where: {
            isActive: true,
            clinic: {
              isActive: true,
              isVerified: true,
              deletedAt: null,
              ...(cityId ? { cityId: String(cityId) } : {}),
            },
          },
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

// GET /api/v1/doctors/queue (Doctor views live waiting queue, upcoming booked sessions, and completed today)
doctorRoutes.get(
  '/queue',
  authenticate,
  requireRole([UserRole.DOCTOR]),
  async (req: RequestWithId, res: Response, next: NextFunction) => {
    try {
      const { doctorId } = req.user!;
      if (!doctorId) {
        return sendError(res, 'DOCTOR_REQUIRED', 'No doctor profile associated with this account.', 403);
      }

      const todayStr = getClinicTodayDateString();

      const [appointments, clinicAssocs] = await Promise.all([
        prisma.appointment.findMany({
          where: {
            doctorId,
            status: {
              notIn: [AppointmentStatus.CANCELLED, AppointmentStatus.NO_SHOW],
            },
            OR: [
              {
                slot: {
                  slotDate: { gte: todayStr },
                },
              },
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
          },
          include: {
            patient: {
              include: {
                user: { select: { phone: true, email: true } },
              },
            },
            clinic: {
              include: { city: true },
            },
            slot: true,
            consultation: true,
            diagnosticRequests: {
              include: { report: { select: SAFE_MEDICAL_REPORT_SELECT } },
            },
          },
          orderBy: [
            { slot: { slotDate: 'asc' } },
            { queueNumber: 'asc' },
            { slot: { startTime: 'asc' } },
          ],
        }),
        prisma.doctorClinicAssociation.findMany({
          where: {
            doctorId,
            isActive: true,
            clinic: { isActive: true, isVerified: true, deletedAt: null },
          },
          include: {
            clinic: { select: { id: true, name: true, clinicCode: true } },
          },
        }),
      ]);

      const todayAppointments = appointments.filter((a) => a.slot?.slotDate === todayStr);

      const waiting = appointments.filter(
        (a) =>
          a.status === AppointmentStatus.WAITING ||
          a.status === AppointmentStatus.CHECKED_IN ||
          a.status === AppointmentStatus.DOCTOR_CONNECTED ||
          a.status === AppointmentStatus.CONSULTATION_STARTED
      );

      const upcomingBooked = appointments.filter(
        (a) =>
          a.status === AppointmentStatus.BOOKED ||
          a.status === AppointmentStatus.CONFIRMED ||
          a.status === AppointmentStatus.PATIENT_ARRIVED
      );

      const completedToday = todayAppointments.filter(
        (a) =>
          a.status === AppointmentStatus.COMPLETED ||
          a.status === AppointmentStatus.CONSULTATION_COMPLETED ||
          a.status === AppointmentStatus.DIAGNOSTICS_PENDING ||
          a.status === AppointmentStatus.REPORT_UPLOADED
      );

      const diagnosticsPending = appointments.filter(
        (a) =>
          a.status === AppointmentStatus.DIAGNOSTICS_PENDING ||
          a.status === AppointmentStatus.REPORT_UPLOADED
      );

      return sendSuccess(res, {
        todayAppointments,
        waitingQueue: waiting,
        upcomingBooked,
        completedToday,
        diagnosticsPending,
        assignedClinics: clinicAssocs.map((ca) => ca.clinic),
        stats: {
          waitingCount: waiting.length,
          upcomingCount: upcomingBooked.length,
          completedTodayCount: completedToday.length,
          diagnosticsPendingCount: diagnosticsPending.length,
          todayTotalCount: todayAppointments.length,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/v1/doctors/consultations/history (Doctor's completed & finalized consultations with prescriptions)
doctorRoutes.get(
  '/consultations/history',
  authenticate,
  requireRole([UserRole.DOCTOR]),
  async (req: RequestWithId, res: Response, next: NextFunction) => {
    try {
      const { doctorId } = req.user!;
      if (!doctorId) {
        return sendError(res, 'DOCTOR_REQUIRED', 'No doctor profile associated with this account.', 403);
      }

      const finalizedStatuses = [
        AppointmentStatus.COMPLETED,
        AppointmentStatus.CONSULTATION_COMPLETED,
        AppointmentStatus.DIAGNOSTICS_PENDING,
        AppointmentStatus.REPORT_UPLOADED,
      ];

      const appointments = await prisma.appointment.findMany({
        where: {
          doctorId,
          status: { in: finalizedStatuses },
        },
        include: {
          patient: {
            include: {
              user: { select: { phone: true, email: true } },
            },
          },
          clinic: {
            include: { city: true },
          },
          slot: true,
          consultation: {
            include: {
              diagnoses: {
                orderBy: { createdAt: 'asc' },
              },
            },
          },
          prescription: {
            include: {
              items: true,
            },
          },
          diagnosticRequests: {
            include: {
              report: { select: SAFE_MEDICAL_REPORT_SELECT },
            },
            orderBy: { createdAt: 'asc' },
          },
          invoice: true,
        },
        orderBy: [{ consultationEndedAt: 'desc' }, { updatedAt: 'desc' }],
      });

      const history = appointments.map((apt) => {
        let vitals: Record<string, any> = {};
        if (apt.consultation?.vitalsJson) {
          if (typeof apt.consultation.vitalsJson === 'string') {
            try {
              vitals = JSON.parse(apt.consultation.vitalsJson);
            } catch {
              vitals = {};
            }
          } else if (typeof apt.consultation.vitalsJson === 'object') {
            vitals = apt.consultation.vitalsJson as Record<string, any>;
          }
        }

        return {
          id: apt.id,
          appointmentNumber: apt.appointmentNumber,
          status: apt.status,
          reasonForVisit: apt.reasonForVisit,
          consultationStartedAt: apt.consultationStartedAt,
          consultationEndedAt: apt.consultationEndedAt,
          completedAt: apt.completedAt,
          slot: apt.slot
            ? {
                slotDate: apt.slot.slotDate,
                startTime: apt.slot.startTime,
                endTime: apt.slot.endTime,
              }
            : null,
          clinic: {
            id: apt.clinic.id,
            name: apt.clinic.name,
            clinicCode: apt.clinic.clinicCode,
            cityName: apt.clinic.city?.name || null,
          },
          patient: {
            id: apt.patient.id,
            fullName: apt.patient.fullName,
            age: apt.patient.age,
            gender: apt.patient.gender,
            bloodGroup: apt.patient.bloodGroup,
            phone: apt.patient.user?.phone || null,
            email: apt.patient.user?.email || null,
          },
          consultation: apt.consultation
            ? {
                id: apt.consultation.id,
                chiefComplaint: apt.consultation.chiefComplaint,
                clinicalObservations: apt.consultation.clinicalObservations,
                doctorNotes: apt.consultation.doctorNotes,
                followUpInstructions: apt.consultation.followUpInstructions,
                followUpDate: apt.consultation.followUpDate,
                completedAt: apt.consultation.completedAt,
                vitals,
                diagnoses: apt.consultation.diagnoses,
              }
            : null,
          prescription: apt.prescription
            ? {
                id: apt.prescription.id,
                prescriptionCode: apt.prescription.prescriptionCode,
                generalInstructions: apt.prescription.generalInstructions,
                followUpDate: apt.prescription.followUpDate,
                createdAt: apt.prescription.createdAt,
                items: apt.prescription.items,
              }
            : null,
          diagnosticRequests: apt.diagnosticRequests,
          invoice: apt.invoice,
        };
      });

      const uniquePatients = new Set(history.map((h) => h.patient.id)).size;
      const prescriptionsIssued = history.filter((h) => Boolean(h.prescription)).length;
      const diagnosticsOrdered = history.reduce(
        (acc, h) => acc + (h.diagnosticRequests?.length || 0),
        0
      );

      return sendSuccess(res, {
        stats: {
          totalCompleted: history.length,
          prescriptionsIssued,
          diagnosticsOrdered,
          uniquePatients,
        },
        history,
      });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/v1/doctors/queue/:appointmentId/no-show (Mark absent patient as no-show)
doctorRoutes.post(
  '/queue/:appointmentId/no-show',
  authenticate,
  requireRole([UserRole.DOCTOR]),
  async (req: RequestWithId, res: Response, next: NextFunction) => {
    try {
      const { appointmentId } = req.params;
      const { doctorId, userId, role } = req.user!;

      const appointment = await prisma.appointment.findUnique({
        where: { id: appointmentId },
        include: { patient: true },
      });

      if (!appointment) {
        return sendError(res, 'APPOINTMENT_NOT_FOUND', 'Appointment not found.', 404);
      }

      if (appointment.doctorId !== doctorId) {
        return sendError(res, 'FORBIDDEN', 'You cannot modify another doctor\'s queue.', 403);
      }

      const allowed = new Set<string>([
        AppointmentStatus.BOOKED,
        AppointmentStatus.CONFIRMED,
        AppointmentStatus.PATIENT_ARRIVED,
        AppointmentStatus.CHECKED_IN,
        AppointmentStatus.WAITING,
      ]);

      if (!allowed.has(appointment.status)) {
        return sendError(
          res,
          'INVALID_STATE',
          'Only waiting or booked appointments can be marked as No-Show.',
          400
        );
      }

      await prisma.$transaction([
        prisma.appointment.update({
          where: { id: appointmentId },
          data: { status: AppointmentStatus.NO_SHOW },
        }),
        prisma.auditLog.create({
          data: {
            actorUserId: userId,
            actorRole: role,
            ipAddress: req.ip || '127.0.0.1',
            userAgent: req.headers['user-agent'] || '',
            resourceType: 'APPOINTMENT',
            resourceId: appointmentId,
            actionType: 'APPOINTMENT_NO_SHOW',
            description: `Doctor marked appointment ${appointment.appointmentNumber} (${appointment.patient.fullName}) as NO_SHOW`,
          },
        }),
      ]);

      return sendSuccess(res, {
        message: `${appointment.patient.fullName} marked as No-Show.`,
      });
    } catch (error) {
      next(error);
    }
  }
);
