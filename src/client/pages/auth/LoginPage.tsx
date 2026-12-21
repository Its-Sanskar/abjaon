import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useNavigate, Link } from 'react-router-dom';
import api from '../../services/api';
import {
  Activity,
  ShieldCheck,
  Lock,
  Mail,
  ArrowRight,
  Eye,
  EyeOff,
  AlertCircle,
  Loader2,
  X,
  HelpCircle,
  FileCheck,
  Building2,
} from 'lucide-react';
import { UserRole } from '../../../shared/enums';
import { PENDING_APP_STORAGE_KEY } from './ApplicationStatusPage';
import { AbjaOnLogo } from '../../components/brand/AbjaOnBrand';

export const LoginPage: React.FC = () => {
  const [identifier, setIdentifier] = useState(
    () => localStorage.getItem('hcn_saved_identifier') || ''
  );
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(
    () => Boolean(localStorage.getItem('hcn_saved_identifier'))
  );
  const [showPassword, setShowPassword] = useState(false);
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const { login, user } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!user) return;
    if (user.role === UserRole.PATIENT) navigate('/patient/dashboard', { replace: true });
    else if (user.role === UserRole.DOCTOR) navigate('/doctor/dashboard', { replace: true });
    else if (user.role === UserRole.CLINIC_STAFF || user.role === UserRole.CLINIC_ADMIN) {
      navigate('/clinic/dashboard', { replace: true });
    } else if (user.role === UserRole.MASTER_ADMIN) {
      navigate('/admin/dashboard', { replace: true });
    }
  }, [user, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedIdentifier = identifier.trim();
    if (!trimmedIdentifier) {
      setError('Please enter your phone number or email.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setIsLoading(true);

    try {
      const response: any = await api.post('/auth/login', {
        identifier: trimmedIdentifier,
        password,
      });

      if (response?.data?.accessToken && response?.data?.user) {
        if (rememberMe) {
          localStorage.setItem('hcn_saved_identifier', trimmedIdentifier);
        } else {
          localStorage.removeItem('hcn_saved_identifier');
        }

        login(response.data.accessToken, response.data.user);

        // Role-based destination routing
        switch (response.data.user.role) {
          case UserRole.DOCTOR:
            navigate('/doctor/dashboard');
            break;
          case UserRole.CLINIC_STAFF:
          case UserRole.CLINIC_ADMIN:
            navigate('/clinic/dashboard');
            break;
          case UserRole.MASTER_ADMIN:
            navigate('/admin/dashboard');
            break;
          default:
            navigate('/patient/dashboard');
            break;
        }
      }
    } catch (err: any) {
      if (
        (err?.code === 'PENDING_ADMIN_APPROVAL' || err?.code === 'ACCOUNT_DISABLED') &&
        err?.details?.applicationType
      ) {
        try {
          sessionStorage.setItem(PENDING_APP_STORAGE_KEY, JSON.stringify(err.details));
        } catch {}
        navigate('/application-status', { state: { application: err.details } });
        return;
      }
      setError(err.message || 'Authentication failed. Please verify your credentials.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-teal-950 to-slate-900 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      {/* Branding Header */}
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <Link to="/" className="inline-block mb-3 hover:scale-[1.02] transition-transform">
          <AbjaOnLogo variant="card" />
        </Link>
        <h1
          className="text-3xl font-extrabold text-white tracking-tight"
          style={{ fontFamily: "'Outfit', 'Inter', sans-serif" }}
        >
          Abja<span className="text-emerald-400">On</span>
        </h1>
        <p className="mt-1.5 text-xs font-bold uppercase tracking-widest text-teal-300">
          Online Doctor Consultation • Doctor On Call
        </p>
        <p className="mt-1 text-xs text-slate-300/80">
          Patients, Partner Clinics &amp; Verified Specialists Gateway
        </p>
      </div>

      {/* Main Authentication Card */}
      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white/95 backdrop-blur-xl py-8 px-6 shadow-2xl rounded-2xl sm:px-10 border border-white/20">
          {/* Security Alert / Error Notice */}
          {error && (
            <div className="mb-5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium flex items-start justify-between">
              <div className="flex items-start space-x-2.5">
                <AlertCircle className="w-4 h-4 mt-0.5 text-rose-500 flex-shrink-0" />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={() => setError(null)}
                className="text-rose-400 hover:text-rose-600 transition-colors ml-2"
                aria-label="Dismiss error"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <form className="space-y-5" onSubmit={handleSubmit} noValidate>
            {/* Phone or Email Input */}
            <div>
              <label
                htmlFor="identifier"
                className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5"
              >
                Phone Number or Email
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Mail className="w-4 h-4" />
                </div>
                <input
                  id="identifier"
                  type="text"
                  autoComplete="username"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white transition-all placeholder:text-slate-400"
                  placeholder="e.g. user@health.local or +919000000099"
                />
              </div>
            </div>

            {/* Password Input */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="password"
                  className="block text-xs font-semibold text-slate-700 uppercase tracking-wider"
                >
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => setShowForgotModal(true)}
                  className="text-xs font-medium text-teal-600 hover:text-teal-700 hover:underline transition-colors cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-11 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white transition-all placeholder:text-slate-400"
                  placeholder="Enter your password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Remember Me Option */}
            <div className="flex items-center justify-between text-xs text-slate-600">
              <label className="flex items-center space-x-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded text-teal-600 focus:ring-teal-500 border-slate-300"
                />
                <span>Remember identifier on this device</span>
              </label>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full flex items-center justify-center space-x-2 py-3 px-4 rounded-xl text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 active:bg-teal-800 shadow-lg shadow-teal-600/25 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-2 transition-all disabled:opacity-60 cursor-pointer"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Authenticating...</span>
                </>
              ) : (
                <>
                  <span>Sign In</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {/* Registration Navigation Prompt */}
          <div className="mt-6 pt-5 border-t border-slate-100 text-center text-xs text-slate-600 space-y-2">
            <div>
              Don't have an account?{' '}
              <Link
                to="/register"
                className="font-semibold text-teal-600 hover:text-teal-700 underline underline-offset-2"
              >
                Sign Up / Register
              </Link>
            </div>
            <div>
              Healthcare facility?{' '}
              <Link
                to="/register-clinic"
                className="font-semibold text-indigo-600 hover:text-indigo-700 underline underline-offset-2"
              >
                Register Partner Clinic
              </Link>
            </div>
          </div>

          {/* Production Security & Compliance Notice */}
          <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-center space-x-2 text-[11px] text-slate-400 text-center">
            <ShieldCheck className="w-3.5 h-3.5 text-teal-600 flex-shrink-0" />
            <span>AbjaOn Encrypted Portal • HIPAA &amp; ABHA / NDHM Ready</span>
          </div>
        </div>

        {/* Access Assistance Footer */}
        <p className="mt-4 text-center text-xs text-teal-200/60">
          Authorized personnel only. All access attempts are monitored and audit logged.
        </p>
      </div>

      {/* Forgot Password Modal */}
      {showForgotModal && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setShowForgotModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 animate-in fade-in duration-200"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100"
          >
            <div className="flex items-start justify-between">
              <div className="flex items-center space-x-2.5">
                <div className="p-2 rounded-xl bg-teal-50 text-teal-600">
                  <HelpCircle className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">Credential Recovery Protocol</h2>
                  <p className="text-xs text-slate-500">Enterprise Medical Security Standard</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowForgotModal(false)}
                className="text-slate-400 hover:text-slate-600 transition-colors"
                aria-label="Close dialog"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="my-5 space-y-3 text-xs text-slate-600 leading-relaxed">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <p className="font-semibold text-slate-800 mb-1">Patients</p>
                <p>
                  To protect your confidential Electronic Health Records (EHR), password recovery requires
                  identity verification at your local AbjaOn partner clinic reception desk or via{' '}
                  <span className="font-semibold text-slate-800">support@abjaon.com</span>.
                </p>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <p className="font-semibold text-slate-800 mb-1">Doctors & Clinic Staff</p>
                <p>
                  Clinical account credentials must be rotated through your clinic's Master Administrator
                  or Chief Medical Officer to maintain continuous regulatory compliance.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowForgotModal(false)}
              className="w-full py-2.5 bg-slate-900 text-white rounded-xl font-semibold hover:bg-slate-800 text-xs transition-colors"
            >
              Understood
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
