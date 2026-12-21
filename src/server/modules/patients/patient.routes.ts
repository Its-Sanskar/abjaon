import { Router, Response, NextFunction } from 'express';
import prisma from '../../config/prisma.js';
import { sendSuccess, sendError } from '../../utils/response.util.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { RequestWithId } from '../../middlewares/request-logger.js';
import { z } from 'zod';
import { Gender } from '../../../shared/enums.js';
import { authService } from '../auth/auth.service.js';

export const patientRoutes = Router();

const updateProfileSchema = z.object({
  fullName: z.string().min(2).optional(),
  email: z.string().email('Invalid email address').optional().nullable().or(z.literal('')),
  cityId: z.string().optional().nullable().or(z.literal('')),
  cityName: z.string().optional().nullable().or(z.literal('')),
  dateOfBirth: z.string().optional().nullable(),
  gender: z.nativeEnum(Gender).optional().nullable().or(z.literal('')),
  address: z.string().optional().nullable(),
  emergencyContact: z.string().optional().nullable(),
  bloodGroup: z.string().optional().nullable(),
  allergies: z.array(z.string()).optional(),
  existingConditions: z.array(z.string()).optional(),
  emergencyNotes: z.string().optional().nullable(),
});

function parseJsonStringArray(value: unknown): string[] {
  if (Array.isArray(value)) return value as string[];
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

// GET /api/v1/patients/profile
patientRoutes.get('/profile', authenticate, async (req: RequestWithId, res: Response, next: NextFunction) => {
  try {
    const { patientId } = req.user!;
    if (!patientId) {
      return sendError(res, 'FORBIDDEN', 'No patient profile associated.', 403);
    }

    const patient = await prisma.patient.findUnique({
      where: { id: patientId },
      include: { city: true, user: true },
    });

    if (!patient) {
      return sendError(res, 'NOT_FOUND', 'Patient profile not found.', 404);
    }

    return sendSuccess(res, {
      ...patient,
      allergies: parseJsonStringArray(patient.allergies),
      existingConditions: parseJsonStringArray(patient.existingConditions),
      email: patient.user.email,
      phone: patient.user.phone,
      cityName: patient.city?.name || null,
      cityState: patient.city?.state || null,
    });
  } catch (error) {
    next(error);
  }
});

// PUT /api/v1/patients/profile
patientRoutes.put('/profile', authenticate, async (req: RequestWithId, res: Response, next: NextFunction) => {
  try {
    const { patientId, userId } = req.user!;
    if (!patientId) {
      return sendError(res, 'FORBIDDEN', 'No patient profile associated.', 403);
    }

    const validated = updateProfileSchema.parse(req.body);

    // Optional email update with uniqueness check
    if (validated.email !== undefined) {
      const normalizedEmail = validated.email ? validated.email.trim().toLowerCase() : null;
      if (normalizedEmail) {
        const conflict = await prisma.user.findFirst({
          where: {
            email: normalizedEmail,
            id: { not: userId },
            deletedAt: null,
          },
        });
        if (conflict) {
          return sendError(res, 'EMAIL_EXISTS', 'This email address is already linked to another account.', 409);
        }
      }
      await prisma.user.update({
        where: { id: userId },
        data: { email: normalizedEmail },
      });
    }

    // Optional city update (either existing cityId or Indian cityName)
    let resolvedCityId: string | null | undefined = undefined;
    if (validated.cityId !== undefined || validated.cityName !== undefined) {
      resolvedCityId = await authService.resolveCityId(validated.cityId, validated.cityName, false);
    }

    const updated = await prisma.patient.update({
      where: { id: patientId },
      data: {
        ...(validated.fullName ? { fullName: validated.fullName.trim() } : {}),
        ...(resolvedCityId !== undefined ? { cityId: resolvedCityId } : {}),
        ...(validated.dateOfBirth !== undefined ? { dateOfBirth: validated.dateOfBirth } : {}),
        ...(validated.gender !== undefined ? { gender: validated.gender ? (validated.gender as Gender) : null } : {}),
        ...(validated.address !== undefined ? { address: validated.address } : {}),
        ...(validated.emergencyContact !== undefined ? { emergencyContact: validated.emergencyContact } : {}),
        ...(validated.bloodGroup !== undefined ? { bloodGroup: validated.bloodGroup || null } : {}),
        ...(validated.allergies ? { allergies: JSON.stringify(validated.allergies) } : {}),
        ...(validated.existingConditions ? { existingConditions: JSON.stringify(validated.existingConditions) } : {}),
        ...(validated.emergencyNotes !== undefined ? { emergencyMedicalNotes: validated.emergencyNotes } : {}),
      },
      include: { city: true, user: true },
    });

    return sendSuccess(res, {
      ...updated,
      allergies: parseJsonStringArray(updated.allergies),
      existingConditions: parseJsonStringArray(updated.existingConditions),
      email: updated.user.email,
      phone: updated.user.phone,
      cityName: updated.city?.name || null,
      cityState: updated.city?.state || null,
    });
  } catch (error) {
    next(error);
  }
});
