import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useNavigate, Link } from 'react-router-dom';
import api from '../../services/api';
import { Activity, ShieldCheck, Lock, Phone, ArrowRight, UserCheck } from 'lucide-react';
import { UserRole } from '../../../shared/enums';

export const LoginPage: React.FC = () => {
  const [identifier, setIdentifier] = useState('patient.rahul@health.local');
  const [password, setPassword] = useState('DevPass123!');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const response: any = await api.post('/auth/login', { identifier, password });
      if (response?.data?.accessToken && response?.data?.user) {
        login(response.data.accessToken, response.data.user);

        // Redirect based on role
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
      setError(err.message || 'Login failed. Please verify your credentials.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleQuickSelect = (email: string) => {
    setIdentifier(email);
    setPassword('DevPass123!');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-teal-950 to-slate-900 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <div className="inline-flex w-14 h-14 rounded-2xl bg-teal-500 items-center justify-center text-white shadow-xl shadow-teal-500/30 mb-4">
          <Activity className="w-8 h-8" />
        </div>
        <h2 className="text-3xl font-extrabold text-white tracking-tight">Health & Clinic Network</h2>
        <p className="mt-2 text-sm text-teal-200/80">Connect Physical Clinics + Remote Doctors + Digital Records</p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white/95 backdrop-blur-xl py-8 px-6 shadow-2xl rounded-2xl sm:px-10 border border-white/20">
          {error && (
            <div className="mb-5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
              {error}
            </div>
          )}

          <form className="space-y-5" onSubmit={handleSubmit}>
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Phone Number or Email
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Phone className="w-4 h-4" />
                </div>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white transition-all"
                  placeholder="+919876543210 or email"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Password
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white transition-all"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full flex items-center justify-center space-x-2 py-3 px-4 rounded-xl text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 active:bg-teal-800 shadow-lg shadow-teal-600/20 focus:outline-none transition-all disabled:opacity-70"
            >
              <span>{isLoading ? 'Signing in...' : 'Sign In'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* Quick-Fill Development Test Accounts */}
          <div className="mt-8 pt-6 border-t border-slate-100">
            <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2.5 flex items-center justify-between">
              <span>Quick Test Accounts</span>
              <span className="text-[10px] text-teal-600 font-mono">DevPass123!</span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => handleQuickSelect('patient.rahul@health.local')}
                className="p-2 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-900 text-left font-medium border border-teal-200/50 transition-colors"
              >
                👤 Patient (Rahul)
              </button>
              <button
                type="button"
                onClick={() => handleQuickSelect('doctor.amit@health.local')}
                className="p-2 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-900 text-left font-medium border border-blue-200/50 transition-colors"
              >
                🩺 Doctor (Dr. Amit)
              </button>
              <button
                type="button"
                onClick={() => handleQuickSelect('staff.chhindwara@health.local')}
                className="p-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-left font-medium border border-emerald-200/50 transition-colors"
              >
                🏥 Clinic Staff (Pooja)
              </button>
              <button
                type="button"
                onClick={() => handleQuickSelect('admin@health.local')}
                className="p-2 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-900 text-left font-medium border border-purple-200/50 transition-colors"
              >
                ⚡ Master Admin
              </button>
            </div>
          </div>

          <div className="mt-6 text-center text-xs text-slate-600">
            Don't have a patient account?{' '}
            <Link to="/register" className="font-semibold text-teal-600 hover:text-teal-700 underline">
              Create an account
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
