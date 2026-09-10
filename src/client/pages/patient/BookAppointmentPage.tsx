import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import api from '../../services/api';
import { Stethoscope, Calendar, Clock, MapPin, CheckCircle2, AlertCircle, ArrowLeft, ArrowRight } from 'lucide-react';

export const BookAppointmentPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [clinicId, setClinicId] = useState<string>(searchParams.get('clinicId') || '');
  const [doctorId, setDoctorId] = useState<string>('');
  const [slotDate, setSlotDate] = useState<string>(() => {
    const today = new Date();
    return today.toISOString().split('T')[0];
  });
  const [slotId, setSlotId] = useState<string>('');
  const [reasonForVisit, setReasonForVisit] = useState<string>('');
  const [bookingSuccess, setBookingSuccess] = useState<any>(null);
  const [bookingError, setBookingError] = useState<string | null>(null);

  // 1. Fetch Clinics
  const { data: clinicsData } = useQuery({
    queryKey: ['clinics-all'],
    queryFn: async () => {
      const res: any = await api.get('/clinics');
      return res?.data || [];
    },
  });
  const clinics: any[] = clinicsData || [];

  // Set default clinic if none selected
  useEffect(() => {
    if (!clinicId && clinics.length > 0) {
      setClinicId(clinics[0].id);
    }
  }, [clinics, clinicId]);

  const selectedClinic = clinics.find((c) => c.id === clinicId);
  const availableDoctors = selectedClinic?.doctors || [];

  // Set default doctor when clinic changes
  useEffect(() => {
    if (availableDoctors.length > 0 && !doctorId) {
      setDoctorId(availableDoctors[0].id);
    }
  }, [availableDoctors, doctorId]);

  // 2. Fetch Available Slots for Selected Clinic & Doctor & Date
  const { data: slotsData, isLoading: slotsLoading } = useQuery({
    queryKey: ['available-slots', clinicId, doctorId, slotDate],
    queryFn: async () => {
      if (!clinicId || !doctorId || !slotDate) return [];
      const res: any = await api.get(`/clinics/${clinicId}/slots`, {
        params: { doctorId, date: slotDate },
      });
      return res?.data || [];
    },
    enabled: Boolean(clinicId && doctorId && slotDate),
  });

  const slots: any[] = slotsData || [];

  // 3. Book Appointment Mutation with Concurrency Handling
  const bookMutation = useMutation({
    mutationFn: async (payload: { clinicId: string; doctorId: string; slotId: string; reasonForVisit: string }) => {
      const res: any = await api.post('/appointments', payload);
      return res?.data;
    },
    onSuccess: (data) => {
      setBookingSuccess(data);
      setBookingError(null);
    },
    onError: (err: any) => {
      setBookingError(err.message || 'Slot booking failed. The slot may have already been reserved.');
    },
  });

  const handleConfirmBooking = (e: React.FormEvent) => {
    e.preventDefault();
    setBookingError(null);
    if (!slotId) {
      setBookingError('Please select an available time slot.');
      return;
    }
    bookMutation.mutate({
      clinicId,
      doctorId,
      slotId,
      reasonForVisit,
    });
  };

  if (bookingSuccess) {
    return (
      <div className="max-w-xl mx-auto py-10">
        <div className="bg-white rounded-3xl p-8 border border-emerald-200 shadow-xl text-center">
          <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="w-10 h-10" />
          </div>
          <h2 className="text-2xl font-extrabold text-slate-900">Appointment Confirmed!</h2>
          <p className="text-xs text-slate-500 mt-1">Your slot has been reserved successfully in the central network.</p>

          <div className="mt-6 p-4 rounded-2xl bg-slate-50 border border-slate-200/80 text-left space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500">Appointment No:</span>
              <span className="font-bold text-slate-900">{bookingSuccess.appointmentNumber}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Clinic:</span>
              <span className="font-semibold text-slate-900">{bookingSuccess.clinic?.name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Doctor:</span>
              <span className="font-semibold text-slate-900">{bookingSuccess.doctor?.fullName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Date & Time:</span>
              <span className="font-semibold text-teal-700">
                {bookingSuccess.slot?.slotDate} at {bookingSuccess.slot?.startTime} - {bookingSuccess.slot?.endTime}
              </span>
            </div>
          </div>

          <div className="mt-6 flex gap-3">
            <button
              onClick={() => navigate('/patient/appointments')}
              className="flex-1 py-2.5 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold shadow-sm"
            >
              View My Appointments
            </button>
            <button
              onClick={() => {
                setBookingSuccess(null);
                setSlotId('');
                setReasonForVisit('');
              }}
              className="py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold"
            >
              Book Another
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Book Clinic & Tele-Consultation</h1>
        <p className="text-sm text-slate-500 mt-1">
          Follow the 5-step appointment wizard to reserve an on-site clinic slot with a remote doctor.
        </p>
      </div>

      {bookingError && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium flex items-center space-x-2">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          <span>{bookingError}</span>
        </div>
      )}

      <form onSubmit={handleConfirmBooking} className="bg-white rounded-2xl p-6 border border-slate-200 shadow-card space-y-6">
        {/* Step 1: Health Problem / Reason */}
        <div>
          <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-2">
            1. Reason for Visit / Symptoms
          </label>
          <textarea
            required
            rows={2}
            value={reasonForVisit}
            onChange={(e) => setReasonForVisit(e.target.value)}
            placeholder="e.g. High fever, productive cough, severe sore throat for 2 days..."
            className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:bg-white"
          />
        </div>

        {/* Step 2: Clinic Selection */}
        <div>
          <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-2">
            2. Select Partner Clinic
          </label>
          <select
            value={clinicId}
            onChange={(e) => {
              setClinicId(e.target.value);
              setDoctorId('');
              setSlotId('');
            }}
            className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:ring-2 focus:ring-teal-500"
          >
            {clinics.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.city}) - {c.openingHours}
              </option>
            ))}
          </select>
        </div>

        {/* Step 3: Doctor Selection */}
        <div>
          <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-2">
            3. Select Specialist Doctor
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {availableDoctors.map((doc: any) => (
              <div
                key={doc.id}
                onClick={() => {
                  setDoctorId(doc.id);
                  setSlotId('');
                }}
                className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                  doctorId === doc.id
                    ? 'border-teal-500 bg-teal-50/70 ring-2 ring-teal-500/20'
                    : 'border-slate-200 bg-slate-50 hover:bg-slate-100'
                }`}
              >
                <div className="font-bold text-slate-900 text-sm">{doc.fullName}</div>
                <div className="text-xs text-teal-700 font-medium">{doc.specialization}</div>
                <div className="text-xs text-slate-500 mt-1">Consultation Fee: ₹{doc.consultationFee}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Step 4: Target Date */}
        <div>
          <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-2">
            4. Select Appointment Date
          </label>
          <input
            type="date"
            required
            value={slotDate}
            onChange={(e) => {
              setSlotDate(e.target.value);
              setSlotId('');
            }}
            className="px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:ring-2 focus:ring-teal-500"
          />
        </div>

        {/* Step 5: Available Time Slots */}
        <div>
          <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-2">
            5. Select Available Time Slot
          </label>
          {slotsLoading ? (
            <div className="text-xs text-slate-400 py-3">Fetching available slots...</div>
          ) : slots.length === 0 ? (
            <div className="p-4 bg-amber-50 rounded-xl border border-amber-200 text-amber-800 text-xs">
              No open slots available for the selected doctor on this date. Please pick another date or doctor.
            </div>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
              {slots.map((slot) => (
                <button
                  key={slot.slotId}
                  type="button"
                  onClick={() => setSlotId(slot.slotId)}
                  className={`py-2.5 px-3 rounded-xl text-xs font-semibold border transition-all ${
                    slotId === slot.slotId
                      ? 'bg-teal-600 text-white border-teal-600 shadow-sm'
                      : 'bg-slate-50 text-slate-800 border-slate-200 hover:border-teal-400'
                  }`}
                >
                  {slot.startTime} - {slot.endTime}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="pt-4 border-t border-slate-100 flex justify-end">
          <button
            type="submit"
            disabled={!slotId || !reasonForVisit || bookMutation.isPending}
            className="py-3 px-6 rounded-xl bg-teal-600 hover:bg-teal-700 active:bg-teal-800 text-white text-sm font-bold shadow-lg shadow-teal-600/20 disabled:opacity-50 transition-all flex items-center space-x-2"
          >
            <span>{bookMutation.isPending ? 'Reserving Slot...' : 'Confirm Appointment'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </form>
    </div>
  );
};
