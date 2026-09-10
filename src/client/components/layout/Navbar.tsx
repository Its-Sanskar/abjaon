import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { useNavigate, Link } from 'react-router-dom';
import { Activity, LogOut, User, Bell, MapPin } from 'lucide-react';
import { UserRole } from '../../../shared/enums';

export const Navbar: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const getRoleBadgeColor = (role?: UserRole) => {
    switch (role) {
      case UserRole.DOCTOR:
        return 'bg-blue-100 text-blue-800 border-blue-200';
      case UserRole.CLINIC_STAFF:
      case UserRole.CLINIC_ADMIN:
        return 'bg-emerald-100 text-emerald-800 border-emerald-200';
      case UserRole.MASTER_ADMIN:
        return 'bg-purple-100 text-purple-800 border-purple-200';
      default:
        return 'bg-teal-100 text-teal-800 border-teal-200';
    }
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <Link to="/" className="flex items-center space-x-2.5">
            <div className="w-10 h-10 rounded-xl bg-teal-600 flex items-center justify-center text-white shadow-md shadow-teal-500/20">
              <Activity className="w-6 h-6" />
            </div>
            <div>
              <span className="font-bold text-lg text-slate-900 leading-none block">HealthNet</span>
              <span className="text-[11px] text-teal-600 font-medium tracking-wide uppercase">Clinic Network</span>
            </div>
          </Link>
        </div>

        {user ? (
          <div className="flex items-center space-x-4">
            <div className="hidden md:flex items-center space-x-2">
              <span className={`px-2.5 py-1 text-xs font-semibold rounded-full border ${getRoleBadgeColor(user.role)}`}>
                {user.role.replace('_', ' ')}
              </span>
              <span className="text-sm font-medium text-slate-700">{user.fullName}</span>
            </div>

            <Link
              to="/dev/progress"
              className="text-xs font-medium text-slate-500 hover:text-teal-600 px-2.5 py-1 rounded-lg border border-slate-200 hover:border-teal-300 transition-colors hidden sm:inline-block"
            >
              📊 Dev Progress
            </Link>

            <button
              onClick={handleLogout}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-sm font-medium text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition-colors"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center space-x-3">
            <Link
              to="/login"
              className="text-sm font-medium text-slate-700 hover:text-teal-600 px-3 py-2"
            >
              Sign In
            </Link>
            <Link
              to="/register"
              className="text-sm font-medium bg-teal-600 text-white hover:bg-teal-700 px-4 py-2 rounded-lg shadow-sm transition-colors"
            >
              Register
            </Link>
          </div>
        )}
      </div>
    </header>
  );
};
