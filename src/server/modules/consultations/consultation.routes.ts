import { Router, Response, NextFunction } from 'express';
import prisma from '../../config/prisma.js';
import { sendSuccess, sendError } from '../../utils/response.util.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { requireRole, requireDoctorPatientRelationship } from '../../middlewares/authz.middleware.js';
import { RequestWithId } from '../../middlewares/request-logger.js';
import { UserRole, AppointmentStatus, DiagnosticStatus } from '../../../shared/enums.js';
import { z } from 'zod';
import { ENV } from '../../config/env.js';

export const consultationRoutes = Router();

// POST /api/v1/consultations/:appointmentId/token (Generate secure LiveKit room token)
consultationRoutes.post(
  '/:appointmentId/token',
  authenticate,
  async (req: RequestWithId, res: Response, next: NextFunction) => {
    try {
      const { appointmentId } = req.params;
      const { role, userId, fullName, doctorId, patientId, clinicId } = req.user!;

      const appointment = await prisma.appointment.findUnique({
        where: { id: appointmentId },
        include: { consultation: true },
      });

      if (!appointment) {
        return sendError(res, 'NOT_FOUND', 'Appointment not found.', 404);
      }

      // Verify participant eligibility
      const isDoctor = role === UserRole.DOCTOR && appointment.doctorId === doctorId;
      const isPatient = role === UserRole.PATIENT && appointment.patientId === patientId;
      const isClinic = (role === UserRole.CLINIC_STAFF || role === UserRole.CLINIC_ADMIN) && appointment.clinicId === clinicId;
      const isAdmin = role === UserRole.MASTER_ADMIN;

      if (!isDoctor && !isPatient && !isClinic && !isAdmin) {
        return sendError(res, 'FORBIDDEN', 'You are not an authorized participant for this consultation room.', 403);
      }

      const roomName = `room_${appointment.clinicId.substring(0, 6)}_${appointment.id.substring(0, 8)}`;

      // Update state to DOCTOR_CONNECTED or CONSULTATION_STARTED if doctor joins
      if (isDoctor && (appointment.status === AppointmentStatus.WAITING || appointment.status === AppointmentStatus.CHECKED_IN)) {
        await prisma.appointment.update({
          where: { id: appointment.id },
          data: {
            status: AppointmentStatus.CONSULTATION_STARTED,
            consultationStartedAt: new Date(),
          },
        });
      }

      // Simulated cryptographically secure LiveKit/WebRTC room token
      const token = `webrtc_jwt_token_${appointmentId}_${userId}_${Date.now()}`;

      return sendSuccess(res, {
        roomName,
        token,
        serverUrl: ENV.LIVEKIT_URL,
        participantIdentity: userId,
        participantName: fullName,
        role,
        expiresInSeconds: 3600,
      });
    } catch (error) {
      next(error);
    }
  }
);

const finalizeConsultationSchema = z.object({
  chiefComplaint: z.string().min(2),
  symptoms: z.array(z.string()).default([]),
  clinicalObservations: z.string().optional(),
  doctorNotes: z.string().optional(),
  followUpInstructions: z.string().optional(),
  followUpDate: z.string().optional(),
  diagnoses: z.array(
    z.object({
      icd10Code: z.string().optional(),
      diagnosisTitle: z.string().min(2),
      clinicalDescription: z.string().optional(),
      severity: z.string().default('MODERATE'),
      isChronic: z.boolean().default(false),
    })
  ).min(1, 'At least one diagnosis is required'),
  prescriptions: z.array(
    z.object({
      medicineName: z.string().min(1),
      genericName: z.string().optional(),
      dosage: z.string().min(1),
      frequency: z.string().min(1),
      duration: z.string().min(1),
      timingRelation: z.enum(['BEFORE_FOOD', 'AFTER_FOOD', 'WITH_FOOD']).default('AFTER_FOOD'),
      specialInstructions: z.string().optional(),
    })
  ).default([]),
  diagnosticRequests: z.array(
    z.object({
      category: z.enum(['PATHOLOGY', 'IMAGING', 'OTHER']),
      testName: z.string().min(1),
      urgency: z.enum(['ROUTINE', 'URGENT', 'STAT']).default('ROUTINE'),
      clinicalNotes: z.string().optional(),
    })
  ).default([]),
});

