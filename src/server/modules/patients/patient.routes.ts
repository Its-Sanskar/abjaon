import { Router, Response, NextFunction } from 'express';
import prisma from '../../config/prisma.js';
import { sendSuccess, sendError } from '../../utils/response.util.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { RequestWithId } from '../../middlewares/request-logger.js';
import { z } from 'zod';

export const patientRoutes = Router();

const updateProfileSchema = z.object({
  fullName: z.string().min(2).optional(),
  dateOfBirth: z.string().optional().nullable(),
  gender: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  emergencyContact: z.string().optional().nullable(),
  bloodGroup: z.string().optional().nullable(),
  allergies: z.array(z.string()).optional(),
  existingConditions: z.array(z.string()).optional(),
  emergencyNotes: z.string().optional().nullable(),
});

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

    let allergies: string[] = [];
    let existingConditions: string[] = [];
    try {
      allergies = JSON.parse(patient.allergies);
      existingConditions = JSON.parse(patient.existingConditions);
    } catch (e) {}

    return sendSuccess(res, {
      ...patient,
      allergies,
      existingConditions,
      email: patient.user.email,
      phone: patient.user.phone,
      cityName: patient.city?.name,
    });
  } catch (error) {
    next(error);
  }
});

// PUT /api/v1/patients/profile
patientRoutes.put('/profile', authenticate, async (req: RequestWithId, res: Response, next: NextFunction) => {
  try {
    const { patientId } = req.user!;
    if (!patientId) {
      return sendError(res, 'FORBIDDEN', 'No patient profile associated.', 403);
    }

    const validated = updateProfileSchema.parse(req.body);

    const updated = await prisma.patient.update({
      where: { id: patientId },
      data: {
        ...(validated.fullName ? { fullName: validated.fullName } : {}),
        ...(validated.dateOfBirth !== undefined ? { dateOfBirth: validated.dateOfBirth } : {}),
        ...(validated.gender !== undefined ? { gender: validated.gender } : {}),
        ...(validated.address !== undefined ? { address: validated.address } : {}),
        ...(validated.emergencyContact !== undefined ? { emergencyContact: validated.emergencyContact } : {}),
        ...(validated.bloodGroup !== undefined ? { bloodGroup: validated.bloodGroup } : {}),
        ...(validated.allergies ? { allergies: JSON.stringify(validated.allergies) } : {}),
        ...(validated.existingConditions ? { existingConditions: JSON.stringify(validated.existingConditions) } : {}),
        ...(validated.emergencyNotes !== undefined ? { emergencyMedicalNotes: validated.emergencyNotes } : {}),
      },
    });

    return sendSuccess(res, updated);
  } catch (error) {
    next(error);
  }
});
