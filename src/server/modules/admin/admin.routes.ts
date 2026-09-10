import { Router, Response, NextFunction } from 'express';
import prisma from '../../config/prisma.js';
import { sendSuccess, sendError } from '../../utils/response.util.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { requireRole } from '../../middlewares/authz.middleware.js';
import { RequestWithId } from '../../middlewares/request-logger.js';
import { UserRole } from '../../../shared/enums.js';
import { z } from 'zod';

export const adminRoutes = Router();

adminRoutes.use(authenticate, requireRole([UserRole.MASTER_ADMIN]));

// GET /api/v1/admin/analytics
adminRoutes.get('/analytics', async (req: RequestWithId, res: Response, next: NextFunction) => {
  try {
    const [totalPatients, totalClinics, totalDoctors, totalAppointments, totalConsultations, cities] = await Promise.all([
      prisma.patient.count(),
      prisma.clinic.count(),
      prisma.doctor.count(),
      prisma.appointment.count(),
      prisma.consultation.count(),
      prisma.city.findMany({
        include: {
          clinics: {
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
        activeClinics: c.clinics.filter((cl) => cl.isActive).length,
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
