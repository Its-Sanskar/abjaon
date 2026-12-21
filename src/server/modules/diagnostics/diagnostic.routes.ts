import { Router, Response, NextFunction, Request } from 'express';
import multer from 'multer';
import prisma from '../../config/prisma.js';
import { sendSuccess, sendError } from '../../utils/response.util.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { requireRole } from '../../middlewares/authz.middleware.js';
import { RequestWithId } from '../../middlewares/request-logger.js';
import { UserRole, AppointmentStatus, DiagnosticStatus } from '../../../shared/enums.js';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import { getClinicTodayDateString } from '../../utils/date-time.util.js';
import {
  MAX_REPORT_FILE_BYTES,
  SAFE_MEDICAL_REPORT_SELECT,
  storeDiagnosticReportBinary,
  generateSignedReportDownloadUrl,
  verifySignedReportToken,
} from '../../services/report-storage.service.js';

export const diagnosticRoutes = Router();

const reportUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_REPORT_FILE_BYTES },
});

function handleReportMultipart(req: Request, res: Response, next: NextFunction) {
  reportUpload.single('file')(req, res, (err: any) => {
    if (!err) return next();
    if (err?.code === 'LIMIT_FILE_SIZE') {
      return sendError(res, 'FILE_TOO_LARGE', 'File size exceeds the 15 MB upload limit.', 400);
    }
    return sendError(res, 'UPLOAD_ERROR', err?.message || 'Failed to parse uploaded file.', 400);
  });
}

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

      if (!requestedClinicId) {
        return sendError(res, 'CLINIC_REQUIRED', 'Clinic ID is required to view clinic diagnostic orders.', 400);
      }

      const orders = await prisma.diagnosticRequest.findMany({
        where: {
          clinicId: requestedClinicId,
        },
        include: {
          patient: true,
          doctor: true,
          appointment: true,
          report: {
            select: SAFE_MEDICAL_REPORT_SELECT,
          },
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
  fileName: z.string().optional(),
  technicianNotes: z.string().optional(),
  reportDate: z.string().optional(),
});

// POST /api/v1/diagnostics/upload-report (Clinic uploads verified PDF/image report via multipart/form-data)
diagnosticRoutes.post(
  '/upload-report',
  authenticate,
  requireRole([UserRole.CLINIC_STAFF, UserRole.CLINIC_ADMIN]),
  handleReportMultipart,
  async (req: RequestWithId, res: Response, next: NextFunction) => {
    try {
      if (!req.file || !req.file.buffer) {
        return sendError(
          res,
          'FILE_REQUIRED',
          'Please attach a genuine PDF, JPG, PNG, or WebP diagnostic report file (max 15 MB).',
          400
        );
      }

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

      if (diagReq.status === DiagnosticStatus.CANCELLED) {
        return sendError(res, 'INVALID_DIAGNOSTIC_STATE', 'Cannot upload a report for a cancelled diagnostic request.', 400);
      }

      const existingReport = await prisma.medicalReport.findUnique({
        where: { diagnosticRequestId: diagReq.id },
        select: { id: true },
      });
      if (existingReport) {
        return sendError(
          res,
          'REPORT_ALREADY_EXISTS',
          'A diagnostic report has already been uploaded for this test order.',
          409
        );
      }

      let storedPayload;
      try {
        storedPayload = await storeDiagnosticReportBinary({
          buffer: req.file.buffer,
          originalFileName: validated.fileName?.trim() || req.file.originalname || 'Medical_Report',
          clinicId: diagReq.clinicId,
          reportUuid: uuidv4(),
        });
      } catch (storageErr: any) {
        return sendError(
          res,
          'INVALID_FILE_FORMAT',
          storageErr?.message || 'Uploaded file failed diagnostic security validation.',
          400
        );
      }

      const reportDate = validated.reportDate || getClinicTodayDateString();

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
            originalFileName: storedPayload.normalizedFileName,
            storageKey: storedPayload.storageKey,
            storageProvider: storedPayload.storageProvider,
            cloudinaryPublicId: storedPayload.cloudinaryPublicId,
            cloudinaryResourceType: storedPayload.cloudinaryResourceType,
            fileMimeType: storedPayload.fileMimeType,
            fileSizeBytes: storedPayload.fileSizeBytes,
            fileChecksumSha256: storedPayload.fileChecksumSha256,
            fileData: storedPayload.fileData,
            technicianNotes: validated.technicianNotes || null,
            uploadedByUserId: userId,
            reportDate,
          },
          select: SAFE_MEDICAL_REPORT_SELECT,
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
            status: { notIn: [DiagnosticStatus.COMPLETED, DiagnosticStatus.CANCELLED] },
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
            description: `Uploaded ${storedPayload.storageProvider} report ${validated.testName} (${storedPayload.fileMimeType}, ${storedPayload.fileSizeBytes} bytes) for patient ${diagReq.patient.fullName}`,
          },
        });

        return report;
      });

      const io = req.app.get('io');
      if (io) {
        const payload = { diagnosticRequestId: diagReq.id, appointmentId: diagReq.appointmentId, reportId: result.id };
        io.to(`clinic_${diagReq.clinicId}`).emit('queue:updated', payload);
        io.to(`doctor_${diagReq.doctorId}`).emit('queue:updated', payload);
        io.to(`patient_${diagReq.patientId}`).emit('queue:updated', payload);
      }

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
        select: {
          ...SAFE_MEDICAL_REPORT_SELECT,
          fileData: true,
        },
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

      const hasCloudinaryAsset = Boolean(report.storageProvider === 'cloudinary' && report.cloudinaryPublicId);
      const hasPostgresBinary = Boolean(report.fileData && report.fileData.length > 0);
      if (!hasCloudinaryAsset && !hasPostgresBinary) {
        return sendError(
          res,
          'REPORT_FILE_UNAVAILABLE',
          'No binary report file is stored for this legacy record. Please re-upload the PDF or image at the clinic diagnostics desk.',
          404
        );
      }

      const host = req.get('host');
      const requestOrigin = host ? `${req.protocol}://${host}` : '';
      const { url: signedUrl, expiresInSeconds } = generateSignedReportDownloadUrl({
        reportId: report.id,
        storageKey: report.storageKey,
        storageProvider: report.storageProvider,
        cloudinaryPublicId: report.cloudinaryPublicId,
        cloudinaryResourceType: report.cloudinaryResourceType,
        fileMimeType: report.fileMimeType,
        requestOrigin,
        expiresInSeconds: 900,
      });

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
          description: `Generated 15-min signed download URL (${report.storageProvider}) for report ${report.testName}`,
        },
      });

      return sendSuccess(res, {
        signedDownloadUrl: signedUrl,
        expiresInSeconds,
        fileName: report.originalFileName,
        testName: report.testName,
        mimeType: report.fileMimeType,
        storageProvider: report.storageProvider,
        fileSizeBytes: report.fileSizeBytes,
      });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/v1/diagnostics/reports/:reportId/file (HMAC-signed streaming endpoint for stored report files)
