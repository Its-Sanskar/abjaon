import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useNavigate, Link } from 'react-router-dom';
import { LogOut, Menu } from 'lucide-react';
import { UserRole } from '../../../shared/enums';
import { AbjaOnLogo } from '../brand/AbjaOnBrand';

interface NavbarProps {
  onToggleMobileNav?: () => void;
}

function getRoleHomePath(role?: UserRole): string {
  switch (role) {
    case UserRole.DOCTOR:
      return '/doctor/dashboard';
    case UserRole.CLINIC_STAFF:
    case UserRole.CLINIC_ADMIN:
      return '/clinic/dashboard';
    case UserRole.MASTER_ADMIN:
      return '/admin/dashboard';
    case UserRole.PATIENT:
      return '/patient/dashboard';
    default:
      return '/';
  }
}

export const Navbar: React.FC<NavbarProps> = ({ onToggleMobileNav }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
      navigate('/login');
    } finally {
      setLoggingOut(false);
    }
  };

  const getRoleBadgeColor = (role?: UserRole) => {
    switch (role) {
      case UserRole.DOCTOR:
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case UserRole.CLINIC_STAFF:
      case UserRole.CLINIC_ADMIN:
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case UserRole.MASTER_ADMIN:
        return 'bg-purple-50 text-purple-700 border-purple-200';
      default:
        return 'bg-teal-50 text-teal-700 border-teal-200';
    }
  };

  const getPortalSubtitle = (role?: UserRole) => {
    switch (role) {
      case UserRole.DOCTOR:
        return 'Doctor Tele-Consultation Workspace';
      case UserRole.CLINIC_STAFF:
      case UserRole.CLINIC_ADMIN:
        return 'Partner Clinic Operations';
      case UserRole.MASTER_ADMIN:
        return 'Master Network Administration';
      default:
        return 'Patient Care Portal';
    }
  };

  const initials = (user?.fullName || 'U')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

  return (
    <header className="flex-shrink-0 w-full z-40 bg-white border-b border-slate-200/90">
      <div className="w-full h-16 flex items-center">
        {/* Left Brand Compartment aligned with w-64 Sidebar on desktop */}
        <div className="flex items-center space-x-3 px-4 sm:px-5 md:w-64 md:flex-shrink-0 md:border-r md:border-slate-200/80 h-full">
          {onToggleMobileNav && (
            <button
              type="button"
              onClick={onToggleMobileNav}
              className="md:hidden p-2 -ml-1 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
              aria-label="Toggle navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
          )}
          <Link to={getRoleHomePath(user?.role)} className="min-w-0 hover:opacity-90 transition-opacity">
            <AbjaOnLogo variant="navbar" />
          </Link>
        </div>

        {/* Right Full-Width Workspace Header Bar */}
        <div className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          {user ? (
            <div className="hidden lg:flex items-center space-x-2.5 min-w-0">
              <span className="inline-flex h-2 w-2 rounded-full bg-emerald-500 flex-shrink-0" />
              <span className="text-xs font-semibold text-slate-600 truncate">
                {getPortalSubtitle(user.role)}
              </span>
            </div>
          ) : (
            <div />
          )}

          {user ? (
            <div className="flex items-center space-x-3 ml-auto">
              <div className="hidden md:flex items-center space-x-2.5 pr-1">
                <span className={`px-2.5 py-0.5 text-[11px] font-bold rounded-full border ${getRoleBadgeColor(user.role)}`}>
                  {user.role.replace('_', ' ')}
                </span>
                <div className="flex items-center space-x-2 pl-1">
                  <div className="w-7 h-7 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-[11px] font-bold text-slate-700">
                    {initials}
                  </div>
                  <span className="text-sm font-semibold text-slate-800 max-w-[180px] truncate">{user.fullName}</span>
                </div>
              </div>

              {user.role === UserRole.MASTER_ADMIN && (
                <Link
                  to="/dev/progress"
                  className="text-xs font-medium text-slate-600 hover:text-teal-700 hover:bg-teal-50/60 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:border-teal-300 transition-colors hidden sm:inline-flex items-center space-x-1"
                >
                  <span>📊 Dev Progress</span>
                </Link>
              )}

              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition-colors disabled:opacity-50 cursor-pointer"
                title="Sign Out"
              >
                <LogOut className="w-4 h-4" />
                <span className="hidden sm:inline">{loggingOut ? 'Signing out...' : 'Logout'}</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center space-x-3 ml-auto">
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
      </div>
    </header>
  );
};
