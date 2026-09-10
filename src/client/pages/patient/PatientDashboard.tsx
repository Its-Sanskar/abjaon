import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import api from '../../services/api';
import { Calendar, Search, FileText, ArrowRight, Clock, MapPin, Stethoscope, AlertCircle } from 'lucide-react';
import { AppointmentStatus } from '../../../shared/enums';

export const PatientDashboard: React.FC = () => {
  const { user } = useAuth();

  const { data: appointmentsData, isLoading } = useQuery({
    queryKey: ['my-appointments'],
    queryFn: async () => {
      const res: any = await api.get('/appointments/my');
      return res?.data || [];
    },
  });

  const appointments: any[] = appointmentsData || [];
  const upcomingAppointments = appointments.filter(
    (a) => a.status !== AppointmentStatus.COMPLETED && a.status !== AppointmentStatus.CANCELLED
  );
  const nextAppointment = upcomingAppointments[0];

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'BOOKED':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'CHECKED_IN':
      case 'WAITING':
        return 'bg-amber-50 text-amber-700 border-amber-200 animate-pulse';
      case 'CONSULTATION_STARTED':
        return 'bg-purple-50 text-purple-700 border-purple-200';
      case 'DIAGNOSTICS_PENDING':
        return 'bg-indigo-50 text-indigo-700 border-indigo-200';
      case 'COMPLETED':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      default:
        return 'bg-slate-50 text-slate-700 border-slate-200';
    }
  };

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="rounded-2xl p-6 sm:p-8 bg-gradient-to-r from-teal-700 via-teal-800 to-slate-900 text-white shadow-xl relative overflow-hidden">
        <div className="relative z-10 max-w-2xl">
          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-teal-500/30 text-teal-100 mb-3 border border-teal-400/30">
            🏥 Connected Healthcare Network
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
              <span>Find Clinics & Book Slot</span>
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
      </div>

      {/* Next Upcoming Appointment Highlight */}
      {nextAppointment && (
        <div className="bg-white rounded-2xl p-5 border border-teal-200/80 shadow-card">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
            <div className="flex items-center space-x-2">
              <span className="w-2.5 h-2.5 rounded-full bg-teal-500 animate-ping" />
              <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">Next Upcoming Appointment</h2>
            </div>
            <span className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${getStatusBadge(nextAppointment.status)}`}>
              {nextAppointment.status.replace('_', ' ')}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="flex items-start space-x-3">
              <div className="p-2.5 rounded-xl bg-teal-50 text-teal-700">
                <MapPin className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs text-slate-500">Partner Clinic</div>
                <div className="font-bold text-slate-900 text-sm">{nextAppointment.clinic?.name}</div>
                <div className="text-xs text-slate-600 mt-0.5">{nextAppointment.clinic?.addressLine}</div>
              </div>
            </div>

            <div className="flex items-start space-x-3">
              <div className="p-2.5 rounded-xl bg-blue-50 text-blue-700">
                <Stethoscope className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs text-slate-500">Doctor / Specialist</div>
                <div className="font-bold text-slate-900 text-sm">{nextAppointment.doctor?.fullName}</div>
                <div className="text-xs text-slate-600 mt-0.5">{nextAppointment.doctor?.specialization}</div>
              </div>
            </div>

            <div className="flex items-start space-x-3">
              <div className="p-2.5 rounded-xl bg-purple-50 text-purple-700">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs text-slate-500">Date & Slot</div>
                <div className="font-bold text-slate-900 text-sm">{nextAppointment.slot?.slotDate}</div>
                <div className="text-xs text-slate-600 mt-0.5">{nextAppointment.slot?.startTime} - {nextAppointment.slot?.endTime}</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Quick Action Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <Link
          to="/patient/clinics"
          className="bg-white p-5 rounded-2xl border border-slate-200/80 hover:border-teal-400 shadow-card hover:shadow-lg transition-all group"
        >
          <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center mb-3 group-hover:bg-teal-600 group-hover:text-white transition-colors">
            <Search className="w-5 h-5" />
          </div>
          <h3 className="font-bold text-slate-900 text-base">Explore Partner Clinics</h3>
          <p className="text-xs text-slate-500 mt-1">Search clinics in Chhindwara, Jabalpur, Bhopal with available X-Ray, Blood Test & ECG facilities.</p>
          <div className="mt-4 flex items-center text-xs font-semibold text-teal-600">
            <span>Find Clinics</span>
            <ArrowRight className="w-3.5 h-3.5 ml-1 group-hover:translate-x-1 transition-transform" />
          </div>
        </Link>

        <Link
          to="/patient/appointments"
          className="bg-white p-5 rounded-2xl border border-slate-200/80 hover:border-teal-400 shadow-card hover:shadow-lg transition-all group"
        >
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mb-3 group-hover:bg-blue-600 group-hover:text-white transition-colors">
            <Calendar className="w-5 h-5" />
          </div>
          <h3 className="font-bold text-slate-900 text-base">My Appointments</h3>
          <p className="text-xs text-slate-500 mt-1">Track 11-step progress, queue token numbers, and live consultation statuses.</p>
          <div className="mt-4 flex items-center text-xs font-semibold text-blue-600">
            <span>View Bookings</span>
            <ArrowRight className="w-3.5 h-3.5 ml-1 group-hover:translate-x-1 transition-transform" />
          </div>
        </Link>

        <Link
          to="/patient/medical-records"
          className="bg-white p-5 rounded-2xl border border-slate-200/80 hover:border-teal-400 shadow-card hover:shadow-lg transition-all group"
        >
          <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center mb-3 group-hover:bg-purple-600 group-hover:text-white transition-colors">
            <FileText className="w-5 h-5" />
          </div>
          <h3 className="font-bold text-slate-900 text-base">Health Record Timeline</h3>
          <p className="text-xs text-slate-500 mt-1">View past doctor diagnoses, download digital prescriptions, and access verified test reports.</p>
          <div className="mt-4 flex items-center text-xs font-semibold text-purple-600">
            <span>View Records</span>
            <ArrowRight className="w-3.5 h-3.5 ml-1 group-hover:translate-x-1 transition-transform" />
          </div>
        </Link>
      </div>
    </div>
  );
};
