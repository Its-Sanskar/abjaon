import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import { DoctorConsultationRoom } from './DoctorConsultationRoom';
import { VideoRoomGrant } from '../../components/consultation/TeleConsultVideoRoom';
import { parseJsonObject, parseJsonArray, formatWaitDuration } from './doctor-utils';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { QueryErrorBanner } from '../../components/ui/QueryErrorBanner';
import { formatAppointmentDateLabel } from '../../utils/date';
import {
  Clock,
  Video,
  Search,
  Building2,
  Activity,
  ShieldAlert,
  UserX,
  CheckCircle2,
  AlertCircle,
  Phone,
  Stethoscope,
  Play,
  X,
} from 'lucide-react';

export const DoctorWaitingQueuePage: React.FC = () => {
  const queryClient = useQueryClient();

  const [activeAppointment, setActiveAppointment] = useState<any>(null);
  const [activeTokenData, setActiveTokenData] = useState<VideoRoomGrant | null>(null);
  const [connectingAppointmentId, setConnectingAppointmentId] = useState<string | null>(null);
  const [noShowTarget, setNoShowTarget] = useState<any>(null);
  const [selectedClinicId, setSelectedClinicId] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const { data: queueData, isLoading, isError, refetch } = useQuery({
    queryKey: ['doctor-queue'],
    queryFn: async () => {
      const res: any = await api.get('/doctors/queue');
      return (
        res?.data || {
          waitingQueue: [],
          upcomingBooked: [],
          assignedClinics: [],
          stats: {},
        }
      );
    },
    refetchInterval: 4000,
  });

  const waitingQueue: any[] = useMemo(() => queueData?.waitingQueue || [], [queueData?.waitingQueue]);
  const upcomingCount: number = queueData?.upcomingBooked?.length || 0;
  const assignedClinics: any[] = useMemo(() => queueData?.assignedClinics || [], [queueData?.assignedClinics]);

  const clinicTabs = useMemo(() => {
    const map = new Map<string, { id: string; name: string; count: number }>();
    for (const c of assignedClinics) {
      map.set(c.id, { id: c.id, name: c.name, count: 0 });
    }
    for (const apt of waitingQueue) {
      if (apt.clinic?.id) {
        const prev = map.get(apt.clinic.id);
        if (prev) prev.count += 1;
        else map.set(apt.clinic.id, { id: apt.clinic.id, name: apt.clinic.name, count: 1 });
      }
    }
    return Array.from(map.values());
  }, [assignedClinics, waitingQueue]);

  const filteredQueue = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return waitingQueue.filter((apt) => {
      if (selectedClinicId !== 'ALL' && apt.clinic?.id !== selectedClinicId) return false;
      if (!q) return true;
      const haystack = `${apt.patient?.fullName || ''} ${apt.appointmentNumber || ''} ${
        apt.queueNumber || ''
      } ${apt.clinic?.name || ''} ${apt.reasonForVisit || ''}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [waitingQueue, selectedClinicId, searchTerm]);

  const startConsultMutation = useMutation({
    mutationFn: async (appointmentId: string) => {
      setConnectingAppointmentId(appointmentId);
      const res: any = await api.post(`/consultations/${appointmentId}/token`);
      return res?.data;
    },
    onSuccess: async (data, appointmentId) => {
      setFeedback(null);
      let target = waitingQueue.find((a) => a.id === appointmentId);
      if (!target) {
        const fresh = await refetch();
        target = (fresh.data?.waitingQueue || []).find((a: any) => a.id === appointmentId);
      }
      if (target) {
        setActiveTokenData(data || null);
        setActiveAppointment(target);
      } else {
        setFeedback({ type: 'error', message: 'Queue updated. Please select the patient again.' });
      }
      queryClient.invalidateQueries({ queryKey: ['doctor-queue'] });
    },
    onError: (err: any) => {
      setFeedback({ type: 'error', message: err?.message || 'Unable to connect to consultation room.' });
    },
    onSettled: () => {
      setConnectingAppointmentId(null);
    },
  });

  const noShowMutation = useMutation({
    mutationFn: async (appointmentId: string) => {
      const res: any = await api.post(`/doctors/queue/${appointmentId}/no-show`);
      return res?.data;
    },
    onSuccess: (data) => {
      setFeedback({ type: 'success', message: data?.message || 'Patient marked as No-Show.' });
      queryClient.invalidateQueries({ queryKey: ['doctor-queue'] });
    },
    onError: (err: any) => {
      setFeedback({ type: 'error', message: err?.message || 'Failed to mark patient as No-Show.' });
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
          setFeedback({ type: 'success', message: msg });
          queryClient.invalidateQueries({ queryKey: ['doctor-queue'] });
        }}
      />
    );
  }

  const nextPatient = filteredQueue[0] || null;

  return (
    <div className="space-y-6">
      {/* Header + Call Next Patient CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Waiting Patients & Live Queue</h1>
          <p className="text-sm text-slate-500 mt-1">
            Checked-in patients waiting at clinic video booths with recorded on-site vitals and queue tokens.
          </p>
        </div>

        {nextPatient && (
          <button
            type="button"
            disabled={startConsultMutation.isPending}
            onClick={() => startConsultMutation.mutate(nextPatient.id)}
            className="inline-flex items-center space-x-2 px-5 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold shadow-lg shadow-teal-600/20 cursor-pointer self-start sm:self-auto max-w-full disabled:opacity-50"
          >
            <Play className="w-4 h-4 fill-current flex-shrink-0" />
            <span className="truncate">
              Call Next: Token #{nextPatient.queueNumber || 1} ({nextPatient.patient?.fullName})
            </span>
          </button>
        )}
      </div>

      {isError && (
        <QueryErrorBanner
          message="Unable to load waiting queue. Check your network and retry."
          onRetry={() => refetch()}
        />
      )}

      {feedback && (
        <div
          className={`p-4 rounded-xl border text-xs font-semibold flex items-center justify-between ${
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
          <button type="button" onClick={() => setFeedback(null)} className="underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Clinic Filter Tabs & Search */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search waiting queue by patient name, token #, clinic, or symptoms..."
              className="w-full pl-10 pr-9 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="inline-flex items-center space-x-2 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold self-start md:self-auto">
            <Clock className="w-4 h-4 text-amber-600" />
            <span>{waitingQueue.length} Checked-In Waiting</span>
          </div>
        </div>

        {clinicTabs.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100">
            <span className="text-[11px] font-bold text-slate-400 uppercase mr-1 inline-flex items-center space-x-1">
              <Building2 className="w-3.5 h-3.5" />
              <span>Clinic Queue:</span>
            </span>
            <button
              type="button"
              onClick={() => setSelectedClinicId('ALL')}
              className={`px-3 py-1 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                selectedClinicId === 'ALL'
                  ? 'bg-teal-600 text-white border-teal-600 shadow-sm'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-teal-400'
              }`}
            >
              All Clinics ({waitingQueue.length})
            </button>
            {clinicTabs.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedClinicId(c.id)}
                className={`px-3 py-1 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                  selectedClinicId === c.id
                    ? 'bg-teal-600 text-white border-teal-600 shadow-sm'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-teal-400'
                }`}
              >
                {c.name} ({c.count})
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Waiting Queue Cards */}
      {isLoading ? (
        <div className="p-10 text-center text-slate-400 text-sm">
          Syncing live clinic check-in queue...
        </div>
      ) : filteredQueue.length === 0 ? (
        <div className="bg-white rounded-2xl p-10 border border-slate-200 text-center space-y-3">
          <Clock className="w-10 h-10 text-slate-300 mx-auto" />
          <div className="text-sm font-bold text-slate-800">
            {waitingQueue.length > 0
              ? 'No waiting patients match your current filters'
              : 'No patients currently checked in & waiting'}
          </div>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {waitingQueue.length > 0
              ? 'Try clearing your search query or switching back to All Clinics.'
              : 'When clinic staff check in an arriving patient, record their vital signs, and issue a queue token, they appear here in real time.'}
          </p>
          <div className="pt-1 flex flex-wrap justify-center gap-2">
            {waitingQueue.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setSelectedClinicId('ALL');
                }}
                className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Clear Filters</span>
              </button>
            )}
            <Link
              to="/doctor/dashboard"
              className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold shadow-sm"
            >
              <Stethoscope className="w-3.5 h-3.5" />
              <span>
                View Doctor Console ({upcomingCount} Upcoming Booked)
              </span>
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 2xl:grid-cols-2 gap-4">
          {filteredQueue.map((apt) => {
            const vitals = parseJsonObject(apt.consultation?.vitalsJson);
            const allergies = parseJsonArray(apt.patient?.allergies);
            const conditions = parseJsonArray(apt.patient?.existingConditions);
            const isInCall =
              apt.status === 'CONSULTATION_STARTED' || apt.status === 'DOCTOR_CONNECTED';

            return (
              <div
                key={apt.id}
                className={`bg-white rounded-2xl p-5 border shadow-card transition-all space-y-4 ${
                  isInCall ? 'border-purple-300 ring-2 ring-purple-500/10' : 'border-slate-200 hover:border-teal-400'
                }`}
              >
                {/* Top Token, Status, Wait Time & Action Row */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-3 py-1 rounded-lg bg-teal-600 text-white text-xs font-extrabold font-mono shadow-sm">
                      Token #{apt.queueNumber || 1}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-mono font-semibold">
                      {apt.appointmentNumber}
                    </span>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                        isInCall
                          ? 'bg-purple-50 text-purple-800 border-purple-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      {apt.status.replace(/_/g, ' ')}
                    </span>
                    <span className="inline-flex items-center space-x-1 text-xs font-semibold text-slate-500 bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-200/80">
                      <Clock className="w-3.5 h-3.5 text-amber-500" />
                      <span>{formatWaitDuration(apt.checkedInAt, apt.arrivedAt)}</span>
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                    <button
                      type="button"
                      disabled={noShowMutation.isPending}
                      onClick={() => setNoShowTarget(apt)}
                      className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50"
                    >
                      <UserX className="w-3.5 h-3.5" />
                      <span>No-Show</span>
                    </button>

                    <button
                      type="button"
                      disabled={connectingAppointmentId === apt.id}
                      onClick={() => startConsultMutation.mutate(apt.id)}
                      className={`inline-flex items-center space-x-2 px-4 py-2 rounded-xl text-white text-xs font-bold shadow-sm cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                        isInCall
                          ? 'bg-purple-600 hover:bg-purple-700'
                          : 'bg-teal-600 hover:bg-teal-700'
                      }`}
                    >
                      <Video className="w-4 h-4" />
                      <span>
                        {connectingAppointmentId === apt.id
                          ? 'Connecting...'
                          : isInCall
                          ? 'Resume Live Call'
                          : 'Start Video Consultation'}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Patient Info + Clinic + Vitals Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                  {/* Left: Patient & Chief Complaint */}
                  <div className="lg:col-span-7 space-y-2.5">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-extrabold text-slate-900">
                          {apt.patient?.fullName}
                        </h3>
                        <span className="text-xs text-slate-500 font-medium">
                          {[
                            apt.patient?.age ? `${apt.patient.age}y` : null,
                            apt.patient?.gender,
                            apt.patient?.bloodGroup ? `Blood ${apt.patient.bloodGroup}` : null,
                          ]
                            .filter(Boolean)
                            .join(' • ')}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 mt-1">
                        <span className="font-semibold text-teal-700 inline-flex items-center space-x-1">
                          <Building2 className="w-3.5 h-3.5" />
                          <span>
                            {apt.clinic?.name}
                            {apt.clinic?.city?.name ? ` (${apt.clinic.city.name})` : ''}
                          </span>
                        </span>
                        <span>
                          Slot: <strong>{formatAppointmentDateLabel(apt.slot?.slotDate)}</strong> ({apt.slot?.slotDate}) at{' '}
                          {apt.slot?.startTime} - {apt.slot?.endTime}
                        </span>
                        {apt.patient?.user?.phone && (
                          <span className="inline-flex items-center space-x-1 text-slate-500">
                            <Phone className="w-3 h-3" />
                            <span>{apt.patient.user.phone}</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-700">
                      <span className="font-bold text-slate-900">Chief Complaint / Symptoms:</span>{' '}
                      {apt.reasonForVisit}
                    </div>

                    {/* Medical Alerts */}
                    {(allergies.length > 0 || conditions.length > 0 || apt.patient?.emergencyMedicalNotes) && (
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <ShieldAlert className="w-3.5 h-3.5 text-rose-600" />
                        {allergies.map((al, idx) => (
                          <span
                            key={`al-${idx}`}
                            className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-bold"
                          >
                            Allergy: {al}
                          </span>
                        ))}
                        {conditions.map((cond, idx) => (
                          <span
                            key={`cond-${idx}`}
                            className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-semibold"
                          >
                            Condition: {cond}
                          </span>
                        ))}
                        {apt.patient?.emergencyMedicalNotes && (
                          <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-300 font-semibold">
                            Note: {apt.patient.emergencyMedicalNotes}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Right: Pre-Consult Vitals Card */}
                  <div className="lg:col-span-5 p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
                    <div className="text-[11px] font-bold text-slate-600 uppercase tracking-wider flex items-center space-x-1.5">
                      <Activity className="w-3.5 h-3.5 text-teal-600" />
                      <span>On-Site Clinic Vitals</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                      <div className="p-2 bg-white rounded-xl border border-slate-200">
                        <div className="text-[10px] text-slate-400">BP</div>
                        <div className="text-xs font-bold text-slate-900">
                          {vitals.bp || '—'}
                        </div>
                      </div>
                      <div className="p-2 bg-white rounded-xl border border-slate-200">
                        <div className="text-[10px] text-slate-400">Pulse</div>
                        <div className="text-xs font-bold text-slate-900">
                          {vitals.pulse ? `${vitals.pulse}` : '—'}
                        </div>
                      </div>
                      <div className="p-2 bg-white rounded-xl border border-slate-200">
                        <div className="text-[10px] text-slate-400">Temp</div>
                        <div className="text-xs font-bold text-slate-900">
                          {vitals.temperature || '—'}
                        </div>
                      </div>
                      <div className="p-2 bg-white rounded-xl border border-slate-200">
                        <div className="text-[10px] text-slate-400">SpO2</div>
                        <div className="text-xs font-bold text-slate-900">
                          {vitals.spo2 ? `${vitals.spo2}%` : '—'}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <ConfirmModal
        isOpen={Boolean(noShowTarget)}
        title="Mark Patient as No-Show?"
        message={`Are you sure you want to mark ${noShowTarget?.patient?.fullName || 'this patient'} (Token #${noShowTarget?.queueNumber || 1}) as No-Show? This removes them from the active waiting queue.`}
        confirmLabel="Mark No-Show"
        tone="danger"
        isPending={noShowMutation.isPending}
        onCancel={() => setNoShowTarget(null)}
        onConfirm={() => {
          if (noShowTarget) {
            noShowMutation.mutate(noShowTarget.id, {
              onSettled: () => setNoShowTarget(null),
            });
          }
        }}
      />
    </div>
  );
};
