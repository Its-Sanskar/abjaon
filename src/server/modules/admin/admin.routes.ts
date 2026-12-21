import { Router, Response, NextFunction } from 'express';
import prisma from '../../config/prisma.js';
import { sendSuccess, sendError } from '../../utils/response.util.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { requireRole } from '../../middlewares/authz.middleware.js';
import { RequestWithId } from '../../middlewares/request-logger.js';
import { UserRole, AppointmentStatus } from '../../../shared/enums.js';
import { getClinicTodayDateString, isSlotInFuture } from '../../utils/date-time.util.js';
import { z } from 'zod';

export const adminRoutes = Router();

adminRoutes.use(authenticate, requireRole([UserRole.MASTER_ADMIN]));

// GET /api/v1/admin/analytics
adminRoutes.get('/analytics', async (req: RequestWithId, res: Response, next: NextFunction) => {
  try {
    const [totalPatients, totalClinics, totalDoctors, totalAppointments, totalConsultations, cities] = await Promise.all([
      prisma.patient.count({ where: { deletedAt: null } }),
      prisma.clinic.count({ where: { isVerified: true, isActive: true, deletedAt: null } }),
      prisma.doctor.count({ where: { isVerified: true, isActive: true, deletedAt: null } }),
      prisma.appointment.count(),
      prisma.consultation.count({ where: { completedAt: { not: null } } }),
      prisma.city.findMany({
        where: {
          clinics: {
            some: { deletedAt: null },
          },
        },
        include: {
          clinics: {
            where: { deletedAt: null },
            include: {
              appointments: true,
            },
          },
        },
      }),
    ]);

    const cityStats = cities.map((c) => {
      const appointmentsCount = c.clinics.reduce((acc, cl) => acc + cl.appointments.length, 0);
      return {
        cityId: c.id,
        cityName: c.name,
        activeClinics: c.clinics.filter((cl) => cl.isVerified && cl.isActive && !cl.deletedAt).length,
        totalAppointments: appointmentsCount,
      };
    });

    return sendSuccess(res, {
      overall: {
        totalPatients,
        totalClinics,
        totalDoctors,
        totalAppointments,
        totalConsultationsCompleted: totalConsultations,
      },
      cities: cityStats,
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/admin/audit-logs
adminRoutes.get('/audit-logs', async (req: RequestWithId, res: Response, next: NextFunction) => {
  try {
    const logs = await prisma.auditLog.findMany({
      include: {
        actorUser: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    const formatted = logs.map((l) => ({
      id: l.id,
      actorEmail: l.actorUser?.email || 'System',
      actorRole: l.actorRole,
      ipAddress: l.ipAddress,
      resourceType: l.resourceType,
      resourceId: l.resourceId,
      actionType: l.actionType,
      description: l.description,
      createdAt: l.createdAt,
    }));

    return sendSuccess(res, formatted);
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/admin/cities
adminRoutes.get('/cities', async (req: RequestWithId, res: Response, next: NextFunction) => {
  try {
    const cities = await prisma.city.findMany({
      include: {
        clinics: true,
      },
    });
    return sendSuccess(res, cities);
  } catch (error) {
    next(error);
  }
});

const createCitySchema = z.object({
  name: z.string().min(2),
  state: z.string().min(2),
});

// POST /api/v1/admin/cities
adminRoutes.post('/cities', async (req: RequestWithId, res: Response, next: NextFunction) => {
  try {
    const validated = createCitySchema.parse(req.body);
    const city = await prisma.city.create({
      data: validated,
    });
    return sendSuccess(res, city, 201);
  } catch (error) {
    next(error);
  }
});

async function fetchClinicsByVerification(isVerified: boolean) {
  const clinics = await prisma.clinic.findMany({
    where: {
      isVerified,
      deletedAt: null,
      ...(!isVerified
        ? {
            staff: {
              some: {
                user: {
                  status: 'PENDING_VERIFICATION',
                },
              },
            },
          }
        : {}),
    },
    include: {
      city: true,
      staff: {
        include: {
          user: {
            select: {
              id: true,
              email: true,
              phone: true,
              status: true,
              createdAt: true,
            },
          },
        },
      },
    },
    orderBy: isVerified ? { updatedAt: 'desc' } : { createdAt: 'desc' },
  });

  return clinics.map((c) => {
    const primaryAdmin = c.staff[0];
    return {
      id: c.id,
      name: c.name,
      clinicCode: c.clinicCode,
      cityName: c.city?.name || 'Unknown',
      addressLine: c.addressLine,
      postalCode: c.postalCode,
      phone: c.phone,
      email: c.email,
      isVerified: c.isVerified,
      isActive: c.isActive,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
      adminUser: primaryAdmin
        ? {
            fullName: primaryAdmin.fullName,
            email: primaryAdmin.user.email,
            phone: primaryAdmin.user.phone,
            status: primaryAdmin.user.status,
          }
        : null,
    };
  });
}

// GET /api/v1/admin/pending-clinics (List all clinics awaiting partner approval)
adminRoutes.get('/pending-clinics', async (req: RequestWithId, res: Response, next: NextFunction) => {
  try {
    const formatted = await fetchClinicsByVerification(false);
    return sendSuccess(res, formatted);
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/admin/approved-clinics (List all verified partner clinics)
adminRoutes.get('/approved-clinics', async (req: RequestWithId, res: Response, next: NextFunction) => {
  try {
    const formatted = await fetchClinicsByVerification(true);
    return sendSuccess(res, formatted);
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/admin/clinics/:clinicId/approve (Approve clinic partner & activate user)
adminRoutes.post('/clinics/:clinicId/approve', async (req: RequestWithId, res: Response, next: NextFunction) => {
  try {
    const { clinicId } = req.params;
    const clinic = await prisma.clinic.findUnique({
      where: { id: clinicId },
      include: { staff: true },
    });

    if (!clinic) {
      return sendError(res, 'NOT_FOUND', 'Clinic not found', 404);
    }

    // 1. Mark clinic verified and active
    const updatedClinic = await prisma.clinic.update({
      where: { id: clinicId },
      data: {
        isVerified: true,
        isActive: true,
      },
      include: { city: true },
    });

    // 2. Activate all staff users associated with this clinic
    const staffUserIds = clinic.staff.map((s) => s.userId);
    if (staffUserIds.length > 0) {
      await prisma.user.updateMany({
        where: { id: { in: staffUserIds } },
        data: {
          status: 'ACTIVE',
          isEmailVerified: true,
          isPhoneVerified: true,
        },
      });
    }

    // 3. Log security audit event
    await prisma.auditLog.create({
      data: {
        actorUserId: req.user!.userId,
        actorRole: req.user!.role,
        ipAddress: req.ip || '127.0.0.1',
        resourceType: 'CLINIC',
        resourceId: clinicId,
        actionType: 'CLINIC_PARTNER_APPROVED',
        description: `Master Admin approved clinic partner: "${clinic.name}" (${clinic.clinicCode})`,
        metadataJson: {
          clinicId,
          clinicName: clinic.name,
          approvedAt: new Date().toISOString(),
        },
      },
    });

    return sendSuccess(res, {
      message: `Clinic "${clinic.name}" approved successfully! The clinic administrator can now log in.`,
      clinic: updatedClinic,
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/admin/clinics/:clinicId/reject (Reject clinic partner application)
adminRoutes.post('/clinics/:clinicId/reject', async (req: RequestWithId, res: Response, next: NextFunction) => {
  try {
    const { clinicId } = req.params;
    const clinic = await prisma.clinic.findUnique({
      where: { id: clinicId },
      include: { staff: true },
    });

    if (!clinic) {
      return sendError(res, 'NOT_FOUND', 'Clinic not found', 404);
    }

    // 1. Mark clinic inactive
    await prisma.clinic.update({
      where: { id: clinicId },
      data: {
        isVerified: false,
        isActive: false,
      },
    });

    // 2. Mark users suspended
    const staffUserIds = clinic.staff.map((s) => s.userId);
    if (staffUserIds.length > 0) {
      await prisma.user.updateMany({
        where: { id: { in: staffUserIds } },
        data: { status: 'SUSPENDED' },
      });
    }

    // 3. Log security audit event
    await prisma.auditLog.create({
      data: {
        actorUserId: req.user!.userId,
        actorRole: req.user!.role,
        ipAddress: req.ip || '127.0.0.1',
        resourceType: 'CLINIC',
        resourceId: clinicId,
        actionType: 'CLINIC_PARTNER_REJECTED',
        description: `Master Admin rejected clinic partner application: "${clinic.name}" (${clinic.clinicCode})`,
        metadataJson: {
          clinicId,
          clinicName: clinic.name,
          rejectedAt: new Date().toISOString(),
        },
      },
    });

    return sendSuccess(res, {
      message: `Clinic application "${clinic.name}" has been rejected.`,
    });
  } catch (error) {
    next(error);
  }
});

async function fetchDoctorsByVerification(isVerified: boolean) {
  const doctors = await prisma.doctor.findMany({
    where: {
      isVerified,
      deletedAt: null,
      ...(!isVerified
        ? {
            user: {
              status: 'PENDING_VERIFICATION',
            },
          }
        : {}),
    },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          phone: true,
          status: true,
          createdAt: true,
        },
      },
      clinicAssocs: {
        include: {
          clinic: {
            select: {
              id: true,
              name: true,
              clinicCode: true,
            },
          },
        },
      },
    },
    orderBy: isVerified ? { updatedAt: 'desc' } : { createdAt: 'desc' },
  });

  return doctors.map((doc) => ({
    id: doc.id,
    userId: doc.userId,
    fullName: doc.fullName,
    registrationNumber: doc.registrationNumber,
    medicalCouncil: doc.medicalCouncil,
    qualifications: doc.qualifications,
    specialization: doc.specialization,
    experienceYears: doc.experienceYears,
    consultationFee: doc.consultationFee,
    bio: doc.bio,
    isVerified: doc.isVerified,
    isActive: doc.isActive,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    user: doc.user,
    associatedClinics: doc.clinicAssocs.map((ca) => ca.clinic.name),
  }));
}

// GET /api/v1/admin/pending-doctors (List all doctor applications awaiting medical verification)
adminRoutes.get('/pending-doctors', async (req: RequestWithId, res: Response, next: NextFunction) => {
  try {
    const formatted = await fetchDoctorsByVerification(false);
    return sendSuccess(res, formatted);
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/admin/approved-doctors (List all verified medical doctors)
adminRoutes.get('/approved-doctors', async (req: RequestWithId, res: Response, next: NextFunction) => {
  try {
    const formatted = await fetchDoctorsByVerification(true);
    return sendSuccess(res, formatted);
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/admin/doctors/:doctorId/approve (Approve doctor application & activate user)
adminRoutes.post('/doctors/:doctorId/approve', async (req: RequestWithId, res: Response, next: NextFunction) => {
  try {
    const { doctorId } = req.params;
    const doctor = await prisma.doctor.findUnique({
      where: { id: doctorId },
      include: { user: true },
    });

    if (!doctor) {
      return sendError(res, 'NOT_FOUND', 'Doctor application not found', 404);
    }

    // 1. Mark doctor verified and active
    const updatedDoctor = await prisma.doctor.update({
      where: { id: doctorId },
      data: {
        isVerified: true,
        isActive: true,
      },
    });

    // 2. Activate doctor user account
    await prisma.user.update({
      where: { id: doctor.userId },
      data: {
        status: 'ACTIVE',
        isEmailVerified: true,
        isPhoneVerified: true,
      },
    });

    // 3. Activate associated clinic associations
    await prisma.doctorClinicAssociation.updateMany({
      where: { doctorId },
      data: { isActive: true },
    });

    const docDisplayName = doctor.fullName.startsWith('Dr.')
      ? doctor.fullName
      : `Dr. ${doctor.fullName}`;

    // 4. Audit log event
    await prisma.auditLog.create({
      data: {
        actorUserId: req.user!.userId,
        actorRole: req.user!.role,
        ipAddress: req.ip || '127.0.0.1',
        resourceType: 'DOCTOR',
        resourceId: doctorId,
        actionType: 'DOCTOR_APPROVED',
        description: `Master Admin verified and approved medical doctor: "${docDisplayName}" (${doctor.specialization}, Reg #${doctor.registrationNumber})`,
        metadataJson: {
          doctorId,
          fullName: doctor.fullName,
          registrationNumber: doctor.registrationNumber,
          approvedAt: new Date().toISOString(),
        },
      },
    });

    return sendSuccess(res, {
      message: `Doctor "${docDisplayName}" verified and approved successfully! The doctor can now log in to the medical console.`,
      doctor: updatedDoctor,
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/v1/admin/doctors/:doctorId/reject (Reject doctor application)
adminRoutes.post('/doctors/:doctorId/reject', async (req: RequestWithId, res: Response, next: NextFunction) => {
  try {
    const { doctorId } = req.params;
    const doctor = await prisma.doctor.findUnique({
      where: { id: doctorId },
    });

    if (!doctor) {
      return sendError(res, 'NOT_FOUND', 'Doctor application not found', 404);
    }

    await prisma.doctor.update({
      where: { id: doctorId },
      data: {
        isVerified: false,
        isActive: false,
      },
    });

    await prisma.user.update({
      where: { id: doctor.userId },
      data: { status: 'SUSPENDED' },
    });

    await prisma.doctorClinicAssociation.updateMany({
      where: { doctorId },
      data: { isActive: false },
    });

    await prisma.auditLog.create({
      data: {
        actorUserId: req.user!.userId,
        actorRole: req.user!.role,
        ipAddress: req.ip || '127.0.0.1',
        resourceType: 'DOCTOR',
        resourceId: doctorId,
        actionType: 'DOCTOR_REJECTED',
        description: `Master Admin rejected medical doctor registration: "Dr. ${doctor.fullName}" (${doctor.specialization}, Reg #${doctor.registrationNumber})`,
        metadataJson: {
          doctorId,
          fullName: doctor.fullName,
          rejectedAt: new Date().toISOString(),
        },
      },
    });

    return sendSuccess(res, {
      message: `Doctor application for "Dr. ${doctor.fullName}" has been rejected.`,
    });
  } catch (error) {
    next(error);
  }
});

function parseServicesJson(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map(String);
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }
  return [];
}

// GET /api/v1/admin/clinic-activity (Network-wide clinic booking activity, slots, doctors & revenue metrics)
adminRoutes.get('/clinic-activity', async (req: RequestWithId, res: Response, next: NextFunction) => {
  try {
    const todayStr = getClinicTodayDateString();
    const now = new Date();

    const clinics = await prisma.clinic.findMany({
      where: { deletedAt: null },
      include: {
        city: true,
        staff: {
          include: {
            user: {
              select: { id: true, email: true, phone: true, role: true, status: true },
            },
          },
        },
        doctorAssocs: {
          include: {
            doctor: {
              select: {
                id: true,
                fullName: true,
                specialization: true,
                consultationFee: true,
                isVerified: true,
                isActive: true,
                deletedAt: true,
              },
            },
          },
        },
        slots: {
          where: {
            isCancelled: false,
            slotDate: { gte: todayStr },
          },
          select: {
            id: true,
            doctorId: true,
            slotDate: true,
            startTime: true,
            isBooked: true,
          },
        },
        appointments: {
          include: {
            slot: { select: { slotDate: true, startTime: true } },
            invoice: { select: { totalAmount: true, status: true } },
          },
          orderBy: { bookedAt: 'desc' },
        },
      },
      orderBy: [{ isVerified: 'desc' }, { isActive: 'desc' }, { name: 'asc' }],
    });

    const summary = {
      totalClinics: clinics.length,
      activeClinics: clinics.filter((c) => c.isVerified && c.isActive).length,
      pausedClinics: clinics.filter((c) => c.isVerified && !c.isActive).length,
      pendingClinics: clinics.filter(
        (c) => !c.isVerified && c.staff.some((s) => s.user.status === 'PENDING_VERIFICATION')
      ).length,
      clinicsWithBookings: 0,
      totalBookings: 0,
      liveQueueCount: 0,
      completedCount: 0,
      upcomingOpenSlots: 0,
      totalRevenueInvoiced: 0,
    };

    const clinicRows = clinics.map((c) => {
      const activeDoctors = c.doctorAssocs.filter(
        (da) => da.isActive && da.doctor.isVerified && da.doctor.isActive && !da.doctor.deletedAt
      );
      const activeDoctorIds = new Set(activeDoctors.map((da) => da.doctorId));

      let upcomingOpenSlotsCount = 0;
      let bookedUpcomingSlotsCount = 0;
      for (const s of c.slots) {
        if (!activeDoctorIds.has(s.doctorId)) continue;
        if (!isSlotInFuture(s.slotDate, s.startTime, now)) continue;
        if (s.isBooked) bookedUpcomingSlotsCount += 1;
        else upcomingOpenSlotsCount += 1;
      }

      const activeStatuses = new Set<string>([
        AppointmentStatus.BOOKED,
        AppointmentStatus.CONFIRMED,
        AppointmentStatus.PATIENT_ARRIVED,
      ]);
      const queueStatuses = new Set<string>([
        AppointmentStatus.CHECKED_IN,
        AppointmentStatus.WAITING,
        AppointmentStatus.DOCTOR_CONNECTED,
        AppointmentStatus.CONSULTATION_STARTED,
      ]);

      let upcomingBookedCount = 0;
      let liveQueueCount = 0;
      let completedCount = 0;
      let cancelledCount = 0;
      let todayBookingsCount = 0;
      let totalRevenue = 0;

      for (const apt of c.appointments) {
        if (apt.slot?.slotDate === todayStr && apt.status !== AppointmentStatus.CANCELLED && apt.status !== AppointmentStatus.NO_SHOW) {
          todayBookingsCount += 1;
        }
        if (activeStatuses.has(apt.status)) upcomingBookedCount += 1;
        else if (queueStatuses.has(apt.status)) liveQueueCount += 1;
        else if (
          apt.status === AppointmentStatus.COMPLETED ||
          apt.status === AppointmentStatus.CONSULTATION_COMPLETED ||
          apt.status === AppointmentStatus.DIAGNOSTICS_PENDING ||
          apt.status === AppointmentStatus.REPORT_UPLOADED
        ) {
          completedCount += 1;
        } else if (apt.status === AppointmentStatus.CANCELLED || apt.status === AppointmentStatus.NO_SHOW) {
          cancelledCount += 1;
        }

        if (
          apt.status !== AppointmentStatus.CANCELLED &&
          apt.status !== AppointmentStatus.NO_SHOW &&
          apt.invoice
        ) {
          totalRevenue += apt.invoice.totalAmount || 0;
        }
      }

      const totalBookings = c.appointments.length;
      if (totalBookings > 0) summary.clinicsWithBookings += 1;
      summary.totalBookings += totalBookings;
      summary.liveQueueCount += liveQueueCount;
      summary.completedCount += completedCount;
      summary.upcomingOpenSlots += upcomingOpenSlotsCount;
      summary.totalRevenueInvoiced += totalRevenue;

      const primaryAdmin = c.staff[0];

      return {
        id: c.id,
        name: c.name,
        clinicCode: c.clinicCode,
        cityId: c.cityId,
        cityName: c.city?.name || 'Unknown',
        cityState: c.city?.state || '',
        addressLine: c.addressLine,
        postalCode: c.postalCode,
        phone: c.phone,
        email: c.email,
        openingTime: c.openingTime,
        closingTime: c.closingTime,
        services: parseServicesJson(c.servicesOffered),
        isVerified: c.isVerified,
        isActive: c.isActive,
        createdAt: c.createdAt,
        primaryAdmin: primaryAdmin
          ? {
              fullName: primaryAdmin.fullName,
              designation: primaryAdmin.designation,
              email: primaryAdmin.user.email,
              phone: primaryAdmin.user.phone,
              status: primaryAdmin.user.status,
            }
          : null,
        assignedDoctorsCount: c.doctorAssocs.length,
        activeVerifiedDoctorsCount: activeDoctors.length,
        doctors: activeDoctors.map((da) => ({
          id: da.doctor.id,
          fullName: da.doctor.fullName,
          specialization: da.doctor.specialization,
          consultationFee: da.doctor.consultationFee,
        })),
        upcomingOpenSlotsCount,
        bookedUpcomingSlotsCount,
        totalBookings,
        todayBookingsCount,
        upcomingBookedCount,
        liveQueueCount,
        completedCount,
        cancelledCount,
        totalRevenue,
        lastBookedAt: c.appointments[0]?.bookedAt || null,
      };
    });

    return sendSuccess(res, { summary, clinics: clinicRows });
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/admin/clinics/:clinicId/activity (Detailed clinic sessions, doctors, slots & profile)
adminRoutes.get('/clinics/:clinicId/activity', async (req: RequestWithId, res: Response, next: NextFunction) => {
  try {
    const { clinicId } = req.params;
    const clinic = await prisma.clinic.findFirst({
      where: { id: clinicId, deletedAt: null },
      include: {
        city: true,
        staff: {
          include: {
            user: {
              select: { id: true, email: true, phone: true, role: true, status: true },
            },
          },
        },
        appointments: {
          include: {
            patient: {
              include: {
                user: { select: { phone: true, email: true } },
              },
            },
            doctor: {
              select: { id: true, fullName: true, specialization: true, consultationFee: true },
            },
            slot: true,
            invoice: true,
            diagnosticRequests: { select: { id: true, testName: true, status: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 100,
        },
      },
    });

    if (!clinic) {
      return sendError(res, 'CLINIC_NOT_FOUND', 'Clinic not found.', 404);
    }

    return sendSuccess(res, {
      clinic: {
        id: clinic.id,
        name: clinic.name,
        clinicCode: clinic.clinicCode,
        cityId: clinic.cityId,
        cityName: clinic.city?.name || 'Unknown',
        cityState: clinic.city?.state || '',
        addressLine: clinic.addressLine,
        postalCode: clinic.postalCode,
        phone: clinic.phone,
        email: clinic.email,
        openingTime: clinic.openingTime,
        closingTime: clinic.closingTime,
        services: parseServicesJson(clinic.servicesOffered),
        isVerified: clinic.isVerified,
        isActive: clinic.isActive,
        staff: clinic.staff.map((s) => ({
          id: s.id,
          fullName: s.fullName,
          designation: s.designation,
          email: s.user.email,
          phone: s.user.phone,
          role: s.user.role,
          status: s.user.status,
        })),
      },
      appointments: clinic.appointments,
    });
  } catch (error) {
    next(error);
  }
});

const toggleClinicStatusSchema = z.object({
  isActive: z.boolean(),
});

// PATCH /api/v1/admin/clinics/:clinicId/status (Pause or activate a clinic)
adminRoutes.patch('/clinics/:clinicId/status', async (req: RequestWithId, res: Response, next: NextFunction) => {
  try {
    const { clinicId } = req.params;
    const { isActive } = toggleClinicStatusSchema.parse(req.body);

    const clinic = await prisma.clinic.findFirst({
      where: { id: clinicId, deletedAt: null },
    });

    if (!clinic) {
      return sendError(res, 'CLINIC_NOT_FOUND', 'Clinic not found.', 404);
    }

    if (!clinic.isVerified && isActive) {
      return sendError(res, 'CLINIC_NOT_VERIFIED', 'Approve the clinic application before activating it.', 400);
    }

    const updated = await prisma.clinic.update({
      where: { id: clinicId },
      data: { isActive },
    });

    await prisma.auditLog.create({
      data: {
        actorUserId: req.user!.userId,
        actorRole: req.user!.role,
        ipAddress: req.ip || '127.0.0.1',
        resourceType: 'CLINIC',
        resourceId: clinicId,
        actionType: isActive ? 'CLINIC_ACTIVATED' : 'CLINIC_PAUSED',
        description: `Master Admin ${isActive ? 'activated' : 'paused'} clinic "${clinic.name}" (${clinic.clinicCode})`,
      },
    });

    return sendSuccess(res, {
      clinic: updated,
      message: `Clinic "${clinic.name}" is now ${isActive ? 'Active' : 'Paused'}.`,
    });
  } catch (error) {
    next(error);
  }
});

const updateClinicSchema = z.object({
  name: z.string().min(2).optional(),
  phone: z.string().min(8).optional(),
  email: z.string().email().nullable().optional(),
  addressLine: z.string().min(3).optional(),
  openingTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  closingTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  services: z.array(z.string().min(1)).optional(),
});

// PATCH /api/v1/admin/clinics/:clinicId (Update clinic details, hours & services)
adminRoutes.patch('/clinics/:clinicId', async (req: RequestWithId, res: Response, next: NextFunction) => {
  try {
    const { clinicId } = req.params;
    const validated = updateClinicSchema.parse(req.body);

    const existing = await prisma.clinic.findFirst({
      where: { id: clinicId, deletedAt: null },
    });

    if (!existing) {
      return sendError(res, 'CLINIC_NOT_FOUND', 'Clinic not found.', 404);
    }

    const updated = await prisma.clinic.update({
      where: { id: clinicId },
      data: {
        ...(validated.name !== undefined ? { name: validated.name } : {}),
        ...(validated.phone !== undefined ? { phone: validated.phone } : {}),
        ...(validated.email !== undefined ? { email: validated.email } : {}),
        ...(validated.addressLine !== undefined ? { addressLine: validated.addressLine } : {}),
        ...(validated.openingTime !== undefined ? { openingTime: validated.openingTime } : {}),
        ...(validated.closingTime !== undefined ? { closingTime: validated.closingTime } : {}),
        ...(validated.services !== undefined ? { servicesOffered: JSON.stringify(validated.services) } : {}),
      },
    });

    await prisma.auditLog.create({
      data: {
        actorUserId: req.user!.userId,
        actorRole: req.user!.role,
        ipAddress: req.ip || '127.0.0.1',
        resourceType: 'CLINIC',
        resourceId: clinicId,
        actionType: 'CLINIC_SETTINGS_UPDATED',
        description: `Master Admin updated operational settings for clinic "${updated.name}" (${updated.clinicCode})`,
      },
    });

    return sendSuccess(res, {
      clinic: updated,
      message: `Updated settings for "${updated.name}".`,
    });
  } catch (error) {
    next(error);
  }
});
