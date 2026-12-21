import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import { DoctorConsultationRoom } from './DoctorConsultationRoom';
import { VideoRoomGrant } from '../../components/consultation/TeleConsultVideoRoom';
import { QueryErrorBanner } from '../../components/ui/QueryErrorBanner';
import { formatAppointmentDateLabel } from '../../utils/date';
import {
  Stethoscope,
  Video,
  Clock,
  CheckCircle,
  AlertCircle,
  ArrowRight,
  ClipboardList,
} from 'lucide-react';

export const DoctorDashboard: React.FC = () => {
  const queryClient = useQueryClient();
  const [activeAppointment, setActiveAppointment] = useState<any>(null);
  const [activeTokenData, setActiveTokenData] = useState<VideoRoomGrant | null>(null);
  const [connectingAppointmentId, setConnectingAppointmentId] = useState<string | null>(null);
  const [consultError, setConsultError] = useState<string | null>(null);
  const [consultSuccess, setConsultSuccess] = useState<string | null>(null);

  const { data: queueData, isLoading, isError, refetch } = useQuery({
    queryKey: ['doctor-queue'],
    queryFn: async () => {
      const res: any = await api.get('/doctors/queue');
      return (
        res?.data || {
          todayAppointments: [],
          waitingQueue: [],
          upcomingBooked: [],
          completedToday: [],
          diagnosticsPending: [],
          stats: {},
        }
      );
    },
    refetchInterval: 4000,
  });

  const waitingQueue: any[] = queueData?.waitingQueue || [];
  const upcomingBooked: any[] = queueData?.upcomingBooked || [];
  const completedToday: any[] = queueData?.completedToday || [];
  const diagnosticsPending: any[] = queueData?.diagnosticsPending || [];

  const startConsultMutation = useMutation({
    mutationFn: async (appointmentId: string) => {
      setConnectingAppointmentId(appointmentId);
      const res: any = await api.post(`/consultations/${appointmentId}/token`);
      return res?.data;
    },
    onSuccess: async (data, appointmentId) => {
      setConsultError(null);
      setConsultSuccess(null);
      let target = [...waitingQueue, ...upcomingBooked].find((a) => a.id === appointmentId);
      if (!target) {
        const fresh = await refetch();
        const freshData = fresh.data;
        target = [...(freshData?.waitingQueue || []), ...(freshData?.upcomingBooked || [])].find(
          (a) => a.id === appointmentId
        );
      }
      if (target) {
        setActiveTokenData(data || null);
        setActiveAppointment(target);
      } else {
        setConsultError('Appointment state changed. Queue refreshed — please try again.');
      }
      queryClient.invalidateQueries({ queryKey: ['doctor-queue'] });
    },
    onError: (err: any) => {
      setConsultError(err?.message || 'Unable to start video consultation.');
    },
    onSettled: () => {
      setConnectingAppointmentId(null);
    },
  });

  if (activeAppointment) {
    return (
      <DoctorConsultationRoom
        appointment={activeAppointment}
        initialTokenData={activeTokenData}
        onExit={() => {
          setActiveAppointment(null);
          setActiveTokenData(null);
          queryClient.invalidateQueries({ queryKey: ['doctor-queue'] });
        }}
        onFinalized={(msg) => {
          setActiveAppointment(null);
          setActiveTokenData(null);
          setConsultSuccess(msg);
          queryClient.invalidateQueries({ queryKey: ['doctor-queue'] });
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Doctor Tele-Consultation Console</h1>
          <p className="text-sm text-slate-500 mt-1">
            Overview of waiting clinic patients, upcoming scheduled sessions, diagnostic follow-ups, and today&apos;s completed consultations.
          </p>
        </div>

        <Link
          to="/doctor/queue"
          className="inline-flex items-center space-x-2 px-4 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold shadow-sm self-start sm:self-auto whitespace-nowrap"
        >
          <Clock className="w-4 h-4" />
          <span>Open Waiting Queue ({waitingQueue.length})</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {isError && (
        <QueryErrorBanner
          message="Could not refresh doctor consultation queue. Check your connection and retry."
          onRetry={() => refetch()}
        />
      )}

      {consultSuccess && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <CheckCircle className="w-4 h-4 flex-shrink-0" />
            <span>{consultSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setConsultSuccess(null)}
            className="underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {consultError && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{consultError}</span>
          </div>
          <button
            type="button"
            onClick={() => setConsultError(null)}
            className="underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Link
          to="/doctor/queue"
          className="bg-white p-4 rounded-2xl border border-slate-200 hover:border-amber-400 shadow-card transition-all"
        >
          <div className="text-xs text-slate-500 font-semibold">Waiting in Queue</div>
          <div className="text-2xl font-extrabold text-amber-600 mt-1">{waitingQueue.length}</div>
          <div className="text-[11px] text-amber-700 font-semibold mt-0.5">
            Checked in at clinic →
          </div>
        </Link>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-card">
          <div className="text-xs text-slate-500 font-semibold">Booked & Upcoming</div>
          <div className="text-2xl font-extrabold text-teal-700 mt-1">{upcomingBooked.length}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Scheduled patient sessions</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-card">
          <div className="text-xs text-slate-500 font-semibold">Diagnostics Follow-Up</div>
          <div className="text-2xl font-extrabold text-indigo-600 mt-1">
            {diagnosticsPending.length}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Awaiting or uploaded reports</div>
        </div>

        <Link
          to="/doctor/completed"
          className="bg-white p-4 rounded-2xl border border-slate-200 hover:border-emerald-400 shadow-card transition-all"
        >
          <div className="text-xs text-slate-500 font-semibold">Completed & Finalized</div>
          <div className="text-2xl font-extrabold text-emerald-600 mt-1">{completedToday.length}</div>
          <div className="text-[11px] text-emerald-700 font-semibold mt-0.5">
            View Rx History →
          </div>
        </Link>
      </div>

      {/* Live Waiting Snapshot */}
      {waitingQueue.length > 0 && (
        <div className="bg-amber-50/70 rounded-2xl border border-amber-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="text-xs font-bold text-amber-800 uppercase tracking-wider flex items-center space-x-1.5">
              <Clock className="w-4 h-4 text-amber-600 flex-shrink-0" />
              <span>{waitingQueue.length} Patient(s) Ready in Live Queue</span>
            </div>
            <div className="text-sm font-bold text-slate-900 truncate">
              Next: Token #{waitingQueue[0].queueNumber || 1} — {waitingQueue[0].patient?.fullName} (
              {waitingQueue[0].clinic?.name})
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
            <Link
              to="/doctor/queue"
              className="px-4 py-2 bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-xl text-xs font-bold whitespace-nowrap"
            >
              Inspect Queue &amp; Vitals
            </Link>
            <button
              type="button"
              onClick={() => startConsultMutation.mutate(waitingQueue[0].id)}
              disabled={connectingAppointmentId === waitingQueue[0].id}
              className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold inline-flex items-center space-x-1.5 shadow-sm cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <Video className="w-3.5 h-3.5" />
              <span>{connectingAppointmentId === waitingQueue[0].id ? 'Connecting...' : 'Start Call'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Upcoming Booked Sessions */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4 mb-4">
          <div className="flex items-center space-x-2">
            <Stethoscope className="w-5 h-5 text-teal-600 flex-shrink-0" />
            <h2 className="font-bold text-slate-900 text-base">Upcoming Booked Sessions</h2>
          </div>
          <span className="px-3 py-1 bg-teal-50 text-teal-800 border border-teal-200 rounded-full text-xs font-semibold whitespace-nowrap">
            {upcomingBooked.length} Booked {upcomingBooked.length === 1 ? 'Session' : 'Sessions'}
          </span>
        </div>

        {isLoading ? (
          <div className="p-8 text-center text-slate-400">Loading booked sessions...</div>
        ) : upcomingBooked.length === 0 ? (
          <div className="p-6 text-center bg-slate-50 rounded-xl text-slate-500 text-xs">
            No upcoming booked patient sessions scheduled yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {upcomingBooked.map((apt) => (
              <div
                key={apt.id}
                className="p-5 rounded-2xl border border-slate-200/80 bg-slate-50/50 hover:bg-white hover:border-teal-400 shadow-sm transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold font-mono">
                      {apt.appointmentNumber}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold whitespace-nowrap">
                      {apt.status.replace(/_/g, ' ')}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <h3 className="font-bold text-slate-900 text-base truncate">{apt.patient?.fullName}</h3>
                    {apt.patient?.user?.phone && (
                      <span className="text-[11px] text-slate-500 font-medium whitespace-nowrap flex-shrink-0 tabular-nums">
                        {apt.patient.user.phone}
                      </span>
                    )}
                  </div>

                  <div className="text-xs text-slate-600 mt-1 space-y-0.5">
                    <div className="font-semibold text-teal-700 truncate">
                      {apt.clinic?.name}
                      {apt.clinic?.city?.name ? ` (${apt.clinic.city.name})` : ''}
                    </div>
                    <div className="font-semibold text-slate-700 tabular-nums flex items-center gap-1.5">
                      <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-bold uppercase">
                        {formatAppointmentDateLabel(apt.slot?.slotDate)}
                      </span>
                      <span>
                        {apt.slot?.slotDate} • {apt.slot?.startTime} - {apt.slot?.endTime}
                      </span>
                    </div>
                  </div>

                  <div className="text-xs text-slate-500 mt-2.5 bg-white p-2.5 rounded-xl border border-slate-200/60 line-clamp-2">
                    <span className="font-medium text-slate-700">Symptoms / Reason:</span>{' '}
                    {apt.reasonForVisit}
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-200/60 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-400">
                    Awaiting check-in or direct call
                  </span>
                  <button
                    type="button"
                    onClick={() => startConsultMutation.mutate(apt.id)}
                    disabled={connectingAppointmentId === apt.id}
                    className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-semibold text-xs inline-flex items-center space-x-1.5 shadow-sm cursor-pointer whitespace-nowrap disabled:opacity-50"
                  >
                    <Video className="w-4 h-4" />
                    <span>{connectingAppointmentId === apt.id ? 'Starting...' : 'Start Video Call'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Diagnostic Follow-Ups & Completed Snapshot */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="font-bold text-slate-900 text-base flex items-center space-x-2">
              <ClipboardList className="w-5 h-5 text-indigo-600 flex-shrink-0" />
              <span>Diagnostic Follow-Ups ({diagnosticsPending.length})</span>
            </h2>
            <Link
              to="/doctor/completed"
              className="text-xs font-semibold text-teal-700 hover:underline whitespace-nowrap"
            >
              View All →
            </Link>
          </div>

          {diagnosticsPending.length === 0 ? (
            <div className="p-6 text-center bg-slate-50 rounded-xl text-slate-500 text-xs">
              No pending diagnostic orders right now.
            </div>
          ) : (
            <div className="space-y-2.5">
              {diagnosticsPending.slice(0, 6).map((apt) => (
                <div
                  key={apt.id}
                  className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 truncate">{apt.patient?.fullName}</div>
                    <div className="text-slate-500 truncate">
                      {(apt.diagnosticRequests || []).map((d: any) => d.testName).join(', ') || 'Diagnostics requested'}
                    </div>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 font-semibold whitespace-nowrap flex-shrink-0">
                    {apt.status.replace(/_/g, ' ')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="font-bold text-slate-900 text-base flex items-center space-x-2">
              <CheckCircle className="w-5 h-5 text-emerald-600 flex-shrink-0" />
              <span>Completed Consultations ({completedToday.length})</span>
            </h2>
            <Link
              to="/doctor/completed"
              className="text-xs font-semibold text-teal-700 hover:underline whitespace-nowrap"
            >
              View Prescriptions →
            </Link>
          </div>

          {completedToday.length === 0 ? (
            <div className="p-6 text-center bg-slate-50 rounded-xl text-slate-500 text-xs">
              No completed encounters yet today.
            </div>
          ) : (
            <div className="space-y-2.5">
              {completedToday.slice(0, 6).map((apt) => (
                <div
                  key={apt.id}
                  className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0 truncate">
                    <span className="font-bold text-slate-900">{apt.patient?.fullName}</span>
                    <span className="text-slate-500 ml-2">({apt.clinic?.name})</span>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold whitespace-nowrap flex-shrink-0">
                    {apt.status.replace(/_/g, ' ')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
