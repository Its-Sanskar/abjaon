import { Router, Response, NextFunction } from 'express';
import prisma from '../../config/prisma.js';
import { sendSuccess, sendError } from '../../utils/response.util.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { requireRole } from '../../middlewares/authz.middleware.js';
import { RequestWithId } from '../../middlewares/request-logger.js';
import { UserRole, AppointmentStatus, DiagnosticStatus } from '../../../shared/enums.js';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';

export const diagnosticRoutes = Router();

// GET /api/v1/diagnostics/clinic-orders (Clinic staff views pending test requests)
diagnosticRoutes.get(
  '/clinic-orders',
  authenticate,
  requireRole([UserRole.CLINIC_STAFF, UserRole.CLINIC_ADMIN, UserRole.MASTER_ADMIN]),
  async (req: RequestWithId, res: Response, next: NextFunction) => {
    try {
      const { clinicId, role } = req.user!;
      if (role !== UserRole.MASTER_ADMIN && req.query.clinicId && req.query.clinicId !== clinicId) {
        return sendError(res, 'FORBIDDEN', 'Access denied: You cannot view diagnostic orders for another clinic.', 403);
      }
      const requestedClinicId = (role === UserRole.MASTER_ADMIN && req.query.clinicId)
        ? (req.query.clinicId as string)
        : clinicId;

      const orders = await prisma.diagnosticRequest.findMany({
        where: {
          clinicId: requestedClinicId,
        },
        include: {
          patient: true,
          doctor: true,
          appointment: true,
          report: true,
        },
        orderBy: { createdAt: 'desc' },
      });

      return sendSuccess(res, orders);
    } catch (error) {
      next(error);
    }
  }
);

const uploadReportSchema = z.object({
  diagnosticRequestId: z.string().min(1),
  testName: z.string().min(1),
  testType: z.string().min(1),
  fileName: z.string().min(1),
  technicianNotes: z.string().optional(),
  reportDate: z.string().optional(),
});

