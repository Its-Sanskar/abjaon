import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './context/AuthContext';
import { DashboardLayout } from './components/layout/DashboardLayout';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { RegisterClinicPage } from './pages/auth/RegisterClinicPage';
import { ApplicationStatusPage } from './pages/auth/ApplicationStatusPage';
import { PatientDashboard } from './pages/patient/PatientDashboard';
import { ClinicDiscoveryPage } from './pages/patient/ClinicDiscoveryPage';
import { ClinicDetailPage } from './pages/patient/ClinicDetailPage';
import { BookAppointmentPage } from './pages/patient/BookAppointmentPage';
import { PatientAppointmentsPage } from './pages/patient/PatientAppointmentsPage';
import { MedicalRecordsPage } from './pages/patient/MedicalRecordsPage';
import { PatientProfilePage } from './pages/patient/PatientProfilePage';
import { ClinicDashboard } from './pages/clinic/ClinicDashboard';
import { DoctorDashboard } from './pages/doctor/DoctorDashboard';
import { DoctorWaitingQueuePage } from './pages/doctor/DoctorWaitingQueuePage';
import { DoctorCompletedConsultationsPage } from './pages/doctor/DoctorCompletedConsultationsPage';
import { AdminDashboard } from './pages/admin/AdminDashboard';
import { DevProgressPage } from './pages/shared/DevProgressPage';
import { UserRole } from '../shared/enums';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

// Protected Route Guard
const ProtectedRoute: React.FC<{ children: React.ReactNode; allowedRoles?: UserRole[] }> = ({
  children,
  allowedRoles,
}) => {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-sm font-semibold text-teal-700 animate-pulse">Loading Health Platform...</div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
};

// Root Router Redirector
const RootRedirect: React.FC = () => {
  const { user, isLoading } = useAuth();
  if (isLoading) return null;
  if (!user) return <Navigate to="/login" replace />;

  switch (user.role) {
    case UserRole.DOCTOR:
      return <Navigate to="/doctor/dashboard" replace />;
    case UserRole.CLINIC_STAFF:
    case UserRole.CLINIC_ADMIN:
      return <Navigate to="/clinic/dashboard" replace />;
    case UserRole.MASTER_ADMIN:
      return <Navigate to="/admin/dashboard" replace />;
    default:
      return <Navigate to="/patient/dashboard" replace />;
  }
};

export const App: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Public Auth Routes */}
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/register-clinic" element={<RegisterClinicPage />} />
            <Route path="/application-status" element={<ApplicationStatusPage />} />
            <Route path="/dev/progress" element={<DevProgressPage />} />

            {/* Authenticated Dashboard Routes */}
            <Route
              element={
                <ProtectedRoute>
                  <DashboardLayout />
                </ProtectedRoute>
              }
            >
              <Route path="/" element={<RootRedirect />} />

              {/* Patient Routes */}
              <Route
                path="/patient/dashboard"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.PATIENT, UserRole.MASTER_ADMIN]}>
                    <PatientDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/patient/clinics"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.PATIENT, UserRole.MASTER_ADMIN]}>
                    <ClinicDiscoveryPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/patient/clinics/:clinicId"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.PATIENT, UserRole.MASTER_ADMIN]}>
                    <ClinicDetailPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/patient/book"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.PATIENT, UserRole.CLINIC_STAFF, UserRole.CLINIC_ADMIN, UserRole.MASTER_ADMIN]}>
                    <BookAppointmentPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/patient/appointments"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.PATIENT, UserRole.MASTER_ADMIN]}>
                    <PatientAppointmentsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/patient/medical-records"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.PATIENT, UserRole.MASTER_ADMIN]}>
                    <MedicalRecordsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/patient/profile"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.PATIENT, UserRole.MASTER_ADMIN]}>
                    <PatientProfilePage />
                  </ProtectedRoute>
                }
              />

              {/* Clinic Routes */}
              <Route
                path="/clinic/dashboard"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.CLINIC_STAFF, UserRole.CLINIC_ADMIN, UserRole.MASTER_ADMIN]}>
                    <ClinicDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/clinic/queue"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.CLINIC_STAFF, UserRole.CLINIC_ADMIN, UserRole.MASTER_ADMIN]}>
                    <ClinicDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/clinic/diagnostics"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.CLINIC_STAFF, UserRole.CLINIC_ADMIN, UserRole.MASTER_ADMIN]}>
                    <ClinicDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/clinic/doctors"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.CLINIC_STAFF, UserRole.CLINIC_ADMIN, UserRole.MASTER_ADMIN]}>
                    <ClinicDashboard />
                  </ProtectedRoute>
                }
              />

              {/* Doctor Routes */}
              <Route
                path="/doctor/dashboard"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.DOCTOR, UserRole.MASTER_ADMIN]}>
                    <DoctorDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/doctor/queue"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.DOCTOR, UserRole.MASTER_ADMIN]}>
                    <DoctorWaitingQueuePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/doctor/completed"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.DOCTOR, UserRole.MASTER_ADMIN]}>
                    <DoctorCompletedConsultationsPage />
                  </ProtectedRoute>
                }
              />

              {/* Master Admin Routes */}
              <Route
                path="/admin/dashboard"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.MASTER_ADMIN]}>
                    <AdminDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/clinic-activity"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.MASTER_ADMIN]}>
                    <AdminDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/pending-approvals"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.MASTER_ADMIN]}>
                    <AdminDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/audit-logs"
                element={
                  <ProtectedRoute allowedRoles={[UserRole.MASTER_ADMIN]}>
                    <AdminDashboard />
                  </ProtectedRoute>
                }
              />
            </Route>

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
};

export default App;
