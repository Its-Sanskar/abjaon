import React, { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { UserRole } from '../../../shared/enums';
import { AccountSecurityCard } from '../../components/profile/AccountSecurityCard';
import { QueryErrorBanner } from '../../components/ui/QueryErrorBanner';
import {
  User,
  Phone,
  Mail,
  Stethoscope,
  Building2,
  Shield,
  ShieldCheck,
  Save,
  CheckCircle,
  AlertCircle,
  Loader2,
  Clock,
  Award,
  MapPin,
  IndianRupee,
} from 'lucide-react';

/**
 * Unified personal & role profile management page for Doctor, Clinic Staff/Admin, and Master Admin dashboards.
 */
export const RoleProfilePage: React.FC = () => {
  const { user: authUser, refreshUserContext } = useAuth();
  const queryClient = useQueryClient();

  const {
    data: sessionData,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['account-profile'],
    queryFn: async () => {
      const res: any = await api.get('/auth/me');
      return res?.data;
    },
  });

  const sessionUser = sessionData?.user || authUser;
  const doctor = sessionData?.doctor || null;
  const clinicStaff = sessionData?.clinicStaff || null;
  const clinic = sessionData?.clinic || clinicStaff?.clinic || null;
  const accountMeta = sessionData?.accountMeta || {};

  const role = sessionUser?.role as UserRole | undefined;
  const isDoctor = role === UserRole.DOCTOR;
  const isClinicUser = role === UserRole.CLINIC_STAFF || role === UserRole.CLINIC_ADMIN;
  const isClinicAdmin = role === UserRole.CLINIC_ADMIN;
  const isMasterAdmin = role === UserRole.MASTER_ADMIN;

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    // Doctor fields
    specialization: '',
    qualifications: '',
    experienceYears: '0',
    consultationFee: '300',
    bio: '',
    // Clinic Staff / Admin fields
    designation: '',
    clinicPhone: '',
    clinicEmail: '',
    clinicAddressLine: '',
    openingTime: '08:00',
    closingTime: '20:00',
  });

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    if (!sessionData?.user) return;
    const u = sessionData.user;
    const doc = sessionData.doctor;
    const staff = sessionData.clinicStaff;
    const cl = sessionData.clinic || staff?.clinic;

    setForm({
      fullName: doc?.fullName || staff?.fullName || u.fullName || '',
      email: u.email || '',
      phone: u.phone || '',
      specialization: doc?.specialization || '',
      qualifications: doc?.qualifications || '',
      experienceYears: doc ? String(doc.experienceYears ?? 0) : '0',
      consultationFee: doc ? String(doc.consultationFee ?? 300) : '300',
      bio: doc?.bio || '',
      designation: staff?.designation || '',
      clinicPhone: cl?.phone || '',
      clinicEmail: cl?.email || '',
      clinicAddressLine: cl?.addressLine || '',
      openingTime: cl?.openingTime || '08:00',
      closingTime: cl?.closingTime || '20:00',
    });
  }, [sessionData]);

  const updateMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res: any = await api.put('/auth/profile', payload);
      return res?.data;
    },
    onSuccess: async () => {
      setFeedback({
        type: 'success',
        message: 'Your profile and personal account information have been saved.',
      });
      await queryClient.invalidateQueries({ queryKey: ['account-profile'] });
      await queryClient.invalidateQueries({ queryKey: ['clinic-doctors'] });
      await queryClient.invalidateQueries({ queryKey: ['admin-clinic-activity'] });
      await refreshUserContext();
    },
    onError: (err: any) => {
      const detailMsg =
        err?.details && Array.isArray(err.details)
          ? err.details.map((d: any) => d.message).join(' • ')
          : err?.message;
      setFeedback({
        type: 'error',
        message: detailMsg || 'Failed to update profile.',
      });
    },
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!form.phone.trim() || form.phone.trim().length < 10) {
      setFeedback({ type: 'error', message: 'Please enter a valid mobile number (at least 10 digits).' });
      return;
    }

    const payload: any = {
      email: form.email.trim() || null,
      phone: form.phone.trim(),
    };

    if (isDoctor) {
      if (form.fullName.trim().length < 2) {
        setFeedback({ type: 'error', message: 'Doctor name must be at least 2 characters.' });
        return;
      }
      payload.fullName = form.fullName.trim();
      payload.specialization = form.specialization.trim();
      payload.qualifications = form.qualifications.trim();
      payload.experienceYears = Math.max(0, parseInt(form.experienceYears, 10) || 0);
      payload.consultationFee = Math.max(0, parseFloat(form.consultationFee) || 0);
      payload.bio = form.bio.trim() || null;
    } else if (isClinicUser) {
      if (form.fullName.trim().length < 2 || form.designation.trim().length < 2) {
        setFeedback({ type: 'error', message: 'Full name and designation are required (min 2 chars).' });
        return;
      }
      payload.fullName = form.fullName.trim();
      payload.designation = form.designation.trim();

      if (isClinicAdmin) {
        if (form.closingTime <= form.openingTime) {
          setFeedback({ type: 'error', message: 'Clinic closing time must be later than opening time.' });
          return;
        }
        payload.clinicPhone = form.clinicPhone.trim();
        payload.clinicEmail = form.clinicEmail.trim() || null;
        payload.clinicAddressLine = form.clinicAddressLine.trim();
        payload.openingTime = form.openingTime;
        payload.closingTime = form.closingTime;
      }
    }

    updateMutation.mutate(payload);
  };

  if (isLoading) {
    return (
      <div className="max-w-5xl mx-auto p-12 text-center text-slate-500 text-sm flex items-center justify-center space-x-2">
        <Loader2 className="w-5 h-5 animate-spin text-teal-600" />
        <span>Loading your account &amp; profile settings...</span>
      </div>
    );
  }

  const displayName = isDoctor
    ? /^dr\.?\s/i.test(form.fullName || '')
      ? form.fullName
      : `Dr. ${form.fullName || 'Doctor'}`
    : form.fullName || (isMasterAdmin ? 'System Administrator' : 'Account User');

  const roleHeaderLabel = isDoctor
    ? 'Specialist Doctor Profile'
    : isClinicUser
    ? isClinicAdmin
      ? 'Clinic Administrator Profile'
      : 'Clinic Staff Profile'
    : 'Master Administrator Profile';

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl p-6 sm:p-8 bg-gradient-to-r from-teal-700 via-teal-800 to-slate-900 text-white shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center space-x-4 min-w-0">
          <div className="w-16 h-16 rounded-2xl bg-white/15 backdrop-blur-sm border border-white/25 flex items-center justify-center text-2xl font-extrabold text-white flex-shrink-0">
            {(form.fullName || displayName).trim().charAt(0).toUpperCase() || 'A'}
          </div>
          <div className="min-w-0">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-teal-500/30 text-teal-100 border border-teal-400/30 mb-1.5">
              {roleHeaderLabel}
            </span>
            <h1 className="text-2xl font-extrabold text-white truncate">{displayName}</h1>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-teal-100/90 mt-1">
              <span className="flex items-center space-x-1">
                <Phone className="w-3.5 h-3.5 flex-shrink-0" />
                <span>{sessionUser?.phone || 'Not set'}</span>
              </span>
              {sessionUser?.email && (
                <span className="flex items-center space-x-1">
                  <Mail className="w-3.5 h-3.5 flex-shrink-0" />
                  <span>{sessionUser.email}</span>
                </span>
              )}
              {clinic?.name && (
                <span className="flex items-center space-x-1">
                  <Building2 className="w-3.5 h-3.5 flex-shrink-0" />
                  <span>{clinic.name}</span>
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center space-x-2 text-xs bg-white/10 px-3.5 py-2 rounded-xl border border-white/15 self-start sm:self-auto flex-shrink-0">
          <ShieldCheck className="w-4 h-4 text-emerald-300 flex-shrink-0" />
          <span>{accountMeta.status || 'ACTIVE'} Account</span>
        </div>
      </div>

      {isError && (
        <QueryErrorBanner
          message="Could not load your profile details right now."
          onRetry={() => refetch()}
        />
      )}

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

      {!isError && (
        <form onSubmit={handleSave} className="space-y-6">
          {/* Card 1: Personal & Login Contact Details */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-6 space-y-5">
            <div className="flex items-center space-x-2 border-b border-slate-100 pb-3">
              <User className="w-5 h-5 text-teal-600" />
              <h2 className="text-base font-bold text-slate-900">
                Personal &amp; Account Contact Details
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {!isMasterAdmin ? (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Full Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    placeholder={isDoctor ? 'e.g. Amit Verma' : 'Full Name'}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:bg-white focus:outline-none"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Platform Role
                  </label>
                  <input
                    type="text"
                    disabled
                    value="System Administrator (Master Admin)"
                    className="w-full px-3.5 py-2.5 bg-slate-100 border border-slate-200 rounded-xl text-sm text-slate-600 cursor-not-allowed"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  Mobile Number <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
                  <input
                    type="tel"
                    required
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="+919876543210"
                    className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="name@abjaon.com"
                    className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {isClinicUser && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Role / Designation <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={form.designation}
                    onChange={(e) => setForm({ ...form, designation: e.target.value })}
                    placeholder="e.g. Clinic Operations Manager"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:bg-white focus:outline-none"
                  />
                </div>
              )}

              {isMasterAdmin && (
                <div className="flex flex-col justify-center p-3.5 rounded-xl bg-purple-50 border border-purple-200 text-xs text-purple-900 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <Shield className="w-4 h-4 text-purple-700" />
                    <span>Network Governance Authority</span>
                  </div>
                  <div className="text-purple-800/90">
                    Full access to clinic approvals, doctor credential verification, clinic activity telemetry, and audit logs.
                  </div>
                </div>
              )}
            </div>

            {accountMeta.lastLoginAt && (
              <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-4 text-[11px] text-slate-500">
                <span>
                  Last Sign-In: <strong className="text-slate-700">{new Date(accountMeta.lastLoginAt).toLocaleString()}</strong>
                </span>
                {accountMeta.createdAt && (
                  <span>
                    Member Since: <strong className="text-slate-700">{new Date(accountMeta.createdAt).toLocaleDateString()}</strong>
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Card 2A: Doctor Professional Credentials & Practice Details */}
          {isDoctor && doctor && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center space-x-2">
                  <Stethoscope className="w-5 h-5 text-blue-600" />
                  <h2 className="text-base font-bold text-slate-900">
                    Clinical Profile &amp; Consultation Settings
                  </h2>
                </div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <Award className="w-3.5 h-3.5" />
                  <span>
                    {doctor.isVerified ? 'Verified License' : 'Pending Verification'} •{' '}
                    {doctor.registrationNumber}
                  </span>
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Specialization <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={form.specialization}
                    onChange={(e) => setForm({ ...form, specialization: e.target.value })}
                    placeholder="e.g. General Physician, Cardiologist"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Qualifications <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={form.qualifications}
                    onChange={(e) => setForm({ ...form, qualifications: e.target.value })}
                    placeholder="e.g. MBBS, MD (Internal Medicine)"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Years of Experience
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={70}
                    value={form.experienceYears}
                    onChange={(e) => setForm({ ...form, experienceYears: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Consultation Fee (INR)
                  </label>
                  <div className="relative">
                    <IndianRupee className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
                    <input
                      type="number"
                      min={0}
                      max={50000}
                      value={form.consultationFee}
                      onChange={(e) => setForm({ ...form, consultationFee: e.target.value })}
                      className="w-full pl-9 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Short Professional Bio (Shown to Patients)
                  </label>
                  <textarea
                    rows={3}
                    value={form.bio}
                    onChange={(e) => setForm({ ...form, bio: e.target.value })}
                    placeholder="Summarize clinical experience, languages spoken, and areas of focus..."
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold text-slate-800">Medical Council:</span>{' '}
                  {doctor.medicalCouncil} •{' '}
                  <span className="font-semibold text-slate-800">Reg #:</span>{' '}
                  <span className="font-mono font-bold text-slate-900">{doctor.registrationNumber}</span>
                </div>
                <div className="text-[11px] text-slate-500">
                  Affiliated with {(doctor.clinicAssocs || []).length} partner clinic(s)
                </div>
              </div>
            </div>
          )}

          {/* Card 2B: Clinic Facility Profile Details */}
          {isClinicUser && clinic && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center space-x-2">
                  <Building2 className="w-5 h-5 text-emerald-600" />
                  <h2 className="text-base font-bold text-slate-900">
                    Partner Clinic Facility Details
                  </h2>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-teal-50 text-teal-800 border border-teal-200 font-mono text-xs font-bold">
                  {clinic.clinicCode} • {clinic.city?.name || 'Partner Hub'}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Clinic Desk Phone
                  </label>
                  <input
                    type="text"
                    disabled={!isClinicAdmin}
                    value={form.clinicPhone}
                    onChange={(e) => setForm({ ...form, clinicPhone: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm disabled:bg-slate-100 disabled:text-slate-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Clinic Desk Email
                  </label>
                  <input
                    type="email"
                    disabled={!isClinicAdmin}
                    value={form.clinicEmail}
                    onChange={(e) => setForm({ ...form, clinicEmail: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm disabled:bg-slate-100 disabled:text-slate-500"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Facility Street Address
                  </label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
                    <input
                      type="text"
                      disabled={!isClinicAdmin}
                      value={form.clinicAddressLine}
                      onChange={(e) => setForm({ ...form, clinicAddressLine: e.target.value })}
                      className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm disabled:bg-slate-100 disabled:text-slate-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Opening Time
                  </label>
                  <div className="relative">
                    <Clock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
                    <input
                      type="time"
                      disabled={!isClinicAdmin}
                      value={form.openingTime}
                      onChange={(e) => setForm({ ...form, openingTime: e.target.value })}
                      className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm disabled:bg-slate-100 disabled:text-slate-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Closing Time
                  </label>
                  <div className="relative">
                    <Clock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
                    <input
                      type="time"
                      disabled={!isClinicAdmin}
                      value={form.closingTime}
                      onChange={(e) => setForm({ ...form, closingTime: e.target.value })}
                      className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm disabled:bg-slate-100 disabled:text-slate-500"
                    />
                  </div>
                </div>
              </div>

              {!isClinicAdmin && (
                <p className="text-[11px] text-slate-500">
                  Facility contact details and hours can only be modified by your Clinic Administrator.
                </p>
              )}
            </div>
          )}

          {/* Save Button */}
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={updateMutation.isPending}
              className="inline-flex items-center space-x-2 px-6 py-3 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-sm font-bold shadow-md transition-all cursor-pointer disabled:opacity-50"
            >
              {updateMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>{updateMutation.isPending ? 'Saving Changes...' : 'Save Profile Information'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Password & Account Security Card */}
      <AccountSecurityCard />
    </div>
  );
};
