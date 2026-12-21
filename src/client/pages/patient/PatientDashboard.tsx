import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import api from '../../services/api';
import { Calendar, Search, FileText, ArrowRight, Clock, MapPin, Stethoscope, CheckCircle2, ClipboardList, Pill, Video } from 'lucide-react';
import { AppointmentStatus } from '../../../shared/enums';
import { QueryErrorBanner } from '../../components/ui/QueryErrorBanner';
import { formatAppointmentDateLabel, getClinicTodayDate } from '../../utils/date';

export const PatientDashboard: React.FC = () => {
  const { user } = useAuth();

  const { data: appointmentsData, isLoading: loadingAppointments, isError: appointmentsError, refetch: refetchAppointments } = useQuery({
    queryKey: ['my-appointments'],
    queryFn: async () => {
      const res: any = await api.get('/appointments/my');
      return res?.data || [];
    },
  });

  const appointments: any[] = appointmentsData || [];
  const todayStr = getClinicTodayDate();
  const upcomingStatuses = new Set<string>([
    AppointmentStatus.BOOKED,
    AppointmentStatus.CONFIRMED,
    AppointmentStatus.PATIENT_ARRIVED,
    AppointmentStatus.CHECKED_IN,
    AppointmentStatus.WAITING,
    AppointmentStatus.DOCTOR_CONNECTED,
    AppointmentStatus.CONSULTATION_STARTED,
  ]);
  const postConsultPendingStatuses = new Set<string>([
    AppointmentStatus.CONSULTATION_COMPLETED,
    AppointmentStatus.DIAGNOSTICS_PENDING,
    AppointmentStatus.REPORT_UPLOADED,
  ]);

  const upcomingAppointments = appointments
    .filter((a) => upcomingStatuses.has(a.status))
    .sort((a, b) => {
      const dateCmp = String(a.slot?.slotDate || '').localeCompare(String(b.slot?.slotDate || ''));
      if (dateCmp !== 0) return dateCmp;
      return String(a.slot?.startTime || '').localeCompare(String(b.slot?.startTime || ''));
    });
  const nextAppointment = upcomingAppointments[0];
  const latestDiagnosticsFollowUp = appointments.find((a) =>
    postConsultPendingStatuses.has(a.status)
  );

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'BOOKED':
      case 'CONFIRMED':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'PATIENT_ARRIVED':
      case 'CHECKED_IN':
      case 'WAITING':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'DOCTOR_CONNECTED':
      case 'CONSULTATION_STARTED':
        return 'bg-purple-50 text-purple-700 border-purple-200';
      case 'DIAGNOSTICS_PENDING':
        return 'bg-indigo-50 text-indigo-700 border-indigo-200';
      case 'REPORT_UPLOADED':
      case 'CONSULTATION_COMPLETED':
      case 'COMPLETED':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'CANCELLED':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      default:
        return 'bg-slate-50 text-slate-700 border-slate-200';
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Welcome Banner */}
      <div className="rounded-2xl p-6 sm:p-8 bg-gradient-to-r from-teal-700 via-teal-800 to-slate-900 text-white shadow-lg relative overflow-hidden">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="max-w-2xl">
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-teal-500/30 text-teal-100 mb-3 border border-teal-400/30">
              AbjaOn • Doctor On Call Network
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
              Welcome back, {user?.fullName || 'Patient'}
            </h1>
            <p className="mt-2 text-sm text-teal-100/90 leading-relaxed">
              Find nearby partnered clinics, book remote specialist consultations, and view your diagnostic reports in one unified digital health timeline.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                to="/patient/clinics"
                className="inline-flex items-center space-x-2 px-4 py-2.5 bg-white text-teal-900 rounded-xl font-semibold text-sm hover:bg-teal-50 shadow-md transition-all"
              >
                <Search className="w-4 h-4 text-teal-600" />
                <span>Find Clinics &amp; Book Slot</span>
              </Link>
              <Link
                to="/patient/medical-records"
                className="inline-flex items-center space-x-2 px-4 py-2.5 bg-teal-600/40 hover:bg-teal-600/60 text-white rounded-xl font-semibold text-sm border border-teal-400/30 transition-all"
              >
                <FileText className="w-4 h-4" />
                <span>Medical History Timeline</span>
              </Link>
            </div>
          </div>

          {/* Right Quick Summary Strip */}
          <div className="grid grid-cols-2 gap-3 lg:w-72 flex-shrink-0">
            <div className="rounded-xl bg-white/10 backdrop-blur-sm border border-white/15 p-3.5">
              <div className="text-[11px] font-semibold text-teal-100 uppercase tracking-wider">Upcoming</div>
              <div className="text-2xl font-extrabold text-white mt-1 tabular-nums">
                {loadingAppointments ? '—' : upcomingAppointments.length}
              </div>
              <div className="text-[11px] text-teal-100/80 mt-0.5">Active visit(s)</div>
            </div>
            <div className="rounded-xl bg-white/10 backdrop-blur-sm border border-white/15 p-3.5">
              <div className="text-[11px] font-semibold text-teal-100 uppercase tracking-wider">Total Visits</div>
              <div className="text-2xl font-extrabold text-white mt-1 tabular-nums">
                {loadingAppointments ? '—' : appointments.length}
              </div>
              <div className="text-[11px] text-teal-100/80 mt-0.5">In health record</div>
            </div>
          </div>
        </div>
      </div>

      {/* Loading Skeleton */}
      {loadingAppointments && (
        <div className="bg-white rounded-2xl p-6 border border-slate-200 animate-pulse space-y-4">
          <div className="h-4 w-48 bg-slate-200 rounded" />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="h-14 bg-slate-100 rounded-xl" />
            <div className="h-14 bg-slate-100 rounded-xl" />
            <div className="h-14 bg-slate-100 rounded-xl" />
          </div>
        </div>
      )}

      {/* Error Banner */}
      {appointmentsError && (
        <QueryErrorBanner
          message="Could not load your appointments right now."
          onRetry={() => refetchAppointments()}
        />
      )}

      {/* Next Upcoming Appointment Highlight */}
      {!loadingAppointments && !appointmentsError && nextAppointment && (
        <div className="bg-white rounded-2xl p-5 border border-teal-200/80 shadow-card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center space-x-2">
              <span className="w-2.5 h-2.5 rounded-full bg-teal-500 animate-ping flex-shrink-0" />
              <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">Next Upcoming Appointment</h2>
            </div>
            <span className={`px-2.5 py-1 rounded-full text-xs font-semibold border whitespace-nowrap ${getStatusBadge(nextAppointment.status)}`}>
              {nextAppointment.status.replace(/_/g, ' ')}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="flex items-start space-x-3 min-w-0">
              <div className="p-2.5 rounded-xl bg-teal-50 text-teal-700 flex-shrink-0">
                <MapPin className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs text-slate-500">Partner Clinic</div>
                <div className="font-bold text-slate-900 text-sm break-words">{nextAppointment.clinic?.name}</div>
                <div className="text-xs text-slate-600 mt-0.5 break-words">{nextAppointment.clinic?.addressLine}</div>
              </div>
            </div>

            <div className="flex items-start space-x-3 min-w-0">
              <div className="p-2.5 rounded-xl bg-blue-50 text-blue-700 flex-shrink-0">
                <Stethoscope className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs text-slate-500">Doctor / Specialist</div>
                <div className="font-bold text-slate-900 text-sm break-words">
                  {/^dr\.?\s/i.test(nextAppointment.doctor?.fullName || '')
                    ? nextAppointment.doctor?.fullName
                    : `Dr. ${nextAppointment.doctor?.fullName || 'Specialist'}`}
                </div>
                <div className="text-xs text-slate-600 mt-0.5 break-words">{nextAppointment.doctor?.specialization}</div>
              </div>
            </div>

            <div className="flex items-start space-x-3 min-w-0">
              <div className="p-2.5 rounded-xl bg-purple-50 text-purple-700 flex-shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs text-slate-500">Date &amp; Slot</div>
                <div className="font-bold text-slate-900 text-sm tabular-nums flex items-center gap-1.5">
                  <span>{formatAppointmentDateLabel(nextAppointment.slot?.slotDate, todayStr)}</span>
                  <span className="text-xs font-normal text-slate-400">({nextAppointment.slot?.slotDate})</span>
                </div>
                <div className="text-xs text-slate-600 mt-0.5 tabular-nums">{nextAppointment.slot?.startTime} - {nextAppointment.slot?.endTime}</div>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-slate-500">
              Appointment Ref: <span className="font-mono font-bold text-slate-700">{nextAppointment.appointmentNumber}</span>
            </span>
            <Link
              to="/patient/appointments"
              className={`inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl text-xs font-semibold shadow-sm transition-colors ${
                nextAppointment.status === AppointmentStatus.DOCTOR_CONNECTED ||
                nextAppointment.status === AppointmentStatus.CONSULTATION_STARTED
                  ? 'bg-purple-600 hover:bg-purple-700 text-white'
                  : 'bg-teal-600 hover:bg-teal-700 text-white'
              }`}
            >
              <Video className="w-3.5 h-3.5" />
              <span>
                {nextAppointment.status === AppointmentStatus.DOCTOR_CONNECTED ||
                nextAppointment.status === AppointmentStatus.CONSULTATION_STARTED
                  ? 'Join Live Video Call'
                  : 'Manage Visit & Video Room'}
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      )}

      {/* Consultation Completed · Diagnostics / Prescription Follow-up Highlight */}
      {!loadingAppointments && latestDiagnosticsFollowUp && (
        <div className="bg-white rounded-2xl p-5 border border-indigo-200/90 shadow-card space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center space-x-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                Consultation Completed • Diagnostics &amp; Rx Ready
              </h2>
            </div>
            <span className={`px-2.5 py-1 rounded-full text-xs font-semibold border self-start sm:self-auto whitespace-nowrap ${getStatusBadge(latestDiagnosticsFollowUp.status)}`}>
              {latestDiagnosticsFollowUp.status === AppointmentStatus.DIAGNOSTICS_PENDING
                ? 'Diagnostics Pending at Clinic'
                : latestDiagnosticsFollowUp.status.replace(/_/g, ' ')}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="flex items-start space-x-3 min-w-0">
              <div className="p-2.5 rounded-xl bg-teal-50 text-teal-700 flex-shrink-0">
                <Stethoscope className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-slate-500">Consulted Specialist</div>
                <div className="font-bold text-slate-900 text-sm break-words">
                  {latestDiagnosticsFollowUp.doctor?.fullName}
                </div>
                <div className="text-slate-600 mt-0.5 break-words">
                  {latestDiagnosticsFollowUp.clinic?.name}
                </div>
              </div>
            </div>

            <div className="flex items-start space-x-3 min-w-0">
              <div className="p-2.5 rounded-xl bg-purple-50 text-purple-700 flex-shrink-0">
                <Pill className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-slate-500">Electronic Prescription</div>
                <div className="font-bold text-slate-900 text-sm font-mono break-all">
                  {latestDiagnosticsFollowUp.prescription?.prescriptionCode || 'Issued'}
                </div>
                <div className="text-slate-600 mt-0.5">
                  {latestDiagnosticsFollowUp.prescription?.items?.length || 0} prescribed medicine(s)
                </div>
              </div>
            </div>

            <div className="flex items-start space-x-3 min-w-0">
              <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-700 flex-shrink-0">
                <ClipboardList className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-slate-500">Ordered Tests</div>
                <div className="font-bold text-slate-900 text-sm">
                  {latestDiagnosticsFollowUp.diagnosticRequests?.length || 0} Diagnostic Order(s)
                </div>
                <div className="text-slate-600 mt-0.5 break-words">
                  {(latestDiagnosticsFollowUp.diagnosticRequests || [])
                    .map((d: any) => d.testName)
                    .join(', ') || 'Pending lab upload'}
                </div>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 flex justify-end">
            <Link
              to="/patient/medical-records"
              className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold shadow-sm"
            >
              <span>View Prescription &amp; Medical Timeline</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      )}

      {/* Helpful Empty State when no active appointments or pending follow-ups */}
      {!loadingAppointments && !appointmentsError && !nextAppointment && !latestDiagnosticsFollowUp && (
        <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start space-x-3.5">
            <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center flex-shrink-0">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">No upcoming clinic visits scheduled</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Browse verified partner clinics in your city, compare specialists, and reserve a consultation slot in seconds.
              </p>
            </div>
          </div>
          <Link
            to="/patient/clinics"
            className="inline-flex items-center justify-center space-x-1.5 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold shadow-sm flex-shrink-0"
          >
            <span>Book a Consultation</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}

      {/* Quick Action Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <Link
          to="/patient/clinics"
          className="bg-white p-5 rounded-2xl border border-slate-200/80 hover:border-teal-400 shadow-card hover:shadow-lg transition-all group flex flex-col"
        >
          <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center mb-3 group-hover:bg-teal-600 group-hover:text-white transition-colors">
            <Search className="w-5 h-5" />
          </div>
          <h3 className="font-bold text-slate-900 text-base">Explore Partner Clinics</h3>
          <p className="text-xs text-slate-500 mt-1">Search clinics with available X-Ray, Blood Test, ECG, and tele-consultation facilities.</p>
          <div className="mt-auto pt-4 flex items-center text-xs font-semibold text-teal-600">
            <span>Find Clinics</span>
            <ArrowRight className="w-3.5 h-3.5 ml-1 group-hover:translate-x-1 transition-transform" />
          </div>
        </Link>

        <Link
          to="/patient/appointments"
          className="bg-white p-5 rounded-2xl border border-slate-200/80 hover:border-teal-400 shadow-card hover:shadow-lg transition-all group flex flex-col"
        >
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mb-3 group-hover:bg-blue-600 group-hover:text-white transition-colors">
            <Calendar className="w-5 h-5" />
          </div>
          <h3 className="font-bold text-slate-900 text-base">My Appointments</h3>
          <p className="text-xs text-slate-500 mt-1">Track live queue token numbers, visit status, and billing invoices.</p>
          <div className="mt-auto pt-4 flex items-center text-xs font-semibold text-blue-600">
            <span>View Bookings</span>
            <ArrowRight className="w-3.5 h-3.5 ml-1 group-hover:translate-x-1 transition-transform" />
          </div>
        </Link>

        <Link
          to="/patient/medical-records"
          className="bg-white p-5 rounded-2xl border border-slate-200/80 hover:border-teal-400 shadow-card hover:shadow-lg transition-all group flex flex-col"
        >
          <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center mb-3 group-hover:bg-purple-600 group-hover:text-white transition-colors">
            <FileText className="w-5 h-5" />
          </div>
          <h3 className="font-bold text-slate-900 text-base">Health Record Timeline</h3>
          <p className="text-xs text-slate-500 mt-1">View past doctor diagnoses, download digital prescriptions, and access verified test reports.</p>
          <div className="mt-auto pt-4 flex items-center text-xs font-semibold text-purple-600">
            <span>View Records</span>
            <ArrowRight className="w-3.5 h-3.5 ml-1 group-hover:translate-x-1 transition-transform" />
          </div>
        </Link>
      </div>
    </div>
  );
};
