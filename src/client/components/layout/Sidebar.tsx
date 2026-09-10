import React from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { UserRole } from '../../../shared/enums';
import {
  Home,
  Calendar,
  FileText,
  User,
  Building2,
  Users,
  Stethoscope,
  Clock,
  Shield,
  Activity,
  ClipboardList,
  BarChart3,
  Search,
} from 'lucide-react';

export const Sidebar: React.FC = () => {
  const { user } = useAuth();
  if (!user) return null;

  const patientLinks = [
    { to: '/patient/dashboard', label: 'Dashboard', icon: Home },
    { to: '/patient/clinics', label: 'Find Clinics', icon: Search },
    { to: '/patient/appointments', label: 'My Appointments', icon: Calendar },
    { to: '/patient/medical-records', label: 'Medical Records', icon: FileText },
  ];

  const clinicLinks = [
    { to: '/clinic/dashboard', label: 'Operations Desk', icon: Building2 },
    { to: '/clinic/queue', label: 'Live Queue & Vitals', icon: Users },
    { to: '/clinic/diagnostics', label: 'Diagnostics Desk', icon: ClipboardList },
  ];

  const doctorLinks = [
    { to: '/doctor/dashboard', label: 'Doctor Console', icon: Stethoscope },
    { to: '/doctor/queue', label: 'Waiting Patients', icon: Clock },
  ];

  const adminLinks = [
    { to: '/admin/dashboard', label: 'Network Overview', icon: BarChart3 },
    { to: '/admin/audit-logs', label: 'Security & Audits', icon: Shield },
  ];

  let links = patientLinks;
  if (user.role === UserRole.CLINIC_STAFF || user.role === UserRole.CLINIC_ADMIN) {
    links = clinicLinks;
  } else if (user.role === UserRole.DOCTOR) {
    links = doctorLinks;
  } else if (user.role === UserRole.MASTER_ADMIN) {
    links = adminLinks;
  }

  return (
    <aside className="w-64 bg-white border-r border-slate-200 hidden md:flex flex-col flex-shrink-0 min-h-[calc(100vh-4rem)] p-4">
      <div className="space-y-1">
        {links.map((link) => {
          const Icon = link.icon;
          return (
            <NavLink
              key={link.to}
              to={link.to}
              className={({ isActive }) =>
                `flex items-center space-x-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  isActive
                    ? 'bg-teal-50 text-teal-700 font-semibold shadow-sm'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`
              }
            >
              <Icon className="w-5 h-5 flex-shrink-0" />
              <span>{link.label}</span>
            </NavLink>
          );
        })}
      </div>

      <div className="mt-auto pt-4 border-t border-slate-100">
        <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/60">
          <div className="text-xs text-slate-500 font-medium">Logged in as</div>
          <div className="text-sm font-semibold text-slate-800 truncate">{user.fullName}</div>
          <div className="text-[11px] text-teal-600 font-medium mt-0.5">{user.role.replace('_', ' ')}</div>
        </div>
      </div>
    </aside>
  );
};
