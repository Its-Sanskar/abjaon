import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useNavigate, Link } from 'react-router-dom';
import api from '../../services/api';
import {
  Activity,
  ArrowRight,
  User,
  Phone,
  Mail,
  Lock,
  MapPin,
  Stethoscope,
  Building2,
  ShieldAlert,
  ShieldCheck,
  CheckCircle,
  Clock,
  Award,
  FileCheck,
  Loader2,
  X,
} from 'lucide-react';
import { Gender } from '../../../shared/enums';
import { INDIAN_CITIES } from '../../../shared/indian-cities';
import { AbjaOnLogo } from '../../components/brand/AbjaOnBrand';

type RoleTab = 'PATIENT' | 'DOCTOR';

export const RegisterPage: React.FC = () => {
  const [selectedRole, setSelectedRole] = useState<RoleTab>('PATIENT');
  const [cities, setCities] = useState<Array<{ id: string; name: string; state: string }>>(() =>
    INDIAN_CITIES.map((c) => ({ id: '', name: c.name, state: c.state }))
  );

  // Patient Form State
  const [patientForm, setPatientForm] = useState({
    fullName: '',
    phone: '',
    email: '',
    password: '',
    gender: Gender.MALE,
    dateOfBirth: '',
    cityId: '',
    customCityName: '',
    address: '',
  });

  // Doctor Form State
  const [doctorForm, setDoctorForm] = useState({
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

  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [otpModalOpen, setOtpModalOpen] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpError, setOtpError] = useState<string | null>(null);
  const [verifyingOtp, setVerifyingOtp] = useState(false);

  // Doctor Submitted Success State
  const [doctorSubmittedData, setDoctorSubmittedData] = useState<{
    fullName: string;
    registrationNumber: string;
    specialization: string;
    medicalCouncil: string;
  } | null>(null);

  const { login } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    const fetchCities = async () => {
      try {
        const res: any = await api.get('/auth/cities');
        const list = res?.data || [];
        if (list.length > 0) {
          setCities(list);
        }
      } catch {
        // Keep INDIAN_CITIES fallback if API call fails
      }
    };
    fetchCities();
  }, []);

  const handlePatientRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const payload: any = {
        fullName: patientForm.fullName,
        phone: patientForm.phone,
        email: patientForm.email.trim() || undefined,
        password: patientForm.password,
        gender: patientForm.gender,
        dateOfBirth: patientForm.dateOfBirth || undefined,
        address: patientForm.address.trim() || undefined,
      };
      if (patientForm.cityId === 'OTHER') {
        payload.cityName = patientForm.customCityName.trim() || undefined;
      } else if (patientForm.cityId.startsWith('name:')) {
        payload.cityName = patientForm.cityId.slice(5);
      } else if (patientForm.cityId) {
        payload.cityId = patientForm.cityId;
      }
      const response: any = await api.post('/auth/register', payload);
      if (response?.data?.accessToken && response?.data?.user) {
        login(response.data.accessToken, response.data.user);
        setOtpModalOpen(true);
      }
    } catch (err: any) {
      if (err?.details && Array.isArray(err.details) && err.details.length > 0) {
        const detailMsg = err.details.map((d: any) => d.message).join(' • ');
        setError(detailMsg);
      } else {
        setError(err.message || 'Registration failed. Please try again.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleDoctorRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const payload = {
        fullName: doctorForm.fullName.trim(),
        registrationNumber: doctorForm.registrationNumber.trim().toUpperCase(),
        medicalCouncil: doctorForm.medicalCouncil.trim(),
        qualifications: doctorForm.qualifications.trim(),
        specialization: doctorForm.specialization.trim(),
        experienceYears: Number(doctorForm.experienceYears) || 0,
        consultationFee: Number(doctorForm.consultationFee) || 0,
        phone: doctorForm.phone.trim(),
        email: doctorForm.email.trim().toLowerCase(),
        password: doctorForm.password,
        bio: doctorForm.bio.trim() || undefined,
      };

      const response: any = await api.post('/auth/register-doctor', payload);
      if (response?.data?.doctor) {
        setDoctorSubmittedData({
          fullName: response.data.doctor.fullName,
          registrationNumber: response.data.doctor.registrationNumber,
          specialization: response.data.doctor.specialization,
          medicalCouncil: doctorForm.medicalCouncil,
        });
      }
    } catch (err: any) {
      if (err?.details && Array.isArray(err.details) && err.details.length > 0) {
        const detailMsg = err.details.map((d: any) => d.message).join(' • ');
        setError(detailMsg);
      } else {
        setError(err.message || 'Doctor registration failed. Please try again.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    try {
      setOtpError(null);
      setVerifyingOtp(true);
      await api.post('/auth/verify-otp', { phone: patientForm.phone, otpCode });
      navigate('/patient/dashboard');
    } catch (err: any) {
      setOtpError(err.message || 'Invalid OTP');
    } finally {
      setVerifyingOtp(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-teal-950 to-slate-900 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-xl">
        {/* Header Branding */}
        <div className="text-center mb-6">
          <Link to="/" className="inline-block mb-3 hover:scale-[1.02] transition-transform">
            <AbjaOnLogo variant="card" />
          </Link>
          <h2 className="text-2xl font-bold text-white tracking-tight">
            {selectedRole === 'PATIENT'
              ? 'Create Your AbjaOn Account'
              : 'AbjaOn Specialist Doctor Onboarding'}
          </h2>
          <p className="text-sm text-slate-300 mt-1">
            {selectedRole === 'PATIENT'
              ? 'Book verified doctors on call & nearby partner clinic sessions'
              : 'Join AbjaOn to deliver HD video consultations & digital prescriptions'}
          </p>
        </div>

        {/* Card Container */}
        <div className="bg-white/95 backdrop-blur-xl p-7 sm:p-9 rounded-2xl shadow-2xl border border-white/20">
          {/* Role Tabs */}
          {!doctorSubmittedData && (
            <div className="flex rounded-xl bg-slate-100 p-1 mb-6">
              <button
                type="button"
                onClick={() => {
                  setSelectedRole('PATIENT');
                  setError(null);
                }}
                className={`flex-1 py-2 text-xs sm:text-sm font-semibold rounded-lg flex items-center justify-center space-x-2 transition-all cursor-pointer ${
                  selectedRole === 'PATIENT'
                    ? 'bg-white text-teal-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <User className="w-4 h-4" />
                <span>Patient Account</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedRole('DOCTOR');
                  setError(null);
                }}
                className={`flex-1 py-2 text-xs sm:text-sm font-semibold rounded-lg flex items-center justify-center space-x-2 transition-all cursor-pointer ${
                  selectedRole === 'DOCTOR'
                    ? 'bg-white text-teal-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Stethoscope className="w-4 h-4" />
                <span>Doctor (Medical Specialist)</span>
              </button>
            </div>
          )}

          {/* Error Message */}
          {error && (
            <div className="mb-5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium flex items-center justify-between gap-3">
              <div className="flex items-center space-x-2">
                <ShieldAlert className="w-4 h-4 flex-shrink-0" />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={() => setError(null)}
                aria-label="Dismiss error"
                className="text-rose-500 hover:text-rose-700 p-1 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Doctor Success Screen */}
          {doctorSubmittedData ? (
            <div className="text-center py-4 space-y-5">
              <div className="w-14 h-14 bg-amber-50 rounded-full flex items-center justify-center mx-auto text-amber-600 border border-amber-200">
                <Clock className="w-7 h-7" />
              </div>

              <div>
                <span className="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200 mb-2">
                  Application Under Review
                </span>
                <h3 className="text-xl font-bold text-slate-900">
                  Doctor Application Submitted!
                </h3>
                <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                  Thank you, <span className="font-semibold text-slate-700">Dr. {doctorSubmittedData.fullName}</span>. Your medical specialist application has been recorded and is awaiting administrative license verification.
                </p>
              </div>

              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-left text-xs space-y-2 max-w-md mx-auto">
                <div className="flex justify-between py-1 border-b border-slate-200/60">
                  <span className="text-slate-500">Registration / License #:</span>
                  <span className="font-mono font-bold text-slate-800">{doctorSubmittedData.registrationNumber}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-200/60">
                  <span className="text-slate-500">Medical Council:</span>
                  <span className="font-medium text-slate-800">{doctorSubmittedData.medicalCouncil}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-200/60">
                  <span className="text-slate-500">Specialization:</span>
                  <span className="font-medium text-teal-700">{doctorSubmittedData.specialization}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-slate-500">Approval Status:</span>
                  <span className="font-semibold text-amber-700">Pending Master Admin Approval</span>
                </div>
              </div>

              <div className="p-4 bg-teal-50/70 rounded-xl border border-teal-200 text-left text-xs text-teal-900 space-y-1 max-w-md mx-auto">
                <div className="font-bold flex items-center space-x-1.5 text-teal-800">
                  <CheckCircle className="w-4 h-4 text-teal-600 flex-shrink-0" />
                  <span>Next Steps for Activation:</span>
                </div>
                <ol className="list-decimal pl-5 space-y-0.5 text-slate-600 text-[11px]">
                  <li>The Master Administrator will verify your credentials against the medical council database.</li>
                  <li>Upon approval, your status changes to Active.</li>
                  <li>You will then be able to log in to access the Doctor Console.</li>
                </ol>
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                <Link
                  to="/application-status"
                  state={{
                    application: {
                      status: 'PENDING_VERIFICATION',
                      applicationType: 'DOCTOR',
                      email: doctorForm.email.trim().toLowerCase(),
                      phone: doctorForm.phone.trim(),
                      doctorName: doctorSubmittedData.fullName,
                      registrationNumber: doctorSubmittedData.registrationNumber,
                      medicalCouncil: doctorSubmittedData.medicalCouncil,
                      specialization: doctorSubmittedData.specialization,
                    },
                  }}
                  className="inline-flex items-center space-x-2 py-2.5 px-5 rounded-xl text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 transition-all shadow-md"
                >
                  <span>Track Approval Status</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/login"
                  className="inline-flex items-center space-x-2 py-2.5 px-5 rounded-xl text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-all"
                >
                  <span>Return to Sign In</span>
                </Link>
              </div>
            </div>
          ) : selectedRole === 'PATIENT' ? (
            /* =========================================================
               PATIENT REGISTRATION FORM
               ========================================================= */
            <form onSubmit={handlePatientRegister} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={patientForm.fullName}
                  onChange={(e) => setPatientForm({ ...patientForm, fullName: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:bg-white"
                  placeholder="e.g. Suresh Patel"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    required
                    value={patientForm.phone}
                    onChange={(e) => setPatientForm({ ...patientForm, phone: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:bg-white"
                    placeholder="+919876543210"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Email (Optional)
                  </label>
                  <input
                    type="email"
                    value={patientForm.email}
                    onChange={(e) => setPatientForm({ ...patientForm, email: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:bg-white"
                    placeholder="suresh@example.com"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={patientForm.password}
                    onChange={(e) => setPatientForm({ ...patientForm, password: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:bg-white"
                    placeholder="Min 8 characters"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Gender
                  </label>
                  <select
                    value={patientForm.gender}
                    onChange={(e) => setPatientForm({ ...patientForm, gender: e.target.value as Gender })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:bg-white"
                  >
                    <option value={Gender.MALE}>Male</option>
                    <option value={Gender.FEMALE}>Female</option>
                    <option value={Gender.OTHER}>Other</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    City
                  </label>
                  <select
                    value={patientForm.cityId}
                    onChange={(e) => setPatientForm({ ...patientForm, cityId: e.target.value })}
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
                    Residential Address (Optional)
                  </label>
                  <input
                    type="text"
                    value={patientForm.address}
                    onChange={(e) => setPatientForm({ ...patientForm, address: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:bg-white"
                    placeholder="Street address / locality"
                  />
                </div>
              </div>

              {patientForm.cityId === 'OTHER' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Enter City Name
                  </label>
                  <input
                    type="text"
                    required
                    value={patientForm.customCityName}
                    onChange={(e) =>
                      setPatientForm({ ...patientForm, customCityName: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:bg-white"
                    placeholder="e.g. Indore"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3 px-4 rounded-xl text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 shadow-lg shadow-teal-600/25 transition-all mt-2 cursor-pointer disabled:opacity-60 flex items-center justify-center space-x-2"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Creating Patient Account...</span>
                  </>
                ) : (
                  <>
                    <span>Register & Verify</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          ) : (
            /* =========================================================
               DOCTOR REGISTRATION FORM (REQUIRES ADMIN APPROVAL)
               ========================================================= */
            <form onSubmit={handleDoctorRegister} className="space-y-4">
              {/* Doctor Approval Notice Banner */}
              <div className="p-3.5 bg-amber-50/90 rounded-xl border border-amber-200 flex items-start space-x-2.5 text-xs text-amber-900">
                <Clock className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">Medical Council Verification Required:</span> Doctor registrations are subject to manual credential review by the Master Administrator before dashboard access is activated.
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Doctor Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={doctorForm.fullName}
                    onChange={(e) => setDoctorForm({ ...doctorForm, fullName: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:bg-white"
                    placeholder="e.g. Dr. Amit Verma"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Registration / License #
                  </label>
                  <input
                    type="text"
                    required
                    value={doctorForm.registrationNumber}
                    onChange={(e) => setDoctorForm({ ...doctorForm, registrationNumber: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono focus:ring-2 focus:ring-teal-500 focus:bg-white"
                    placeholder="e.g. MCI-2018-88492"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Medical Council
                  </label>
                  <input
                    type="text"
                    required
                    value={doctorForm.medicalCouncil}
                    onChange={(e) => setDoctorForm({ ...doctorForm, medicalCouncil: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:bg-white"
                    placeholder="e.g. Maharashtra Medical Council / NMC"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Qualifications
                  </label>
                  <input
                    type="text"
                    required
                    value={doctorForm.qualifications}
                    onChange={(e) => setDoctorForm({ ...doctorForm, qualifications: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:bg-white"
                    placeholder="e.g. MBBS, MD (General Medicine)"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Specialization
                  </label>
                  <select
                    value={doctorForm.specialization}
                    onChange={(e) => setDoctorForm({ ...doctorForm, specialization: e.target.value })}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:bg-white"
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
                    Experience (Yrs)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    required
                    value={doctorForm.experienceYears}
                    onChange={(e) => setDoctorForm({ ...doctorForm, experienceYears: Number(e.target.value) })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Consult Fee (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={50}
                    required
                    value={doctorForm.consultationFee}
                    onChange={(e) => setDoctorForm({ ...doctorForm, consultationFee: Number(e.target.value) })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    required
                    value={doctorForm.phone}
                    onChange={(e) => setDoctorForm({ ...doctorForm, phone: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:bg-white"
                    placeholder="+919876543210"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                    Doctor Official Email
                  </label>
                  <input
                    type="email"
                    required
                    value={doctorForm.email}
                    onChange={(e) => setDoctorForm({ ...doctorForm, email: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:bg-white"
                    placeholder="doctor@hospital.org"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  Password
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={doctorForm.password}
                  onChange={(e) => setDoctorForm({ ...doctorForm, password: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:bg-white"
                  placeholder="Min 8 characters"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  Professional Bio / Specialties (Optional)
                </label>
                <textarea
                  rows={2}
                  value={doctorForm.bio}
                  onChange={(e) => setDoctorForm({ ...doctorForm, bio: e.target.value })}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:bg-white"
                  placeholder="Brief clinical focus, hospital affiliations..."
                />
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3 px-4 rounded-xl text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 shadow-lg shadow-teal-600/25 transition-all mt-2 cursor-pointer disabled:opacity-60 flex items-center justify-center space-x-2"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Submitting Application...</span>
                  </>
                ) : (
                  <>
                    <span>Submit Doctor Application for Approval</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          )}

          {/* Already have an account link */}
          <div className="mt-5 pt-4 border-t border-slate-100 text-center text-xs text-slate-600">
            Already have an account?{' '}
            <Link to="/login" className="font-semibold text-teal-600 hover:text-teal-700 underline underline-offset-2">
              Sign In
            </Link>
          </div>

          {/* Shifted Healthcare Facility Partner Box */}
          <div className="mt-4 p-3.5 bg-gradient-to-r from-teal-50/90 to-emerald-50/90 rounded-xl border border-teal-200/70 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center space-x-2.5">
              <div className="w-8 h-8 rounded-lg bg-teal-600 text-white flex items-center justify-center shadow-sm flex-shrink-0">
                <Building2 className="w-4 h-4" />
              </div>
              <div className="text-left">
                <div className="text-xs font-bold text-slate-800">Healthcare Facility?</div>
                <div className="text-[11px] text-slate-500">Join as a verified clinic partner</div>
              </div>
            </div>
            <Link
              to="/register-clinic"
              className="inline-flex items-center space-x-1 text-xs font-semibold px-3 py-1.5 bg-teal-600 hover:bg-teal-700 active:bg-teal-800 text-white rounded-lg shadow-sm transition-all whitespace-nowrap"
            >
              <span>Become a Partner</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {/* Compliance & Security Tag */}
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-center space-x-2 text-[11px] text-slate-400 text-center">
            <ShieldCheck className="w-3.5 h-3.5 text-teal-600 flex-shrink-0" />
            <span>256-bit TLS Encrypted • HIPAA &amp; ABHA / NDHM Compliant Network</span>
          </div>
        </div>
      </div>

      {/* OTP Verification Modal for Patient */}
      {otpModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
          onClick={() => {
            if (!verifyingOtp) {
              setOtpModalOpen(false);
              navigate('/patient/dashboard');
            }
          }}
        >
          <div
            className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Verify Your Phone</h3>
                <p className="text-xs text-slate-500 mt-1">
                  Enter the 6-digit OTP sent to <span className="font-semibold text-slate-700">{patientForm.phone}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setOtpModalOpen(false);
                  navigate('/patient/dashboard');
                }}
                disabled={verifyingOtp}
                aria-label="Skip verification and go to dashboard"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {otpError && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center space-x-2">
                <ShieldAlert className="w-4 h-4 flex-shrink-0" />
                <span>{otpError}</span>
              </div>
            )}
            <div>
              <input
                type="text"
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="• • • • • •"
                className="w-full text-center tracking-widest text-2xl font-bold py-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-teal-500 focus:outline-none"
                maxLength={6}
                autoFocus
              />
            </div>
            <div className="space-y-2">
              <button
                type="button"
                onClick={handleVerifyOtp}
                disabled={verifyingOtp || otpCode.trim().length < 4}
                className="w-full py-2.5 bg-teal-600 text-white rounded-xl font-semibold hover:bg-teal-700 text-sm cursor-pointer disabled:opacity-50"
              >
                {verifyingOtp ? 'Verifying...' : 'Confirm & Continue'}
              </button>
              <button
                type="button"
                disabled={verifyingOtp}
                onClick={() => {
                  setOtpModalOpen(false);
                  navigate('/patient/dashboard');
                }}
                className="w-full py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
              >
                Verify Later &amp; Go to Dashboard
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
