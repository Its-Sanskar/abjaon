import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { getSocket } from '../../services/socket';
import { TeleConsultVideoRoom } from '../../components/consultation/TeleConsultVideoRoom';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { QueryErrorBanner } from '../../components/ui/QueryErrorBanner';
import { getClinicTodayDate } from '../../utils/date';
import {
  Users,
  Clock,
  CheckCircle,
  FileUp,
  UserPlus,
  Calendar,
  Upload,
  AlertCircle,
  Stethoscope,
  Plus,
  Mail,
  Phone,
  Trash2,
  Power,
  X,
  Loader2,
  ArrowRight,
  Search,
  Building2,
  Video,
  FileText,
  Download,
} from 'lucide-react';
import { AppointmentStatus, DiagnosticStatus } from '../../../shared/enums';

type ClinicView = 'OVERVIEW' | 'QUEUE' | 'DIAGNOSTICS' | 'DOCTORS';
type QueueFilter = 'ALL' | 'TODAY' | 'UPCOMING' | 'BOOKED' | 'WAITING' | 'IN_CONSULT' | 'COMPLETED';
type DoctorFilter = 'ALL' | 'VERIFIED' | 'PENDING';

export const ClinicDashboard: React.FC = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();

  // Live Clinic Video Booth & Incoming Call state
  const [activeBoothCall, setActiveBoothCall] = useState<any>(null);
  const [incomingCall, setIncomingCall] = useState<any>(null);

  const currentView: ClinicView = location.pathname.includes('/clinic/doctors')
    ? 'DOCTORS'
    : location.pathname.includes('/clinic/diagnostics')
    ? 'DIAGNOSTICS'
    : location.pathname.includes('/clinic/queue')
    ? 'QUEUE'
    : 'OVERVIEW';

  // Filters & search
  const [queueFilter, setQueueFilter] = useState<QueueFilter>('ALL');
  const [queueSearch, setQueueSearch] = useState('');
  const [doctorFilter, setDoctorFilter] = useState<DoctorFilter>('ALL');
  const [doctorSearch, setDoctorSearch] = useState('');

  // Modals state
  const [walkInModalOpen, setWalkInModalOpen] = useState(false);
  const [checkInModalData, setCheckInModalData] = useState<any>(null);
  const [uploadReportData, setUploadReportData] = useState<any>(null);
  const [addDoctorModalOpen, setAddDoctorModalOpen] = useState(false);
  const [addDoctorMode, setAddDoctorMode] = useState<'ASSIGN' | 'REGISTER'>('ASSIGN');
  const [slotModalDoctor, setSlotModalDoctor] = useState<any>(null);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );
  const [doctorModalError, setDoctorModalError] = useState<string | null>(null);
  const [walkInModalError, setWalkInModalError] = useState<string | null>(null);
  const [walkInAssignAfterSave, setWalkInAssignAfterSave] = useState(false);
  const [checkInModalError, setCheckInModalError] = useState<string | null>(null);
  const [slotModalError, setSlotModalError] = useState<string | null>(null);
  const [confirmRemoveDoctor, setConfirmRemoveDoctor] = useState<{ id: string; name: string } | null>(null);
  const [reportFile, setReportFile] = useState<File | null>(null);
  const [uploadModalError, setUploadModalError] = useState<string | null>(null);
  const [downloadingReportId, setDownloadingReportId] = useState<string | null>(null);

  // Form states
  const [walkInForm, setWalkInForm] = useState({
    fullName: '',
    phone: '',
    age: 35,
    gender: 'MALE',
    address: '',
    emergencyContact: '',
  });

  const [vitalsForm, setVitalsForm] = useState({
    bp: '120/80',
    pulse: 74,
    temperature: '98.6 F',
    spo2: 98,
    weightKg: 68,
  });

  const [reportForm, setReportForm] = useState({
    testName: '',
    testType: 'IMAGING',
    fileName: '',
    technicianNotes: '',
  });

  const [selectedExistingDoctorId, setSelectedExistingDoctorId] = useState('');

  const [newDoctorForm, setNewDoctorForm] = useState({
    fullName: '',
    registrationNumber: '',
    medicalCouncil: 'State Medical Council / NMC',
    qualifications: '',
    specialization: 'General Physician',
    experienceYears: 5,
    consultationFee: 300,
    phone: '',
    email: '',
    password: '',
    bio: '',
  });

  const [slotMode, setSlotMode] = useState<'single' | 'batch'>('batch');
  const [slotForm, setSlotForm] = useState({
    slotDate: getClinicTodayDate(),
    startTime: '10:00',
    endTime: '10:30',
  });
  const [batchSlotForm, setBatchSlotForm] = useState({
    startDate: getClinicTodayDate(),
    days: 5,
    startTime: '09:00',
    endTime: '13:00',
    slotDurationMinutes: 30,
  });

  // 1. Fetch Today's & Upcoming Appointments & Queue
  const { data: todayData, isLoading, isError: queueError, refetch: refetchQueue } = useQuery({
    queryKey: ['clinic-today-ops'],
    queryFn: async () => {
      const res: any = await api.get('/clinic-operations/today');
      return res?.data || { summary: {}, appointments: [] };
    },
    refetchInterval: 5000,
  });

  // 2. Fetch Clinic Diagnostic Orders
  const {
    data: diagnosticOrdersData,
    isLoading: loadingDiagnostics,
    isError: diagnosticsError,
    refetch: refetchDiagnostics,
  } = useQuery({
    queryKey: ['clinic-diagnostic-orders'],
    queryFn: async () => {
      const res: any = await api.get('/diagnostics/clinic-orders');
      return res?.data || [];
    },
    refetchInterval: 5000,
  });

  // 3. Fetch Clinic Doctors
  const {
    data: clinicDoctorsData,
    isLoading: loadingDoctors,
    isError: doctorsError,
    refetch: refetchDoctors,
  } = useQuery({
    queryKey: ['clinic-doctors'],
    queryFn: async () => {
      const res: any = await api.get('/clinic-operations/doctors');
      return res?.data || [];
    },
    refetchInterval: 8000,
  });

  // 4. Fetch Available Verified Network Doctors
  const { data: availableDoctorsData, isLoading: loadingAvailableDoctors } = useQuery({
    queryKey: ['clinic-available-doctors'],
    queryFn: async () => {
      const res: any = await api.get('/clinic-operations/available-doctors');
      return res?.data || [];
    },
    enabled: addDoctorModalOpen,
  });

  // Subscribe to Socket.IO clinic room for instant doctor incoming call & queue updates
  useEffect(() => {
    if (!user?.clinicId) return;
    const socket = getSocket();
    const joinClinicRoom = () => {
      socket.emit('join_clinic_room', user.clinicId);
    };
    joinClinicRoom();

    const handleCallStarted = (payload: any) => {
      setIncomingCall(payload);
      queryClient.invalidateQueries({ queryKey: ['clinic-today-ops'] });
    };

    const handleCallEnded = (payload: any) => {
      setIncomingCall((prev: any) => (prev?.appointmentId === payload?.appointmentId ? null : prev));
      setActiveBoothCall((prev: any) => (prev?.id === payload?.appointmentId ? null : prev));
      queryClient.invalidateQueries({ queryKey: ['clinic-today-ops'] });
    };

    const handleQueueUpdated = () => {
      queryClient.invalidateQueries({ queryKey: ['clinic-today-ops'] });
      queryClient.invalidateQueries({ queryKey: ['clinic-diagnostic-orders'] });
    };

    socket.on('connect', joinClinicRoom);
    socket.on('consultation:call_started', handleCallStarted);
    socket.on('consultation:call_ended', handleCallEnded);
    socket.on('queue:updated', handleQueueUpdated);

    return () => {
      socket.off('connect', joinClinicRoom);
      socket.off('consultation:call_started', handleCallStarted);
      socket.off('consultation:call_ended', handleCallEnded);
      socket.off('queue:updated', handleQueueUpdated);
    };
  }, [user?.clinicId, queryClient]);

  useEffect(() => {
    const anyModalOpen =
      walkInModalOpen || Boolean(checkInModalData) || addDoctorModalOpen || Boolean(slotModalDoctor);
    if (!anyModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (slotModalDoctor) {
        setSlotModalDoctor(null);
        setSlotModalError(null);
      } else if (addDoctorModalOpen) {
        setAddDoctorModalOpen(false);
        setDoctorModalError(null);
      } else if (checkInModalData) {
        setCheckInModalData(null);
        setCheckInModalError(null);
      } else if (walkInModalOpen) {
        setWalkInModalOpen(false);
        setWalkInModalError(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [walkInModalOpen, checkInModalData, addDoctorModalOpen, slotModalDoctor]);

  const appointments: any[] = todayData?.appointments || [];
  const summary = todayData?.summary || {};
  const todayStr: string = summary.todayStr || new Date().toLocaleDateString('en-CA');
  const todayBookingsCount = appointments.filter((a) => a.slot?.slotDate === todayStr).length;
  const upcomingBookingsCount = appointments.filter((a) => a.slot && a.slot.slotDate > todayStr).length;
  const diagnosticOrders: any[] = diagnosticOrdersData || [];
  const pendingDiagnostics = diagnosticOrders.filter(
    (o) =>
      o.status === DiagnosticStatus.REQUESTED ||
      o.status === DiagnosticStatus.SAMPLE_COLLECTED ||
      o.status === DiagnosticStatus.IN_PROGRESS
  );
  const completedDiagnostics = diagnosticOrders.filter(
    (o) => o.status === DiagnosticStatus.COMPLETED || Boolean(o.report)
  );
  const clinicDoctors: any[] = clinicDoctorsData || [];
  const availableDoctors: any[] = availableDoctorsData || [];

  const activeDoctorsCount = clinicDoctors.filter((d) => d.isVerified && d.associationActive).length;
  const pendingDoctorsCount = clinicDoctors.filter((d) => !d.isVerified).length;
  const totalOpenSlotsCount = clinicDoctors.reduce(
    (acc, d) => acc + (d.upcomingSlotsCount || 0),
    0
  );

  // Filtered appointments for Live Queue view
  const filteredAppointments = appointments.filter((apt) => {
    const matchesFilter =
      queueFilter === 'ALL'
        ? true
        : queueFilter === 'TODAY'
        ? apt.slot?.slotDate === todayStr
        : queueFilter === 'UPCOMING'
        ? Boolean(apt.slot?.slotDate && apt.slot.slotDate > todayStr)
        : queueFilter === 'BOOKED'
        ? apt.status === AppointmentStatus.BOOKED
        : queueFilter === 'WAITING'
        ? apt.status === AppointmentStatus.WAITING || apt.status === AppointmentStatus.CHECKED_IN
        : queueFilter === 'IN_CONSULT'
        ? apt.status === AppointmentStatus.CONSULTATION_STARTED ||
          apt.status === AppointmentStatus.DOCTOR_CONNECTED
        : apt.status === AppointmentStatus.COMPLETED;

    const q = queueSearch.trim().toLowerCase();
    const matchesSearch =
      !q ||
      apt.patient?.fullName?.toLowerCase().includes(q) ||
      apt.patient?.user?.phone?.toLowerCase().includes(q) ||
      apt.doctor?.fullName?.toLowerCase().includes(q);

    return matchesFilter && matchesSearch;
  });

  // Filtered doctors for Clinic Doctors view
  const filteredDoctors = clinicDoctors.filter((doc) => {
    const matchesTab =
      doctorFilter === 'ALL'
        ? true
        : doctorFilter === 'VERIFIED'
        ? doc.isVerified
        : !doc.isVerified;

    const q = doctorSearch.trim().toLowerCase();
    const matchesSearch =
      !q ||
      doc.fullName?.toLowerCase().includes(q) ||
      doc.specialization?.toLowerCase().includes(q) ||
      doc.registrationNumber?.toLowerCase().includes(q);

    return matchesTab && matchesSearch;
  });

  // Mutations
  const walkInMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res: any = await api.post('/clinic-operations/walk-in', payload);
      return res?.data;
    },
    onSuccess: (data) => {
      const patient = data?.patient;
      setWalkInModalError(null);
      setWalkInModalOpen(false);
      setWalkInForm({
        fullName: '',
        phone: '',
        age: 35,
        gender: 'MALE',
        address: '',
        emergencyContact: '',
      });
      queryClient.invalidateQueries({ queryKey: ['clinic-today-ops'] });
      if (walkInAssignAfterSave && patient?.id) {
        setWalkInAssignAfterSave(false);
        navigate(
          `/patient/book?patientId=${patient.id}&patientName=${encodeURIComponent(patient.fullName || '')}`
        );
        return;
      }
      setWalkInAssignAfterSave(false);
      setFeedback({
        type: 'success',
        message: `Walk-in patient ${patient?.fullName || ''} registered! Assign a doctor slot from Walk-In Booking so they appear in Live Queue.`,
      });
    },
    onError: (err: any) => {
      setWalkInAssignAfterSave(false);
      setWalkInModalError(err?.message || 'Failed to register walk-in patient.');
    },
  });

  const checkInMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res: any = await api.post('/clinic-operations/check-in', payload);
      return res?.data;
    },
    onSuccess: (data) => {
      setCheckInModalError(null);
      setFeedback({
        type: 'success',
        message: `Patient checked in! Assigned Queue Token #${data.queueToken}`,
      });
      setCheckInModalData(null);
      queryClient.invalidateQueries({ queryKey: ['clinic-today-ops'] });
    },
    onError: (err: any) => {
      setCheckInModalError(err?.message || 'Failed to check in patient.');
    },
  });

  const uploadReportMutation = useMutation({
    mutationFn: async (payload: {
      diagnosticRequestId: string;
      testName: string;
      testType: string;
      fileName: string;
      technicianNotes: string;
      file: File;
    }) => {
      const formData = new FormData();
      formData.append('diagnosticRequestId', payload.diagnosticRequestId);
      formData.append('testName', payload.testName);
      formData.append('testType', payload.testType);
      if (payload.fileName) {
        formData.append('fileName', payload.fileName);
      }
      if (payload.technicianNotes) {
        formData.append('technicianNotes', payload.technicianNotes);
      }
      formData.append('file', payload.file);

      const res: any = await api.post('/diagnostics/upload-report', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return res?.data;
    },
    onSuccess: (data) => {
      setFeedback({
        type: 'success',
        message: `Diagnostic report "${data?.originalFileName || 'Report'}" uploaded securely (${
          data?.storageProvider === 'cloudinary' ? 'Cloudinary Private' : 'Encrypted Storage'
        })! Notified patient and doctor.`,
      });
      setUploadReportData(null);
      setReportFile(null);
      setUploadModalError(null);
      queryClient.invalidateQueries({ queryKey: ['clinic-today-ops'] });
      queryClient.invalidateQueries({ queryKey: ['clinic-diagnostic-orders'] });
    },
    onError: (err: any) => {
      setUploadModalError(err?.message || 'Failed to upload diagnostic report.');
    },
  });

  const handleViewClinicReport = async (reportId: string) => {
    try {
      setDownloadingReportId(reportId);
      const res: any = await api.get(`/diagnostics/reports/${reportId}/download`);
      if (res?.data?.signedDownloadUrl) {
        window.open(res.data.signedDownloadUrl, '_blank', 'noopener,noreferrer');
      } else {
        setFeedback({ type: 'error', message: 'Report signed download URL unavailable.' });
      }
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.message || 'Unable to download this diagnostic report.',
      });
    } finally {
      setDownloadingReportId(null);
    }
  };

  const assignDoctorMutation = useMutation({
    mutationFn: async (doctorId: string) => {
      const res: any = await api.post('/clinic-operations/doctors/assign', { doctorId });
      return res?.data;
    },
    onSuccess: (data) => {
      setFeedback({
        type: 'success',
        message: data?.message || 'Doctor assigned to clinic successfully!',
      });
      setAddDoctorModalOpen(false);
      setDoctorModalError(null);
      setSelectedExistingDoctorId('');
      queryClient.invalidateQueries({ queryKey: ['clinic-doctors'] });
      queryClient.invalidateQueries({ queryKey: ['clinic-available-doctors'] });
    },
    onError: (err: any) => {
      const msg = err?.message || 'Failed to assign doctor.';
      setDoctorModalError(msg);
      setFeedback({ type: 'error', message: msg });
    },
  });

  const registerDoctorMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res: any = await api.post('/clinic-operations/doctors', payload);
      return res?.data;
    },
    onSuccess: (data) => {
      setFeedback({
        type: 'success',
        message:
          data?.message ||
          'Doctor application submitted and linked to your clinic! Active once verified by Master Admin.',
      });
      setAddDoctorModalOpen(false);
      setDoctorModalError(null);
      setNewDoctorForm({
        fullName: '',
        registrationNumber: '',
        medicalCouncil: 'State Medical Council / NMC',
        qualifications: '',
        specialization: 'General Physician',
        experienceYears: 5,
        consultationFee: 300,
        phone: '',
        email: '',
        password: '',
        bio: '',
      });
      queryClient.invalidateQueries({ queryKey: ['clinic-doctors'] });
    },
    onError: (err: any) => {
      const detailMsg =
        err?.details && Array.isArray(err.details)
          ? err.details.map((d: any) => d.message).join(' • ')
          : err?.message;
      const msg = detailMsg || 'Failed to register clinic doctor.';
      setDoctorModalError(msg);
      setFeedback({ type: 'error', message: msg });
    },
  });

  const toggleDoctorMutation = useMutation({
    mutationFn: async ({ doctorId, isActive }: { doctorId: string; isActive: boolean }) => {
      const res: any = await api.patch(`/clinic-operations/doctors/${doctorId}/status`, { isActive });
      return res?.data;
    },
    onSuccess: (data) => {
      setFeedback({ type: 'success', message: data?.message || 'Doctor status updated.' });
      queryClient.invalidateQueries({ queryKey: ['clinic-doctors'] });
    },
    onError: (err: any) => {
      setFeedback({ type: 'error', message: err?.message || 'Failed to update doctor status.' });
    },
  });

  const removeDoctorMutation = useMutation({
    mutationFn: async (doctorId: string) => {
      const res: any = await api.delete(`/clinic-operations/doctors/${doctorId}`);
      return res?.data;
    },
    onSuccess: (data) => {
      setFeedback({ type: 'success', message: data?.message || 'Doctor removed from clinic.' });
      queryClient.invalidateQueries({ queryKey: ['clinic-doctors'] });
      queryClient.invalidateQueries({ queryKey: ['clinic-available-doctors'] });
    },
    onError: (err: any) => {
      setFeedback({ type: 'error', message: err?.message || 'Failed to remove doctor.' });
    },
  });

  const openCheckInModal = (apt: any) => {
    setCheckInModalError(null);
    setVitalsForm({
      bp: '120/80',
      pulse: 74,
      temperature: '98.6 F',
      spo2: 98,
      weightKg: 68,
    });
    setCheckInModalData(apt);
  };

  const closeBoothCallModal = async () => {
    if (!activeBoothCall) return;
    const targetId = activeBoothCall.id;
    setActiveBoothCall(null);
    try {
      await api.post(`/consultations/${targetId}/end-call`);
    } catch {
      // ignore if session already ended
    }
  };

  const createSlotMutation = useMutation({
    mutationFn: async ({
      doctorId,
      mode,
      payload,
    }: {
      doctorId: string;
      mode: 'single' | 'batch';
      payload: any;
    }) => {
      const endpoint =
        mode === 'batch'
          ? `/clinic-operations/doctors/${doctorId}/slots/batch`
          : `/clinic-operations/doctors/${doctorId}/slots`;
      const res: any = await api.post(endpoint, payload);
      return res?.data;
    },
    onSuccess: (data) => {
      setSlotModalError(null);
      setFeedback({ type: 'success', message: data?.message || 'Consultation slot(s) published.' });
      setSlotModalDoctor(null);
      queryClient.invalidateQueries({ queryKey: ['clinic-doctors'] });
      queryClient.invalidateQueries({ queryKey: ['available-slots'] });
      queryClient.invalidateQueries({ queryKey: ['clinics-booking-all'] });
    },
    onError: (err: any) => {
      setSlotModalError(err?.message || 'Failed to publish consultation slot(s).');
    },
  });

  const formatDoctorName = (name?: string) =>
    !name ? 'Doctor' : name.startsWith('Dr.') ? name : `Dr. ${name}`;

  const viewHeaderMeta: Record<ClinicView, { title: string; subtitle: string }> = {
    OVERVIEW: {
      title: 'Clinic Operations Desk',
      subtitle: 'Real-time overview of patient bookings, waiting queue, clinic doctors, and diagnostics.',
    },
    QUEUE: {
      title: 'Live Patient Queue & Vitals',
      subtitle: 'Check in arriving patients, record vital signs, issue queue tokens, and track live encounters.',
    },
    DIAGNOSTICS: {
      title: 'Diagnostics & Lab Reports Desk',
      subtitle: 'Manage pending diagnostic test orders and publish verified reports to doctors and patients.',
    },
    DOCTORS: {
      title: 'Clinic Doctors & Consultation Roster',
      subtitle: 'Assign verified network specialists, onboard clinic doctors, and publish consultation slots.',
    },
  };

  const renderQueueTable = (rows: any[]) => (
    <>
      {/* Mobile Card List (< md) */}
      <div className="md:hidden divide-y divide-slate-100">
        {rows.map((apt) => (
          <div key={apt.id} className="p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {apt.queueNumber ? (
                  <span className="px-2 py-0.5 rounded-lg bg-teal-100 text-teal-800 font-mono text-xs font-bold flex-shrink-0">
                    #{apt.queueNumber}
                  </span>
                ) : null}
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 text-sm truncate">{apt.patient?.fullName}</div>
                  <div className="text-[11px] text-slate-500 tabular-nums">{apt.patient?.user?.phone}</div>
                </div>
              </div>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap flex-shrink-0 ${
                  apt.status === 'WAITING' || apt.status === 'CHECKED_IN' || apt.status === 'PATIENT_ARRIVED'
                    ? 'bg-amber-100 text-amber-800'
                    : apt.status === 'CONSULTATION_STARTED' || apt.status === 'DOCTOR_CONNECTED'
                    ? 'bg-purple-100 text-purple-800'
                    : apt.status === 'COMPLETED' || apt.status === 'CONSULTATION_COMPLETED' || apt.status === 'REPORT_UPLOADED'
                    ? 'bg-emerald-100 text-emerald-800'
                    : apt.status === 'CANCELLED' || apt.status === 'NO_SHOW'
                    ? 'bg-rose-100 text-rose-800'
                    : 'bg-blue-50 text-blue-700'
                }`}
              >
                {apt.status.replace(/_/g, ' ')}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
              <div className="min-w-0">
                <div className="font-semibold text-slate-900 truncate">{apt.doctor?.fullName}</div>
                <div className="text-[11px] text-slate-500">{apt.doctor?.specialization}</div>
              </div>
              <div className="text-right text-[11px] font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                <div className="flex items-center justify-end gap-1.5">
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                      apt.slot?.slotDate === todayStr
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-indigo-100 text-indigo-700'
                    }`}
                  >
                    {apt.slot?.slotDate === todayStr ? 'Today' : apt.slot?.slotDate || 'Upcoming'}
                  </span>
                </div>
                <div className="mt-0.5">
                  {apt.slot?.startTime} - {apt.slot?.endTime}
                </div>
              </div>
            </div>

            <div>
              {(apt.status === AppointmentStatus.BOOKED ||
                apt.status === AppointmentStatus.CONFIRMED ||
                apt.status === AppointmentStatus.PATIENT_ARRIVED) && (
                <button
                  type="button"
                  onClick={() => openCheckInModal(apt)}
                  className="w-full py-2 px-3 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-semibold text-xs transition-colors shadow-sm cursor-pointer"
                >
                  Check-In &amp; Vitals
                </button>
              )}
              {(apt.status === AppointmentStatus.CHECKED_IN ||
                apt.status === AppointmentStatus.WAITING ||
                apt.status === AppointmentStatus.DOCTOR_CONNECTED ||
                apt.status === AppointmentStatus.CONSULTATION_STARTED) && (
                <button
                  type="button"
                  onClick={() => setActiveBoothCall(apt)}
                  className={`w-full inline-flex items-center justify-center space-x-1.5 py-2 px-3 rounded-xl text-xs font-bold shadow-sm transition-colors cursor-pointer ${
                    apt.status === AppointmentStatus.CONSULTATION_STARTED ||
                    apt.status === AppointmentStatus.DOCTOR_CONNECTED
                      ? 'bg-purple-600 hover:bg-purple-700 text-white'
                      : 'bg-slate-900 hover:bg-slate-800 text-white'
                  }`}
                >
                  <Video className="w-3.5 h-3.5" />
                  <span>
                    {apt.status === AppointmentStatus.CONSULTATION_STARTED ||
                    apt.status === AppointmentStatus.DOCTOR_CONNECTED
                      ? 'Join Live Call'
                      : 'Launch Video Booth'}
                  </span>
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Desktop / Tablet Table (>= md) */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left text-xs">
        <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
          <tr>
            <th className="p-3.5 pl-5">Token</th>
            <th className="p-3.5">Patient Details</th>
            <th className="p-3.5">Assigned Doctor</th>
            <th className="p-3.5">Slot Time</th>
            <th className="p-3.5">Live Status</th>
            <th className="p-3.5 pr-5 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 text-slate-700">
          {rows.map((apt) => (
            <tr key={apt.id} className="hover:bg-slate-50/80 transition-colors">
              <td className="p-3.5 pl-5 font-bold text-slate-900">
                {apt.queueNumber ? (
                  <span className="px-2 py-1 rounded-lg bg-teal-100 text-teal-800 font-mono text-xs">
                    #{apt.queueNumber}
                  </span>
                ) : (
                  <span className="text-slate-400 font-mono">-</span>
                )}
              </td>
              <td className="p-3.5">
                <div className="font-bold text-slate-900">{apt.patient?.fullName}</div>
                <div className="text-[11px] text-slate-500">{apt.patient?.user?.phone}</div>
              </td>
              <td className="p-3.5">
                <div className="font-semibold text-slate-900">{apt.doctor?.fullName}</div>
                <div className="text-[11px] text-slate-500">{apt.doctor?.specialization}</div>
              </td>
              <td className="p-3.5 font-medium whitespace-nowrap tabular-nums">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                      apt.slot?.slotDate === todayStr
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-indigo-100 text-indigo-700'
                    }`}
                  >
                    {apt.slot?.slotDate === todayStr ? 'Today' : apt.slot?.slotDate || 'Upcoming'}
                  </span>
                  <span>
                    {apt.slot?.startTime} - {apt.slot?.endTime}
                  </span>
                </div>
              </td>
              <td className="p-3.5 whitespace-nowrap">
                <span
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                    apt.status === 'WAITING' || apt.status === 'CHECKED_IN' || apt.status === 'PATIENT_ARRIVED'
                      ? 'bg-amber-100 text-amber-800'
                      : apt.status === 'CONSULTATION_STARTED' || apt.status === 'DOCTOR_CONNECTED'
                      ? 'bg-purple-100 text-purple-800'
                      : apt.status === 'COMPLETED' || apt.status === 'CONSULTATION_COMPLETED' || apt.status === 'REPORT_UPLOADED'
                      ? 'bg-emerald-100 text-emerald-800'
                      : apt.status === 'CANCELLED' || apt.status === 'NO_SHOW'
                      ? 'bg-rose-100 text-rose-800'
                      : 'bg-blue-50 text-blue-700'
                  }`}
                >
                  {apt.status.replace(/_/g, ' ')}
                </span>
              </td>
              <td className="p-3.5 pr-5 text-right whitespace-nowrap">
                {(apt.status === AppointmentStatus.BOOKED ||
                  apt.status === AppointmentStatus.CONFIRMED ||
                  apt.status === AppointmentStatus.PATIENT_ARRIVED) && (
                  <button
                    type="button"
                    onClick={() => openCheckInModal(apt)}
                    className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-lg font-semibold text-xs transition-colors shadow-sm cursor-pointer"
                  >
                    Check-In &amp; Vitals
                  </button>
                )}
                {(apt.status === AppointmentStatus.CHECKED_IN ||
                  apt.status === AppointmentStatus.WAITING ||
                  apt.status === AppointmentStatus.DOCTOR_CONNECTED ||
                  apt.status === AppointmentStatus.CONSULTATION_STARTED) && (
                  <button
                    type="button"
                    onClick={() => setActiveBoothCall(apt)}
                    className={`inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-bold shadow-sm transition-colors cursor-pointer ${
                      apt.status === AppointmentStatus.CONSULTATION_STARTED ||
                      apt.status === AppointmentStatus.DOCTOR_CONNECTED
                        ? 'bg-purple-600 hover:bg-purple-700 text-white'
                        : 'bg-slate-900 hover:bg-slate-800 text-white'
                    }`}
                  >
                    <Video className="w-3.5 h-3.5" />
                    <span>
                      {apt.status === AppointmentStatus.CONSULTATION_STARTED ||
                      apt.status === AppointmentStatus.DOCTOR_CONNECTED
                        ? 'Join Live Call'
                        : 'Launch Video Booth'}
                    </span>
                  </button>
                )}
                {(apt.status === AppointmentStatus.COMPLETED ||
                  apt.status === AppointmentStatus.CONSULTATION_COMPLETED ||
                  apt.status === AppointmentStatus.DIAGNOSTICS_PENDING ||
                  apt.status === AppointmentStatus.REPORT_UPLOADED) && (
                  <span className="text-[11px] text-emerald-700 font-medium">Encounter Done</span>
                )}
                {(apt.status === AppointmentStatus.CANCELLED ||
                  apt.status === AppointmentStatus.NO_SHOW) && (
                  <span className="text-[11px] text-slate-400 font-medium">Closed</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </>
  );

  return (
    <div className="space-y-6">
      {/* View Header (Clean single primary CTA per view) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {viewHeaderMeta[currentView].title}
          </h1>
          <p className="text-sm text-slate-500 mt-1">{viewHeaderMeta[currentView].subtitle}</p>
        </div>

        <div className="flex items-center space-x-2.5 flex-shrink-0">
          {currentView === 'DOCTORS' ? (
            <button
              type="button"
              onClick={() => {
                setAddDoctorMode('ASSIGN');
                setAddDoctorModalOpen(true);
              }}
              className="inline-flex items-center space-x-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-semibold shadow-sm transition-all whitespace-nowrap cursor-pointer"
            >
              <Stethoscope className="w-4 h-4" />
              <span>Add Clinic Doctor</span>
            </button>
          ) : currentView === 'OVERVIEW' || currentView === 'QUEUE' ? (
            <button
              type="button"
              onClick={() => setWalkInModalOpen(true)}
              className="inline-flex items-center space-x-2 px-4 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-sm font-semibold shadow-sm transition-all whitespace-nowrap cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>Register Walk-In Patient</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Real-Time Incoming Doctor Call Alert */}
      {incomingCall && (
        <div className="p-4 rounded-2xl bg-gradient-to-r from-teal-700 to-slate-900 text-white shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-teal-500/40">
          <div className="flex items-center space-x-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center flex-shrink-0">
              <Video className="w-5 h-5 text-emerald-300 animate-pulse" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold uppercase tracking-wider text-teal-300">
                Incoming Doctor Video Call • Token #{incomingCall.queueNumber || 1}
              </div>
              <div className="text-sm font-extrabold truncate">
                {incomingCall.doctorName} is calling {incomingCall.patientName} ({incomingCall.appointmentNumber})
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={() => {
                const matched = appointments.find((a) => a.id === incomingCall.appointmentId);
                setActiveBoothCall(
                  matched || {
                    id: incomingCall.appointmentId,
                    appointmentNumber: incomingCall.appointmentNumber,
                    queueNumber: incomingCall.queueNumber,
                    patient: { fullName: incomingCall.patientName },
                    doctor: {
                      fullName: incomingCall.doctorName,
                      specialization: incomingCall.doctorSpecialization,
                    },
                  }
                );
                setIncomingCall(null);
              }}
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs inline-flex items-center space-x-1.5 shadow-md cursor-pointer whitespace-nowrap"
            >
              <Video className="w-3.5 h-3.5" />
              <span>Answer in Booth</span>
            </button>
            <button
              type="button"
              onClick={() => setIncomingCall(null)}
              aria-label="Dismiss call notification"
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Query Error Banners */}
      {(queueError || diagnosticsError || doctorsError) && (
        <QueryErrorBanner
          message="Some clinic operations data failed to load. Retry to sync live queue, doctors, and lab orders."
          onRetry={() => {
            if (queueError) refetchQueue();
            if (diagnosticsError) refetchDiagnostics();
            if (doctorsError) refetchDoctors();
          }}
        />
      )}

      {/* Global Feedback Banner */}
      {feedback && (
        <div
          className={`p-4 rounded-xl border flex items-center justify-between text-sm font-medium ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center space-x-2">
            {feedback.type === 'success' ? (
              <CheckCircle className="w-5 h-5 text-emerald-600 flex-shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-rose-600 flex-shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs underline hover:no-underline font-semibold ml-4 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* =========================================================================
          VIEW 1: OPERATIONS DESK OVERVIEW (/clinic/dashboard)
          ========================================================================= */}
      {currentView === 'OVERVIEW' && (
        <>
          {/* 4 Linked KPI Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Link
              to="/clinic/queue"
              className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm hover:border-teal-300 transition-all group"
            >
              <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                <span>Today &amp; Upcoming Bookings</span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-teal-600 transition-colors" />
              </div>
              <div className="text-2xl font-extrabold text-slate-900 mt-1">
                {appointments.length}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                {summary.totalToday || 0} today • {summary.totalUpcoming || 0} upcoming dates
              </div>
            </Link>

            <Link
              to="/clinic/queue"
              className="bg-white p-4 rounded-2xl border border-amber-200 shadow-sm hover:border-amber-400 transition-all group"
            >
              <div className="flex items-center justify-between text-xs text-amber-700 font-medium">
                <span>In Live Waiting Queue</span>
                <ArrowRight className="w-3.5 h-3.5 text-amber-300 group-hover:text-amber-600 transition-colors" />
              </div>
              <div className="text-2xl font-extrabold text-amber-600 mt-1">
                {summary.checkedIn || 0}
              </div>
              <div className="text-[11px] text-amber-700/70 mt-0.5">
                {summary.inConsultation || 0} in tele-consultation
              </div>
            </Link>

            <Link
              to="/clinic/doctors"
              className="bg-white p-4 rounded-2xl border border-indigo-200 shadow-sm hover:border-indigo-400 transition-all group"
            >
              <div className="flex items-center justify-between text-xs text-indigo-700 font-medium">
                <span>Clinic Doctors Roster</span>
                <ArrowRight className="w-3.5 h-3.5 text-indigo-300 group-hover:text-indigo-600 transition-colors" />
              </div>
              <div className="text-2xl font-extrabold text-indigo-600 mt-1">
                {clinicDoctors.length}
              </div>
              <div className="text-[11px] text-indigo-700/70 mt-0.5">
                {activeDoctorsCount} active • {totalOpenSlotsCount} open slots
              </div>
            </Link>

            <Link
              to="/clinic/diagnostics"
              className="bg-white p-4 rounded-2xl border border-blue-200 shadow-sm hover:border-blue-400 transition-all group"
            >
              <div className="flex items-center justify-between text-xs text-blue-700 font-medium">
                <span>Pending Lab Orders</span>
                <ArrowRight className="w-3.5 h-3.5 text-blue-300 group-hover:text-blue-600 transition-colors" />
              </div>
              <div className="text-2xl font-extrabold text-blue-600 mt-1">
                {pendingDiagnostics.length}
              </div>
              <div className="text-[11px] text-blue-700/70 mt-0.5">
                {completedDiagnostics.length} reports uploaded
              </div>
            </Link>
          </div>

          {/* Two Clean Side-by-Side Desk Summaries */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left 2 cols: Today's Active Queue Snapshot */}
            <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
              <div className="p-5 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <Users className="w-5 h-5 text-teal-600" />
                  <h2 className="font-bold text-slate-900 text-base">Active &amp; Upcoming Patient Queue</h2>
                </div>
                <Link
                  to="/clinic/queue"
                  className="inline-flex items-center space-x-1 text-xs font-semibold text-teal-600 hover:text-teal-700"
                >
                  <span>Open Full Queue</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              {isLoading ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  Loading today's appointments...
                </div>
              ) : appointments.length === 0 ? (
                <div className="p-10 text-center text-xs text-slate-500 space-y-2">
                  <Building2 className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="font-semibold text-slate-700">No active or upcoming appointments scheduled</p>
                  <p>
                    Register a walk-in patient or add doctor consultation slots so patients can book your clinic.
                  </p>
                </div>
              ) : (
                renderQueueTable(appointments.slice(0, 6))
              )}
            </div>

            {/* Right col: Clinic Doctors & Diagnostics Quick Summary */}
            <div className="space-y-6">
              {/* Clinic Doctors Snapshot Card */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <Stethoscope className="w-5 h-5 text-indigo-600" />
                    <h2 className="font-bold text-slate-900 text-sm">Clinic Doctors</h2>
                  </div>
                  <Link
                    to="/clinic/doctors"
                    className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                  >
                    Manage →
                  </Link>
                </div>

                {clinicDoctors.length === 0 ? (
                  <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/80 text-center space-y-2">
                    <p className="text-xs text-slate-600">No specialists linked yet.</p>
                    <button
                      type="button"
                      onClick={() => {
                        setAddDoctorMode('ASSIGN');
                        setAddDoctorModalOpen(true);
                      }}
                      className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Clinic Doctor</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {clinicDoctors.slice(0, 3).map((doc) => (
                      <div
                        key={doc.id}
                        className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-xs text-slate-900 truncate">
                            {formatDoctorName(doc.fullName)}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {doc.specialization} • ₹{doc.consultationFee}
                          </div>
                        </div>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${
                            doc.isVerified
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {doc.isVerified ? `${doc.upcomingSlotsCount || 0} slots` : 'Pending'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Diagnostics Snapshot Card */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <FileUp className="w-5 h-5 text-blue-600" />
                    <h2 className="font-bold text-slate-900 text-sm">Diagnostics Queue</h2>
                  </div>
                  <Link
                    to="/clinic/diagnostics"
                    className="text-xs font-semibold text-blue-600 hover:text-blue-700"
                  >
                    Open Desk →
                  </Link>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between text-xs">
                  <span className="text-slate-600">Orders Awaiting Upload</span>
                  <span className="font-bold text-blue-700 font-mono">
                    {pendingDiagnostics.length}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* =========================================================================
          VIEW 2: LIVE QUEUE & VITALS (/clinic/queue)
          ========================================================================= */}
      {currentView === 'QUEUE' && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
              <div className="text-xs text-slate-500 font-medium">Today &amp; Upcoming Bookings</div>
              <div className="text-2xl font-extrabold text-slate-900 mt-1">{appointments.length}</div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                {summary.totalToday || 0} today • {summary.totalUpcoming || 0} future dates
              </div>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-amber-200 shadow-sm">
              <div className="text-xs text-amber-700 font-medium">In Live Waiting Queue</div>
              <div className="text-2xl font-extrabold text-amber-600 mt-1">{summary.checkedIn || 0}</div>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-purple-200 shadow-sm">
              <div className="text-xs text-purple-700 font-medium">In Tele-Consultation</div>
              <div className="text-2xl font-extrabold text-purple-600 mt-1">{summary.inConsultation || 0}</div>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-emerald-200 shadow-sm">
              <div className="text-xs text-emerald-700 font-medium">Completed Encounters</div>
              <div className="text-2xl font-extrabold text-emerald-600 mt-1">{summary.completed || 0}</div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
                {(
                  [
                    ['ALL', `All (${appointments.length})`],
                    ['TODAY', `Today (${todayBookingsCount})`],
                    ['UPCOMING', `Upcoming Dates (${upcomingBookingsCount})`],
                    ['BOOKED', 'Booked'],
                    ['WAITING', 'Waiting'],
                    ['IN_CONSULT', 'In Consult'],
                    ['COMPLETED', 'Completed'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setQueueFilter(key)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                      queueFilter === key
                        ? 'bg-white text-teal-700 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="relative w-full md:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={queueSearch}
                  onChange={(e) => setQueueSearch(e.target.value)}
                  placeholder="Search patient, phone, doctor..."
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-teal-500 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {isLoading ? (
              <div className="p-8 text-center text-xs text-slate-400">Loading daily schedule...</div>
            ) : filteredAppointments.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500">
                No appointments matching the selected filter.
              </div>
            ) : (
              renderQueueTable(filteredAppointments)
            )}
          </div>
        </>
      )}

      {/* =========================================================================
          VIEW 3: DIAGNOSTICS DESK (/clinic/diagnostics)
          ========================================================================= */}
      {currentView === 'DIAGNOSTICS' && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-white p-4 rounded-2xl border border-blue-200 shadow-sm">
              <div className="text-xs text-blue-700 font-medium">Pending Diagnostic Orders</div>
              <div className="text-2xl font-extrabold text-blue-600 mt-1">
                {pendingDiagnostics.length}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                Tests ordered by consulting doctors awaiting report upload
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-emerald-200 shadow-sm">
              <div className="text-xs text-emerald-700 font-medium">Completed & Uploaded Reports</div>
              <div className="text-2xl font-extrabold text-emerald-600 mt-1">
                {completedDiagnostics.length}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                Published lab & imaging reports visible to patients & doctors
              </div>
            </div>
          </div>

          {/* Pending Diagnostic Orders */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-5">
            <div className="flex items-center justify-between mb-4 border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2">
                <FileUp className="w-5 h-5 text-blue-600" />
                <h2 className="font-bold text-slate-900 text-base">Pending Diagnostic Orders</h2>
              </div>
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800">
                {pendingDiagnostics.length} Orders
              </span>
            </div>

            {loadingDiagnostics ? (
              <div className="p-8 text-center text-xs text-slate-400">
                Loading diagnostic orders...
              </div>
            ) : pendingDiagnostics.length === 0 ? (
              <div className="text-slate-500 text-xs text-center py-8">
                No pending diagnostic tests to upload.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {pendingDiagnostics.map((order) => (
                  <div
                    key={order.id}
                    className="p-4 bg-slate-50 rounded-xl border border-slate-200/80 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3"
                  >
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold text-blue-700 bg-blue-100 px-2 py-0.5 rounded uppercase tracking-wider">
                        {order.category}
                      </span>
                      <div className="font-bold text-slate-900 text-sm mt-1 truncate">{order.testName}</div>
                      <div className="text-xs text-slate-600 mt-0.5 truncate">
                        Patient: {order.patient?.fullName}
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        Ordered by: {order.doctor?.fullName}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setUploadReportData(order);
                        setReportFile(null);
                        setUploadModalError(null);
                        setReportForm({
                          testName: order.testName,
                          testType: order.category,
                          fileName: `${order.testName.replace(/[^a-zA-Z0-9]/g, '_')}_Report`,
                          technicianNotes: '',
                        });
                      }}
                      className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold text-xs inline-flex items-center justify-center space-x-1.5 shadow-sm whitespace-nowrap cursor-pointer flex-shrink-0"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Report</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Completed Reports History */}
          {completedDiagnostics.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-5">
              <div className="flex items-center justify-between mb-4 border-b border-slate-100 pb-3">
                <div className="flex items-center space-x-2">
                  <CheckCircle className="w-5 h-5 text-emerald-600" />
                  <h2 className="font-bold text-slate-900 text-base">Uploaded Diagnostic Reports</h2>
                </div>
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                  {completedDiagnostics.length} Uploaded
                </span>
              </div>

              <div className="divide-y divide-slate-100">
                {completedDiagnostics.map((order) => (
                  <div
                    key={order.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900">{order.testName}</div>
                      <div className="text-slate-500">
                        Patient: {order.patient?.fullName} • Doctor: {order.doctor?.fullName}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] bg-slate-100 px-2 py-0.5 rounded text-slate-700">
                        {order.report?.originalFileName || order.report?.fileName || 'Report Uploaded'}
                      </span>
                      {order.report?.fileSizeBytes ? (
                        <span className="text-[10px] text-slate-500 tabular-nums">
                          {(order.report.fileSizeBytes / 1024).toFixed(0)} KB
                        </span>
                      ) : null}
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold text-[11px]">
                        Published
                      </span>
                      {order.report?.id && (
                        <button
                          type="button"
                          onClick={() => handleViewClinicReport(order.report.id)}
                          disabled={downloadingReportId === order.report.id}
                          className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-semibold cursor-pointer disabled:opacity-50"
                        >
                          <Download className="w-3 h-3" />
                          <span>{downloadingReportId === order.report.id ? 'Signing...' : 'View'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* =========================================================================
          VIEW 4: CLINIC DOCTORS (/clinic/doctors)
          ========================================================================= */}
      {currentView === 'DOCTORS' && (
        <>
          {/* 4 Roster KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
              <div className="text-xs text-slate-500 font-medium">Total Clinic Doctors</div>
              <div className="text-2xl font-extrabold text-slate-900 mt-1">
                {clinicDoctors.length}
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-emerald-200 shadow-sm">
              <div className="text-xs text-emerald-700 font-medium">Verified & Active</div>
              <div className="text-2xl font-extrabold text-emerald-600 mt-1">
                {activeDoctorsCount}
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-amber-200 shadow-sm">
              <div className="text-xs text-amber-700 font-medium">Awaiting Admin Approval</div>
              <div className="text-2xl font-extrabold text-amber-600 mt-1">
                {pendingDoctorsCount}
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-teal-200 shadow-sm">
              <div className="text-xs text-teal-700 font-medium">Open Consultation Slots</div>
              <div className="text-2xl font-extrabold text-teal-600 mt-1">
                {totalOpenSlotsCount}
              </div>
            </div>
          </div>

          {/* Doctors Roster Panel */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
                {(
                  [
                    ['ALL', `All Doctors (${clinicDoctors.length})`],
                    ['VERIFIED', `Verified (${clinicDoctors.filter((d) => d.isVerified).length})`],
                    ['PENDING', `Pending Approval (${pendingDoctorsCount})`],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setDoctorFilter(key)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                      doctorFilter === key
                        ? 'bg-white text-indigo-700 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="relative w-full md:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={doctorSearch}
                  onChange={(e) => setDoctorSearch(e.target.value)}
                  placeholder="Search doctor, specialty, reg #..."
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-indigo-500 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {loadingDoctors ? (
              <div className="p-8 text-center text-xs text-slate-400">
                <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-indigo-600" />
                Loading clinic doctors...
              </div>
            ) : filteredDoctors.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500 space-y-3">
                <Stethoscope className="w-9 h-9 text-slate-300 mx-auto" />
                <div>
                  <p className="font-semibold text-slate-700 text-sm">
                    {clinicDoctors.length === 0
                      ? 'No doctors assigned to your clinic yet'
                      : 'No doctors match this filter'}
                  </p>
                  <p className="mt-1">
                    Assign a verified network specialist or register a new doctor for your clinic.
                  </p>
                </div>
                {clinicDoctors.length === 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setAddDoctorMode('ASSIGN');
                      setAddDoctorModalOpen(true);
                    }}
                    className="inline-flex items-center space-x-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-sm cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add First Doctor</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredDoctors.map((doc) => (
                  <div
                    key={doc.id}
                    className="p-5 hover:bg-slate-50/70 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-slate-900 text-base">
                          {formatDoctorName(doc.fullName)}
                        </span>
                        <span className="font-mono text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                          {doc.registrationNumber}
                        </span>

                        {doc.isVerified ? (
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                              doc.associationActive
                                ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                : 'bg-slate-100 text-slate-600 border-slate-200'
                            }`}
                          >
                            {doc.associationActive ? 'Active at Clinic' : 'Paused'}
                          </span>
                        ) : (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                            Awaiting Admin Verification
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600">
                        <span className="font-semibold text-teal-700">{doc.specialization}</span>
                        <span>•</span>
                        <span>{doc.qualifications}</span>
                        <span>•</span>
                        <span>Council: {doc.medicalCouncil}</span>
                        <span>•</span>
                        <span>{doc.experienceYears} Yrs Exp</span>
                        <span>•</span>
                        <span className="font-medium text-slate-800">Fee: ₹{doc.consultationFee}</span>
                      </div>

                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
                        {doc.email && (
                          <span className="flex items-center space-x-1">
                            <Mail className="w-3 h-3" />
                            <span>{doc.email}</span>
                          </span>
                        )}
                        {doc.phone && (
                          <span className="flex items-center space-x-1">
                            <Phone className="w-3 h-3" />
                            <span>{doc.phone}</span>
                          </span>
                        )}
                        <span className="flex items-center space-x-1 text-teal-700 font-medium">
                          <Calendar className="w-3 h-3" />
                          <span>{doc.upcomingSlotsCount || 0} open slots upcoming</span>
                        </span>
                      </div>

                      {doc.upcomingSlots && doc.upcomingSlots.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1 items-center">
                          {doc.upcomingSlots.slice(0, 6).map((slot: any) => (
                            <span
                              key={slot.id}
                              className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                                slot.isBooked
                                  ? 'bg-slate-100 text-slate-400 border-slate-200 line-through'
                                  : 'bg-teal-50 text-teal-700 border-teal-200'
                              }`}
                            >
                              {slot.slotDate} {slot.startTime}-{slot.endTime}
                            </span>
                          ))}
                          {doc.upcomingSlots.length > 6 && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                              +{doc.upcomingSlots.length - 6} more slots
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                      {doc.isVerified && doc.associationActive && (
                        <button
                          type="button"
                          onClick={() => {
                            setSlotModalError(null);
                            setSlotModalDoctor(doc);
                            setSlotForm({
                              slotDate: getClinicTodayDate(),
                              startTime: '10:00',
                              endTime: '10:30',
                            });
                          }}
                          className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 shadow-sm transition-colors cursor-pointer"
                        >
                          <Calendar className="w-3.5 h-3.5" />
                          <span>Add Slot</span>
                        </button>
                      )}

                      {doc.isVerified && (
                        <button
                          type="button"
                          disabled={toggleDoctorMutation.isPending}
                          onClick={() =>
                            toggleDoctorMutation.mutate({
                              doctorId: doc.id,
                              isActive: !doc.associationActive,
                            })
                          }
                          className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 transition-colors cursor-pointer"
                        >
                          <Power className="w-3.5 h-3.5" />
                          <span>{doc.associationActive ? 'Pause' : 'Activate'}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={removeDoctorMutation.isPending}
                        onClick={() =>
                          setConfirmRemoveDoctor({
                            id: doc.id,
                            name: formatDoctorName(doc.fullName),
                          })
                        }
                        className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors cursor-pointer"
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
        </>
      )}

      {/* =========================================================================
          SHARED MODALS
          ========================================================================= */}

      {/* Modal 1: Walk-In Registration */}
      {walkInModalOpen && (
        <div
          onClick={() => {
            if (!walkInMutation.isPending) {
              setWalkInModalOpen(false);
              setWalkInModalError(null);
            }
          }}
          className="fixed inset-0 z-50 !m-0 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-lg font-bold text-slate-900">On-Site Walk-In Patient Registration</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Create or look up a walk-in patient profile, then immediately assign them to a doctor slot.
                </p>
              </div>
              <button
                type="button"
                disabled={walkInMutation.isPending}
                onClick={() => {
                  setWalkInModalOpen(false);
                  setWalkInModalError(null);
                }}
                aria-label="Close walk-in modal"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {walkInModalError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
                <span>{walkInModalError}</span>
              </div>
            )}
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  value={walkInForm.fullName}
                  onChange={(e) => setWalkInForm({ ...walkInForm, fullName: e.target.value })}
                  placeholder="e.g. Ramesh Kumar"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Mobile Phone
                  </label>
                  <input
                    type="text"
                    value={walkInForm.phone}
                    onChange={(e) => setWalkInForm({ ...walkInForm, phone: e.target.value })}
                    placeholder="+919811223344"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Age
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={120}
                    value={walkInForm.age}
                    onChange={(e) =>
                      setWalkInForm({ ...walkInForm, age: parseInt(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Gender
                  </label>
                  <select
                    value={walkInForm.gender}
                    onChange={(e) => setWalkInForm({ ...walkInForm, gender: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  >
                    <option value="MALE">Male</option>
                    <option value="FEMALE">Female</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Address / Village
                  </label>
                  <input
                    type="text"
                    value={walkInForm.address}
                    onChange={(e) => setWalkInForm({ ...walkInForm, address: e.target.value })}
                    placeholder="Village / Locality"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Emergency Contact
                  </label>
                  <input
                    type="text"
                    value={walkInForm.emergencyContact}
                    onChange={(e) =>
                      setWalkInForm({ ...walkInForm, emergencyContact: e.target.value })
                    }
                    placeholder="Guardian Phone"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={walkInMutation.isPending}
                onClick={() => {
                  setWalkInModalOpen(false);
                  setWalkInModalError(null);
                }}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 rounded-xl text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setWalkInAssignAfterSave(false);
                  walkInMutation.mutate(walkInForm);
                }}
                disabled={!walkInForm.fullName || !walkInForm.phone || walkInMutation.isPending}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-semibold shadow-sm cursor-pointer disabled:opacity-50"
              >
                {walkInMutation.isPending && !walkInAssignAfterSave ? 'Saving...' : 'Save Profile Only'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setWalkInAssignAfterSave(true);
                  walkInMutation.mutate(walkInForm);
                }}
                disabled={!walkInForm.fullName || !walkInForm.phone || walkInMutation.isPending}
                className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold shadow-sm cursor-pointer disabled:opacity-50"
              >
                {walkInMutation.isPending && walkInAssignAfterSave ? 'Registering...' : 'Save & Assign Doctor Slot'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: Check-In with Live Vitals */}
      {checkInModalData && (
        <div
          onClick={() => {
            if (!checkInMutation.isPending) {
              setCheckInModalData(null);
              setCheckInModalError(null);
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
                <h3 className="text-lg font-bold text-slate-900">Patient Arrival Check-In</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Checking in{' '}
                  <span className="font-semibold text-slate-800">
                    {checkInModalData.patient?.fullName}
                  </span>
                  . Record patient vitals to transmit to the remote doctor.
                </p>
              </div>
              <button
                type="button"
                disabled={checkInMutation.isPending}
                onClick={() => {
                  setCheckInModalData(null);
                  setCheckInModalError(null);
                }}
                aria-label="Close check-in modal"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {checkInModalError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
                <span>{checkInModalError}</span>
              </div>
            )}
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Blood Pressure
                  </label>
                  <input
                    type="text"
                    value={vitalsForm.bp}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, bp: e.target.value })}
                    placeholder="120/80"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Pulse (bpm)
                  </label>
                  <input
                    type="number"
                    value={vitalsForm.pulse}
                    onChange={(e) =>
                      setVitalsForm({ ...vitalsForm, pulse: parseInt(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Temp
                  </label>
                  <input
                    type="text"
                    value={vitalsForm.temperature}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, temperature: e.target.value })}
                    placeholder="98.6 F"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    SpO2 (%)
                  </label>
                  <input
                    type="number"
                    value={vitalsForm.spo2}
                    onChange={(e) =>
                      setVitalsForm({ ...vitalsForm, spo2: parseInt(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Weight (kg)
                  </label>
                  <input
                    type="number"
                    value={vitalsForm.weightKg}
                    onChange={(e) =>
                      setVitalsForm({ ...vitalsForm, weightKg: parseInt(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end space-x-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={checkInMutation.isPending}
                onClick={() => {
                  setCheckInModalData(null);
                  setCheckInModalError(null);
                }}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 rounded-xl text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() =>
                  checkInMutation.mutate({
                    appointmentId: checkInModalData.id,
                    vitals: vitalsForm,
                  })
                }
                disabled={checkInMutation.isPending}
                className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-semibold shadow-sm cursor-pointer disabled:opacity-50"
              >
                {checkInMutation.isPending ? 'Checking in...' : 'Confirm Check-In & Queue'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 3: Report Upload */}
      {uploadReportData && (
        <div
          onClick={() => {
            if (!uploadReportMutation.isPending) setUploadReportData(null);
          }}
          className="fixed inset-0 z-50 !m-0 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-md w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Upload Diagnostic Report</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Uploading verified file for{' '}
                  <span className="font-semibold text-slate-800">
                    {uploadReportData.patient?.fullName}
                  </span>{' '}
                  ({uploadReportData.testName})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUploadReportData(null)}
                disabled={uploadReportMutation.isPending}
                aria-label="Close report upload modal"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {uploadModalError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{uploadModalError}</span>
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1.5">
                  Report Document (PDF, JPG, PNG, WebP • Max 15 MB) <span className="text-rose-500">*</span>
                </label>
                <label className="flex flex-col items-center justify-center p-4 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 hover:border-teal-500 hover:bg-teal-50/30 transition-colors cursor-pointer text-center">
                  <input
                    type="file"
                    accept=".pdf,application/pdf,image/png,image/jpeg,image/webp"
                    onChange={(e) => {
                      const file = e.target.files?.[0] || null;
                      setUploadModalError(null);
                      if (file && file.size > 15 * 1024 * 1024) {
                        setReportFile(null);
                        setUploadModalError('Selected file exceeds 15 MB maximum limit.');
                        return;
                      }
                      setReportFile(file);
                      if (file) {
                        setReportForm((prev) => ({ ...prev, fileName: file.name }));
                      }
                    }}
                    className="hidden"
                  />
                  {reportFile ? (
                    <div className="space-y-1">
                      <div className="inline-flex items-center space-x-1.5 text-xs font-bold text-teal-700">
                        <FileText className="w-4 h-4 flex-shrink-0" />
                        <span className="break-all">{reportFile.name}</span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {(reportFile.size / 1024).toFixed(1)} KB • Click to choose another file
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <Upload className="w-5 h-5 text-blue-600 mx-auto" />
                      <div className="text-xs font-semibold text-slate-700">
                        Click to select PDF lab report or X-Ray image
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Verified by server magic-byte security check
                      </div>
                    </div>
                  )}
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  Display File Name
                </label>
                <input
                  type="text"
                  value={reportForm.fileName}
                  onChange={(e) => setReportForm({ ...reportForm, fileName: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  Technician Notes
                </label>
                <textarea
                  rows={2}
                  value={reportForm.technicianNotes}
                  onChange={(e) => setReportForm({ ...reportForm, technicianNotes: e.target.value })}
                  placeholder="e.g. Scanned images show clear lung fields, no fracture."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white"
                />
              </div>
            </div>

            <div className="flex justify-end space-x-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setUploadReportData(null)}
                disabled={uploadReportMutation.isPending}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 rounded-xl text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!reportFile) {
                    setUploadModalError('Please select a PDF or image file before publishing.');
                    return;
                  }
                  uploadReportMutation.mutate({
                    diagnosticRequestId: uploadReportData.id,
                    testName: reportForm.testName,
                    testType: reportForm.testType,
                    fileName: reportForm.fileName,
                    technicianNotes: reportForm.technicianNotes,
                    file: reportFile,
                  });
                }}
                disabled={uploadReportMutation.isPending || !reportFile}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-sm cursor-pointer disabled:opacity-50"
              >
                {uploadReportMutation.isPending ? 'Uploading Securely...' : 'Save & Publish Report'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 4: Add Clinic Doctor (Assign Existing or Register New) */}
      {addDoctorModalOpen && (
        <div
          onClick={() => {
            setAddDoctorModalOpen(false);
            setDoctorModalError(null);
          }}
          className="fixed inset-0 z-50 !m-0 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Add Doctor to Clinic</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Assign an existing verified network doctor or onboard a new specialist for your clinic.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAddDoctorModalOpen(false);
                  setDoctorModalError(null);
                }}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {doctorModalError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
                <span>{doctorModalError}</span>
              </div>
            )}

            <div className="flex rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setAddDoctorMode('ASSIGN');
                  setDoctorModalError(null);
                }}
                className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                  addDoctorMode === 'ASSIGN'
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Assign Verified Doctor
              </button>
              <button
                type="button"
                onClick={() => {
                  setAddDoctorMode('REGISTER');
                  setDoctorModalError(null);
                }}
                className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                  addDoctorMode === 'REGISTER'
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Register New Doctor
              </button>
            </div>

            {addDoctorMode === 'ASSIGN' ? (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1.5">
                    Select Verified Network Doctor
                  </label>
                  {loadingAvailableDoctors ? (
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500">
                      Loading verified network doctors...
                    </div>
                  ) : availableDoctors.length === 0 ? (
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                      No additional verified doctors available to assign right now. Switch to{' '}
                      <button
                        type="button"
                        onClick={() => setAddDoctorMode('REGISTER')}
                        className="font-semibold text-indigo-600 underline"
                      >
                        Register New Doctor
                      </button>{' '}
                      to add one directly.
                    </div>
                  ) : (
                    <select
                      value={selectedExistingDoctorId}
                      onChange={(e) => setSelectedExistingDoctorId(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="">-- Choose a specialist --</option>
                      {availableDoctors.map((doc) => (
                        <option key={doc.id} value={doc.id}>
                          {formatDoctorName(doc.fullName)} — {doc.specialization} ({doc.qualifications}) • ₹{doc.consultationFee}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="flex justify-end space-x-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setAddDoctorModalOpen(false)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 rounded-xl text-xs font-semibold text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!selectedExistingDoctorId || assignDoctorMutation.isPending}
                    onClick={() => assignDoctorMutation.mutate(selectedExistingDoctorId)}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-sm disabled:opacity-50"
                  >
                    {assignDoctorMutation.isPending ? 'Assigning...' : 'Assign to Clinic'}
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  registerDoctorMutation.mutate({
                    ...newDoctorForm,
                    experienceYears: Number(newDoctorForm.experienceYears) || 0,
                    consultationFee: Number(newDoctorForm.consultationFee) || 0,
                  });
                }}
                className="space-y-3"
              >
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
                  New doctors added here are linked to your clinic immediately and require Master Admin license verification before seeing patients.
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                      Doctor Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={newDoctorForm.fullName}
                      onChange={(e) => setNewDoctorForm({ ...newDoctorForm, fullName: e.target.value })}
                      placeholder="e.g. Dr. Neha Kulkarni"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                      Registration / License #
                    </label>
                    <input
                      type="text"
                      required
                      value={newDoctorForm.registrationNumber}
                      onChange={(e) =>
                        setNewDoctorForm({ ...newDoctorForm, registrationNumber: e.target.value })
                      }
                      placeholder="e.g. MCI-2021-44510"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                      Medical Council
                    </label>
                    <input
                      type="text"
                      required
                      value={newDoctorForm.medicalCouncil}
                      onChange={(e) =>
                        setNewDoctorForm({ ...newDoctorForm, medicalCouncil: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                      Qualifications
                    </label>
                    <input
                      type="text"
                      required
                      value={newDoctorForm.qualifications}
                      onChange={(e) =>
                        setNewDoctorForm({ ...newDoctorForm, qualifications: e.target.value })
                      }
                      placeholder="e.g. MBBS, MD"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                      Specialization
                    </label>
                    <select
                      value={newDoctorForm.specialization}
                      onChange={(e) =>
                        setNewDoctorForm({ ...newDoctorForm, specialization: e.target.value })
                      }
                      className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    >
                      <option value="General Physician">General Physician</option>
                      <option value="Cardiology">Cardiology</option>
                      <option value="Pediatrics">Pediatrics</option>
                      <option value="Gynecology">Gynecology</option>
                      <option value="Dermatology">Dermatology</option>
                      <option value="Orthopedics">Orthopedics</option>
                      <option value="ENT Specialist">ENT Specialist</option>
                      <option value="Ophthalmology">Ophthalmology</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                      Exp (Yrs)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={newDoctorForm.experienceYears}
                      onChange={(e) =>
                        setNewDoctorForm({
                          ...newDoctorForm,
                          experienceYears: Number(e.target.value),
                        })
                      }
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                      Fee (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={newDoctorForm.consultationFee}
                      onChange={(e) =>
                        setNewDoctorForm({
                          ...newDoctorForm,
                          consultationFee: Number(e.target.value),
                        })
                      }
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                      Mobile Phone
                    </label>
                    <input
                      type="text"
                      required
                      value={newDoctorForm.phone}
                      onChange={(e) => setNewDoctorForm({ ...newDoctorForm, phone: e.target.value })}
                      placeholder="+919876500001"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                      Email Address
                    </label>
                    <input
                      type="email"
                      required
                      value={newDoctorForm.email}
                      onChange={(e) => setNewDoctorForm({ ...newDoctorForm, email: e.target.value })}
                      placeholder="doctor@clinic.com"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Account Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newDoctorForm.password}
                    onChange={(e) => setNewDoctorForm({ ...newDoctorForm, password: e.target.value })}
                    placeholder="Min 8 characters"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                  />
                </div>

                <div className="flex justify-end space-x-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setAddDoctorModalOpen(false)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 rounded-xl text-xs font-semibold text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={registerDoctorMutation.isPending}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-sm"
                  >
                    {registerDoctorMutation.isPending
                      ? 'Submitting...'
                      : 'Register & Link Doctor'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Modal 5: Create Consultation Slot / Schedule */}
      {slotModalDoctor && (
        <div
          onClick={() => {
            if (!createSlotMutation.isPending) {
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
                <h3 className="text-lg font-bold text-slate-900">Publish Consultation Slots</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Schedule appointment availability for{' '}
                  <span className="font-semibold text-slate-800">
                    {formatDoctorName(slotModalDoctor.fullName)}
                  </span>{' '}
                  ({slotModalDoctor.specialization}).
                </p>
              </div>
              <button
                type="button"
                disabled={createSlotMutation.isPending}
                onClick={() => {
                  setSlotModalDoctor(null);
                  setSlotModalError(null);
                }}
                aria-label="Close slot modal"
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

            {/* Mode Switcher */}
            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setSlotMode('batch')}
                className={`py-2 px-3 rounded-lg text-xs font-semibold transition-all ${
                  slotMode === 'batch'
                    ? 'bg-white text-teal-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Multi-Day Schedule
              </button>
              <button
                type="button"
                onClick={() => setSlotMode('single')}
                className={`py-2 px-3 rounded-lg text-xs font-semibold transition-all ${
                  slotMode === 'single'
                    ? 'bg-white text-teal-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Single Custom Slot
              </button>
            </div>

            {slotMode === 'batch' ? (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                      Start Date
                    </label>
                    <input
                      type="date"
                      value={batchSlotForm.startDate}
                      onChange={(e) =>
                        setBatchSlotForm({ ...batchSlotForm, startDate: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                      Days to Publish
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
                      Duration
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
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    value={slotForm.slotDate}
                    onChange={(e) => setSlotForm({ ...slotForm, slotDate: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                      Start Time
                    </label>
                    <input
                      type="time"
                      value={slotForm.startTime}
                      onChange={(e) => setSlotForm({ ...slotForm, startTime: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                      End Time
                    </label>
                    <input
                      type="time"
                      value={slotForm.endTime}
                      onChange={(e) => setSlotForm({ ...slotForm, endTime: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="flex justify-end space-x-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setSlotModalDoctor(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 rounded-xl text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={createSlotMutation.isPending}
                onClick={() =>
                  createSlotMutation.mutate({
                    doctorId: slotModalDoctor.id,
                    mode: slotMode,
                    payload: slotMode === 'batch' ? batchSlotForm : slotForm,
                  })
                }
                className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-semibold shadow-sm"
              >
                {createSlotMutation.isPending
                  ? 'Publishing...'
                  : slotMode === 'batch'
                  ? 'Publish Schedule'
                  : 'Publish Slot'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 6: Clinic Booth Video Consultation Room */}
      {activeBoothCall &&
        createPortal(
          <div
            onClick={closeBoothCallModal}
            className="fixed inset-0 z-[100] !m-0 flex items-center justify-center bg-slate-950/75 backdrop-blur-md p-2 sm:p-6"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl sm:rounded-3xl max-w-4xl w-full max-h-[95dvh] overflow-y-auto shadow-2xl border border-slate-200 p-3 sm:p-6 space-y-4"
            >
              <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div className="min-w-0">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
                    Clinic Patient Video Booth • {activeBoothCall.appointmentNumber}
                  </div>
                  <h3 className="text-lg font-extrabold text-slate-900 truncate">
                    {activeBoothCall.patient?.fullName} ↔ {activeBoothCall.doctor?.fullName || 'Specialist Doctor'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={closeBoothCallModal}
                  aria-label="Close clinic video booth"
                  className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer flex-shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <TeleConsultVideoRoom
                appointmentId={activeBoothCall.id}
                appointmentNumber={activeBoothCall.appointmentNumber}
                roomTitle={`Patient: ${activeBoothCall.patient?.fullName || 'Patient'}`}
                roomSubtitle={`Consulting with ${activeBoothCall.doctor?.fullName || 'Doctor'} (${
                  activeBoothCall.doctor?.specialization || 'Specialist'
                })`}
                showEndCallButton
                onCallEnded={closeBoothCallModal}
              />
            </div>
          </div>,
          document.body
        )}

      <ConfirmModal
        isOpen={Boolean(confirmRemoveDoctor)}
        title="Remove Clinic Doctor?"
        message={`Are you sure you want to remove ${confirmRemoveDoctor?.name || 'this doctor'} from your clinic roster? Future unbooked appointments with this doctor will no longer be schedulable at your facility.`}
        confirmLabel="Remove Doctor"
        tone="danger"
        isPending={removeDoctorMutation.isPending}
        onCancel={() => setConfirmRemoveDoctor(null)}
        onConfirm={() => {
          if (confirmRemoveDoctor) {
            removeDoctorMutation.mutate(confirmRemoveDoctor.id, {
              onSettled: () => setConfirmRemoveDoctor(null),
            });
          }
        }}
      />
    </div>
  );
};
