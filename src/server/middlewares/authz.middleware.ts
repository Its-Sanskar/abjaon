import { Response, NextFunction } from 'express';
import { RequestWithId } from './request-logger.js';
import { UserRole } from '../../shared/enums.js';
import { sendError } from '../utils/response.util.js';
import prisma from '../config/prisma.js';

export function requireRole(allowedRoles: (UserRole | string)[]) {
  return (req: RequestWithId, res: Response, next: NextFunction) => {
    if (!req.user) {
      return sendError(res, 'UNAUTHORIZED', 'Authentication required.', 401);
    }

    if (!allowedRoles.includes(req.user.role)) {
      return sendError(
        res,
        'FORBIDDEN',
        `Access denied. Required role: [${allowedRoles.join(', ')}]. Your role: ${req.user.role}`,
        403
      );
    }

    next();
  };
}

export function requireClinicScope() {
  return (req: RequestWithId, res: Response, next: NextFunction) => {
    if (!req.user) {
      return sendError(res, 'UNAUTHORIZED', 'Authentication required.', 401);
    }

    if (req.user.role === UserRole.MASTER_ADMIN) {
      return next(); // Master admin has global scope
    }

    if (req.user.role !== UserRole.CLINIC_STAFF && req.user.role !== UserRole.CLINIC_ADMIN) {
      return sendError(res, 'FORBIDDEN', 'Clinic staff or admin privileges required.', 403);
    }

    const requestedClinicId = req.params.clinicId || req.body.clinicId || req.query.clinicId;

    if (requestedClinicId && requestedClinicId !== req.user.clinicId) {
      return sendError(
        res,
        'CLINIC_SCOPE_MISMATCH',
        'Access denied. You cannot access or manage operations for another clinic.',
        403
      );
    }

    next();
  };
}

export async function requireDoctorPatientRelationship(
  req: RequestWithId,
  res: Response,
  next: NextFunction
) {
  if (!req.user) {
    return sendError(res, 'UNAUTHORIZED', 'Authentication required.', 401);
  }

  const { role, doctorId, patientId, userId } = req.user;
  const targetPatientId = req.params.patientId || req.body.patientId || (req.query.patientId as string);

  if (!targetPatientId) {
    return next();
  }

  if (role === UserRole.MASTER_ADMIN) {
    return next();
  }

  if (role === UserRole.PATIENT) {
    if (patientId !== targetPatientId) {
      return sendError(
        res,
        'FORBIDDEN',
        'Access denied: You cannot view or modify another patient\'s medical records.',
        403
      );
    }
    return next();
  }

  if (role === UserRole.CLINIC_STAFF || role === UserRole.CLINIC_ADMIN) {
    return next();
  }

  if (role === UserRole.DOCTOR) {
    if (!doctorId) {
      return sendError(res, 'FORBIDDEN', 'Doctor profile not associated with this account.', 403);
    }

    const hasActiveOrPastAppointment = await prisma.appointment.findFirst({
      where: {
        doctorId,
        patientId: targetPatientId,
        status: {
          in: [
            'CHECKED_IN',
            'WAITING',
            'DOCTOR_CONNECTED',
            'CONSULTATION_STARTED',
            'CONSULTATION_COMPLETED',
            'DIAGNOSTICS_PENDING',
            'REPORT_UPLOADED',
            'COMPLETED',
          ],
        },
      },
    });

    if (!hasActiveOrPastAppointment) {
      return sendError(
        res,
        'NO_CLINICAL_RELATIONSHIP',
        'Access denied: No active or prior clinical treatment relationship exists with this patient.',
        403
      );
    }

    return next();
  }

  return sendError(res, 'FORBIDDEN', 'Access denied for this role.', 403);
}
