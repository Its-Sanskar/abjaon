import React, { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  Clock,
  RefreshCw,
  ShieldCheck,
  Stethoscope,
  XCircle,
  Loader2,
  CheckCircle,
  AlertCircle,
} from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { UserRole } from '../../../shared/enums';
import { AbjaOnLogo } from '../../components/brand/AbjaOnBrand';

export interface ApplicationStatusDetails {
  status: 'PENDING_VERIFICATION' | 'REJECTED';
  applicationType: 'CLINIC' | 'DOCTOR';
  email?: string | null;
  phone?: string;
  submittedAt?: string;
  // Clinic fields
  clinicName?: string;
  clinicCode?: string;
  cityName?: string;
  adminFullName?: string;
  // Doctor fields
  doctorName?: string;
  registrationNumber?: string;
  medicalCouncil?: string;
  specialization?: string;
  qualifications?: string;
}

export const PENDING_APP_STORAGE_KEY = 'hcn_pending_application';

function loadStoredApplication(): ApplicationStatusDetails | null {
  try {
    const raw = sessionStorage.getItem(PENDING_APP_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as ApplicationStatusDetails) : null;
  } catch {
    return null;
  }
}

export const ApplicationStatusPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { login } = useAuth();

  const [application, setApplication] = useState<ApplicationStatusDetails | null>(() => {
    const fromState = (location.state as { application?: ApplicationStatusDetails } | null)?.application;
    if (fromState) {
      try {
        sessionStorage.setItem(PENDING_APP_STORAGE_KEY, JSON.stringify(fromState));
      } catch {}
      return fromState;
    }
    return loadStoredApplication();
  });

  const [showStatusCheck, setShowStatusCheck] = useState(false);
  const [lookupIdentifier, setLookupIdentifier] = useState('');
  const [checkPassword, setCheckPassword] = useState('');
  const [isChecking, setIsChecking] = useState(false);
  const [checkNotice, setCheckNotice] = useState<{ type: 'info' | 'error'; text: string } | null>(null);

  const handleManualLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lookupIdentifier.trim() || !checkPassword) {
      setCheckNotice({ type: 'error', text: 'Please enter your registered email/phone and password.' });
      return;
    }
    setIsChecking(true);
    setCheckNotice(null);
    try {
      const response: any = await api.post('/auth/login', {
        identifier: lookupIdentifier.trim(),
        password: checkPassword,
      });
      if (response?.data?.accessToken && response?.data?.user) {
        login(response.data.accessToken, response.data.user);
        if (response.data.user.role === UserRole.DOCTOR) navigate('/doctor/dashboard');
        else if (response.data.user.role === UserRole.CLINIC_ADMIN || response.data.user.role === UserRole.CLINIC_STAFF) navigate('/clinic/dashboard');
        else navigate('/');
      }
    } catch (err: any) {
      if (err?.details?.applicationType) {
        setApplication(err.details);
        try {
          sessionStorage.setItem(PENDING_APP_STORAGE_KEY, JSON.stringify(err.details));
        } catch {}
        setCheckNotice({
          type: err.details.status === 'REJECTED' ? 'error' : 'info',
          text:
            err.details.status === 'REJECTED'
              ? 'Your application status has been marked as declined/suspended by administration.'
              : 'Still under review — your application is awaiting Master Admin approval.',
        });
      } else {
        setCheckNotice({ type: 'error', text: err?.message || 'Unable to verify application status.' });
      }
    } finally {
      setIsChecking(false);
    }
  };

  if (!application) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-teal-950 to-slate-900 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
        <div className="sm:mx-auto sm:w-full sm:max-w-md text-center mb-6">
          <Link to="/" className="inline-block mb-3 hover:scale-[1.02] transition-transform">
            <AbjaOnLogo variant="card" />
          </Link>
          <h1 className="text-2xl font-bold text-white tracking-tight">Check Application Status</h1>
          <p className="text-sm text-teal-100/80 mt-1">
            Verify your Clinic Partner or Doctor onboarding status anytime
          </p>
        </div>
        <div className="sm:mx-auto sm:w-full sm:max-w-md bg-white rounded-2xl shadow-xl border border-slate-200 p-6 sm:p-8 space-y-4">
          {checkNotice && (
            <div
              className={`p-3 rounded-xl text-xs flex items-start space-x-2 border ${
                checkNotice.type === 'error'
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : 'bg-amber-50 border-amber-200 text-amber-800'
              }`}
            >
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>{checkNotice.text}</span>
            </div>
          )}
          <form onSubmit={handleManualLookup} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Registered Email or Phone
              </label>
              <input
                type="text"
                required
                value={lookupIdentifier}
                onChange={(e) => setLookupIdentifier(e.target.value)}
                placeholder="email@clinic.com or +919876543210"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
              <input
                type="password"
                required
                value={checkPassword}
                onChange={(e) => setCheckPassword(e.target.value)}
                placeholder="Enter your account password"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={isChecking}
              className="w-full py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition disabled:opacity-60 cursor-pointer"
            >
              {isChecking ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
              <span>Check Approval Status</span>
            </button>
          </form>
          <div className="pt-3 border-t border-slate-100 text-center">
            <Link to="/login" className="text-xs font-semibold text-teal-600 hover:text-teal-700">
              Back to Sign In
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const isClinic = application.applicationType === 'CLINIC';
  const isRejected = application.status === 'REJECTED';
  const displayDoctorName = application.doctorName
    ? application.doctorName.startsWith('Dr.')
      ? application.doctorName
      : `Dr. ${application.doctorName}`
    : 'Medical Specialist';

  const handleReturnToLogin = () => {
    try {
      sessionStorage.removeItem(PENDING_APP_STORAGE_KEY);
    } catch {}
    navigate('/login');
  };

  const handleRecheckStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    const loginIdentifier = application.email || application.phone;
    if (!loginIdentifier || !checkPassword) {
      setCheckNotice({ type: 'error', text: 'Please enter your password to verify the latest status.' });
      return;
    }

    setIsChecking(true);
    setCheckNotice(null);

    try {
      const response: any = await api.post('/auth/login', {
        identifier: loginIdentifier,
        password: checkPassword,
      });

      if (response?.data?.accessToken && response?.data?.user) {
        try {
          sessionStorage.removeItem(PENDING_APP_STORAGE_KEY);
        } catch {}
        login(response.data.accessToken, response.data.user);

        if (response.data.user.role === UserRole.DOCTOR) {
          navigate('/doctor/dashboard');
        } else if (
          response.data.user.role === UserRole.CLINIC_ADMIN ||
          response.data.user.role === UserRole.CLINIC_STAFF
        ) {
          navigate('/clinic/dashboard');
        } else {
          navigate('/');
        }
      }
    } catch (err: any) {
      if (err?.details?.applicationType) {
        setApplication(err.details);
        try {
          sessionStorage.setItem(PENDING_APP_STORAGE_KEY, JSON.stringify(err.details));
        } catch {}
        setCheckNotice({
          type: err.details.status === 'REJECTED' ? 'error' : 'info',
          text:
            err.details.status === 'REJECTED'
              ? 'Your application status has been marked as declined/suspended by administration.'
              : 'Still under review — your application is awaiting Master Admin approval.',
        });
      } else {
        setCheckNotice({ type: 'error', text: err?.message || 'Unable to verify status. Please check your password.' });
      }
    } finally {
      setIsChecking(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-teal-950 to-slate-900 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      {/* Brand Header */}
      <div className="sm:mx-auto sm:w-full sm:max-w-xl text-center mb-6">
        <Link to="/" className="inline-block mb-3 hover:scale-[1.02] transition-transform">
          <AbjaOnLogo variant="card" />
        </Link>
        <h1 className="text-3xl font-extrabold text-white tracking-tight">
          {isClinic ? 'AbjaOn Clinic Verification' : 'AbjaOn Doctor Verification'}
        </h1>
        <p className="mt-2 text-sm text-teal-200/80">
          {isClinic
            ? 'Physical clinic onboarding & Master Administrator compliance review'
            : 'Medical specialist licensing & credential verification'}
        </p>
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-2xl">
        <div className="bg-white/95 backdrop-blur-xl py-8 px-6 shadow-2xl rounded-2xl sm:px-10 border border-white/20">
          <div className="text-center py-2 space-y-6">
            {/* Status Icon */}
            <div
              className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto border-2 ${
                isRejected
                  ? 'bg-rose-50 text-rose-600 border-rose-200'
                  : 'bg-amber-50 text-amber-600 border-amber-200'
              }`}
            >
              {isRejected ? (
                <XCircle className="w-8 h-8" />
              ) : (
                <Clock className="w-8 h-8 animate-pulse" />
              )}
            </div>

            {/* Heading & Status Pill */}
            <div>
              <span
                className={`inline-block px-3 py-1 rounded-full text-xs font-semibold mb-2 ${
                  isRejected
                    ? 'bg-rose-100 text-rose-800 border border-rose-200'
                    : 'bg-amber-100 text-amber-800 border border-amber-200'
                }`}
              >
                {isRejected ? 'Application Declined / Suspended' : 'Application Under Review'}
              </span>

              <h2 className="text-2xl font-bold text-slate-900">
                {isRejected
                  ? 'Verification Could Not Be Approved'
                  : 'Verification Pending Master Admin Approval'}
              </h2>

              <p className="text-sm text-slate-600 mt-2 max-w-md mx-auto">
                {isRejected ? (
                  <>
                    The application for{' '}
                    <strong className="text-slate-900">
                      {isClinic ? application.clinicName : displayDoctorName}
                    </strong>{' '}
                    is currently suspended or was declined. Please contact network administration.
                  </>
                ) : (
                  <>
                    Your credentials have been verified, and your application for{' '}
                    <strong className="text-slate-900">
                      {isClinic ? application.clinicName : displayDoctorName}
                    </strong>{' '}
                    is currently in the administrative review queue.
                  </>
                )}
              </p>
            </div>

            {/* Application Metadata Card */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 sm:p-5 text-left text-xs space-y-2.5 max-w-md mx-auto">
              {isClinic ? (
                <>
                  <div className="flex justify-between items-center gap-3 pb-2 border-b border-slate-200">
                    <span className="text-slate-500 flex-shrink-0">Facility Code:</span>
                    <span className="font-mono font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded border border-teal-200 text-right">
                      {application.clinicCode || 'N/A'}
                    </span>
                  </div>
                  <div className="flex justify-between items-start gap-3">
                    <span className="text-slate-500 flex-shrink-0">Clinic Name:</span>
                    <span className="font-semibold text-slate-800 text-right break-words">{application.clinicName}</span>
                  </div>
                  <div className="flex justify-between items-start gap-3">
                    <span className="text-slate-500 flex-shrink-0">Regional Hub:</span>
                    <span className="font-semibold text-slate-800 text-right">{application.cityName}</span>
                  </div>
                  <div className="flex justify-between items-start gap-3">
                    <span className="text-slate-500 flex-shrink-0">Administrator Login:</span>
                    <span className="font-semibold text-slate-800 text-right break-all">
                      {application.email || application.phone}
                    </span>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex justify-between items-center gap-3 pb-2 border-b border-slate-200">
                    <span className="text-slate-500 flex-shrink-0">Registration / License #:</span>
                    <span className="font-mono font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200 text-right">
                      {application.registrationNumber || 'N/A'}
                    </span>
                  </div>
                  <div className="flex justify-between items-start gap-3">
                    <span className="text-slate-500 flex-shrink-0">Medical Council:</span>
                    <span className="font-semibold text-slate-800 text-right break-words">
                      {application.medicalCouncil}
                    </span>
                  </div>
                  <div className="flex justify-between items-start gap-3">
                    <span className="text-slate-500 flex-shrink-0">Specialization:</span>
                    <span className="font-semibold text-teal-700 text-right">
                      {application.specialization}
                    </span>
                  </div>
                  <div className="flex justify-between items-start gap-3">
                    <span className="text-slate-500 flex-shrink-0">Doctor Login:</span>
                    <span className="font-semibold text-slate-800 text-right break-all">
                      {application.email || application.phone}
                    </span>
                  </div>
                </>
              )}

              {application.submittedAt && (
                <div className="flex justify-between items-start gap-3">
                  <span className="text-slate-500 flex-shrink-0">Submitted On:</span>
                  <span className="font-medium text-slate-700 text-right">
                    {new Date(application.submittedAt).toLocaleString()}
                  </span>
                </div>
              )}

              <div className="flex justify-between items-center gap-3 pt-1 border-t border-slate-200">
                <span className="text-slate-500 flex-shrink-0">Approval Status:</span>
                <span
                  className={`font-bold text-right ${
                    isRejected ? 'text-rose-600' : 'text-amber-600'
                  }`}
                >
                  {isRejected ? 'Declined / Suspended' : 'Pending Master Admin Approval'}
                </span>
              </div>
            </div>

            {/* Next Steps Guide */}
            {!isRejected && (
              <div className="bg-teal-50/70 border border-teal-200 rounded-xl p-4 text-xs text-left text-teal-900 max-w-md mx-auto space-y-1.5">
                <p className="font-bold flex items-center space-x-1.5">
                  <ShieldCheck className="w-4 h-4 text-teal-600 flex-shrink-0" />
                  <span>Next Steps for Activation:</span>
                </p>
                <ol className="list-decimal pl-5 space-y-1 text-slate-600 text-[11px]">
                  <li>
                    {isClinic
                      ? 'The Master Administrator will verify your clinic details and administrator credentials.'
                      : 'The Master Administrator will verify your medical license and council registration.'}
                  </li>
                  <li>
                    Upon approval, your account status automatically changes to <strong>Active</strong>.
                  </li>
                  <li>
                    {isClinic
                      ? 'Click "Check Approval Status" below or sign in again to enter your Clinic Operations Dashboard.'
                      : 'Click "Check Approval Status" below or sign in again to enter your Doctor Console.'}
                  </li>
                </ol>
              </div>
            )}

            {/* Inline Status Re-Check Form */}
            {showStatusCheck && (
              <form
                onSubmit={handleRecheckStatus}
                className="bg-slate-50 border border-slate-200 rounded-xl p-4 max-w-md mx-auto text-left space-y-3"
              >
                <div className="text-xs font-semibold text-slate-800">
                  Re-verify Approval Status
                </div>
                {checkNotice && (
                  <div
                    className={`p-2.5 rounded-lg border text-xs flex items-start space-x-2 ${
                      checkNotice.type === 'error'
                        ? 'bg-rose-50 border-rose-200 text-rose-800'
                        : 'bg-amber-50 border-amber-200 text-amber-800'
                    }`}
                  >
                    {checkNotice.type === 'error' ? (
                      <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
                    ) : (
                      <CheckCircle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                    )}
                    <span>{checkNotice.text}</span>
                  </div>
                )}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <input
                    type="password"
                    required
                    value={checkPassword}
                    onChange={(e) => setCheckPassword(e.target.value)}
                    placeholder="Enter password to refresh status"
                    className="flex-1 min-w-0 px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-teal-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={isChecking}
                    className="inline-flex items-center justify-center space-x-1.5 px-3.5 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-xs font-semibold transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {isChecking ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    <span>Verify</span>
                  </button>
                </div>
              </form>
            )}

            {/* Action Buttons */}
            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              {!isRejected && (
                <button
                  type="button"
                  onClick={() => {
                    setShowStatusCheck((prev) => !prev);
                    setCheckNotice(null);
                  }}
                  className="w-full sm:w-auto inline-flex items-center justify-center space-x-2 px-5 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-semibold shadow-md transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Check Approval Status</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleReturnToLogin}
                className="w-full sm:w-auto inline-flex items-center justify-center space-x-2 px-6 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold shadow-md transition-colors cursor-pointer"
              >
                <span>Return to Sign In</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
