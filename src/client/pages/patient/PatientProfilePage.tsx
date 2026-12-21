import React, { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { INDIAN_CITIES } from '../../../shared/indian-cities';
import { Gender } from '../../../shared/enums';
import { QueryErrorBanner } from '../../components/ui/QueryErrorBanner';
import { AccountSecurityCard } from '../../components/profile/AccountSecurityCard';
import {
  User,
  Phone,
  Mail,
  MapPin,
  HeartPulse,
  ShieldCheck,
  Save,
  Plus,
  X,
  CheckCircle,
  AlertCircle,
  Loader2,
  Calendar,
} from 'lucide-react';

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export const PatientProfilePage: React.FC = () => {
  const queryClient = useQueryClient();
  const { refreshUserContext } = useAuth();

  const [cities, setCities] = useState<Array<{ id: string; name: string; state: string }>>(() =>
    INDIAN_CITIES.map((c) => ({ id: '', name: c.name, state: c.state }))
  );

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    dateOfBirth: '',
    gender: Gender.MALE,
    cityValue: '',
    customCityName: '',
    address: '',
    emergencyContact: '',
    bloodGroup: '',
    allergies: [] as string[],
    existingConditions: [] as string[],
    emergencyNotes: '',
  });

  const [allergyInput, setAllergyInput] = useState('');
  const [conditionInput, setConditionInput] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const { data: profileData, isLoading, isError, refetch } = useQuery({
    queryKey: ['patient-profile'],
    queryFn: async () => {
      const res: any = await api.get('/patients/profile');
      return res?.data;
    },
  });

  useEffect(() => {
    const fetchCities = async () => {
      try {
        const res: any = await api.get('/auth/cities');
        const list = res?.data || [];
        if (list.length > 0) {
          setCities(list);
        }
      } catch {
        // Keep INDIAN_CITIES fallback
      }
    };
    fetchCities();
  }, []);

  useEffect(() => {
    if (!profileData) return;

    let resolvedCityValue = '';
    let resolvedCustomCityName = '';
    if (profileData.cityId) {
      resolvedCityValue = profileData.cityId;
    } else if (profileData.cityName) {
      const matched = cities.find(
        (c) => c.name.toLowerCase() === String(profileData.cityName).toLowerCase()
      );
      if (matched) {
        resolvedCityValue = matched.id || `name:${matched.name}`;
      } else {
        resolvedCityValue = 'OTHER';
        resolvedCustomCityName = String(profileData.cityName);
      }
    }

    setForm({
      fullName: profileData.fullName || '',
      email: profileData.email || '',
      phone: profileData.phone || '',
      dateOfBirth: profileData.dateOfBirth || '',
      gender: (profileData.gender as Gender) || Gender.MALE,
      cityValue: resolvedCityValue,
      customCityName: resolvedCustomCityName,
      address: profileData.address || '',
      emergencyContact: profileData.emergencyContact || '',
      bloodGroup: profileData.bloodGroup || '',
      allergies: Array.isArray(profileData.allergies) ? profileData.allergies : [],
      existingConditions: Array.isArray(profileData.existingConditions)
        ? profileData.existingConditions
        : [],
      emergencyNotes: profileData.emergencyMedicalNotes || '',
    });
  }, [profileData, cities]);

  const updateMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res: any = await api.put('/patients/profile', payload);
      return res?.data;
    },
    onSuccess: async () => {
      setFeedback({
        type: 'success',
        message: 'Your profile and medical information have been updated.',
      });
      queryClient.invalidateQueries({ queryKey: ['patient-profile'] });
      queryClient.invalidateQueries({ queryKey: ['clinics-search'] });
      queryClient.invalidateQueries({ queryKey: ['clinics-booking-all'] });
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

    const payload: any = {
      fullName: form.fullName.trim(),
      email: form.email.trim() || null,
      dateOfBirth: form.dateOfBirth || null,
      gender: form.gender,
      address: form.address.trim() || null,
      emergencyContact: form.emergencyContact.trim() || null,
      bloodGroup: form.bloodGroup || null,
      allergies: form.allergies,
      existingConditions: form.existingConditions,
      emergencyNotes: form.emergencyNotes.trim() || null,
    };

    if (form.cityValue === 'OTHER') {
      payload.cityName = form.customCityName.trim() || null;
      payload.cityId = null;
    } else if (form.cityValue.startsWith('name:')) {
      payload.cityName = form.cityValue.slice(5);
      payload.cityId = null;
    } else {
      payload.cityId = form.cityValue || null;
    }

    updateMutation.mutate(payload);
  };

  const addChip = (
    value: string,
    list: string[],
    setter: (next: string[]) => void,
    clearInput: () => void
  ) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    if (!list.some((item) => item.toLowerCase() === trimmed.toLowerCase())) {
      setter([...list, trimmed]);
    }
    clearInput();
  };

  if (isLoading) {
    return (
      <div className="p-12 text-center text-sm text-slate-500">
        <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-teal-600" />
        Loading your profile...
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My Profile & Health Details</h1>
          <p className="text-sm text-slate-500 mt-1">
            Manage your personal contact information, city, and emergency medical summary shared with your doctors.
          </p>
        </div>
      </div>

      {/* Summary Banner Card */}
      <div className="bg-gradient-to-r from-teal-700 to-emerald-700 rounded-2xl p-6 text-white shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center space-x-4 min-w-0">
          <div className="w-14 h-14 rounded-2xl bg-white/15 backdrop-blur-sm border border-white/20 flex items-center justify-center text-xl font-bold flex-shrink-0">
            {(form.fullName || 'P').charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold text-white truncate">{form.fullName || 'Patient'}</h2>
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-white/20 text-white flex-shrink-0">
                PATIENT
              </span>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-teal-100 mt-1">
              <span className="flex items-center space-x-1">
                <Phone className="w-3.5 h-3.5 flex-shrink-0" />
                <span className="tabular-nums">{form.phone || 'No phone'}</span>
              </span>
              {form.email && (
                <span className="flex items-center space-x-1 min-w-0">
                  <Mail className="w-3.5 h-3.5 flex-shrink-0" />
                  <span className="break-all">{form.email}</span>
                </span>
              )}
              {profileData?.cityName && (
                <span className="flex items-center space-x-1">
                  <MapPin className="w-3.5 h-3.5 flex-shrink-0" />
                  <span>{profileData.cityName}</span>
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center space-x-2 text-xs bg-white/10 px-3.5 py-2 rounded-xl border border-white/15 self-start sm:self-auto flex-shrink-0">
          <ShieldCheck className="w-4 h-4 text-emerald-300 flex-shrink-0" />
          <span>HIPAA &amp; ABHA Protected Record</span>
        </div>
      </div>

      {isError && (
        <QueryErrorBanner
          message="Unable to load your profile information. Refresh or retry before making edits."
          onRetry={() => refetch()}
        />
      )}

      {/* Feedback Banner */}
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

      <form onSubmit={handleSave} className="space-y-6">
        {/* Section 1: Personal & Contact Information */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-6 space-y-5">
          <div className="flex items-center space-x-2 border-b border-slate-100 pb-3">
            <User className="w-5 h-5 text-teal-600" />
            <h3 className="font-bold text-slate-900 text-base">Personal & Contact Information</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                Full Name
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                Registered Phone Number
              </label>
              <input
                type="text"
                disabled
                value={form.phone}
                className="w-full px-3.5 py-2.5 bg-slate-100 border border-slate-200 rounded-xl text-sm text-slate-500 cursor-not-allowed"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                Email Address
              </label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="name@example.com"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                Emergency Contact (Name / Phone)
              </label>
              <input
                type="text"
                value={form.emergencyContact}
                onChange={(e) => setForm({ ...form, emergencyContact: e.target.value })}
                placeholder="e.g. Priya Sharma (+919876543210)"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                Date of Birth
              </label>
              <div className="relative">
                <Calendar className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
                <input
                  type="date"
                  max={new Date().toLocaleDateString('en-CA')}
                  value={form.dateOfBirth}
                  onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
                  className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:bg-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                Gender
              </label>
              <select
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value as Gender })}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:bg-white"
              >
                <option value={Gender.MALE}>Male</option>
                <option value={Gender.FEMALE}>Female</option>
                <option value={Gender.OTHER}>Other</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                City (India)
              </label>
              <select
                value={form.cityValue}
                onChange={(e) => setForm({ ...form, cityValue: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:bg-white"
              >
                <option value="">Select City</option>
                {cities.map((c) => {
                  const val = c.id || `name:${c.name}`;
                  return (
                    <option key={`${c.name}-${c.state}`} value={val}>
                      {c.name} ({c.state})
                    </option>
                  );
                })}
                <option value="OTHER">+ Add Other City</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                Residential Address
              </label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                placeholder="Street address / locality"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:bg-white"
              />
            </div>
          </div>

          {form.cityValue === 'OTHER' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                Enter City Name
              </label>
              <input
                type="text"
                required
                value={form.customCityName}
                onChange={(e) => setForm({ ...form, customCityName: e.target.value })}
                placeholder="e.g. Seoni"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:bg-white"
              />
            </div>
          )}
        </div>

        {/* Section 2: Medical Profile */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-6 space-y-5">
          <div className="flex items-center space-x-2 border-b border-slate-100 pb-3">
            <HeartPulse className="w-5 h-5 text-rose-600" />
            <h3 className="font-bold text-slate-900 text-base">Medical & Emergency Profile</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                Blood Group
              </label>
              <select
                value={form.bloodGroup}
                onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white"
              >
                <option value="">Not specified</option>
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Allergies */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
              Known Allergies
            </label>
            <div className="flex gap-2 mb-2">
              <input
                type="text"
                value={allergyInput}
                onChange={(e) => setAllergyInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addChip(
                      allergyInput,
                      form.allergies,
                      (next) => setForm({ ...form, allergies: next }),
                      () => setAllergyInput('')
                    );
                  }
                }}
                placeholder="e.g. Penicillin, Peanuts, Dust"
                className="flex-1 px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:bg-white"
              />
              <button
                type="button"
                onClick={() =>
                  addChip(
                    allergyInput,
                    form.allergies,
                    (next) => setForm({ ...form, allergies: next }),
                    () => setAllergyInput('')
                  )
                }
                className="inline-flex items-center space-x-1 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {form.allergies.length === 0 ? (
                <span className="text-xs text-slate-400">No allergies recorded.</span>
              ) : (
                form.allergies.map((item) => (
                  <span
                    key={item}
                    className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-xs font-medium"
                  >
                    <span>{item}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setForm({
                          ...form,
                          allergies: form.allergies.filter((a) => a !== item),
                        })
                      }
                      className="text-rose-500 hover:text-rose-700 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))
              )}
            </div>
          </div>

          {/* Existing Conditions */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
              Existing Medical Conditions
            </label>
            <div className="flex gap-2 mb-2">
              <input
                type="text"
                value={conditionInput}
                onChange={(e) => setConditionInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addChip(
                      conditionInput,
                      form.existingConditions,
                      (next) => setForm({ ...form, existingConditions: next }),
                      () => setConditionInput('')
                    );
                  }
                }}
                placeholder="e.g. Hypertension, Type 2 Diabetes, Asthma"
                className="flex-1 px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:bg-white"
              />
              <button
                type="button"
                onClick={() =>
                  addChip(
                    conditionInput,
                    form.existingConditions,
                    (next) => setForm({ ...form, existingConditions: next }),
                    () => setConditionInput('')
                  )
                }
                className="inline-flex items-center space-x-1 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {form.existingConditions.length === 0 ? (
                <span className="text-xs text-slate-400">No existing conditions recorded.</span>
              ) : (
                form.existingConditions.map((item) => (
                  <span
                    key={item}
                    className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-xs font-medium"
                  >
                    <span>{item}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setForm({
                          ...form,
                          existingConditions: form.existingConditions.filter((c) => c !== item),
                        })
                      }
                      className="text-amber-600 hover:text-amber-800 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))
              )}
            </div>
          </div>

          {/* Emergency Notes */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
              Emergency Medical Notes
            </label>
            <textarea
              rows={3}
              value={form.emergencyNotes}
              onChange={(e) => setForm({ ...form, emergencyNotes: e.target.value })}
              placeholder="Important instructions for doctors or clinic staff during consultations or emergencies..."
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:bg-white"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={updateMutation.isPending}
            className="inline-flex items-center space-x-2 px-6 py-3 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-sm font-semibold shadow-md shadow-teal-600/20 transition-all cursor-pointer disabled:opacity-60"
          >
            {updateMutation.isPending ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Saving Changes...</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>Save Profile Changes</span>
              </>
            )}
          </button>
        </div>
      </form>

      <AccountSecurityCard />
    </div>
  );
};
