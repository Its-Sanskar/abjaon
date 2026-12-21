import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { DoctorSearchModal } from '../../components/patient/DoctorSearchModal';
import { QueryErrorBanner } from '../../components/ui/QueryErrorBanner';
import { UserRole } from '../../../shared/enums';
import {
  Stethoscope,
  Calendar,
  Clock,
  MapPin,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Building2,
  ShieldCheck,
  Receipt,
  IndianRupee,
  ChevronRight,
  UserPlus,
} from 'lucide-react';

const SYMPTOM_SUGGESTIONS = [
  'Fever, cough & sore throat',
  'Chest discomfort / BP check',
  'Routine health checkup',
  'Follow-up & prescription renewal',
  'Diagnostic report review',
];

const CLINIC_SERVICE_FEE = 50;

function getTodayIST(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function formatDateLabel(ymd: string): { short: string; dayTag: string } {
  const today = getTodayIST();
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const short = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(dt);

  const [ty, tm, td] = today.split('-').map(Number);
  const todayUtc = Date.UTC(ty, tm - 1, td);
  const diffDays = Math.round((dt.getTime() - todayUtc) / (24 * 60 * 60 * 1000));

  const dayTag = diffDays === 0 ? 'Today' : diffDays === 1 ? 'Tomorrow' : '';
  return { short, dayTag };
}

function formatDoctorTitle(name?: string): string {
  if (!name) return 'Doctor';
  return name.startsWith('Dr.') ? name : `Dr. ${name}`;
}

export const BookAppointmentPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const urlClinicId = searchParams.get('clinicId') || '';
  const urlDoctorId = searchParams.get('doctorId') || '';
  const urlSlotDate = searchParams.get('slotDate') || '';
  const urlSlotId = searchParams.get('slotId') || '';
  const urlPatientId = searchParams.get('patientId') || '';
  const urlPatientName = searchParams.get('patientName') || '';

  const isClinicOperator =
    user?.role === UserRole.CLINIC_STAFF || user?.role === UserRole.CLINIC_ADMIN;

  const [clinicId, setClinicId] = useState<string>(
    isClinicOperator && user?.clinicId ? user.clinicId : urlClinicId
  );
  const [doctorId, setDoctorId] = useState<string>(urlDoctorId);
  const [slotDate, setSlotDate] = useState<string>(urlSlotDate);
  const [slotId, setSlotId] = useState<string>(urlSlotId);
  const [reasonForVisit, setReasonForVisit] = useState<string>('');

  // Walk-in patient selection state when booking as Clinic Staff / Clinic Admin
  const [walkInPatientId, setWalkInPatientId] = useState<string>(urlPatientId);
  const [walkInPatientName, setWalkInPatientName] = useState<string>(urlPatientName);
  const [walkInLookupForm, setWalkInLookupForm] = useState({ fullName: '', phone: '' });
  const [walkInLookupBusy, setWalkInLookupBusy] = useState(false);

  const [isDoctorSearchOpen, setIsDoctorSearchOpen] = useState<boolean>(false);
  const userPickedDateRef = useRef(false);

  const [bookingSuccess, setBookingSuccess] = useState<any>(null);
  const [bookingError, setBookingError] = useState<string | null>(null);

  const todayStr = useMemo(() => getTodayIST(), []);

  // 1. Load patient profile for city context
  const { data: profileData, isLoading: loadingProfile } = useQuery({
    queryKey: ['patient-profile'],
    queryFn: async () => {
      const res: any = await api.get('/patients/profile');
      return res?.data;
    },
    enabled: Boolean(user?.patientId),
  });

  const patientCityId: string | undefined = profileData?.cityId || undefined;

  // 2. Load all verified active clinics across network
  const {
    data: clinicsData,
    isLoading: loadingClinics,
    isError: clinicsError,
    refetch: refetchClinics,
  } = useQuery({
    queryKey: ['clinics-booking-all'],
    queryFn: async () => {
      const res: any = await api.get('/clinics');
      return res?.data || [];
    },
  });
  const allClinics: any[] = clinicsData || [];

  // Enforce clinic staff/admin clinic scope & sync URL clinicId/doctorId changes
  useEffect(() => {
    if (isClinicOperator && user?.clinicId) {
      setClinicId(user.clinicId);
      const target = allClinics.find((c) => c.id === user.clinicId);
      if (target && urlDoctorId && (target.doctors || []).some((d: any) => d.id === urlDoctorId)) {
        setDoctorId(urlDoctorId);
      }
      return;
    }
    if (urlClinicId && allClinics.length > 0) {
      const target = allClinics.find((c) => c.id === urlClinicId);
      if (target) {
        setClinicId(target.id);
        if (urlDoctorId && (target.doctors || []).some((d: any) => d.id === urlDoctorId)) {
          setDoctorId(urlDoctorId);
        }
      }
    }
  }, [isClinicOperator, user?.clinicId, urlClinicId, urlDoctorId, allClinics]);

  // Smart default clinic selection when visiting /patient/book without URL param
  useEffect(() => {
    if (clinicId || allClinics.length === 0 || (user?.patientId && loadingProfile)) return;

    const localClinics = patientCityId
      ? allClinics.filter((c) => c.cityId === patientCityId)
      : allClinics;

    const pool = localClinics.length > 0 ? localClinics : allClinics;

    const bestClinic =
      pool.find((c) => c.upcomingSlotsCount > 0) ||
      pool.find((c) => (c.doctors?.length || 0) > 0) ||
      pool[0];

    if (bestClinic) {
      setClinicId(bestClinic.id);
    }
  }, [clinicId, allClinics, patientCityId, loadingProfile, user?.patientId]);

  const selectedClinic = useMemo(
    () => allClinics.find((c) => c.id === clinicId) || null,
    [allClinics, clinicId]
  );

  const availableDoctors: any[] = selectedClinic?.doctors || [];
  const selectedDoctor = useMemo(
    () => availableDoctors.find((d) => d.id === doctorId) || null,
    [availableDoctors, doctorId]
  );

  // When clinic changes, pick the first doctor with slots (or first doctor) or clear doctorId
  useEffect(() => {
    if (!selectedClinic) {
      setDoctorId('');
      setSlotDate('');
      setSlotId('');
      return;
    }

    const docs = selectedClinic.doctors || [];
    const stillValid = docs.some((d: any) => d.id === doctorId);
    if (!stillValid) {
      const bestDoc = docs.find((d: any) => d.upcomingSlotsCount > 0) || docs[0];
      setDoctorId(bestDoc ? bestDoc.id : '');
      setSlotDate('');
      setSlotId('');
    }
  }, [selectedClinic, doctorId]);

  // When doctor changes, reset manual date choice flag
  useEffect(() => {
    userPickedDateRef.current = Boolean(urlSlotDate);
  }, [doctorId, urlSlotDate]);

  // 3. Fetch all upcoming open slots for the selected clinic + doctor
  const {
    data: allUpcomingSlotsData,
    isLoading: slotsLoading,
    isError: slotsError,
    refetch: refetchSlots,
  } = useQuery({
    queryKey: ['available-slots', clinicId, doctorId],
    queryFn: async () => {
      if (!clinicId || !doctorId) return [];
      const res: any = await api.get(`/clinics/${clinicId}/slots`, {
        params: { doctorId },
      });
      return res?.data || [];
    },
    enabled: Boolean(clinicId && doctorId),
  });

  const allUpcomingSlots: any[] = allUpcomingSlotsData || [];

  // Build available dates with counts
  const availableDates = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of allUpcomingSlots) {
      counts.set(s.slotDate, (counts.get(s.slotDate) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, count]) => ({ date, count }));
  }, [allUpcomingSlots]);

  // Auto-select earliest date with open slots ONLY when doctor changes or before user picks a custom date
  useEffect(() => {
    if (availableDates.length === 0) {
      if (!userPickedDateRef.current) {
        setSlotDate(todayStr);
      }
      setSlotId('');
      return;
    }

    if (userPickedDateRef.current && slotDate) {
      return;
    }

    if (!slotDate || !availableDates.some((d) => d.date === slotDate)) {
      setSlotDate(availableDates[0].date);
      if (!urlSlotId) setSlotId('');
    }
  }, [availableDates, todayStr, doctorId, urlSlotId]);

  const slotsForSelectedDate = useMemo(
    () => allUpcomingSlots.filter((s) => s.slotDate === slotDate),
    [allUpcomingSlots, slotDate]
  );

  const groupedSlots = useMemo(() => {
    const morning: any[] = [];
    const afternoon: any[] = [];
    const evening: any[] = [];
    for (const s of slotsForSelectedDate) {
      const hour = Number((s.startTime || '00:00').split(':')[0]);
      if (hour < 12) morning.push(s);
      else if (hour < 17) afternoon.push(s);
      else evening.push(s);
    }
    return { morning, afternoon, evening };
  }, [slotsForSelectedDate]);

  const selectedSlot = useMemo(
    () => slotsForSelectedDate.find((s) => s.slotId === slotId) || null,
    [slotsForSelectedDate, slotId]
  );

  // 4. Book Appointment Mutation
  const bookMutation = useMutation({
    mutationFn: async (payload: {
      clinicId: string;
      doctorId: string;
      slotId: string;
      reasonForVisit: string;
      patientId?: string;
    }) => {
      const res: any = await api.post('/appointments', payload);
      return res?.data;
    },
    onSuccess: (data) => {
      setBookingSuccess(data);
      setBookingError(null);
      queryClient.invalidateQueries({ queryKey: ['available-slots'] });
      queryClient.invalidateQueries({ queryKey: ['clinics-booking-all'] });
      queryClient.invalidateQueries({ queryKey: ['my-appointments'] });
      queryClient.invalidateQueries({ queryKey: ['clinic-today-ops'] });
    },
    onError: (err: any) => {
      setBookingError(
        err?.message || 'Slot booking failed. The slot may have already been reserved.'
      );
      queryClient.invalidateQueries({ queryKey: ['available-slots', clinicId, doctorId] });
    },
  });

  const handleResolveWalkInPatient = async () => {
    setBookingError(null);
    if (walkInLookupForm.phone.trim().length < 10 || walkInLookupForm.fullName.trim().length < 2) {
      setBookingError('Enter patient name (min 2 chars) and 10+ digit phone number to attach/register walk-in patient.');
      return;
    }
    setWalkInLookupBusy(true);
    try {
      const res: any = await api.post('/clinic-operations/walk-in', {
        fullName: walkInLookupForm.fullName.trim(),
        phone: walkInLookupForm.phone.trim(),
      });
      const pt = res?.data?.patient;
      if (pt?.id) {
        setWalkInPatientId(pt.id);
        setWalkInPatientName(pt.fullName);
      }
    } catch (err: any) {
      setBookingError(err?.message || 'Could not resolve walk-in patient profile.');
    } finally {
      setWalkInLookupBusy(false);
    }
  };

  const handleConfirmBooking = (e: React.FormEvent) => {
    e.preventDefault();
    setBookingError(null);
    if (isClinicOperator && !walkInPatientId) {
      setBookingError('Please enter or select a walk-in patient before booking a clinic slot.');
      return;
    }
    if (!clinicId || !doctorId) {
      setBookingError('Please select a clinic and a verified specialist doctor.');
      return;
    }
    if (!slotId) {
      setBookingError('Please select an available time slot.');
      return;
    }
    if (reasonForVisit.trim().length < 3) {
      setBookingError('Please enter your reason for visit / symptoms (at least 3 characters).');
      return;
    }
    bookMutation.mutate({
      clinicId,
      doctorId,
      slotId,
      reasonForVisit: reasonForVisit.trim(),
      ...(isClinicOperator && walkInPatientId ? { patientId: walkInPatientId } : {}),
    });
  };

  const consultationFee = selectedDoctor?.consultationFee ?? 0;
  const totalPayable = consultationFee + CLINIC_SERVICE_FEE;

  if (bookingSuccess) {
    return (
      <div className="max-w-xl mx-auto py-8">
        <div className="bg-white rounded-3xl p-8 border border-emerald-200 shadow-xl text-center">
          <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="w-10 h-10" />
          </div>
          <h2 className="text-2xl font-extrabold text-slate-900">Appointment Confirmed!</h2>
          <p className="text-xs text-slate-500 mt-1">
            Your clinic consultation slot has been reserved in the central healthcare network.
          </p>

          <div className="mt-6 p-5 rounded-2xl bg-slate-50 border border-slate-200/80 text-left space-y-2.5 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500">Appointment No:</span>
              <span className="font-bold text-slate-900 font-mono">
                {bookingSuccess.appointmentNumber}
              </span>
            </div>
            {bookingSuccess.invoice?.invoiceNumber && (
              <div className="flex justify-between">
                <span className="text-slate-500">Invoice No:</span>
                <span className="font-semibold text-slate-800 font-mono">
                  {bookingSuccess.invoice.invoiceNumber}
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-slate-500">Partner Clinic:</span>
              <span className="font-semibold text-slate-900 text-right">
                {bookingSuccess.clinic?.name}
                {bookingSuccess.clinic?.city?.name ? ` (${bookingSuccess.clinic.city.name})` : ''}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Specialist Doctor:</span>
              <span className="font-semibold text-slate-900">
                {formatDoctorTitle(bookingSuccess.doctor?.fullName)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Scheduled Date & Time:</span>
              <span className="font-semibold text-teal-700">
                {bookingSuccess.slot?.slotDate} • {bookingSuccess.slot?.startTime} -{' '}
                {bookingSuccess.slot?.endTime}
              </span>
            </div>
            {bookingSuccess.invoice && (
              <div className="pt-2.5 mt-2.5 border-t border-slate-200 flex justify-between items-center">
                <span className="text-slate-600 font-semibold">Total Payable at Clinic:</span>
                <span className="text-sm font-extrabold text-slate-900">
                  ₹{bookingSuccess.invoice.totalAmount}
                </span>
              </div>
            )}
          </div>

          <div className="mt-6 flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={() => navigate(isClinicOperator ? '/clinic/queue' : '/patient/appointments')}
              className="flex-1 py-2.5 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold shadow-sm cursor-pointer"
            >
              {isClinicOperator ? 'Open Clinic Live Queue' : 'View My Appointments'}
            </button>
            <button
              type="button"
              onClick={() => {
                setBookingSuccess(null);
                setSlotId('');
                setReasonForVisit('');
              }}
              className="py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold cursor-pointer"
            >
              Book Another Session
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {isClinicOperator ? 'Walk-In & Front-Desk Slot Booking' : 'Book Clinic & Tele-Consultation'}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {isClinicOperator
              ? 'Assign a clinic patient to a doctor slot so they appear immediately in Live Queue & Vitals.'
              : 'Select a verified partner clinic, choose an assigned specialist, pick an open slot, and confirm your visit.'}
          </p>
        </div>
        <Link
          to={isClinicOperator ? '/clinic/queue' : '/patient/clinics'}
          className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:border-teal-400 hover:text-teal-700 self-start sm:self-auto"
        >
          <MapPin className="w-3.5 h-3.5" />
          <span>{isClinicOperator ? 'Back to Clinic Queue' : 'Explore All Clinics'}</span>
        </Link>
      </div>

      {/* Sticky 4-Step Progress Bar */}
      <div className="sticky top-0 z-30 -mx-4 sm:-mx-6 lg:-mx-8 bg-white/95 backdrop-blur-md border-b border-slate-200/90 shadow-sm px-4 sm:px-6 lg:px-8 py-3">
        <div className="max-w-6xl mx-auto grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[
            { num: 1, label: 'Partner Clinic', done: Boolean(selectedClinic) },
            { num: 2, label: 'Specialist Doctor', done: Boolean(selectedDoctor) },
            { num: 3, label: 'Date & Time Slot', done: Boolean(selectedSlot) },
            { num: 4, label: 'Symptoms & Confirm', done: Boolean(selectedSlot && reasonForVisit.trim().length >= 3) },
          ].map((step) => (
            <div
              key={step.num}
              className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold flex items-center space-x-2 transition-all ${
                step.done
                  ? 'bg-teal-50 border-teal-300 text-teal-800 shadow-sm'
                  : 'bg-white border-slate-200 text-slate-500'
              }`}
            >
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold flex-shrink-0 ${
                  step.done ? 'bg-teal-600 text-white' : 'bg-slate-200 text-slate-700'
                }`}
              >
                {step.num}
              </span>
              <span className="truncate">{step.label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Booking Content */}
      <div className="pt-2 pb-6">
        <div className="max-w-6xl mx-auto space-y-5">
          {clinicsError && (
            <QueryErrorBanner
              message="Could not load clinics directory right now."
              onRetry={() => refetchClinics()}
            />
          )}

          {bookingError && (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium flex items-center space-x-2">
              <AlertCircle className="w-5 h-5 flex-shrink-0" />
              <span>{bookingError}</span>
            </div>
          )}

          {isClinicOperator && (
            <div className="bg-indigo-50/70 rounded-2xl p-4 sm:p-5 border border-indigo-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-indigo-700" />
                  <h2 className="text-xs font-bold uppercase tracking-wider text-indigo-900">
                    Walk-In / Clinic Patient Assignment
                  </h2>
                </div>
                {walkInPatientId && (
                  <button
                    type="button"
                    onClick={() => {
                      setWalkInPatientId('');
                      setWalkInPatientName('');
                    }}
                    className="text-xs font-semibold text-indigo-700 hover:underline cursor-pointer"
                  >
                    Switch Patient
                  </button>
                )}
              </div>
              {walkInPatientId ? (
                <div className="text-xs font-semibold text-indigo-900 bg-white px-3.5 py-2.5 rounded-xl border border-indigo-200 inline-flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Booking for patient: <strong>{walkInPatientName || walkInPatientId}</strong></span>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                  <div>
                    <label className="block text-[11px] font-semibold text-indigo-900 mb-1">
                      Patient Full Name
                    </label>
                    <input
                      type="text"
                      value={walkInLookupForm.fullName}
                      onChange={(e) => setWalkInLookupForm({ ...walkInLookupForm, fullName: e.target.value })}
                      placeholder="e.g. Suresh Patel"
                      className="w-full px-3 py-2 bg-white border border-indigo-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-indigo-900 mb-1">
                      Patient Phone Number
                    </label>
                    <input
                      type="tel"
                      value={walkInLookupForm.phone}
                      onChange={(e) => setWalkInLookupForm({ ...walkInLookupForm, phone: e.target.value })}
                      placeholder="+919876543210"
                      className="w-full px-3 py-2 bg-white border border-indigo-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={walkInLookupBusy}
                    onClick={handleResolveWalkInPatient}
                    className="py-2 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm cursor-pointer disabled:opacity-50"
                  >
                    {walkInLookupBusy ? 'Looking up...' : 'Attach / Register Patient'}
                  </button>
                </div>
              )}
            </div>
          )}

          <form onSubmit={handleConfirmBooking} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Main Wizard Column */}
        <div className="lg:col-span-8 space-y-6">
          {/* STEP 1: Selected Partner Clinic */}
          <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200 shadow-card space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center space-x-2">
                  <Building2 className="w-4 h-4 text-teal-600" />
                  <span>1. Partner Clinic</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selectedClinic
                    ? `Booking consultation session at ${selectedClinic.name}.`
                    : 'Choose a verified partner clinic below.'}
                </p>
              </div>
              {!isClinicOperator && allClinics.length > 1 && (
                <select
                  aria-label="Select partner clinic"
                  value={clinicId}
                  onChange={(e) => {
                    const nextClinicId = e.target.value;
                    setClinicId(nextClinicId);
                    setSlotId('');
                    if (nextClinicId) {
                      setSearchParams({ clinicId: nextClinicId });
                    }
                  }}
                  className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-500 max-w-xs"
                >
                  <option value="">Switch Partner Clinic...</option>
                  {allClinics.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.city})
                    </option>
                  ))}
                </select>
              )}
            </div>

            {loadingClinics ? (
              <div className="text-xs text-slate-400 py-4">Loading selected partner clinic...</div>
            ) : selectedClinic ? (
              <div className="p-4 rounded-2xl bg-teal-50/50 border border-teal-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start space-x-3.5">
                  {selectedClinic.photoUrl && (
                    <img
                      src={selectedClinic.photoUrl}
                      alt={selectedClinic.name}
                      className="w-20 h-16 rounded-xl object-cover border border-teal-200/70 flex-shrink-0 hidden sm:block"
                    />
                  )}
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[10px] font-bold text-teal-800 bg-teal-100 px-2 py-0.5 rounded uppercase">
                        {selectedClinic.clinicCode}
                      </span>
                      <span className="text-xs font-semibold text-slate-600">
                        {selectedClinic.city}
                      </span>
                      <span className="inline-flex items-center space-x-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                        <ShieldCheck className="w-3 h-3" />
                        <span>Verified Clinic</span>
                      </span>
                    </div>
                    <div className="font-extrabold text-slate-900 text-base">
                      {selectedClinic.name}
                    </div>
                    <div className="text-xs text-slate-600">
                      {selectedClinic.address} • Open {selectedClinic.openingHours}
                    </div>
                  </div>
                </div>

                {!isClinicOperator && (
                  <Link
                    to={`/patient/clinics/${selectedClinic.id}`}
                    className="text-xs font-bold text-teal-700 hover:text-teal-800 hover:underline whitespace-nowrap self-start sm:self-center"
                  >
                    View Clinic Details →
                  </Link>
                )}
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span>
                  {isClinicOperator
                    ? 'Your clinic profile could not be matched cleanly.'
                    : 'No partner clinic selected. Please select one from the dropdown above.'}
                </span>
                <Link
                  to={isClinicOperator ? '/clinic/queue' : '/patient/clinics'}
                  className="font-bold text-teal-700 hover:underline whitespace-nowrap"
                >
                  {isClinicOperator ? 'Return to Clinic Queue →' : 'Browse Partner Clinics →'}
                </Link>
              </div>
            )}
          </div>

          {/* STEP 2: Selected Specialist Doctor + Blurred Doctor Search Popup */}
          <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200 shadow-card space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center space-x-2">
                  <Stethoscope className="w-4 h-4 text-teal-600" />
                  <span>
                    {selectedDoctor ? '2. Selected Specialist Doctor' : '2. Select Specialist Doctor'}
                  </span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selectedDoctor
                    ? `Consulting with ${formatDoctorTitle(selectedDoctor.fullName)} (${selectedDoctor.specialization}).`
                    : `Only verified, active specialists linked to ${selectedClinic?.name || 'the selected clinic'} are shown.`}
                </p>
              </div>

              {selectedDoctor && availableDoctors.length > 1 && (
                <button
                  type="button"
                  onClick={() => setIsDoctorSearchOpen(true)}
                  className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-slate-200 bg-slate-50 text-slate-700 hover:border-teal-400 hover:text-teal-700 transition-all cursor-pointer self-start sm:self-auto"
                >
                  <span>Change Doctor</span>
                </button>
              )}
            </div>

            {!selectedClinic ? (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500">
                Please select a clinic in Step 1 to view its doctors.
              </div>
            ) : availableDoctors.length === 0 ? (
              <div className="p-5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-3">
                <div className="font-bold text-sm">
                  No specialist doctors assigned to {selectedClinic.name} yet
                </div>
                <p className="text-amber-800/90 leading-relaxed">
                  This partner clinic has not linked any verified doctors yet, so online consultations cannot be booked here right now. Please select another clinic with active specialists.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Link
                    to={isClinicOperator ? '/clinic/doctors' : '/patient/clinics'}
                    className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold shadow-sm"
                  >
                    <span>
                      {isClinicOperator
                        ? 'Assign Specialists in Clinic Doctors'
                        : 'Browse Clinics with Available Doctors'}
                    </span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            ) : selectedDoctor ? (
              <div className="p-4 rounded-2xl bg-teal-50/50 border border-teal-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-extrabold text-slate-900 text-base">
                      {formatDoctorTitle(selectedDoctor.fullName)}
                    </span>
                    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-teal-100 text-teal-800">
                      {selectedDoctor.specialization}
                    </span>
                    <span className="inline-flex items-center space-x-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                      <ShieldCheck className="w-3 h-3" />
                      <span>Verified Specialist</span>
                    </span>
                  </div>
                  {(selectedDoctor.qualifications || selectedDoctor.experienceYears) && (
                    <div className="text-xs text-slate-600">
                      {[
                        selectedDoctor.qualifications,
                        selectedDoctor.experienceYears
                          ? `${selectedDoctor.experienceYears} yrs experience`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(' • ')}
                    </div>
                  )}
                  <div className="text-[11px] text-slate-500">
                    {selectedDoctor.nextAvailableDate
                      ? `Next open: ${formatDateLabel(selectedDoctor.nextAvailableDate).short} (${selectedDoctor.upcomingSlotsCount} open slots)`
                      : 'No upcoming schedule published'}
                  </div>
                </div>

                <div className="sm:text-right flex-shrink-0">
                  <div className="text-[10px] font-bold text-slate-400 uppercase">
                    Consultation Fee
                  </div>
                  <div className="text-lg font-extrabold text-slate-900">
                    ₹{selectedDoctor.consultationFee}
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <span className="text-slate-600">Choose a specialist doctor for this clinic.</span>
                <button
                  type="button"
                  onClick={() => setIsDoctorSearchOpen(true)}
                  className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold cursor-pointer w-full sm:w-auto text-center"
                >
                  Find &amp; Select Doctor
                </button>
              </div>
            )}
          </div>

          {selectedClinic && (
            <DoctorSearchModal
              isOpen={isDoctorSearchOpen}
              onClose={() => setIsDoctorSearchOpen(false)}
              clinicName={selectedClinic.name}
              doctors={availableDoctors}
              selectedDoctorId={doctorId}
              actionLabel="Select Doctor"
              onSelectDoctor={(doc) => {
                setDoctorId(doc.id);
                setSlotId('');
                setBookingError(null);
                setIsDoctorSearchOpen(false);
                setSearchParams({ clinicId, doctorId: doc.id }, { replace: true });
              }}
            />
          )}

          {/* STEP 3: Select Date & Time Slot */}
          <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200 shadow-card space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center space-x-2">
                  <Calendar className="w-4 h-4 text-teal-600" />
                  <span>3. Select Date & Available Time Slot</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pick a date with open consultation slots or choose a specific date.
                </p>
              </div>

              {selectedDoctor && (
                <input
                  type="date"
                  min={todayStr}
                  value={slotDate || todayStr}
                  onChange={(e) => {
                    userPickedDateRef.current = true;
                    setSlotDate(e.target.value);
                    setSlotId('');
                  }}
                  className="w-full sm:w-auto px-3 py-2 sm:py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-teal-500 self-start sm:self-auto"
                />
              )}
            </div>

            {!selectedDoctor ? (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500">
                Select a verified doctor above to view their consultation schedule.
              </div>
            ) : slotsError ? (
              <QueryErrorBanner
                message="Could not fetch consultation slots for this specialist."
                onRetry={() => refetchSlots()}
              />
            ) : slotsLoading ? (
              <div className="text-xs text-slate-400 py-4">Loading upcoming doctor schedule...</div>
            ) : availableDates.length === 0 ? (
              <div className="p-4 bg-amber-50 rounded-xl border border-amber-200 text-amber-900 text-xs space-y-1">
                <div className="font-bold">No upcoming slots published yet</div>
                <p>
                  {formatDoctorTitle(selectedDoctor.fullName)} currently has no open consultation slots at{' '}
                  <strong>{selectedClinic?.name}</strong>. Please choose another specialist or clinic.
                </p>
              </div>
            ) : (
              <>
                {/* Clickable Available Date Pills */}
                <div className="flex flex-wrap gap-2">
                  {availableDates.map(({ date, count }) => {
                    const { short, dayTag } = formatDateLabel(date);
                    const active = slotDate === date;
                    return (
                      <button
                        key={date}
                        type="button"
                        onClick={() => {
                          setSlotDate(date);
                          setSlotId('');
                        }}
                        className={`px-3.5 py-2 rounded-xl border text-left transition-all cursor-pointer ${
                          active
                            ? 'bg-teal-600 text-white border-teal-600 shadow-sm'
                            : 'bg-slate-50 text-slate-800 border-slate-200 hover:border-teal-400'
                        }`}
                      >
                        <div className="text-xs font-bold">
                          {dayTag ? `${dayTag} (${short})` : short}
                        </div>
                        <div
                          className={`text-[10px] font-medium ${
                            active ? 'text-teal-100' : 'text-emerald-700'
                          }`}
                        >
                          {count} slot{count > 1 ? 's' : ''} open
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Time Slots for Selected Date */}
                {slotsForSelectedDate.length === 0 ? (
                  <div className="p-4 bg-amber-50 rounded-xl border border-amber-200 text-amber-800 text-xs">
                    No open slots on <strong>{slotDate}</strong>. Select one of the available dates above.
                  </div>
                ) : (
                  <div className="space-y-4 pt-1">
                    {[
                      { label: 'Morning Slots', items: groupedSlots.morning },
                      { label: 'Afternoon Slots', items: groupedSlots.afternoon },
                      { label: 'Evening Slots', items: groupedSlots.evening },
                    ]
                      .filter((group) => group.items.length > 0)
                      .map((group) => (
                        <div key={group.label}>
                          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2 flex items-center space-x-1.5">
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                            <span>{group.label}</span>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                            {group.items.map((slot) => (
                              <button
                                key={slot.slotId}
                                type="button"
                                onClick={() => {
                                  setSlotId(slot.slotId);
                                  setBookingError(null);
                                }}
                                className={`py-2.5 px-3 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                                  slotId === slot.slotId
                                    ? 'bg-teal-600 text-white border-teal-600 shadow-sm ring-2 ring-teal-500/20'
                                    : 'bg-slate-50 text-slate-800 border-slate-200 hover:border-teal-400 hover:bg-white'
                                }`}
                              >
                                {slot.startTime} - {slot.endTime}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </>
            )}
          </div>

          {/* STEP 4: Reason for Visit / Symptoms */}
          <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200 shadow-card space-y-3">
            <div>
              <label className="block text-sm font-bold text-slate-900 uppercase tracking-wider">
                4. Reason for Visit / Symptoms
              </label>
              <p className="text-xs text-slate-500 mt-0.5">
                Help the clinic nurse and remote doctor prepare before your consultation.
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {SYMPTOM_SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() =>
                    setReasonForVisit((prev) => {
                      const trimmed = prev.trim();
                      if (!trimmed) return suggestion;
                      if (trimmed.toLowerCase().includes(suggestion.toLowerCase())) return prev;
                      return `${trimmed}, ${suggestion}`;
                    })
                  }
                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-teal-50 hover:text-teal-800 text-[11px] font-medium text-slate-700 border border-slate-200 transition-colors cursor-pointer"
                >
                  + {suggestion}
                </button>
              ))}
            </div>

            <textarea
              required
              minLength={3}
              rows={3}
              value={reasonForVisit}
              onChange={(e) => setReasonForVisit(e.target.value)}
              placeholder="Describe your symptoms, duration, or purpose of visit (e.g. High fever and dry cough for 2 days)..."
              className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white"
            />
          </div>
        </div>

        {/* Right Sticky Booking & Fee Summary Column */}
        <div className="lg:col-span-4 lg:sticky lg:top-[84px] space-y-4">
          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-card space-y-4">
            <div className="flex items-center space-x-2 border-b border-slate-100 pb-3">
              <Receipt className="w-4 h-4 text-teal-600" />
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                Booking Summary
              </h3>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <div className="text-slate-400 font-semibold uppercase text-[10px]">
                  Partner Clinic
                </div>
                <div className="font-bold text-slate-900 mt-0.5">
                  {selectedClinic ? selectedClinic.name : 'Not selected'}
                </div>
                {selectedClinic && (
                  <div className="text-slate-500">
                    {selectedClinic.address}, {selectedClinic.city}
                  </div>
                )}
              </div>

              <div>
                <div className="text-slate-400 font-semibold uppercase text-[10px]">
                  Specialist Doctor
                </div>
                <div className="font-bold text-slate-900 mt-0.5">
                  {selectedDoctor ? formatDoctorTitle(selectedDoctor.fullName) : 'Not selected'}
                </div>
                {selectedDoctor && (
                  <div className="text-teal-700 font-medium">{selectedDoctor.specialization}</div>
                )}
              </div>

              <div>
                <div className="text-slate-400 font-semibold uppercase text-[10px]">
                  Date & Time Slot
                </div>
                <div className="font-bold text-slate-900 mt-0.5">
                  {selectedSlot
                    ? `${selectedSlot.slotDate} • ${selectedSlot.startTime} - ${selectedSlot.endTime}`
                    : 'Not selected'}
                </div>
              </div>
            </div>

            {/* Fee Breakdown */}
            <div className="pt-3 border-t border-slate-100 space-y-2 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Doctor Consultation Fee</span>
                <span className="font-semibold text-slate-900">
                  {selectedDoctor ? `₹${consultationFee}` : '—'}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Clinic Facility & Tele-Support Fee</span>
                <span className="font-semibold text-slate-900">
                  {selectedDoctor ? `₹${CLINIC_SERVICE_FEE}` : '—'}
                </span>
              </div>
              <div className="pt-2 border-t border-slate-200 flex justify-between items-center">
                <span className="font-bold text-slate-900">Total Payable at Clinic</span>
                <span className="text-base font-extrabold text-teal-700 inline-flex items-center">
                  <IndianRupee className="w-3.5 h-3.5 mr-0.5" />
                  {selectedDoctor ? totalPayable : '—'}
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={
                !selectedClinic ||
                !selectedDoctor ||
                !slotId ||
                reasonForVisit.trim().length < 3 ||
                bookMutation.isPending
              }
              className="w-full py-3 px-5 rounded-xl bg-teal-600 hover:bg-teal-700 active:bg-teal-800 text-white text-sm font-bold shadow-lg shadow-teal-600/20 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center space-x-2 cursor-pointer"
            >
              <span>{bookMutation.isPending ? 'Reserving Slot...' : 'Confirm Appointment'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <p className="text-[11px] text-slate-400 text-center leading-relaxed">
              Instant slot lock with atomic concurrency protection. Free cancellation up to 2 hours before appointment time.
            </p>
          </div>
        </div>
          </form>
        </div>
      </div>
    </div>
  );
};