// POST /api/v1/consultations/:appointmentId/finalize (Doctor finalizes diagnosis, Rx, and test requisitions)
consultationRoutes.post(
  '/:appointmentId/finalize',
  authenticate,
  requireRole([UserRole.DOCTOR, UserRole.MASTER_ADMIN]),
  async (req: RequestWithId, res: Response, next: NextFunction) => {
    try {
      const { appointmentId } = req.params;
      const validated = finalizeConsultationSchema.parse(req.body);
      const { doctorId, userId, role } = req.user!;

      const appointment = await prisma.appointment.findUnique({
        where: { id: appointmentId },
        include: { patient: true, clinic: true },
      });

      if (!appointment) {
        return sendError(res, 'NOT_FOUND', 'Appointment not found.', 404);
      }

      if (role === UserRole.DOCTOR && appointment.doctorId !== doctorId) {
        return sendError(res, 'FORBIDDEN', 'You are not the treating doctor for this appointment.', 403);
      }

      const result = await prisma.$transaction(async (tx) => {
        // 1. Update or Create Consultation
        const consultation = await tx.consultation.upsert({
          where: { appointmentId: appointment.id },
          update: {
            chiefComplaint: validated.chiefComplaint,
            symptomsJson: JSON.stringify(validated.symptoms),
            clinicalObservations: validated.clinicalObservations || null,
            doctorNotes: validated.doctorNotes || null,
            followUpInstructions: validated.followUpInstructions || null,
            followUpDate: validated.followUpDate || null,
            completedAt: new Date(),
          },
          create: {
            appointmentId: appointment.id,
            patientId: appointment.patientId,
            doctorId: appointment.doctorId,
            clinicId: appointment.clinicId,
            roomSessionId: `room_${appointment.clinicId.substring(0, 6)}_${appointment.id.substring(0, 8)}`,
            chiefComplaint: validated.chiefComplaint,
            symptomsJson: JSON.stringify(validated.symptoms),
            clinicalObservations: validated.clinicalObservations || null,
            doctorNotes: validated.doctorNotes || null,
            followUpInstructions: validated.followUpInstructions || null,
            followUpDate: validated.followUpDate || null,
            completedAt: new Date(),
          },
        });

        // 2. Create Diagnoses
        for (const diag of validated.diagnoses) {
          await tx.diagnosis.create({
            data: {
              consultationId: consultation.id,
              patientId: appointment.patientId,
              doctorId: appointment.doctorId,
              icd10Code: diag.icd10Code || null,
              diagnosisTitle: diag.diagnosisTitle,
              clinicalDescription: diag.clinicalDescription || null,
              severity: diag.severity,
              isChronic: diag.isChronic,
            },
          });
        }

        // 3. Create Prescription & Prescription Items
        let prescription = null;
        if (validated.prescriptions.length > 0) {
          const rxCount = await tx.prescription.count();
          const prescriptionCode = `RX-${new Date().getFullYear()}${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(rxCount + 1).padStart(4, '0')}`;

          prescription = await tx.prescription.create({
            data: {
              consultationId: consultation.id,
              appointmentId: appointment.id,
              patientId: appointment.patientId,
              doctorId: appointment.doctorId,
              clinicId: appointment.clinicId,
              prescriptionCode,
              generalInstructions: validated.followUpInstructions || 'Take medicines as prescribed.',
              followUpDate: validated.followUpDate || null,
            },
          });

          for (const item of validated.prescriptions) {
            await tx.prescriptionItem.create({
              data: {
                prescriptionId: prescription.id,
                medicineName: item.medicineName,
                genericName: item.genericName || null,
                dosage: item.dosage,
                frequency: item.frequency,
                duration: item.duration,
                timingRelation: item.timingRelation,
                specialInstructions: item.specialInstructions || null,
              },
            });
          }
        }

        // 4. Create Diagnostic Requests
        const diagnosticRequests = [];
        for (const reqItem of validated.diagnosticRequests) {
          const diagReq = await tx.diagnosticRequest.create({
            data: {
              consultationId: consultation.id,
              appointmentId: appointment.id,
              patientId: appointment.patientId,
              doctorId: appointment.doctorId,
              clinicId: appointment.clinicId,
              category: reqItem.category,
              testName: reqItem.testName,
              urgency: reqItem.urgency,
              clinicalNotes: reqItem.clinicalNotes || null,
              status: DiagnosticStatus.REQUESTED,
            },
          });
          diagnosticRequests.push(diagReq);
        }

        // 5. Update Appointment State
        const hasDiagnostics = diagnosticRequests.length > 0;
        const nextStatus = hasDiagnostics ? AppointmentStatus.DIAGNOSTICS_PENDING : AppointmentStatus.COMPLETED;

        const updatedAppointment = await tx.appointment.update({
          where: { id: appointment.id },
          data: {
            status: nextStatus,
            consultationEndedAt: new Date(),
            completedAt: hasDiagnostics ? null : new Date(),
          },
        });

        // 6. Audit Logging
        await tx.auditLog.create({
          data: {
            actorUserId: userId,
            actorRole: role,
            ipAddress: req.ip || '127.0.0.1',
            userAgent: req.headers['user-agent'] || '',
            resourceType: 'CONSULTATION',
            resourceId: consultation.id,
            actionType: 'FINALIZE_CONSULTATION',
            description: `Finalized consultation for appointment ${appointment.appointmentNumber}. Diagnoses: ${validated.diagnoses.map((d) => d.diagnosisTitle).join(', ')}. Status: ${nextStatus}`,
          },
        });

        return {
          consultationId: consultation.id,
          prescriptionCode: prescription?.prescriptionCode,
          appointmentStatus: nextStatus,
          diagnosticRequestsCount: diagnosticRequests.length,
        };
      });

      return sendSuccess(res, result, 200);
    } catch (error) {
      next(error);
    }
  }
);
