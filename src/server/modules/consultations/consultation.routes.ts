import { Router, Response, NextFunction, Request } from 'express';
import crypto from 'crypto';
import { AccessToken, WebhookReceiver } from 'livekit-server-sdk';
import prisma from '../../config/prisma.js';
import { sendSuccess, sendError } from '../../utils/response.util.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { requireRole } from '../../middlewares/authz.middleware.js';
import { RequestWithId } from '../../middlewares/request-logger.js';
import { UserRole, AppointmentStatus, DiagnosticStatus } from '../../../shared/enums.js';
import { z } from 'zod';
import { ENV } from '../../config/env.js';

export const consultationRoutes = Router();

function isRealLiveKitConfigured(): boolean {
  return (
    Boolean(ENV.LIVEKIT_URL) &&
    !ENV.LIVEKIT_URL.includes('.local') &&
    ENV.LIVEKIT_API_KEY !== 'dev_mock_key' &&
    ENV.LIVEKIT_API_SECRET !== 'dev_mock_secret_health_platform_2026'
  );
}

// POST /api/v1/consultations/webhook (LiveKit SFU signed lifecycle webhook)
consultationRoutes.post(
  '/webhook',
  async (req: Request & { rawBody?: string }, res: Response) => {
    try {
      const receiver = new WebhookReceiver(ENV.LIVEKIT_API_KEY, ENV.LIVEKIT_API_SECRET);
      const rawBody = req.rawBody || JSON.stringify(req.body);
      const authHeader = req.get('Authorization');
      const event = await receiver.receive(rawBody, authHeader);

      const roomName = event.room?.name || 'unknown_room';
      await prisma.auditLog.create({
        data: {
          actorRole: 'SYSTEM_LIVEKIT',
          ipAddress: req.ip || '127.0.0.1',
          userAgent: req.headers['user-agent'] || 'LiveKit-Webhook',
          resourceType: 'VIDEO_ROOM',
          resourceId: roomName,
          actionType: `LIVEKIT_${(event.event || 'EVENT').toUpperCase()}`,
          description: `LiveKit event "${event.event}" in room ${roomName}${
            event.participant?.identity ? ` for participant ${event.participant.identity}` : ''
          }`,
        },
      });

      return res.status(200).json({ received: true });
    } catch (err: any) {
      return sendError(res, 'INVALID_WEBHOOK', err?.message || 'Invalid LiveKit webhook signature', 401);
    }
  }
);

