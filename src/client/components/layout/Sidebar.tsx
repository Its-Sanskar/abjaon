import React from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useQuery } from '@tanstack/react-query';
import api from '../../services/api';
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
  UserCheck,
} from 'lucide-react';

interface SidebarProps {
  mobile?: boolean;
  onNavigate?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ mobile = false, onNavigate }) => {
  const { user } = useAuth();

  const { data: pendingClinics } = useQuery({
    queryKey: ['admin-pending-clinics'],
    queryFn: async () => {
      const res: any = await api.get('/admin/pending-clinics');
      return res?.data || [];
    },
    enabled: user?.role === UserRole.MASTER_ADMIN,
    refetchInterval: 8000,
  });

  const { data: pendingDoctors } = useQuery({
    queryKey: ['admin-pending-doctors'],
    queryFn: async () => {
      const res: any = await api.get('/admin/pending-doctors');
      return res?.data || [];
    },
    enabled: user?.role === UserRole.MASTER_ADMIN,
    refetchInterval: 8000,
  });

  const isClinicUser =
    user?.role === UserRole.CLINIC_STAFF || user?.role === UserRole.CLINIC_ADMIN;

  const { data: clinicTodayOps } = useQuery({
    queryKey: ['clinic-today-ops'],
    queryFn: async () => {
      const res: any = await api.get('/clinic-operations/today');
      return res?.data || { summary: {}, appointments: [] };
    },
    enabled: isClinicUser,
    refetchInterval: 8000,
  });

  const { data: clinicDiagnosticOrders } = useQuery({
    queryKey: ['clinic-diagnostic-orders'],
    queryFn: async () => {
      const res: any = await api.get('/diagnostics/clinic-orders');
      return res?.data || [];
    },
    enabled: isClinicUser,
    refetchInterval: 8000,
  });

  const { data: clinicDoctors } = useQuery({
    queryKey: ['clinic-doctors'],
    queryFn: async () => {
      const res: any = await api.get('/clinic-operations/doctors');
      return res?.data || [];
    },
    enabled: isClinicUser,
    refetchInterval: 10000,
  });

  const { data: doctorQueueData } = useQuery({
    queryKey: ['doctor-queue'],
    queryFn: async () => {
      const res: any = await api.get('/doctors/queue');
      return res?.data || { waitingQueue: [] };
    },
    enabled: user?.role === UserRole.DOCTOR,
    refetchInterval: 8000,
  });

  if (!user) return null;

  const pendingCount = (pendingClinics?.length || 0) + (pendingDoctors?.length || 0);
  const clinicWaitingCount = clinicTodayOps?.summary?.checkedIn || 0;
  const clinicPendingDiagCount = (clinicDiagnosticOrders || []).filter(
    (o: any) => o.status === 'REQUESTED' || o.status === 'SAMPLE_COLLECTED'
  ).length;
  const clinicDoctorsCount = (clinicDoctors || []).length;
  const doctorWaitingCount = (doctorQueueData?.waitingQueue || []).length;

  const patientLinks = [
    { to: '/patient/dashboard', label: 'Dashboard', icon: Home, badge: null },
    { to: '/patient/clinics', label: 'Find Clinics', icon: Search, badge: null },
    { to: '/patient/book', label: 'Book Session', icon: Clock, badge: null },
    { to: '/patient/appointments', label: 'My Appointments', icon: Calendar, badge: null },
    { to: '/patient/medical-records', label: 'Medical Records', icon: FileText, badge: null },
    { to: '/patient/profile', label: 'My Profile', icon: User, badge: null },
  ];

  const clinicLinks = [
    { to: '/clinic/dashboard', label: 'Operations Desk', icon: Building2, badge: null },
    {
      to: '/clinic/queue',
      label: 'Live Queue & Vitals',
      icon: Users,
      badge: clinicWaitingCount > 0 ? clinicWaitingCount : null,
    },
    {
      to: '/clinic/diagnostics',
      label: 'Diagnostics Desk',
      icon: ClipboardList,
      badge: clinicPendingDiagCount > 0 ? clinicPendingDiagCount : null,
    },
    {
      to: '/clinic/doctors',
      label: 'Clinic Doctors',
      icon: Stethoscope,
      badge: clinicDoctorsCount > 0 ? clinicDoctorsCount : null,
    },
    { to: '/clinic/profile', label: 'My Profile', icon: User, badge: null },
  ];

  const doctorLinks = [
    { to: '/doctor/dashboard', label: 'Doctor Console', icon: Stethoscope, badge: null },
    {
      to: '/doctor/queue',
      label: 'Waiting Patients',
      icon: Clock,
      badge: doctorWaitingCount > 0 ? doctorWaitingCount : null,
    },
    { to: '/doctor/completed', label: 'Completed Consultations', icon: FileText, badge: null },
    { to: '/doctor/profile', label: 'My Profile', icon: User, badge: null },
  ];

  const adminLinks = [
    { to: '/admin/dashboard', label: 'Network Overview', icon: BarChart3, badge: null },
    { to: '/admin/clinic-activity', label: 'Clinic Activity', icon: Building2, badge: null },
    {
      to: '/admin/pending-approvals',
      label: 'Pending Approvals',
      icon: UserCheck,
      badge: pendingCount > 0 ? pendingCount : null,
    },
    { to: '/admin/audit-logs', label: 'Security & Audits', icon: Shield, badge: null },
    { to: '/admin/profile', label: 'My Profile', icon: User, badge: null },
  ];

  let links = patientLinks;
  let profilePath = '/patient/profile';
  if (user.role === UserRole.CLINIC_STAFF || user.role === UserRole.CLINIC_ADMIN) {
    links = clinicLinks;
    profilePath = '/clinic/profile';
  } else if (user.role === UserRole.DOCTOR) {
    links = doctorLinks;
    profilePath = '/doctor/profile';
  } else if (user.role === UserRole.MASTER_ADMIN) {
    links = adminLinks;
    profilePath = '/admin/profile';
  }

  const initials = (user.fullName || 'U')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

  return (
    <aside
      className={
        mobile
          ? 'w-64 bg-white border-r border-slate-200 flex flex-col flex-shrink-0 h-full overflow-y-auto p-4 shadow-xl'
          : 'w-64 bg-white border-r border-slate-200/80 hidden md:flex flex-col flex-shrink-0 h-full overflow-y-auto p-4'
      }
    >
      <div className="px-3 mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
        Workspace Menu
      </div>
      <div className="space-y-1">
        {links.map((link) => {
          const Icon = link.icon;
          return (
            <NavLink
              key={link.to}
              to={link.to}
              onClick={onNavigate}
              className={({ isActive }) =>
                `flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium border transition-all ${
                  isActive
                    ? 'bg-teal-50/90 text-teal-800 border-teal-200/70 font-semibold shadow-sm'
                    : 'text-slate-600 border-transparent hover:bg-slate-50 hover:text-slate-900'
                }`
              }
            >
              <div className="flex items-center space-x-3 min-w-0">
                <Icon className="w-[18px] h-[18px] flex-shrink-0" />
                <span className="truncate">{link.label}</span>
              </div>
              {link.badge ? (
                <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-amber-100 text-amber-800 border border-amber-200 animate-pulse flex-shrink-0">
                  {link.badge}
                </span>
              ) : null}
            </NavLink>
          );
        })}
      </div>

      <div className="mt-auto pt-4 border-t border-slate-100">
        <Link
          to={profilePath}
          onClick={onNavigate}
          className="p-3 bg-slate-50/90 hover:bg-teal-50/70 rounded-xl border border-slate-200/70 hover:border-teal-300 flex items-center space-x-3 transition-all group"
          title="Manage your profile & account settings"
        >
          <div className="w-8 h-8 rounded-full bg-teal-600 text-white flex items-center justify-center text-xs font-bold flex-shrink-0 shadow-sm">
            {initials}
          </div>
          <div className="min-w-0">
            <div className="text-[11px] text-slate-400 font-medium leading-tight">Signed in as</div>
            <div className="text-sm font-semibold text-slate-800 group-hover:text-teal-800 truncate">{user.fullName}</div>
            <div className="text-[10px] text-teal-600 font-bold uppercase tracking-wide mt-0.5">
              {user.role.replace('_', ' ')}
            </div>
          </div>
        </Link>
      </div>
    </aside>
  );
};
