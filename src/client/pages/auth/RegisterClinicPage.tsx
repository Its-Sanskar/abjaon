import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../../services/api';
import { INDIAN_CITIES } from '../../../shared/indian-cities';
import { AbjaOnLogo } from '../../components/brand/AbjaOnBrand';
import {
  Building2,
  MapPin,
  Phone,
  Mail,
  Lock,
  User,
  Clock,
  CheckCircle,
  AlertCircle,
  ArrowRight,
  Loader2,
  X,
  ShieldCheck,
  Eye,
  EyeOff,
} from 'lucide-react';

export const RegisterClinicPage: React.FC = () => {
  const navigate = useNavigate();

  const [cities, setCities] = useState<Array<{ id: string; name: string; state: string }>>(() =>
    INDIAN_CITIES.map((c) => ({ id: '', name: c.name, state: c.state }))
  );
  const [loadingCities, setLoadingCities] = useState(false);

  const [formData, setFormData] = useState({
    clinicName: '',
    cityId: '',
    customCityName: '',
    addressLine: '',
    postalCode: '',
    clinicPhone: '',
    clinicEmail: '',
    openingTime: '08:00',
    closingTime: '20:00',
    adminFullName: '',
    phone: '',
    email: '',
    password: '',
  });

  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submissionResult, setSubmissionResult] = useState<{
    clinicName: string;
    clinicCode: string;
    cityName: string;
    adminPhone: string;
    adminEmail: string;
  } | null>(null);

  useEffect(() => {
    const fetchCities = async () => {
      setLoadingCities(true);
      try {
        const res: any = await api.get('/auth/cities');
        const list = res?.data || [];
        if (list.length > 0) {
          setCities(list);
          const first = list[0];
          setFormData((prev) => ({
            ...prev,
            cityId: prev.cityId || first.id || `name:${first.name}`,
          }));
        } else {
          setFormData((prev) => ({
            ...prev,
            cityId: prev.cityId || `name:${INDIAN_CITIES[0].name}`,
          }));
        }
      } catch (e) {
        // Fallback cleanly to built-in regional city list
        setFormData((prev) => ({
          ...prev,
          cityId: prev.cityId || `name:${INDIAN_CITIES[0].name}`,
        }));
      } finally {
        setLoadingCities(false);
      }
    };
    fetchCities();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // Basic client validation
    if (!formData.clinicName.trim()) {
      setError('Please provide the clinic or facility name.');
      return;
    }
    if (!formData.addressLine.trim()) {
      setError('Please specify the full clinic physical address.');
      return;
    }
    if (formData.cityId === 'OTHER' && !formData.customCityName.trim()) {
      setError('Please enter your city name or pick one from the Regional Hub City dropdown.');
      return;
    }
    if (!formData.postalCode.trim()) {
      setError('Postal/PIN code is required.');
      return;
    }
    if (formData.closingTime <= formData.openingTime) {
      setError('Clinic closing time must be later than opening time.');
      return;
    }
    if (!formData.adminFullName.trim()) {
      setError('Please enter the administrator/in-charge full name.');
      return;
    }
    if (!formData.phone.trim() || formData.phone.trim().length < 10) {
      setError('Please enter a valid administrator phone number (at least 10 digits).');
      return;
    }
    if (!formData.email.trim() || !formData.email.includes('@')) {
      setError('Please provide a valid administrator email address.');
      return;
    }
    if (!formData.password || formData.password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    setIsLoading(true);

    try {
      const payload: any = {
        clinicName: formData.clinicName.trim(),
        addressLine: formData.addressLine.trim(),
        postalCode: formData.postalCode.trim(),
        clinicPhone: formData.clinicPhone.trim() || formData.phone.trim(),
        clinicEmail: formData.clinicEmail.trim() || formData.email.trim(),
        openingTime: formData.openingTime,
        closingTime: formData.closingTime,
        adminFullName: formData.adminFullName.trim(),
        phone: formData.phone.trim(),
        email: formData.email.trim(),
        password: formData.password,
      };

      if (formData.cityId === 'OTHER') {
        payload.cityName = formData.customCityName.trim();
      } else if (formData.cityId.startsWith('name:')) {
        payload.cityName = formData.cityId.slice(5);
      } else {
        payload.cityId = formData.cityId || undefined;
      }

      const response: any = await api.post('/auth/register-clinic', payload);

      if (response?.data?.clinic) {
        const c = response.data.clinic;
        const u = response.data.adminUser;
        setSubmissionResult({
          clinicName: c.name,
          clinicCode: c.clinicCode,
          cityName: c.cityName || 'Assigned City',
          adminPhone: u?.phone || formData.phone,
          adminEmail: u?.email || formData.email,
        });
      }
    } catch (err: any) {
      if (err?.details && Array.isArray(err.details) && err.details.length > 0) {
        setError(err.details.map((d: any) => d.message).join(' • '));
      } else {
        setError(
          err.message ||
            'Failed to submit clinic partner registration. Please check the details and try again.'
        );
      }
    } finally {
      setIsLoading(false);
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
          AbjaOn Partner Clinic Registration
        </h1>
        <p className="mt-2 text-sm text-teal-200/80">
          Transform your clinic into an AbjaOn multi-specialty Doctor On Call &amp; diagnostics hub
        </p>
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-2xl">
        <div className="bg-white/95 backdrop-blur-xl py-8 px-6 shadow-2xl rounded-2xl sm:px-10 border border-white/20">
          {/* Submission Success State */}
          {submissionResult ? (
            <div className="text-center py-4 space-y-6">
              <div className="w-16 h-16 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto border-2 border-amber-200">
                <Clock className="w-8 h-8 animate-pulse" />
              </div>

              <div>
                <span className="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 mb-2">
                  Application Under Review
                </span>
                <h2 className="text-2xl font-bold text-slate-900">
                  Application Submitted Successfully!
                </h2>
                <p className="text-sm text-slate-600 mt-2 max-w-md mx-auto">
                  Thank you for applying to partner with <strong className="text-slate-900">AbjaOn</strong>. Your application
                  for <strong className="text-slate-900">{submissionResult.clinicName}</strong> has
                  been securely recorded.
                </p>
              </div>

              {/* Status details card */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 text-left text-xs space-y-2.5 max-w-md mx-auto">
                <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                  <span className="text-slate-500">Facility Code:</span>
                  <span className="font-mono font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                    {submissionResult.clinicCode}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Regional Hub:</span>
                  <span className="font-semibold text-slate-800">{submissionResult.cityName}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Administrator Login:</span>
                  <span className="font-semibold text-slate-800">{submissionResult.adminEmail}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Approval Status:</span>
                  <span className="font-bold text-amber-600 flex items-center space-x-1">
                    <span>Pending Master Admin Approval</span>
                  </span>
                </div>
              </div>

              {/* Next Steps Guide */}
              <div className="bg-teal-50/70 border border-teal-200 rounded-xl p-4 text-xs text-left text-teal-900 max-w-md mx-auto space-y-1.5">
                <p className="font-bold flex items-center space-x-1.5">
                  <ShieldCheck className="w-4 h-4 text-teal-600 flex-shrink-0" />
                  <span>Next Steps for Activation:</span>
                </p>
                <ol className="list-decimal pl-5 space-y-1 text-slate-600 text-[11px]">
                  <li>The Master Administrator will review your clinic details and credentials.</li>
                  <li>Upon approval, your status changes to <strong>Active</strong>.</li>
                  <li>
                    You will then be able to log in at the portal to access your Clinic Operations
                    Dashboard.
                  </li>
                </ol>
              </div>

              <div className="pt-2">
                <Link
                  to="/login"
                  className="inline-flex items-center space-x-2 px-6 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold shadow-md transition-colors"
                >
                  <span>Return to Sign In</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          ) : (
            /* Registration Form */
            <form onSubmit={handleSubmit} className="space-y-6" noValidate>
              {/* Error Alert */}
              {error && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium flex items-start justify-between">
                  <div className="flex items-start space-x-2.5">
                    <AlertCircle className="w-4 h-4 mt-0.5 text-rose-500 flex-shrink-0" />
                    <span>{error}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setError(null)}
                    className="text-rose-400 hover:text-rose-600 ml-2"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* SECTION 1: Facility Information */}
              <div>
                <div className="flex items-center space-x-2 pb-2 mb-4 border-b border-slate-200">
                  <Building2 className="w-4 h-4 text-teal-600" />
                  <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    1. Clinic Facility Information
                  </h2>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Clinic / Facility Full Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.clinicName}
                      onChange={(e) => setFormData({ ...formData, clinicName: e.target.value })}
                      placeholder="e.g. Sanjeevani Central Health Clinic"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white transition-all placeholder:text-slate-400"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Regional Hub City <span className="text-rose-500">*</span>
                      </label>
                      <select
                        value={formData.cityId}
                        disabled={loadingCities}
                        onChange={(e) => setFormData({ ...formData, cityId: e.target.value })}
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white disabled:opacity-60"
                      >
                        <option value="" disabled>
                          Select Regional City
                        </option>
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

                    {formData.cityId === 'OTHER' && (
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          City Name <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={formData.customCityName}
                          onChange={(e) =>
                            setFormData({ ...formData, customCityName: e.target.value })
                          }
                          placeholder="e.g. Indore, Bhopal"
                          className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white"
                        />
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        PIN / Postal Code <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={formData.postalCode}
                        onChange={(e) =>
                          setFormData({ ...formData, postalCode: e.target.value })
                        }
                        placeholder="480001"
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Physical Street Address <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.addressLine}
                      onChange={(e) => setFormData({ ...formData, addressLine: e.target.value })}
                      placeholder="Shop No. 12, Main Market Road, Near District Hospital"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Clinic Helpdesk Phone <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={formData.clinicPhone}
                        onChange={(e) =>
                          setFormData({ ...formData, clinicPhone: e.target.value })
                        }
                        placeholder="+919876543210"
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Clinic Desk Email <span className="text-slate-400 font-normal">(Optional)</span>
                      </label>
                      <input
                        type="email"
                        value={formData.clinicEmail}
                        onChange={(e) =>
                          setFormData({ ...formData, clinicEmail: e.target.value })
                        }
                        placeholder="desk@clinicname.com"
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Operating Hours
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="time"
                          value={formData.openingTime}
                          onChange={(e) =>
                            setFormData({ ...formData, openingTime: e.target.value })
                          }
                          className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-center focus:outline-none focus:ring-2 focus:ring-teal-500"
                        />
                        <input
                          type="time"
                          value={formData.closingTime}
                          onChange={(e) =>
                            setFormData({ ...formData, closingTime: e.target.value })
                          }
                          className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-center focus:outline-none focus:ring-2 focus:ring-teal-500"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* SECTION 2: Chief Administrator / In-Charge Account */}
              <div>
                <div className="flex items-center space-x-2 pb-2 mb-4 border-b border-slate-200">
                  <User className="w-4 h-4 text-teal-600" />
                  <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    2. Primary Administrator / In-Charge Account
                  </h2>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Administrator Full Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.adminFullName}
                      onChange={(e) =>
                        setFormData({ ...formData, adminFullName: e.target.value })
                      }
                      placeholder="e.g. Dr. Rajesh Verma / Pooja Sharma"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Login Mobile Phone <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={formData.phone}
                        onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                        placeholder="+919000000021"
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Login Email Address <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="email"
                        required
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        placeholder="admin@clinic.local"
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Account Password <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        value={formData.password}
                        onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                        placeholder="At least 8 characters"
                        className="w-full pl-3.5 pr-11 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Regulatory Notice Banner */}
              <div className="p-4 rounded-xl bg-amber-50/80 border border-amber-200 flex items-start space-x-3 text-xs text-amber-900 leading-relaxed">
                <ShieldCheck className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">Administrative Approval Required:</span>
                  <p className="text-[11px] text-amber-800/90 mt-0.5">
                    To safeguard medical workflows, every clinic partner must be approved by the
                    Master Administrator before the Clinic Dashboard can be accessed. You will be
                    notified once verified.
                  </p>
                </div>
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={isLoading}
                className="w-full flex items-center justify-center space-x-2 py-3.5 px-4 rounded-xl text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 active:bg-teal-800 shadow-lg shadow-teal-600/25 focus:outline-none transition-all disabled:opacity-60 cursor-pointer"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Submitting Application...</span>
                  </>
                ) : (
                  <>
                    <span>Submit Clinic Partner Application</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              <div className="text-center text-xs text-slate-600 pt-2 border-t border-slate-100">
                Already registered?{' '}
                <Link
                  to="/login"
                  className="font-semibold text-teal-600 hover:text-teal-700 underline underline-offset-2"
                >
                  Return to Sign In
                </Link>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