diagnosticRoutes.get(
  '/reports/:reportId/file',
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { reportId } = req.params;
      const expiresAtSec = Number(req.query.expires || 0);
      const sig = String(req.query.sig || '');

      const report = await prisma.medicalReport.findUnique({
        where: { id: reportId },
        select: {
          id: true,
          storageKey: true,
          originalFileName: true,
          fileMimeType: true,
          fileData: true,
        },
      });

      if (!report || !report.fileData) {
        return sendError(res, 'NOT_FOUND', 'Report file not found.', 404);
      }

      const valid = verifySignedReportToken({
        reportId: report.id,
        storageKey: report.storageKey,
        expiresAtSec,
        signature: sig,
      });

      if (!valid) {
        return sendError(res, 'SIGNED_URL_EXPIRED', 'Download link is invalid or expired.', 403);
      }

      const safeDownloadName = report.originalFileName.replace(/[^a-zA-Z0-9._-]/g, '_');
      const fileBuffer = Buffer.from(report.fileData);

      res.setHeader('Content-Type', report.fileMimeType);
      res.setHeader('Content-Length', String(fileBuffer.length));
      res.setHeader('Content-Disposition', `inline; filename="${safeDownloadName}"`);
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');

      return res.status(200).send(fileBuffer);
    } catch (error) {
      next(error);
    }
  }
);
