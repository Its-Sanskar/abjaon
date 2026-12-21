import { Router, Response, NextFunction } from 'express';
import prisma from '../../config/prisma.js';
import { sendSuccess, sendError } from '../../utils/response.util.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { requireDoctorPatientRelationship } from '../../middlewares/authz.middleware.js';
import { RequestWithId } from '../../middlewares/request-logger.js';
import { AppointmentStatus, UserRole } from '../../../shared/enums.js';
import { SAFE_MEDICAL_REPORT_SELECT } from '../../services/report-storage.service.js';

export const medicalRecordRoutes = Router();

// GET /api/v1/medical-records/:patientId/timeline (Longitudinal chronological health timeline)
medicalRecordRoutes.get(
  '/:patientId/timeline',
  authenticate,
  requireDoctorPatientRelationship,
  async (req: RequestWithId, res: Response, next: NextFunction) => {
    try {
      const { patientId } = req.params;

      const consultations = await prisma.consultation.findMany({
        where: {
          patientId,
          completedAt: { not: null },
          appointment: {
            status: {
              in: [
                AppointmentStatus.CONSULTATION_COMPLETED,
                AppointmentStatus.DIAGNOSTICS_PENDING,
                AppointmentStatus.REPORT_UPLOADED,
                AppointmentStatus.COMPLETED,
              ],
            },
          },
        },
        include: {
          appointment: {
            include: { clinic: true, slot: true },
          },
          doctor: true,
          diagnoses: true,
          prescription: {
            include: { items: true },
          },
          diagnosticRequests: {
            include: { report: { select: SAFE_MEDICAL_REPORT_SELECT } },
          },
        },
        orderBy: { startedAt: 'desc' },
      });

      const timeline = consultations.map((c) => {
        let vitals = {};
        if (c.vitalsJson && typeof c.vitalsJson === 'object') {
          vitals = c.vitalsJson;
        } else if (typeof c.vitalsJson === 'string') {
          try { vitals = JSON.parse(c.vitalsJson); } catch (e) {}
        }

        let symptoms: string[] = [];
        if (Array.isArray(c.symptomsJson)) {
          symptoms = c.symptomsJson as string[];
        } else if (typeof c.symptomsJson === 'string') {
          try { symptoms = JSON.parse(c.symptomsJson); } catch (e) {}
        }

        return {
          id: c.id,
          date: c.appointment.slot.slotDate,
          appointmentId: c.appointmentId,
          appointmentNumber: c.appointment.appointmentNumber,
          clinicName: c.appointment.clinic.name,
          doctorName: c.doctor.fullName,
          doctorSpecialization: c.doctor.specialization,
          chiefComplaint: c.chiefComplaint,
          symptoms,
          clinicalObservations: c.clinicalObservations,
          doctorNotes: c.doctorNotes,
          followUpInstructions: c.followUpInstructions,
          followUpDate: c.followUpDate,
          vitals,
          diagnoses: c.diagnoses.map((d) => ({
            id: d.id,
            title: d.diagnosisTitle,
            code: d.icd10Code,
            severity: d.severity,
          })),
          prescription: c.prescription
            ? {
                code: c.prescription.prescriptionCode,
                items: c.prescription.items.map((i) => ({
                  medicineName: i.medicineName,
                  genericName: i.genericName,
                  dosage: i.dosage,
                  frequency: i.frequency,
                  duration: i.duration,
                  timingRelation: i.timingRelation,
                  specialInstructions: i.specialInstructions,
                })),
              }
            : null,
          reports: c.diagnosticRequests
            .filter((dr) => dr.report !== null)
            .map((dr) => ({
              id: dr.report!.id,
              testName: dr.report!.testName,
              testType: dr.report!.testType,
              fileName: dr.report!.originalFileName,
              reportDate: dr.report!.reportDate,
              technicianNotes: dr.report!.technicianNotes,
            })),
        };
      });

      return sendSuccess(res, timeline);
    } catch (error) {
      next(error);
    }
  }
);