// POST /api/v1/diagnostics/upload-report (Clinic uploads test report)
diagnosticRoutes.post(
  '/upload-report',
  authenticate,
  requireRole([UserRole.CLINIC_STAFF, UserRole.CLINIC_ADMIN]),
  async (req: RequestWithId, res: Response, next: NextFunction) => {
    try {
      const validated = uploadReportSchema.parse(req.body);
      const { userId, role, clinicId } = req.user!;

      const diagReq = await prisma.diagnosticRequest.findUnique({
        where: { id: validated.diagnosticRequestId },
        include: { appointment: true, patient: true, doctor: true },
      });

      if (!diagReq) {
        return sendError(res, 'NOT_FOUND', 'Diagnostic request not found.', 404);
      }

      if (diagReq.clinicId !== clinicId && role !== UserRole.MASTER_ADMIN) {
        return sendError(res, 'FORBIDDEN', 'Cannot upload report for another clinic\'s order.', 403);
      }

      // Nonce-based storage key
      const storageKey = `reports/${clinicId}/${new Date().getFullYear()}/${uuidv4()}_${validated.fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const reportDate = validated.reportDate || new Date().toISOString().split('T')[0];

      const result = await prisma.$transaction(async (tx) => {
        // 1. Create Medical Report
        const report = await tx.medicalReport.create({
          data: {
            diagnosticRequestId: diagReq.id,
            appointmentId: diagReq.appointmentId,
            patientId: diagReq.patientId,
            doctorId: diagReq.doctorId,
            clinicId: diagReq.clinicId,
            testName: validated.testName,
            testType: validated.testType,
            originalFileName: validated.fileName,
            storageKey,
            fileMimeType: 'application/pdf',
            fileSizeBytes: 245800,
            fileChecksumSha256: 'sha256_mock_valid_file_checksum_' + Date.now(),
            technicianNotes: validated.technicianNotes || null,
            uploadedByUserId: userId,
            reportDate,
          },
        });

        // 2. Mark Diagnostic Request as COMPLETED
        await tx.diagnosticRequest.update({
          where: { id: diagReq.id },
          data: { status: DiagnosticStatus.COMPLETED },
        });

        // 3. Update Appointment status to REPORT_UPLOADED or COMPLETED
        const remainingPendingTests = await tx.diagnosticRequest.count({
          where: {
            appointmentId: diagReq.appointmentId,
            status: { not: DiagnosticStatus.COMPLETED },
          },
        });

        const newAppointmentStatus = remainingPendingTests === 0 ? AppointmentStatus.COMPLETED : AppointmentStatus.REPORT_UPLOADED;

        await tx.appointment.update({
          where: { id: diagReq.appointmentId },
          data: {
            status: newAppointmentStatus,
            completedAt: newAppointmentStatus === AppointmentStatus.COMPLETED ? new Date() : null,
          },
        });

        // 4. Send Notifications to Patient and Treating Doctor
        await tx.notification.create({
          data: {
            recipientUserId: diagReq.patient.userId,
            channel: 'IN_APP',
            title: 'Diagnostic Report Ready',
            message: `Your report for ${validated.testName} is now ready to view and download.`,
            actionUrl: `/patient/medical-records`,
          },
        });

        await tx.notification.create({
          data: {
            recipientUserId: diagReq.doctor.userId,
            channel: 'IN_APP',
            title: 'Patient Diagnostic Report Uploaded',
            message: `Diagnostic report for ${diagReq.patient.fullName} (${validated.testName}) is available for review.`,
            actionUrl: `/doctor/dashboard`,
          },
        });

        // 5. Audit Log
        await tx.auditLog.create({
          data: {
            actorUserId: userId,
            actorRole: role,
            ipAddress: req.ip || '127.0.0.1',
            userAgent: req.headers['user-agent'] || '',
            resourceType: 'REPORT',
            resourceId: report.id,
            actionType: 'UPLOAD_REPORT',
            description: `Uploaded report ${validated.testName} for patient ${diagReq.patient.fullName}`,
          },
        });

        return report;
      });

      return sendSuccess(res, result, 201);
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/v1/diagnostics/reports/:reportId/download (Generate short-lived 15-min secure signed URL)
diagnosticRoutes.get(
  '/reports/:reportId/download',
  authenticate,
  async (req: RequestWithId, res: Response, next: NextFunction) => {
    try {
      const { reportId } = req.params;
      const { role, patientId, doctorId, clinicId, userId } = req.user!;

      const report = await prisma.medicalReport.findUnique({
        where: { id: reportId },
        include: { patient: true, doctor: true, clinic: true },
      });

      if (!report) {
        return sendError(res, 'NOT_FOUND', 'Report not found.', 404);
      }

      // ReBAC Authorization checks
      const isPatient = role === UserRole.PATIENT && report.patientId === patientId;
      const isDoctor = role === UserRole.DOCTOR && report.doctorId === doctorId;
      const isClinic = (role === UserRole.CLINIC_STAFF || role === UserRole.CLINIC_ADMIN) && report.clinicId === clinicId;
      const isAdmin = role === UserRole.MASTER_ADMIN;

      if (!isPatient && !isDoctor && !isClinic && !isAdmin) {
        return sendError(res, 'FORBIDDEN', 'Access denied: You are not authorized to download this medical report.', 403);
      }

      // Generate 15-minute expiring signed URL simulation
      const signedUrl = `https://s3.ap-south-1.amazonaws.com/health-reports-private/${report.storageKey}?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Expires=900&X-Amz-Signature=mock_sec_sig_${Date.now()}`;

      // Audit read access
      await prisma.auditLog.create({
        data: {
          actorUserId: userId,
          actorRole: role,
          ipAddress: req.ip || '127.0.0.1',
          userAgent: req.headers['user-agent'] || '',
          resourceType: 'REPORT',
          resourceId: report.id,
          actionType: 'VIEW_REPORT',
          description: `Generated secure signed download URL for report ${report.testName}`,
        },
      });

      return sendSuccess(res, {
        signedDownloadUrl: signedUrl,
        expiresInSeconds: 900,
        fileName: report.originalFileName,
        testName: report.testName,
        mimeType: report.fileMimeType,
      });
    } catch (error) {
      next(error);
    }
  }
);
