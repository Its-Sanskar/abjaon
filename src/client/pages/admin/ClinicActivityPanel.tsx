import React, { useState, useMemo, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { QueryErrorBanner } from '../../components/ui/QueryErrorBanner';
import {
  Building2,
  Search,
  MapPin,
  Clock,
  Phone,
  Mail,
  Users,
  Stethoscope,
  Calendar,
  Activity,
  IndianRupee,
  Power,
  Settings,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Plus,
  Trash2,
  XCircle,
  RefreshCw,
  UserPlus,
  X,
} from 'lucide-react';

function formatDoctorTitle(name?: string): string {
  if (!name) return 'Doctor';
  return name.startsWith('Dr.') ? name : `Dr. ${name}`;
}

function getTodayIST(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export const ClinicActivityPanel: React.FC = () => {
  const queryClient = useQueryClient();

  const [searchTerm, setSearchTerm] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [activityFilter, setActivityFilter] = useState<
    'ALL' | 'HAS_BOOKINGS' | 'HAS_SLOTS' | 'NO_DOCTORS' | 'PAUSED'
  >('ALL');

  const [selectedClinicId, setSelectedClinicId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<'BOOKINGS' | 'DOCTORS' | 'SETTINGS'>('BOOKINGS');
  const [bookingStatusFilter, setBookingStatusFilter] = useState<'ALL' | 'UPCOMING' | 'QUEUE' | 'COMPLETED' | 'CANCELLED'>('ALL');

  const [assignDoctorId, setAssignDoctorId] = useState('');
  const [slotModalDoctor, setSlotModalDoctor] = useState<any>(null);
  const [slotModalError, setSlotModalError] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<
    | { kind: 'PAUSE_CLINIC'; clinicId: string; clinicName: string; nextState: boolean }
    | { kind: 'CANCEL_APT'; appointmentId: string; appointmentNumber: string; patientName: string }
    | { kind: 'REMOVE_DOCTOR'; clinicId: string; doctorId: string; doctorName: string }
    | null
  >(null);
  const [batchSlotForm, setBatchSlotForm] = useState({
    startDate: getTodayIST(),
    days: 5,
    startTime: '10:00',
    endTime: '13:00',
    slotDurationMinutes: 30,
  });

  const [settingsForm, setSettingsForm] = useState({
    name: '',
    phone: '',
    email: '',
    addressLine: '',
    openingTime: '08:00',
    closingTime: '20:00',
    servicesText: '',
  });

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // 1. Fetch overall clinic activity directory
  const {
    data: activityData,
    isLoading,
    isError: activityError,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ['admin-clinic-activity'],
    queryFn: async () => {
      const res: any = await api.get('/admin/clinic-activity');
      return res?.data || { summary: {}, clinics: [] };
    },
    refetchInterval: 10000,
  });

  const summary = activityData?.summary || {};
  const clinics: any[] = activityData?.clinics || [];

  // 2. Fetch drill-down activity for selected clinic
  const {
    data: clinicDetailData,
    isLoading: loadingDetail,
    isError: detailError,
    refetch: refetchDetail,
  } = useQuery({
    queryKey: ['admin-clinic-detail', selectedClinicId],
    queryFn: async () => {
      const res: any = await api.get(`/admin/clinics/${selectedClinicId}/activity`);
      return res?.data;
    },
    enabled: Boolean(selectedClinicId),
    refetchInterval: 8000,
  });

  // 3. Fetch assigned doctors for selected clinic (using clinic-operations scoped by ?clinicId=)
  const { data: clinicDoctorsData, isLoading: loadingClinicDoctors } = useQuery({
    queryKey: ['admin-clinic-doctors', selectedClinicId],
    queryFn: async () => {
      const res: any = await api.get('/clinic-operations/doctors', {
        params: { clinicId: selectedClinicId },
      });
      return res?.data || [];
    },
    enabled: Boolean(selectedClinicId),
  });

  // 4. Fetch available verified doctors not yet assigned to selected clinic
  const { data: availableDoctorsData, isLoading: loadingAvailableDoctors } = useQuery({
    queryKey: ['admin-clinic-available-doctors', selectedClinicId],
    queryFn: async () => {
      const res: any = await api.get('/clinic-operations/available-doctors', {
        params: { clinicId: selectedClinicId },
      });
      return res?.data || [];
    },
    enabled: Boolean(selectedClinicId),
  });

  useEffect(() => {
    if (!slotModalDoctor) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !publishBatchSlotsMutation.isPending) {
        setSlotModalDoctor(null);
        setSlotModalError(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [slotModalDoctor]);

  const selectedClinicDetail = clinicDetailData?.clinic || null;
  const clinicAppointments: any[] = clinicDetailData?.appointments || [];
  const clinicDoctors: any[] = clinicDoctorsData || [];
  const availableDoctors: any[] = availableDoctorsData || [];

  // Sync edit form whenever clinic detail loads
  useEffect(() => {
    if (selectedClinicDetail) {
      setSettingsForm({
        name: selectedClinicDetail.name || '',
        phone: selectedClinicDetail.phone || '',
        email: selectedClinicDetail.email || '',
        addressLine: selectedClinicDetail.addressLine || '',
        openingTime: selectedClinicDetail.openingTime || '08:00',
        closingTime: selectedClinicDetail.closingTime || '20:00',
        servicesText: (selectedClinicDetail.services || []).join(', '),
      });
    }
  }, [selectedClinicDetail]);

  const cityOptions = useMemo(() => {
    const names = new Set<string>();
    clinics.forEach((c) => {
      if (c.cityName) names.add(c.cityName);
    });
    return Array.from(names).sort();
  }, [clinics]);

  const filteredClinics = useMemo(() => {
    return clinics.filter((c) => {
      if (cityFilter && c.cityName !== cityFilter) return false;
      if (activityFilter === 'HAS_BOOKINGS' && c.totalBookings === 0) return false;
      if (activityFilter === 'HAS_SLOTS' && c.upcomingOpenSlotsCount === 0) return false;
      if (activityFilter === 'NO_DOCTORS' && c.activeVerifiedDoctorsCount > 0) return false;
      if (activityFilter === 'PAUSED' && c.isActive) return false;

      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        const match =
          c.name.toLowerCase().includes(q) ||
          c.clinicCode.toLowerCase().includes(q) ||
          c.cityName.toLowerCase().includes(q) ||
          (c.primaryAdmin?.email || '').toLowerCase().includes(q) ||
          (c.primaryAdmin?.fullName || '').toLowerCase().includes(q);
        if (!match) return false;
      }

      return true;
    });
  }, [clinics, cityFilter, activityFilter, searchTerm]);

  const filteredAppointments = useMemo(() => {
    return clinicAppointments.filter((apt) => {
      if (bookingStatusFilter === 'ALL') return true;
      if (bookingStatusFilter === 'UPCOMING') {
        return ['BOOKED', 'CONFIRMED', 'PATIENT_ARRIVED'].includes(apt.status);
      }
      if (bookingStatusFilter === 'QUEUE') {
        return ['CHECKED_IN', 'WAITING', 'DOCTOR_CONNECTED', 'CONSULTATION_STARTED'].includes(apt.status);
      }
      if (bookingStatusFilter === 'COMPLETED') {
        return ['COMPLETED', 'CONSULTATION_COMPLETED', 'DIAGNOSTICS_PENDING', 'REPORT_UPLOADED'].includes(apt.status);
      }
      if (bookingStatusFilter === 'CANCELLED') {
        return ['CANCELLED', 'NO_SHOW'].includes(apt.status);
      }
      return true;
    });
  }, [clinicAppointments, bookingStatusFilter]);

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['admin-clinic-activity'] });
    queryClient.invalidateQueries({ queryKey: ['admin-analytics'] });
    queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] });
    if (selectedClinicId) {
      queryClient.invalidateQueries({ queryKey: ['admin-clinic-detail', selectedClinicId] });
      queryClient.invalidateQueries({ queryKey: ['admin-clinic-doctors', selectedClinicId] });
      queryClient.invalidateQueries({ queryKey: ['admin-clinic-available-doctors', selectedClinicId] });
    }
  };

  // Mutations
  const toggleClinicStatusMutation = useMutation({
    mutationFn: async ({ clinicId, isActive }: { clinicId: string; isActive: boolean }) => {
      const res: any = await api.patch(`/admin/clinics/${clinicId}/status`, { isActive });
      return res?.data;
    },
    onSuccess: (data) => {
      setFeedback({ type: 'success', message: data?.message || 'Clinic status updated.' });
      invalidateAll();
    },
    onError: (err: any) => {
      setFeedback({ type: 'error', message: err?.message || 'Failed to update clinic status.' });
    },
  });

  const updateClinicSettingsMutation = useMutation({
    mutationFn: async ({ clinicId, payload }: { clinicId: string; payload: any }) => {
      const res: any = await api.patch(`/admin/clinics/${clinicId}`, payload);
      return res?.data;
    },
    onSuccess: (data) => {
      setFeedback({ type: 'success', message: data?.message || 'Clinic settings saved.' });
      invalidateAll();
    },
    onError: (err: any) => {
      setFeedback({ type: 'error', message: err?.message || 'Failed to update clinic settings.' });
    },
  });

  const assignDoctorMutation = useMutation({
    mutationFn: async ({ clinicId, doctorId }: { clinicId: string; doctorId: string }) => {
      const res: any = await api.post(
        '/clinic-operations/doctors/assign',
        { doctorId },
        { params: { clinicId } }
      );
      return res?.data;
    },
    onSuccess: (data) => {
      setFeedback({ type: 'success', message: data?.message || 'Doctor assigned to clinic.' });
      setAssignDoctorId('');
      invalidateAll();
    },
    onError: (err: any) => {
      setFeedback({ type: 'error', message: err?.message || 'Failed to assign doctor.' });
    },
  });

  const toggleDoctorStatusMutation = useMutation({
    mutationFn: async ({
      clinicId,
      doctorId,
      isActive,
    }: {
      clinicId: string;
      doctorId: string;
      isActive: boolean;
    }) => {
      const res: any = await api.patch(
        `/clinic-operations/doctors/${doctorId}/status`,
        { isActive },
        { params: { clinicId } }
      );
      return res?.data;
    },
    onSuccess: (data) => {
      setFeedback({ type: 'success', message: data?.message || 'Doctor status updated.' });
      invalidateAll();
    },
    onError: (err: any) => {
      setFeedback({ type: 'error', message: err?.message || 'Failed to update doctor status.' });
    },
  });

  const removeDoctorMutation = useMutation({
    mutationFn: async ({ clinicId, doctorId }: { clinicId: string; doctorId: string }) => {
      const res: any = await api.delete(`/clinic-operations/doctors/${doctorId}`, {
        params: { clinicId },
      });
      return res?.data;
    },
    onSuccess: (data) => {
      setFeedback({ type: 'success', message: data?.message || 'Doctor removed from clinic.' });
      invalidateAll();
    },
    onError: (err: any) => {
      setFeedback({ type: 'error', message: err?.message || 'Failed to remove doctor.' });
    },
  });

  const publishBatchSlotsMutation = useMutation({
    mutationFn: async ({
      clinicId,
      doctorId,
      payload,
    }: {
      clinicId: string;
      doctorId: string;
      payload: any;
    }) => {
      const res: any = await api.post(`/clinic-operations/doctors/${doctorId}/slots/batch`, payload, {
        params: { clinicId },
      });
      return res?.data;
    },
    onSuccess: (data) => {
      setSlotModalError(null);
      setFeedback({ type: 'success', message: data?.message || 'Schedule published.' });
      setSlotModalDoctor(null);
      invalidateAll();
    },
    onError: (err: any) => {
      setSlotModalError(err?.message || 'Failed to publish slots.');
    },
  });

  const cancelAppointmentMutation = useMutation({
    mutationFn: async (appointmentId: string) => {
      const res: any = await api.post(`/appointments/${appointmentId}/cancel`, {
        reason: 'Cancelled by Master Admin from Clinic Activity Monitor',
      });
      return res?.data;
    },
    onSuccess: (data) => {
      setFeedback({ type: 'success', message: data?.message || 'Session cancelled.' });
      invalidateAll();
    },
    onError: (err: any) => {
      setFeedback({ type: 'error', message: err?.message || 'Failed to cancel session.' });
    },
  });

  const getAptBadge = (status: string) => {
    switch (status) {
      case 'BOOKED':
      case 'CONFIRMED':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'WAITING':
      case 'CHECKED_IN':
      case 'PATIENT_ARRIVED':
      case 'CONSULTATION_STARTED':
      case 'DOCTOR_CONNECTED':
        return 'bg-amber-50 text-amber-800 border-amber-200';
      case 'DIAGNOSTICS_PENDING':
        return 'bg-indigo-50 text-indigo-700 border-indigo-200';
      case 'REPORT_UPLOADED':
      case 'COMPLETED':
      case 'CONSULTATION_COMPLETED':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'CANCELLED':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      default:
        return 'bg-slate-50 text-slate-700 border-slate-200';
    }
  };

  // =========================================================================
  // DRILL-DOWN VIEW: SELECTED CLINIC MANAGEMENT WORKSPACE
  // =========================================================================
  if (selectedClinicId) {
    return (
      <div className="space-y-6">
        {feedback && (
          <div
            className={`p-4 rounded-xl border flex items-center justify-between text-xs font-semibold ${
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

        {/* Top Back + Clinic Header */}
        <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200 shadow-card space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                setSelectedClinicId(null);
                setFeedback(null);
              }}
              className="inline-flex items-center space-x-1.5 text-xs font-semibold text-slate-600 hover:text-teal-700 cursor-pointer self-start"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to All Clinics Activity</span>
            </button>

            {selectedClinicDetail && (
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`px-2.5 py-1 rounded-full text-xs font-bold border ${
                    !selectedClinicDetail.isVerified
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : selectedClinicDetail.isActive
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-rose-50 text-rose-700 border-rose-200'
                  }`}
                >
                  {!selectedClinicDetail.isVerified
                    ? 'Pending Verification'
                    : selectedClinicDetail.isActive
                    ? 'Active Partner Clinic'
                    : 'Paused / Suspended'}
                </span>

                {selectedClinicDetail.isVerified && (
                  <button
                    type="button"
                    disabled={toggleClinicStatusMutation.isPending}
                    onClick={() => {
                      const nextState = !selectedClinicDetail.isActive;
                      if (nextState) {
                        toggleClinicStatusMutation.mutate({
                          clinicId: selectedClinicDetail.id,
                          isActive: true,
                        });
                      } else {
                        setConfirmAction({
                          kind: 'PAUSE_CLINIC',
                          clinicId: selectedClinicDetail.id,
                          clinicName: selectedClinicDetail.name,
                          nextState: false,
                        });
                      }
                    }}
                    className={`inline-flex items-center space-x-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                      selectedClinicDetail.isActive
                        ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                        : 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" />
                    <span>{selectedClinicDetail.isActive ? 'Pause Clinic' : 'Activate Clinic'}</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {detailError ? (
            <QueryErrorBanner
              message="Could not load clinic telemetry right now."
              onRetry={() => refetchDetail()}
            />
          ) : loadingDetail || !selectedClinicDetail ? (
            <div className="text-xs text-slate-400 py-4">Loading clinic telemetry...</div>
          ) : (
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pt-2 border-t border-slate-100">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-mono font-bold text-teal-700 bg-teal-50 px-2.5 py-0.5 rounded-md border border-teal-200">
                    {selectedClinicDetail.clinicCode}
                  </span>
                  <span className="text-xs text-slate-500 font-medium">
                    {selectedClinicDetail.cityName}{selectedClinicDetail.cityState ? `, ${selectedClinicDetail.cityState}` : ''}
                  </span>
                </div>
                <h2 className="text-xl font-extrabold text-slate-900 mt-1.5">
                  {selectedClinicDetail.name}
                </h2>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 mt-1.5">
                  <span className="inline-flex items-center space-x-1">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    <span>{selectedClinicDetail.addressLine}</span>
                  </span>
                  <span className="inline-flex items-center space-x-1">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>
                      {selectedClinicDetail.openingTime} - {selectedClinicDetail.closingTime}
                    </span>
                  </span>
                  <span className="inline-flex items-center space-x-1">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    <span>{selectedClinicDetail.phone}</span>
                  </span>
                </div>
              </div>

              {/* Sub-tabs */}
              <div className="inline-flex max-w-full overflow-x-auto p-1 bg-slate-100 rounded-xl border border-slate-200 self-start md:self-auto">
                <button
                  type="button"
                  onClick={() => setDetailTab('BOOKINGS')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                    detailTab === 'BOOKINGS'
                      ? 'bg-white text-teal-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Session Bookings ({clinicAppointments.length})
                </button>
                <button
                  type="button"
                  onClick={() => setDetailTab('DOCTORS')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                    detailTab === 'DOCTORS'
                      ? 'bg-white text-teal-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Doctors &amp; Slots ({clinicDoctors.length})
                </button>
                <button
                  type="button"
                  onClick={() => setDetailTab('SETTINGS')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                    detailTab === 'SETTINGS'
                      ? 'bg-white text-teal-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Profile &amp; Staff
                </button>
              </div>
            </div>
          )}
        </div>

        {/* TAB 1: SESSION BOOKINGS */}
        {detailTab === 'BOOKINGS' && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Clinic Session Bookings</h3>
                <p className="text-xs text-slate-500">
                  All patient appointments, live queue tokens, and billing records for this clinic.
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(['ALL', 'UPCOMING', 'QUEUE', 'COMPLETED', 'CANCELLED'] as const).map((statusKey) => (
                  <button
                    key={statusKey}
                    type="button"
                    onClick={() => setBookingStatusFilter(statusKey)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                      bookingStatusFilter === statusKey
                        ? 'bg-teal-600 text-white border-teal-600'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {statusKey === 'ALL' ? 'All' : statusKey.charAt(0) + statusKey.slice(1).toLowerCase()}
                  </button>
                ))}
              </div>
            </div>

            {loadingDetail ? (
              <div className="p-8 text-center text-xs text-slate-400">
                Loading clinic session bookings...
              </div>
            ) : filteredAppointments.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500">
                No session bookings found for this filter.
              </div>
            ) : (
              <>
                {/* Mobile Card List (< md) */}
                <div className="md:hidden divide-y divide-slate-100">
                  {filteredAppointments.map((apt) => (
                    <div key={apt.id} className="p-4 space-y-2.5 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono font-bold text-slate-900">
                            {apt.appointmentNumber}
                          </span>
                          {apt.queueNumber && (
                            <span className="text-[10px] font-bold bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded">
                              Token #{apt.queueNumber}
                            </span>
                          )}
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border whitespace-nowrap ${getAptBadge(
                            apt.status
                          )}`}
                        >
                          {apt.status.replace(/_/g, ' ')}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 gap-1.5 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                        <div>
                          <span className="font-bold text-slate-900">{apt.patient?.fullName}</span>{' '}
                          <span className="text-slate-500">
                            ({apt.patient?.user?.phone || apt.patient?.user?.email})
                          </span>
                        </div>
                        <div className="text-slate-700">
                          <span className="font-semibold">{formatDoctorTitle(apt.doctor?.fullName)}</span>{' '}
                          <span className="text-teal-700">• {apt.doctor?.specialization}</span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-200/70">
                          <span className="tabular-nums">
                            {apt.slot?.slotDate} • {apt.slot?.startTime}-{apt.slot?.endTime}
                          </span>
                          {apt.invoice && (
                            <span className="font-bold text-slate-800 tabular-nums">
                              ₹{apt.invoice.totalAmount}
                            </span>
                          )}
                        </div>
                      </div>

                      {apt.status === 'BOOKED' && (
                        <button
                          type="button"
                          disabled={cancelAppointmentMutation.isPending}
                          onClick={() =>
                            setConfirmAction({
                              kind: 'CANCEL_APT',
                              appointmentId: apt.id,
                              appointmentNumber: apt.appointmentNumber,
                              patientName: apt.patient?.fullName || 'Patient',
                            })
                          }
                          className="w-full inline-flex items-center justify-center space-x-1 px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold text-xs cursor-pointer disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Cancel Session</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {/* Desktop Table (>= md) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
                      <tr>
                        <th className="p-3.5 pl-5">Appointment</th>
                        <th className="p-3.5">Patient</th>
                        <th className="p-3.5">Doctor</th>
                        <th className="p-3.5">Session Slot</th>
                        <th className="p-3.5">Status</th>
                        <th className="p-3.5">Invoice</th>
                        <th className="p-3.5 pr-5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700">
                      {filteredAppointments.map((apt) => (
                        <tr key={apt.id} className="hover:bg-slate-50/70">
                          <td className="p-3.5 pl-5 whitespace-nowrap">
                            <div className="font-mono font-bold text-slate-900">
                              {apt.appointmentNumber}
                            </div>
                            {apt.queueNumber && (
                              <span className="inline-block mt-0.5 text-[10px] font-bold bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded">
                                Token #{apt.queueNumber}
                              </span>
                            )}
                          </td>
                          <td className="p-3.5">
                            <div className="font-semibold text-slate-900">
                              {apt.patient?.fullName}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {apt.patient?.user?.phone || apt.patient?.user?.email}
                            </div>
                          </td>
                          <td className="p-3.5">
                            <div className="font-semibold text-slate-900">
                              {formatDoctorTitle(apt.doctor?.fullName)}
                            </div>
                            <div className="text-[11px] text-teal-700">
                              {apt.doctor?.specialization}
                            </div>
                          </td>
                          <td className="p-3.5 whitespace-nowrap tabular-nums">
                            <div className="font-semibold text-slate-800">{apt.slot?.slotDate}</div>
                            <div className="text-[11px] text-slate-500">
                              {apt.slot?.startTime} - {apt.slot?.endTime}
                            </div>
                          </td>
                          <td className="p-3.5 whitespace-nowrap">
                            <span
                              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border whitespace-nowrap ${getAptBadge(
                                apt.status
                              )}`}
                            >
                              {apt.status.replace(/_/g, ' ')}
                            </span>
                          </td>
                          <td className="p-3.5 whitespace-nowrap tabular-nums">
                            {apt.invoice ? (
                              <div>
                                <div className="font-bold text-slate-900">
                                  ₹{apt.invoice.totalAmount}
                                </div>
                                <div className="text-[10px] text-slate-500">{apt.invoice.status}</div>
                              </div>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="p-3.5 pr-5 text-right whitespace-nowrap">
                            {apt.status === 'BOOKED' && (
                              <button
                                type="button"
                                disabled={cancelAppointmentMutation.isPending}
                                onClick={() =>
                                  setConfirmAction({
                                    kind: 'CANCEL_APT',
                                    appointmentId: apt.id,
                                    appointmentNumber: apt.appointmentNumber,
                                    patientName: apt.patient?.fullName || 'Patient',
                                  })
                                }
                                className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold text-[11px] cursor-pointer disabled:opacity-50"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Cancel</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 2: DOCTORS & SCHEDULE SLOTS */}
        {detailTab === 'DOCTORS' && (
          <div className="space-y-5">
            {/* Assign Verified Doctor Box */}
            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center space-x-2">
                  <UserPlus className="w-4 h-4 text-teal-600" />
                  <span>Assign Verified Network Doctor to Clinic</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Link verified specialists so patients can book sessions at this clinic.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full md:w-auto">
                <select
                  value={assignDoctorId}
                  onChange={(e) => setAssignDoctorId(e.target.value)}
                  className="w-full sm:w-auto sm:min-w-[240px] px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-teal-500"
                >
                  <option value="">
                    {loadingAvailableDoctors
                      ? 'Loading verified doctors...'
                      : availableDoctors.length === 0
                      ? 'All verified doctors assigned'
                      : 'Select verified doctor...'}
                  </option>
                  {availableDoctors.map((doc: any) => (
                    <option key={doc.id} value={doc.id}>
                      {formatDoctorTitle(doc.fullName)} — {doc.specialization} (₹
                      {doc.consultationFee})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!assignDoctorId || assignDoctorMutation.isPending}
                  onClick={() =>
                    assignDoctorMutation.mutate({
                      clinicId: selectedClinicId,
                      doctorId: assignDoctorId,
                    })
                  }
                  className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-semibold shadow-sm disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  {assignDoctorMutation.isPending ? 'Assigning...' : 'Assign Doctor'}
                </button>
              </div>
            </div>

            {/* Assigned Doctors Roster */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
              <div className="p-5 border-b border-slate-100">
                <h3 className="text-base font-bold text-slate-900">
                  Assigned Specialists & Open Schedules
                </h3>
              </div>

              {loadingClinicDoctors ? (
                <div className="p-8 text-center text-xs text-slate-400">Loading clinic doctors...</div>
              ) : clinicDoctors.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  No doctors assigned to this clinic yet. Use the dropdown above to assign a verified specialist.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {clinicDoctors.map((doc: any) => (
                    <div
                      key={doc.id}
                      className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900 text-sm">
                            {formatDoctorTitle(doc.fullName)}
                          </span>
                          <span className="text-xs font-mono text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                            {doc.registrationNumber}
                          </span>
                          {!doc.isVerified ? (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800">
                              Pending Verification
                            </span>
                          ) : doc.associationActive ? (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800">
                              Active • {doc.upcomingSlotsCount} Open Slots
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600">
                              Paused at Clinic
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-600">
                          {doc.specialization} • {doc.qualifications} • Fee: ₹{doc.consultationFee}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {doc.isVerified && doc.associationActive && (
                          <button
                            type="button"
                            onClick={() => setSlotModalDoctor(doc)}
                            className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white shadow-sm cursor-pointer"
                          >
                            <Calendar className="w-3.5 h-3.5" />
                            <span>Publish Schedule</span>
                          </button>
                        )}

                        {doc.isVerified && (
                          <button
                            type="button"
                            disabled={toggleDoctorStatusMutation.isPending}
                            onClick={() =>
                              toggleDoctorStatusMutation.mutate({
                                clinicId: selectedClinicId,
                                doctorId: doc.id,
                                isActive: !doc.associationActive,
                              })
                            }
                            className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 cursor-pointer"
                          >
                            <Power className="w-3.5 h-3.5" />
                            <span>{doc.associationActive ? 'Pause' : 'Activate'}</span>
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={removeDoctorMutation.isPending}
                          onClick={() =>
                            setConfirmAction({
                              kind: 'REMOVE_DOCTOR',
                              clinicId: selectedClinicId,
                              doctorId: doc.id,
                              doctorName: formatDoctorTitle(doc.fullName),
                            })
                          }
                          className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: CLINIC PROFILE, STAFF & OPERATIONAL SETTINGS */}
        {detailTab === 'SETTINGS' && selectedClinicDetail && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const services = settingsForm.servicesText
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean);
                updateClinicSettingsMutation.mutate({
                  clinicId: selectedClinicId,
                  payload: {
                    name: settingsForm.name,
                    phone: settingsForm.phone,
                    email: settingsForm.email || null,
                    addressLine: settingsForm.addressLine,
                    openingTime: settingsForm.openingTime,
                    closingTime: settingsForm.closingTime,
                    services,
                  },
                });
              }}
              className="lg:col-span-7 bg-white rounded-2xl p-6 border border-slate-200 shadow-card space-y-4"
            >
              <div className="flex items-center space-x-2 border-b border-slate-100 pb-3">
                <Settings className="w-4 h-4 text-teal-600" />
                <h3 className="text-base font-bold text-slate-900">
                  Manage Clinic Profile & Hours
                </h3>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  Clinic Name
                </label>
                <input
                  type="text"
                  required
                  value={settingsForm.name}
                  onChange={(e) => setSettingsForm({ ...settingsForm, name: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Clinic Phone
                  </label>
                  <input
                    type="text"
                    required
                    value={settingsForm.phone}
                    onChange={(e) => setSettingsForm({ ...settingsForm, phone: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Clinic Email
                  </label>
                  <input
                    type="email"
                    value={settingsForm.email}
                    onChange={(e) => setSettingsForm({ ...settingsForm, email: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  Street Address
                </label>
                <input
                  type="text"
                  required
                  value={settingsForm.addressLine}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, addressLine: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Opening Time
                  </label>
                  <input
                    type="time"
                    value={settingsForm.openingTime}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, openingTime: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Closing Time
                  </label>
                  <input
                    type="time"
                    value={settingsForm.closingTime}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, closingTime: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  Services Offered (comma-separated)
                </label>
                <input
                  type="text"
                  value={settingsForm.servicesText}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, servicesText: e.target.value })
                  }
                  placeholder="General Medicine, X-Ray, Blood Tests, ECG"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                />
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={updateClinicSettingsMutation.isPending}
                  className="px-5 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold shadow-sm cursor-pointer"
                >
                  {updateClinicSettingsMutation.isPending ? 'Saving...' : 'Save Clinic Changes'}
                </button>
              </div>
            </form>

            {/* Staff / Clinic Admins Card */}
            <div className="lg:col-span-5 bg-white rounded-2xl p-6 border border-slate-200 shadow-card space-y-4">
              <div className="flex items-center space-x-2 border-b border-slate-100 pb-3">
                <Users className="w-4 h-4 text-teal-600" />
                <h3 className="text-base font-bold text-slate-900">
                  Authorized Clinic Staff & Admins
                </h3>
              </div>

              {selectedClinicDetail.staff?.length === 0 ? (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
                  No Clinic Admin or staff login accounts are assigned to this clinic yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {selectedClinicDetail.staff.map((st: any) => (
                    <div
                      key={st.id}
                      className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900">{st.fullName}</span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-100 text-teal-800">
                          {st.role}
                        </span>
                      </div>
                      <div className="text-slate-500">{st.designation}</div>
                      <div className="pt-1 flex flex-wrap gap-3 text-slate-600">
                        {st.email && (
                          <span className="inline-flex items-center space-x-1">
                            <Mail className="w-3 h-3" />
                            <span>{st.email}</span>
                          </span>
                        )}
                        <span className="inline-flex items-center space-x-1">
                          <Phone className="w-3 h-3" />
                          <span>{st.phone}</span>
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Modal: Publish Multi-Day Slots for Selected Doctor */}
        {slotModalDoctor && (
          <div
            onClick={() => {
              if (!publishBatchSlotsMutation.isPending) {
                setSlotModalDoctor(null);
                setSlotModalError(null);
              }
            }}
            className="fixed inset-0 z-50 !m-0 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl max-w-md w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Publish Consultation Schedule</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Generate open booking slots for{' '}
                    <strong>{formatDoctorTitle(slotModalDoctor.fullName)}</strong> at{' '}
                    <strong>{selectedClinicDetail?.name}</strong>.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={publishBatchSlotsMutation.isPending}
                  onClick={() => {
                    setSlotModalDoctor(null);
                    setSlotModalError(null);
                  }}
                  aria-label="Close publish schedule modal"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {slotModalError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center space-x-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
                  <span>{slotModalError}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    min={getTodayIST()}
                    value={batchSlotForm.startDate}
                    onChange={(e) =>
                      setBatchSlotForm({ ...batchSlotForm, startDate: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Days
                  </label>
                  <select
                    value={batchSlotForm.days}
                    onChange={(e) =>
                      setBatchSlotForm({ ...batchSlotForm, days: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  >
                    <option value={1}>1 Day</option>
                    <option value={3}>3 Days</option>
                    <option value={5}>5 Days</option>
                    <option value={7}>7 Days</option>
                    <option value={14}>14 Days</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    From
                  </label>
                  <input
                    type="time"
                    value={batchSlotForm.startTime}
                    onChange={(e) =>
                      setBatchSlotForm({ ...batchSlotForm, startTime: e.target.value })
                    }
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Until
                  </label>
                  <input
                    type="time"
                    value={batchSlotForm.endTime}
                    onChange={(e) =>
                      setBatchSlotForm({ ...batchSlotForm, endTime: e.target.value })
                    }
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Slot Size
                  </label>
                  <select
                    value={batchSlotForm.slotDurationMinutes}
                    onChange={(e) =>
                      setBatchSlotForm({
                        ...batchSlotForm,
                        slotDurationMinutes: Number(e.target.value),
                      })
                    }
                    className="w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                  >
                    <option value={15}>15 min</option>
                    <option value={20}>20 min</option>
                    <option value={30}>30 min</option>
                    <option value={45}>45 min</option>
                    <option value={60}>60 min</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end space-x-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={publishBatchSlotsMutation.isPending}
                  onClick={() => {
                    setSlotModalDoctor(null);
                    setSlotModalError(null);
                  }}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 rounded-xl text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={publishBatchSlotsMutation.isPending}
                  onClick={() =>
                    publishBatchSlotsMutation.mutate({
                      clinicId: selectedClinicId,
                      doctorId: slotModalDoctor.id,
                      payload: batchSlotForm,
                    })
                  }
                  className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-semibold shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {publishBatchSlotsMutation.isPending ? 'Publishing...' : 'Publish Schedule'}
                </button>
              </div>
            </div>
          </div>
        )}
        <ConfirmModal
          isOpen={Boolean(confirmAction)}
          title={
            confirmAction?.kind === 'PAUSE_CLINIC'
              ? 'Pause Partner Clinic?'
              : confirmAction?.kind === 'CANCEL_APT'
              ? 'Cancel Booked Session?'
              : 'Remove Doctor from Clinic?'
          }
          message={
            confirmAction?.kind === 'PAUSE_CLINIC'
              ? `Pause "${confirmAction.clinicName}"? Patients will no longer see it for new bookings until reactivated.`
              : confirmAction?.kind === 'CANCEL_APT'
              ? `Cancel session ${confirmAction.appointmentNumber} for ${confirmAction.patientName} and release the slot?`
              : `Remove ${confirmAction?.doctorName || 'this doctor'} from this clinic roster?`
          }
          confirmLabel={
            confirmAction?.kind === 'PAUSE_CLINIC'
              ? 'Pause Clinic'
              : confirmAction?.kind === 'CANCEL_APT'
              ? 'Cancel Session'
              : 'Remove Doctor'
          }
          tone="danger"
          isPending={
            toggleClinicStatusMutation.isPending ||
            cancelAppointmentMutation.isPending ||
            removeDoctorMutation.isPending
          }
          onCancel={() => setConfirmAction(null)}
          onConfirm={() => {
            if (!confirmAction) return;
            const onDone = { onSettled: () => setConfirmAction(null) };
            if (confirmAction.kind === 'PAUSE_CLINIC') {
              toggleClinicStatusMutation.mutate(
                { clinicId: confirmAction.clinicId, isActive: confirmAction.nextState },
                onDone
              );
            } else if (confirmAction.kind === 'CANCEL_APT') {
              cancelAppointmentMutation.mutate(confirmAction.appointmentId, onDone);
            } else if (confirmAction.kind === 'REMOVE_DOCTOR') {
              removeDoctorMutation.mutate(
                { clinicId: confirmAction.clinicId, doctorId: confirmAction.doctorId },
                onDone
              );
            }
          }}
        />
      </div>
    );
  }

  // =========================================================================
  // DIRECTORY VIEW: ALL CLINICS ACTIVITY OVERVIEW
  // =========================================================================
  return (
    <div className="space-y-6">
      {activityError && (
        <QueryErrorBanner
          message="Unable to load network clinic activity telemetry."
          onRetry={() => refetch()}
        />
      )}

      {feedback && (
        <div
          className={`p-4 rounded-xl border flex items-center justify-between text-xs font-semibold ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span>{feedback.message}</span>
          <button type="button" onClick={() => setFeedback(null)} className="underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Metrics Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-card">
          <div className="text-xs text-slate-500 font-semibold">Active Partner Clinics</div>
          <div className="text-2xl font-extrabold text-teal-700 mt-1 tabular-nums">
            {summary.activeClinics ?? 0}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {summary.pausedClinics ?? 0} paused • {summary.pendingClinics ?? 0} pending
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-card">
          <div className="text-xs text-slate-500 font-semibold">Clinics With Bookings</div>
          <div className="text-2xl font-extrabold text-indigo-600 mt-1 tabular-nums">
            {summary.clinicsWithBookings ?? 0}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            Out of {summary.totalClinics ?? 0} total clinics
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-card">
          <div className="text-xs text-slate-500 font-semibold">Total Session Bookings</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
            {summary.totalBookings ?? 0}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {summary.liveQueueCount ?? 0} in live queue • {summary.completedCount ?? 0} completed
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-card">
          <div className="text-xs text-slate-500 font-semibold">Open Consultation Slots</div>
          <div className="text-2xl font-extrabold text-emerald-600 mt-1 tabular-nums">
            {summary.upcomingOpenSlots ?? 0}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Across upcoming schedules</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-card">
          <div className="text-xs text-slate-500 font-semibold">Invoiced Session Volume</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1 inline-flex items-center tabular-nums">
            <IndianRupee className="w-5 h-5 mr-0.5 text-slate-500" />
            {summary.totalRevenueInvoiced ?? 0}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Excludes cancelled sessions</div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col lg:flex-row gap-3">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search clinic by name, code, city, or clinic admin..."
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium"
          >
            <option value="">All Cities</option>
            {cityOptions.map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
          </select>

          <select
            value={activityFilter}
            onChange={(e) => setActivityFilter(e.target.value as any)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium"
          >
            <option value="ALL">All Clinics ({clinics.length})</option>
            <option value="HAS_BOOKINGS">Has Session Bookings</option>
            <option value="HAS_SLOTS">Has Open Slots</option>
            <option value="NO_DOCTORS">Needs Doctors Assigned</option>
            <option value="PAUSED">Paused / Inactive</option>
          </select>

          <button
            type="button"
            onClick={() => refetch()}
            className="inline-flex items-center space-x-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 rounded-xl text-xs font-semibold text-slate-700 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Clinics Activity Directory */}
      {isLoading ? (
        <div className="p-8 text-center text-slate-400 text-sm">Loading clinic activity telemetry...</div>
      ) : filteredClinics.length === 0 ? (
        <div className="p-10 text-center bg-white rounded-2xl border border-slate-200 text-xs text-slate-500">
          No clinics match your selected filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-5">
          {filteredClinics.map((clinic) => (
            <div
              key={clinic.id}
              className="bg-white rounded-2xl p-5 border border-slate-200 shadow-card hover:border-teal-400 transition-all flex flex-col justify-between space-y-4"
            >
              <div className="space-y-3">
                {/* Top row: Code + Name + Status */}
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center space-x-2">
                      <span className="text-[11px] font-bold font-mono text-teal-700 bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                        {clinic.clinicCode}
                      </span>
                      <span className="text-xs text-slate-500 font-medium">{clinic.cityName}</span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 mt-1">{clinic.name}</h3>
                    <p className="text-xs text-slate-500">
                      {clinic.addressLine} • {clinic.openingTime} - {clinic.closingTime}
                    </p>
                  </div>

                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold border whitespace-nowrap ${
                      !clinic.isVerified
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : clinic.isActive
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-rose-50 text-rose-700 border-rose-200'
                    }`}
                  >
                    {!clinic.isVerified
                      ? 'Pending Approval'
                      : clinic.isActive
                      ? 'Active'
                      : 'Paused'}
                  </span>
                </div>

                {/* Operational Activity Counters */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center bg-slate-50 p-3 rounded-xl border border-slate-200/70">
                  <div>
                    <div className="text-[10px] font-semibold text-slate-400 uppercase">Bookings</div>
                    <div className="text-sm font-extrabold text-slate-900">
                      {clinic.totalBookings}
                    </div>
                    <div className="text-[10px] text-blue-700 font-medium">
                      {clinic.upcomingBookedCount} upcoming
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold text-slate-400 uppercase">Queue</div>
                    <div className="text-sm font-extrabold text-amber-700">
                      {clinic.liveQueueCount}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {clinic.completedCount} done
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold text-slate-400 uppercase">Doctors</div>
                    <div className="text-sm font-extrabold text-slate-900">
                      {clinic.activeVerifiedDoctorsCount}
                    </div>
                    <div className="text-[10px] text-emerald-700 font-medium">
                      {clinic.upcomingOpenSlotsCount} slots
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold text-slate-400 uppercase">Volume</div>
                    <div className="text-sm font-extrabold text-slate-900">
                      ₹{clinic.totalRevenue}
                    </div>
                    <div className="text-[10px] text-slate-500">Invoiced</div>
                  </div>
                </div>

                {/* Admin & Last Activity Footer */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px] text-slate-500">
                  <div>
                    {clinic.primaryAdmin ? (
                      <span>
                        Admin: <strong className="text-slate-700">{clinic.primaryAdmin.fullName}</strong> (
                        {clinic.primaryAdmin.email || clinic.primaryAdmin.phone})
                      </span>
                    ) : (
                      <span className="text-amber-700">No clinic admin account linked</span>
                    )}
                  </div>
                  <div>
                    {clinic.lastBookedAt
                      ? `Last booking: ${new Date(clinic.lastBookedAt).toLocaleDateString()}`
                      : 'No session bookings yet'}
                  </div>
                </div>
              </div>

              {/* Actions Row */}
              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                {clinic.isVerified ? (
                  <button
                    type="button"
                    disabled={toggleClinicStatusMutation.isPending}
                    onClick={() => {
                      const nextState = !clinic.isActive;
                      if (nextState) {
                        toggleClinicStatusMutation.mutate({
                          clinicId: clinic.id,
                          isActive: true,
                        });
                      } else {
                        setConfirmAction({
                          kind: 'PAUSE_CLINIC',
                          clinicId: clinic.id,
                          clinicName: clinic.name,
                          nextState: false,
                        });
                      }
                    }}
                    className={`inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                      clinic.isActive
                        ? 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200'
                        : 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" />
                    <span>{clinic.isActive ? 'Pause Clinic' : 'Activate Clinic'}</span>
                  </button>
                ) : (
                  <span className="text-[11px] font-semibold text-amber-700">
                    Approve in Pending Approvals first
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setSelectedClinicId(clinic.id);
                    setDetailTab('BOOKINGS');
                  }}
                  className="inline-flex items-center space-x-1.5 px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-semibold shadow-sm cursor-pointer"
                >
                  <Activity className="w-3.5 h-3.5" />
                  <span>Inspect Activity & Manage</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(confirmAction && confirmAction.kind === 'PAUSE_CLINIC')}
        title="Pause Partner Clinic?"
        message={`Pause "${confirmAction?.kind === 'PAUSE_CLINIC' ? confirmAction.clinicName : ''}"? Patients will no longer see it for new bookings until reactivated.`}
        confirmLabel="Pause Clinic"
        tone="danger"
        isPending={toggleClinicStatusMutation.isPending}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => {
          if (confirmAction?.kind === 'PAUSE_CLINIC') {
            toggleClinicStatusMutation.mutate(
              { clinicId: confirmAction.clinicId, isActive: confirmAction.nextState },
              { onSettled: () => setConfirmAction(null) }
            );
          }
        }}
      />
    </div>
  );
};
