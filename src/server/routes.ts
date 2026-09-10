import { Router } from 'express';
import { authRoutes } from './modules/auth/auth.routes.js';
import { clinicRoutes } from './modules/clinics/clinic.routes.js';
import { doctorRoutes } from './modules/doctors/doctor.routes.js';
import { patientRoutes } from './modules/patients/patient.routes.js';
import { appointmentRoutes } from './modules/appointments/appointment.routes.js';
import { clinicOpsRoutes } from './modules/clinic-ops/clinic-ops.routes.js';
import { consultationRoutes } from './modules/consultations/consultation.routes.js';
import { diagnosticRoutes } from './modules/diagnostics/diagnostic.routes.js';
import { medicalRecordRoutes } from './modules/medical-records/medical-record.routes.js';
import { adminRoutes } from './modules/admin/admin.routes.js';
import { notificationRoutes } from './modules/notifications/notification.routes.js';

export const apiRouter = Router();

apiRouter.use('/auth', authRoutes);
apiRouter.use('/clinics', clinicRoutes);
apiRouter.use('/doctors', doctorRoutes);
apiRouter.use('/patients', patientRoutes);
apiRouter.use('/appointments', appointmentRoutes);
apiRouter.use('/clinic-operations', clinicOpsRoutes);
apiRouter.use('/consultations', consultationRoutes);
apiRouter.use('/diagnostics', diagnosticRoutes);
apiRouter.use('/medical-records', medicalRecordRoutes);
apiRouter.use('/admin', adminRoutes);
apiRouter.use('/notifications', notificationRoutes);
