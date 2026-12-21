import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { getSocket } from '../../services/socket';
import { TeleConsultVideoRoom } from '../../components/consultation/TeleConsultVideoRoom';
import { QueryErrorBanner } from '../../components/ui/QueryErrorBanner';
import { formatAppointmentDateLabel, getClinicTodayDate } from '../../utils/date';
import { AppointmentStatus } from '../../../shared/enums';
import {
  Calendar,
  Clock,
  MapPin,
  Stethoscope,
  Plus,
  XCircle,
  AlertCircle,
  CheckCircle2,
  Receipt,
  Pill,
  FileText,
  X,
  Video,
} from 'lucide-react';

function formatDoctorTitle(name?: string): string {
  if (!name) return 'Doctor';
  return name.startsWith('Dr.') ? name : `Dr. ${name}`;
}

export const PatientAppointmentsPage: React.FC = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'ALL' | 'UPCOMING' | 'HISTORY'>('ALL');
  const [cancelTarget, setCancelTarget] = useState<any>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [activeVideoApt, setActiveVideoApt] = useState<any>(null);
  const [incomingCallAlert, setIncomingCallAlert] = useState<any>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const todayStr = getClinicTodayDate();

  useEffect(() => {
    if (!user?.patientId) return;
    const socket = getSocket();
    const joinPatientRoom = () => {
      socket.emit('join_patient_room', user.patientId);
    };
    joinPatientRoom();

    const handleCallStarted = (payload: any) => {
      setIncomingCallAlert(payload);
      queryClient.invalidateQueries({ queryKey: ['my-appointments'] });
    };

    const handleCallEnded = (payload: any) => {
      setIncomingCallAlert((prev: any) =>
        prev?.appointmentId === payload?.appointmentId ? null : prev
      );
      setActiveVideoApt((prev: any) =>
        prev?.id === payload?.appointmentId ? null : prev
      );
      queryClient.invalidateQueries({ queryKey: ['my-appointments'] });
    };

    const handleQueueUpdated = () => {
      queryClient.invalidateQueries({ queryKey: ['my-appointments'] });
    };

    socket.on('connect', joinPatientRoom);
    socket.on('consultation:call_started', handleCallStarted);
    socket.on('consultation:call_ended', handleCallEnded);
    socket.on('queue:updated', handleQueueUpdated);
    return () => {
      socket.off('connect', joinPatientRoom);
      socket.off('consultation:call_started', handleCallStarted);
      socket.off('consultation:call_ended', handleCallEnded);
      socket.off('queue:updated', handleQueueUpdated);
    };
  }, [user?.patientId, queryClient]);

  const { data: appointmentsData, isLoading, isError, refetch } = useQuery({
    queryKey: ['my-appointments'],
    queryFn: async () => {
      const res: any = await api.get('/appointments/my');
      return res?.data || [];
    },
    refetchInterval: 10000,
  });

  const cancelMutation = useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason: string }) => {
      const res: any = await api.post(`/appointments/${id}/cancel`, { reason });
      return res?.data;
    },
    onSuccess: (data) => {
      setFeedback({ type: 'success', message: data?.message || 'Appointment cancelled and slot released.' });
      setCancelTarget(null);
      setCancelReason('');
      setCancelError(null);
      queryClient.invalidateQueries({ queryKey: ['my-appointments'] });
      queryClient.invalidateQueries({ queryKey: ['available-slots'] });
      queryClient.invalidateQueries({ queryKey: ['clinics-booking-all'] });
    },
    onError: (err: any) => {
      setCancelError(err?.message || 'Failed to cancel appointment.');
    },
  });

  useEffect(() => {
    if (!cancelTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !cancelMutation.isPending) {
        setCancelTarget(null);
        setCancelError(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cancelTarget, cancelMutation.isPending]);

  const closeActiveVideoRoom = async () => {
    if (!activeVideoApt) return;
    const targetId = activeVideoApt.id;
    setActiveVideoApt(null);
    try {
      await api.post(`/consultations/${targetId}/end-call`);
    } catch {
      // ignore if call already closed
    }
  };

  const appointments: any[] = appointmentsData || [];
  const upcomingStatuses = new Set<string>([
    AppointmentStatus.BOOKED,
    AppointmentStatus.CONFIRMED,
    AppointmentStatus.PATIENT_ARRIVED,
    AppointmentStatus.CHECKED_IN,
    AppointmentStatus.WAITING,
    AppointmentStatus.DOCTOR_CONNECTED,
    AppointmentStatus.CONSULTATION_STARTED,
  ]);

  const upcoming = appointments.filter((a) => upcomingStatuses.has(a.status));
  const history = appointments.filter((a) => !upcomingStatuses.has(a.status));

  const visibleList =
    activeTab === 'ALL' ? appointments : activeTab === 'UPCOMING' ? upcoming : history;

  const getStatusLabel = (status: string) => {
    if (status === AppointmentStatus.DIAGNOSTICS_PENDING) {
      return 'Consultation Completed • Diagnostics Pending';
    }
    if (status === AppointmentStatus.REPORT_UPLOADED) {
      return 'Consultation Completed • Report Uploaded';
    }
    return status.replace(/_/g, ' ');
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'BOOKED':
      case 'CONFIRMED':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'PATIENT_ARRIVED':
      case 'CHECKED_IN':
      case 'WAITING':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'CONSULTATION_STARTED':
      case 'DOCTOR_CONNECTED':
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
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My Appointments</h1>
          <p className="text-sm text-slate-500 mt-1">
            Track upcoming clinic visits, queue tokens, invoice summaries, and past consultations.
          </p>
        </div>

        <Link
          to="/patient/book"
          className="inline-flex items-center space-x-2 px-4 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-semibold shadow-sm self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Book Clinic Session</span>
        </Link>
      </div>

      {incomingCallAlert && (
        <div className="p-4 rounded-2xl bg-gradient-to-r from-teal-700 to-slate-900 text-white shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center space-x-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center flex-shrink-0">
              <Video className="w-5 h-5 text-emerald-300 animate-pulse" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold uppercase tracking-wider text-teal-300">
                Doctor Ready in Video Consultation Room
              </div>
              <div className="text-sm font-extrabold truncate">
                {formatDoctorTitle(incomingCallAlert.doctorName)} has joined ({incomingCallAlert.appointmentNumber})
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={() => {
                const matched = appointments.find((a) => a.id === incomingCallAlert.appointmentId);
                setActiveVideoApt(
                  matched || {
                    id: incomingCallAlert.appointmentId,
                    appointmentNumber: incomingCallAlert.appointmentNumber,
                    doctor: {
                      fullName: incomingCallAlert.doctorName,
                      specialization: incomingCallAlert.doctorSpecialization,
                    },
                    clinic: { name: incomingCallAlert.clinicName },
                  }
                );
                setIncomingCallAlert(null);
              }}
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs inline-flex items-center space-x-1.5 shadow-md cursor-pointer whitespace-nowrap"
            >
              <Video className="w-3.5 h-3.5" />
              <span>Join Video Call</span>
            </button>
            <button
              type="button"
              onClick={() => setIncomingCallAlert(null)}
              aria-label="Dismiss alert"
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {isError && (
        <QueryErrorBanner
          message="Unable to load your appointments. Please check your connection and try again."
          onRetry={() => refetch()}
        />
      )}

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center space-x-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="underline ml-4 cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="inline-flex max-w-full overflow-x-auto p-1 bg-slate-100 rounded-xl border border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab('ALL')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'ALL'
              ? 'bg-white text-teal-700 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          All ({appointments.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('UPCOMING')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'UPCOMING'
              ? 'bg-white text-teal-700 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Upcoming ({upcoming.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('HISTORY')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'HISTORY'
              ? 'bg-white text-teal-700 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Consulted &amp; Past ({history.length})
        </button>
      </div>

      {/* Appointments List */}
      {isLoading ? (
        <div className="p-8 text-center text-slate-400 text-sm">Loading your appointments...</div>
      ) : visibleList.length === 0 ? (
        <div className="bg-white rounded-2xl p-10 border border-slate-200 text-center space-y-3">
          <Calendar className="w-10 h-10 text-slate-300 mx-auto" />
          <div className="text-sm font-bold text-slate-800">
            {activeTab === 'ALL'
              ? 'No appointments booked yet'
              : activeTab === 'UPCOMING'
              ? 'No upcoming appointments scheduled'
              : 'No consulted or past appointments yet'}
          </div>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Choose a verified partner clinic and book a consultation slot with a specialist doctor.
          </p>
          <Link
            to="/patient/book"
            className="inline-flex items-center space-x-2 px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-semibold shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Book Clinic Session</span>
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleList.map((apt) => (
            <div
              key={apt.id}
              className="bg-white rounded-2xl p-5 border border-slate-200 shadow-card space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold font-mono text-teal-700 bg-teal-50 px-2.5 py-1 rounded-lg border border-teal-200">
                    {apt.appointmentNumber}
                  </span>
                  {apt.queueNumber && (
                    <span className="text-xs font-bold text-amber-800 bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200">
                      Token #{apt.queueNumber}
                    </span>
                  )}
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${getStatusBadge(
                      apt.status
                    )}`}
                  >
                    {getStatusLabel(apt.status)}
                  </span>
                  {apt.prescription?.prescriptionCode && (
                    <span className="px-2.5 py-1 rounded-lg bg-purple-50 text-purple-800 border border-purple-200 text-[11px] font-mono font-bold inline-flex items-center space-x-1">
                      <Pill className="w-3 h-3" />
                      <span>Rx: {apt.prescription.prescriptionCode}</span>
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto flex-shrink-0">
                  {upcomingStatuses.has(apt.status) && (
                    <button
                      type="button"
                      onClick={() => setActiveVideoApt(apt)}
                      className={`inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        apt.status === AppointmentStatus.CONSULTATION_STARTED ||
                        apt.status === AppointmentStatus.DOCTOR_CONNECTED
                          ? 'bg-purple-600 hover:bg-purple-700 text-white shadow-sm'
                          : 'bg-teal-600 hover:bg-teal-700 text-white shadow-sm'
                      }`}
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>
                        {apt.status === AppointmentStatus.CONSULTATION_STARTED ||
                        apt.status === AppointmentStatus.DOCTOR_CONNECTED
                          ? 'Join Live Video Call'
                          : 'Video Room'}
                      </span>
                    </button>
                  )}

                  {apt.status === AppointmentStatus.BOOKED ? (
                    <button
                      type="button"
                      onClick={() => {
                        setCancelTarget(apt);
                        setCancelReason('');
                        setCancelError(null);
                      }}
                      className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Cancel Appointment</span>
                    </button>
                  ) : apt.prescription || apt.consultation ? (
                    <Link
                      to="/patient/medical-records"
                      className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-teal-700 bg-teal-50 hover:bg-teal-100 border border-teal-200 transition-colors"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>View Rx &amp; Reports</span>
                    </Link>
                  ) : null}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div className="flex items-start space-x-2.5 min-w-0">
                  <div className="p-2 rounded-xl bg-teal-50 text-teal-700 flex-shrink-0">
                    <MapPin className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-slate-400 font-semibold uppercase text-[10px]">Clinic</div>
                    <div className="font-bold text-slate-900 break-words">{apt.clinic?.name}</div>
                    <div className="text-slate-500 break-words">
                      {apt.clinic?.addressLine}
                      {apt.clinic?.city?.name ? `, ${apt.clinic.city.name}` : ''}
                    </div>
                  </div>
                </div>

                <div className="flex items-start space-x-2.5 min-w-0">
                  <div className="p-2 rounded-xl bg-blue-50 text-blue-700 flex-shrink-0">
                    <Stethoscope className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-slate-400 font-semibold uppercase text-[10px]">
                      Specialist
                    </div>
                    <div className="font-bold text-slate-900 break-words">
                      {formatDoctorTitle(apt.doctor?.fullName)}
                    </div>
                    <div className="text-slate-500 break-words">{apt.doctor?.specialization}</div>
                  </div>
                </div>

                <div className="flex items-start space-x-2.5 min-w-0">
                  <div className="p-2 rounded-xl bg-purple-50 text-purple-700 flex-shrink-0">
                    <Clock className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-slate-400 font-semibold uppercase text-[10px]">
                      Date &amp; Slot
                    </div>
                    <div className="font-bold text-slate-900 tabular-nums flex items-center gap-1.5">
                      <span>{formatAppointmentDateLabel(apt.slot?.slotDate, todayStr)}</span>
                      <span className="text-xs font-normal text-slate-400">({apt.slot?.slotDate})</span>
                    </div>
                    <div className="text-slate-500 tabular-nums">
                      {apt.slot?.startTime} - {apt.slot?.endTime}
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="text-slate-600 min-w-0 break-words">
                  <span className="font-semibold text-slate-800">Reason:</span>{' '}
                  {apt.reasonForVisit}
                </div>
                {apt.invoice && (
                  <div className="inline-flex items-center space-x-1.5 text-slate-700 font-semibold bg-slate-50 px-3 py-1 rounded-lg border border-slate-200 self-start sm:self-auto flex-shrink-0 tabular-nums">
                    <Receipt className="w-3.5 h-3.5 text-slate-400" />
                    <span>
                      Invoice {apt.invoice.invoiceNumber}: ₹{apt.invoice.totalAmount} (
                      {apt.invoice.status})
                    </span>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Cancel Modal */}
      {cancelTarget &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
            onClick={() => {
              if (!cancelMutation.isPending) setCancelTarget(null);
            }}
          >
            <div
              className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-lg font-bold text-slate-900">Cancel Appointment?</h3>
                <button
                  type="button"
                  onClick={() => setCancelTarget(null)}
                  disabled={cancelMutation.isPending}
                  aria-label="Close modal"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Cancelling <strong>{cancelTarget.appointmentNumber}</strong> at{' '}
                <strong>{cancelTarget.clinic?.name}</strong> ({cancelTarget.slot?.slotDate} at{' '}
                {cancelTarget.slot?.startTime}) will immediately release the slot. Appointments can be cancelled up to 2 hours before the scheduled time.
              </p>
              {cancelError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
                  <span>{cancelError}</span>
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  Cancellation Reason (Optional)
                </label>
                <input
                  type="text"
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="e.g. Schedule conflict"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white"
                />
              </div>
              <div className="flex justify-end space-x-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCancelTarget(null)}
                  disabled={cancelMutation.isPending}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 rounded-xl text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-50"
                >
                  Keep Appointment
                </button>
                <button
                  type="button"
                  disabled={cancelMutation.isPending}
                  onClick={() =>
                    cancelMutation.mutate({
                      id: cancelTarget.id,
                      reason: cancelReason || 'Cancelled by patient',
                    })
                  }
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {cancelMutation.isPending ? 'Cancelling...' : 'Confirm Cancel'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
      {/* Patient Tele-Consultation Video Modal */}
      {activeVideoApt &&
        createPortal(
          <div
            onClick={closeActiveVideoRoom}
            className="fixed inset-0 z-[100] !m-0 flex items-center justify-center bg-slate-950/75 backdrop-blur-md p-2 sm:p-6"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl sm:rounded-3xl max-w-4xl w-full max-h-[95dvh] overflow-y-auto shadow-2xl border border-slate-200 p-3 sm:p-6 space-y-4"
            >
              <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div className="min-w-0">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
                    Tele-Consultation Room • {activeVideoApt.appointmentNumber}
                  </div>
                  <h3 className="text-lg font-extrabold text-slate-900 truncate">
                    {formatDoctorTitle(activeVideoApt.doctor?.fullName)} • {activeVideoApt.clinic?.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={closeActiveVideoRoom}
                  aria-label="Close video call"
                  className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer flex-shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <TeleConsultVideoRoom
                appointmentId={activeVideoApt.id}
                appointmentNumber={activeVideoApt.appointmentNumber}
                roomTitle={formatDoctorTitle(activeVideoApt.doctor?.fullName)}
                roomSubtitle={`${activeVideoApt.doctor?.specialization || 'Specialist'} • ${
                  activeVideoApt.clinic?.name || 'Partner Clinic'
                }`}
                showEndCallButton
                onCallEnded={closeActiveVideoRoom}
              />
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