// POST /api/v1/consultations/:appointmentId/token (Generate LiveKit JWT + room metadata)
consultationRoutes.post(
  '/:appointmentId/token',
  authenticate,
  async (req: RequestWithId, res: Response, next: NextFunction) => {
    try {
      const { appointmentId } = req.params;
      const { role, userId, fullName, doctorId, patientId, clinicId } = req.user!;

      const appointment = await prisma.appointment.findUnique({
        where: { id: appointmentId },
        include: {
          consultation: true,
          patient: { select: { id: true, fullName: true } },
          doctor: { select: { id: true, fullName: true, specialization: true } },
          clinic: { select: { id: true, name: true } },
        },
      });

      if (!appointment) {
        return sendError(res, 'NOT_FOUND', 'Appointment not found.', 404);
      }

      if (
        appointment.status === AppointmentStatus.CANCELLED ||
        appointment.status === AppointmentStatus.NO_SHOW
      ) {
        return sendError(
          res,
          'INVALID_APPOINTMENT_STATE',
          `Cannot join a video consultation for an appointment marked ${appointment.status}.`,
          400
        );
      }

      // Verify participant eligibility
      const isDoctor = role === UserRole.DOCTOR && appointment.doctorId === doctorId;
      const isPatient = role === UserRole.PATIENT && appointment.patientId === patientId;
      const isClinic =
        (role === UserRole.CLINIC_STAFF || role === UserRole.CLINIC_ADMIN) &&
        appointment.clinicId === clinicId;
      const isAdmin = role === UserRole.MASTER_ADMIN;

      if (!isDoctor && !isPatient && !isClinic && !isAdmin) {
        return sendError(
          res,
          'FORBIDDEN',
          'You are not an authorized participant for this consultation room.',
          403
        );
      }

      const roomName =
        appointment.consultation?.roomSessionId ||
        `room_${appointment.clinicId.substring(0, 6)}_${appointment.id.substring(0, 8)}`;

      // Ensure Consultation record exists with roomSessionId
      const consultation = await prisma.consultation.upsert({
        where: { appointmentId: appointment.id },
        update: {
          roomSessionId: roomName,
        },
        create: {
          appointmentId: appointment.id,
          patientId: appointment.patientId,
          doctorId: appointment.doctorId,
          clinicId: appointment.clinicId,
          roomSessionId: roomName,
          chiefComplaint: appointment.reasonForVisit || 'Tele-consultation',
        },
      });

      // Transition state to CONSULTATION_STARTED when Doctor starts/joins an active appointment
      let updatedStatus = appointment.status;
      if (
        isDoctor &&
        (appointment.status === AppointmentStatus.WAITING ||
          appointment.status === AppointmentStatus.CHECKED_IN ||
          appointment.status === AppointmentStatus.BOOKED ||
          appointment.status === AppointmentStatus.CONFIRMED ||
          appointment.status === AppointmentStatus.PATIENT_ARRIVED ||
          appointment.status === AppointmentStatus.DOCTOR_CONNECTED)
      ) {
        await prisma.appointment.update({
          where: { id: appointment.id },
          data: {
            status: AppointmentStatus.CONSULTATION_STARTED,
            consultationStartedAt: appointment.consultationStartedAt || new Date(),
          },
        });
        updatedStatus = AppointmentStatus.CONSULTATION_STARTED;
      }

      // Sign cryptographic LiveKit AccessToken JWT (45m TTL, locked to single roomName)
      const accessToken = new AccessToken(ENV.LIVEKIT_API_KEY, ENV.LIVEKIT_API_SECRET, {
        identity: userId,
        name: fullName,
        ttl: '45m',
        metadata: JSON.stringify({
          role,
          appointmentId: appointment.id,
          appointmentNumber: appointment.appointmentNumber,
        }),
      });
      accessToken.addGrant({
        roomJoin: true,
        room: roomName,
        canPublish: true,
        canSubscribe: true,
        canPublishData: true,
      });
      const token = await accessToken.toJwt();

      const liveKitReady = isRealLiveKitConfigured();
      const transport = liveKitReady ? 'livekit' : 'webrtc_mesh';

      // Emit real-time call notifications over Socket.IO to Clinic & Patient rooms
      const io = req.app.get('io');
      if (io && isDoctor) {
        const callPayload = {
          appointmentId: appointment.id,
          appointmentNumber: appointment.appointmentNumber,
          queueNumber: appointment.queueNumber,
          roomName,
          doctorName: appointment.doctor?.fullName || fullName,
          doctorSpecialization: appointment.doctor?.specialization || 'Specialist',
          patientId: appointment.patientId,
          patientName: appointment.patient?.fullName || 'Patient',
          clinicId: appointment.clinicId,
          clinicName: appointment.clinic?.name || 'Partner Clinic',
          startedAt: new Date().toISOString(),
        };
        io.to(`clinic_${appointment.clinicId}`).emit('consultation:call_started', callPayload);
        io.to(`patient_${appointment.patientId}`).emit('consultation:call_started', callPayload);
      }

      await prisma.auditLog.create({
        data: {
          actorUserId: userId,
          actorRole: role,
          ipAddress: req.ip || '127.0.0.1',
          userAgent: req.headers['user-agent'] || '',
          resourceType: 'VIDEO_ROOM',
          resourceId: consultation.id,
          actionType: 'CONSULTATION_ROOM_JOINED',
          description: `${role} (${fullName}) issued ${transport} room grant for ${appointment.appointmentNumber} (${roomName})`,
        },
      });

      return sendSuccess(res, {
        roomName,
        token,
        transport,
        serverUrl: ENV.LIVEKIT_URL,
        participantIdentity: userId,
        participantName: fullName,
        role,
        appointmentStatus: updatedStatus,
        expiresInSeconds: 2700,
      });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/v1/consultations/:appointmentId/end-call (Audit + broadcast call disconnect)
consultationRoutes.post(
  '/:appointmentId/end-call',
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

      const isAuthorized =
        (role === UserRole.DOCTOR && appointment.doctorId === doctorId) ||
        (role === UserRole.PATIENT && appointment.patientId === patientId) ||
        ((role === UserRole.CLINIC_STAFF || role === UserRole.CLINIC_ADMIN) &&
          appointment.clinicId === clinicId) ||
        role === UserRole.MASTER_ADMIN;

      if (!isAuthorized) {
        return sendError(res, 'FORBIDDEN', 'Unauthorized to end this consultation call.', 403);
      }

      const roomName =
        appointment.consultation?.roomSessionId ||
        `room_${appointment.clinicId.substring(0, 6)}_${appointment.id.substring(0, 8)}`;

      const io = req.app.get('io');
      if (io) {
        const endPayload = {
          appointmentId: appointment.id,
          roomName,
          endedByRole: role,
          endedByName: fullName,
          endedAt: new Date().toISOString(),
        };
        io.to(`consult_${roomName}`).emit('consultation:call_ended', endPayload);
        io.to(`clinic_${appointment.clinicId}`).emit('consultation:call_ended', endPayload);
        io.to(`patient_${appointment.patientId}`).emit('consultation:call_ended', endPayload);
      }

      await prisma.auditLog.create({
        data: {
          actorUserId: userId,
          actorRole: role,
          ipAddress: req.ip || '127.0.0.1',
          userAgent: req.headers['user-agent'] || '',
          resourceType: 'VIDEO_ROOM',
          resourceId: appointment.consultation?.id || appointment.id,
          actionType: 'CONSULTATION_CALL_LEFT',
          description: `${role} (${fullName}) left video consultation room ${roomName}`,
        },
      });

      return sendSuccess(res, { message: 'Call session signal closed', roomName });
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
      category: z
        .enum(['PATHOLOGY', 'IMAGING', 'OTHER', 'CARDIOLOGY'])
        .transform((val) => (val === 'CARDIOLOGY' ? 'OTHER' : val)),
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

      if (
        appointment.status === AppointmentStatus.CANCELLED ||
        appointment.status === AppointmentStatus.NO_SHOW
      ) {
        return sendError(
          res,
          'INVALID_APPOINTMENT_STATE',
          `Cannot finalize a ${appointment.status.toLowerCase()} appointment.`,
          400
        );
      }

      const result = await prisma.$transaction(async (tx) => {
        // 1. Update or Create Consultation
        const consultation = await tx.consultation.upsert({
          where: { appointmentId: appointment.id },
          update: {
            chiefComplaint: validated.chiefComplaint,
            symptomsJson: validated.symptoms,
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
            symptomsJson: validated.symptoms,
            clinicalObservations: validated.clinicalObservations || null,
            doctorNotes: validated.doctorNotes || null,
            followUpInstructions: validated.followUpInstructions || null,
            followUpDate: validated.followUpDate || null,
            completedAt: new Date(),
          },
        });

        // 2. Replace Diagnoses atomically to prevent duplicates on re-finalization
        await tx.diagnosis.deleteMany({
          where: { consultationId: consultation.id },
        });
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

        // 3. Create or Update Prescription & Prescription Items
        let prescription = null;
        if (validated.prescriptions.length > 0) {
          const existingRx = await tx.prescription.findUnique({
            where: { appointmentId: appointment.id },
          });

          if (existingRx) {
            await tx.prescriptionItem.deleteMany({
              where: { prescriptionId: existingRx.id },
            });
            prescription = await tx.prescription.update({
              where: { id: existingRx.id },
              data: {
                generalInstructions: validated.followUpInstructions || 'Take medicines as prescribed.',
                followUpDate: validated.followUpDate || null,
              },
            });
          } else {
            const randSuffix = crypto.randomBytes(3).toString('hex').toUpperCase();
            const prescriptionCode = `RX-${new Date().getFullYear()}${String(new Date().getMonth() + 1).padStart(2, '0')}-${randSuffix}`;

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
          }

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

        // 4. Create Diagnostic Requests (deduplicating against already-ordered tests)
        const existingDiagRequests = await tx.diagnosticRequest.findMany({
          where: {
            appointmentId: appointment.id,
            status: { not: DiagnosticStatus.CANCELLED },
          },
        });
        const existingTestNames = new Set(existingDiagRequests.map((r) => r.testName.trim().toLowerCase()));

        const createdDiagnosticRequests = [];
        for (const reqItem of validated.diagnosticRequests) {
          if (existingTestNames.has(reqItem.testName.trim().toLowerCase())) {
            continue;
          }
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
          createdDiagnosticRequests.push(diagReq);
        }

        // 5. Update Appointment State based on open diagnostic requests
        const pendingDiagCount = await tx.diagnosticRequest.count({
          where: {
            appointmentId: appointment.id,
            status: { notIn: [DiagnosticStatus.COMPLETED, DiagnosticStatus.CANCELLED] },
          },
        });
        const hasDiagnostics = pendingDiagCount > 0;
        const nextStatus = hasDiagnostics ? AppointmentStatus.DIAGNOSTICS_PENDING : AppointmentStatus.COMPLETED;

        await tx.appointment.update({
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
          diagnosticRequestsCount: existingDiagRequests.length + createdDiagnosticRequests.length,
        };
      });

      const io = req.app.get('io');
      if (io) {
        const payload = { appointmentId: appointment.id, status: result.appointmentStatus };
        io.to(`clinic_${appointment.clinicId}`).emit('queue:updated', payload);
        io.to(`doctor_${appointment.doctorId}`).emit('queue:updated', payload);
        io.to(`patient_${appointment.patientId}`).emit('queue:updated', payload);
      }

      return sendSuccess(res, result, 200);
    } catch (error) {
      next(error);
    }
  }
);
