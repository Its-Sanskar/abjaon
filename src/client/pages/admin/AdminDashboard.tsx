import React, { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import { ClinicActivityPanel } from './ClinicActivityPanel';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { QueryErrorBanner } from '../../components/ui/QueryErrorBanner';
import {
  Shield,
  Building2,
  Users,
  Stethoscope,
  Activity,
  MapPin,
  CheckCircle,
  XCircle,
  Clock,
  Phone,
  Mail,
  User,
  Loader2,
  AlertCircle,
  UserCheck,
  Search,
} from 'lucide-react';

export const AdminDashboard: React.FC = () => {
  const queryClient = useQueryClient();
  const location = useLocation();
  const isPendingView = location.pathname.includes('/pending-approvals');
  const isAuditView = location.pathname.includes('/audit-logs');
  const isClinicActivityView = location.pathname.includes('/clinic-activity');

  const [pendingCategory, setPendingCategory] = useState<'ALL' | 'CLINICS' | 'DOCTORS'>('ALL');
  const [clinicSubTab, setClinicSubTab] = useState<'PENDING' | 'APPROVED'>('PENDING');
  const [doctorSubTab, setDoctorSubTab] = useState<'PENDING' | 'APPROVED'>('PENDING');
  const [auditSearch, setAuditSearch] = useState('');
  const [rejectTarget, setRejectTarget] = useState<{
    kind: 'CLINIC' | 'DOCTOR';
    id: string;
    name: string;
  } | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const {
    data: analyticsData,
    isError: analyticsError,
    refetch: refetchAnalytics,
  } = useQuery({
    queryKey: ['admin-analytics'],
    queryFn: async () => {
      const res: any = await api.get('/admin/analytics');
      return res?.data || { overall: {}, cities: [] };
    },
  });

  const {
    data: auditLogsData,
    isLoading: loadingAuditLogs,
    isError: auditLogsError,
    refetch: refetchAuditLogs,
  } = useQuery({
    queryKey: ['admin-audit-logs'],
    queryFn: async () => {
      const res: any = await api.get('/admin/audit-logs');
      return res?.data || [];
    },
  });

  const {
    data: pendingClinicsData,
    isLoading: loadingPending,
    isError: pendingClinicsError,
    refetch: refetchPendingClinics,
  } = useQuery({
    queryKey: ['admin-pending-clinics'],
    queryFn: async () => {
      const res: any = await api.get('/admin/pending-clinics');
      return res?.data || [];
    },
    refetchInterval: 6000,
  });

  const {
    data: pendingDoctorsData,
    isLoading: loadingPendingDoctors,
    isError: pendingDoctorsError,
    refetch: refetchPendingDoctors,
  } = useQuery({
    queryKey: ['admin-pending-doctors'],
    queryFn: async () => {
      const res: any = await api.get('/admin/pending-doctors');
      return res?.data || [];
    },
    refetchInterval: 6000,
  });

  const {
    data: approvedClinicsData,
    isLoading: loadingApprovedClinics,
    isError: approvedClinicsError,
    refetch: refetchApprovedClinics,
  } = useQuery({
    queryKey: ['admin-approved-clinics'],
    queryFn: async () => {
      const res: any = await api.get('/admin/approved-clinics');
      return res?.data || [];
    },
    refetchInterval: 10000,
  });

  const {
    data: approvedDoctorsData,
    isLoading: loadingApprovedDoctors,
    isError: approvedDoctorsError,
    refetch: refetchApprovedDoctors,
  } = useQuery({
    queryKey: ['admin-approved-doctors'],
    queryFn: async () => {
      const res: any = await api.get('/admin/approved-doctors');
      return res?.data || [];
    },
    refetchInterval: 10000,
  });

  const overall = analyticsData?.overall || {};
  const cities: any[] = analyticsData?.cities || [];
  const auditLogs: any[] = auditLogsData || [];
  const filteredAuditLogs = auditSearch.trim()
    ? auditLogs.filter((log) => {
        const q = auditSearch.trim().toLowerCase();
        return `${log.actorEmail || ''} ${log.actorRole || ''} ${log.actionType || ''} ${log.resourceType || ''} ${log.description || ''}`
          .toLowerCase()
          .includes(q);
      })
    : auditLogs;
  const pendingClinics: any[] = pendingClinicsData || [];
  const pendingDoctors: any[] = pendingDoctorsData || [];
  const approvedClinics: any[] = approvedClinicsData || [];
  const approvedDoctors: any[] = approvedDoctorsData || [];

  const handleApprove = async (clinicId: string, clinicName: string) => {
    setActionLoading(clinicId);
    setFeedback(null);
    try {
      const res: any = await api.post(`/admin/clinics/${clinicId}/approve`);
      setFeedback({
        type: 'success',
        message:
          res?.data?.message ||
          `Partner clinic "${clinicName}" approved! The clinic administrator can now log in.`,
      });
      queryClient.invalidateQueries({ queryKey: ['admin-pending-clinics'] });
      queryClient.invalidateQueries({ queryKey: ['admin-approved-clinics'] });
      queryClient.invalidateQueries({ queryKey: ['admin-clinic-activity'] });
      queryClient.invalidateQueries({ queryKey: ['admin-analytics'] });
      queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err.message || 'Failed to approve clinic.',
      });
    } finally {
      setActionLoading(null);
    }
  };

  const executeReject = async (target: { kind: 'CLINIC' | 'DOCTOR'; id: string; name: string }) => {
    setActionLoading(target.id);
    setFeedback(null);
    try {
      if (target.kind === 'CLINIC') {
        const res: any = await api.post(`/admin/clinics/${target.id}/reject`);
        setFeedback({
          type: 'success',
          message: res?.data?.message || `Partner application for "${target.name}" rejected.`,
        });
        queryClient.invalidateQueries({ queryKey: ['admin-pending-clinics'] });
        queryClient.invalidateQueries({ queryKey: ['admin-clinic-activity'] });
        queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] });
      } else {
        const res: any = await api.post(`/admin/doctors/${target.id}/reject`);
        setFeedback({
          type: 'success',
          message: res?.data?.message || `Application for "Dr. ${target.name}" rejected.`,
        });
        queryClient.invalidateQueries({ queryKey: ['admin-pending-doctors'] });
        queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] });
      }
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err.message || `Failed to reject ${target.kind.toLowerCase()} application.`,
      });
    } finally {
      setActionLoading(null);
      setRejectTarget(null);
    }
  };

  const handleReject = (clinicId: string, clinicName: string) => {
    setRejectTarget({ kind: 'CLINIC', id: clinicId, name: clinicName });
  };

  const handleApproveDoctor = async (doctorId: string, doctorName: string) => {
    setActionLoading(doctorId);
    setFeedback(null);
    try {
      const res: any = await api.post(`/admin/doctors/${doctorId}/approve`);
      setFeedback({
        type: 'success',
        message:
          res?.data?.message ||
          `Doctor "Dr. ${doctorName}" approved! The doctor can now log in to the medical console.`,
      });
      queryClient.invalidateQueries({ queryKey: ['admin-pending-doctors'] });
      queryClient.invalidateQueries({ queryKey: ['admin-approved-doctors'] });
      queryClient.invalidateQueries({ queryKey: ['admin-clinic-activity'] });
      queryClient.invalidateQueries({ queryKey: ['admin-analytics'] });
      queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err.message || 'Failed to approve doctor.',
      });
    } finally {
      setActionLoading(null);
    }
  };

  const handleRejectDoctor = (doctorId: string, doctorName: string) => {
    setRejectTarget({ kind: 'DOCTOR', id: doctorId, name: doctorName });
  };

  return (
    <div className="space-y-6">
      {/* View Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          {isPendingView
            ? 'Verification & Approvals Desk'
            : isClinicActivityView
            ? 'Clinic Activity & Operations Monitor'
            : isAuditView
            ? 'Forensic Security & Activity Audit Log'
            : 'Master Admin Command Center'}
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          {isPendingView
            ? 'Review pending physical clinic registrations and medical doctor credentials, verify licenses, and grant active platform access.'
            : isClinicActivityView
            ? 'Monitor clinic session bookings, active queues, specialist rosters, open consultation slots, and manage partner clinics.'
            : isAuditView
            ? 'Immutable forensic ledger tracking all platform authorizations, medical operations, and logins.'
            : 'Central network administration, regional hub performance, and clinical encounter metrics.'}
        </p>
      </div>

      {(analyticsError ||
        auditLogsError ||
        pendingClinicsError ||
        pendingDoctorsError ||
        approvedClinicsError ||
        approvedDoctorsError) && (
        <QueryErrorBanner
          message="Some admin telemetry failed to refresh."
          onRetry={() => {
            if (analyticsError) refetchAnalytics();
            if (auditLogsError) refetchAuditLogs();
            if (pendingClinicsError) refetchPendingClinics();
            if (pendingDoctorsError) refetchPendingDoctors();
            if (approvedClinicsError) refetchApprovedClinics();
            if (approvedDoctorsError) refetchApprovedDoctors();
          }}
        />
      )}

      {/* Global Feedback Banner */}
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
            className="text-xs underline hover:no-underline font-semibold ml-4"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* =========================================================================
          VIEW 1: PENDING APPROVALS DESK (/admin/pending-approvals)
          ========================================================================= */}
      {isPendingView && (
        <>
          {/* Quick Stats for Pending Approvals */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
              <div className="text-xs text-slate-500 font-medium">Applications Awaiting Review</div>
              <div className="text-2xl font-extrabold text-amber-600 mt-1">
                {pendingClinics.length + pendingDoctors.length}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                {pendingClinics.length} Clinic{pendingClinics.length === 1 ? '' : 's'} • {pendingDoctors.length} Doctor{pendingDoctors.length === 1 ? '' : 's'}
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
              <div className="text-xs text-slate-500 font-medium">Currently Active Clinics</div>
              <div className="text-2xl font-extrabold text-teal-600 mt-1">
                {overall.totalClinics || 0}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Physical network partner hubs</div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
              <div className="text-xs text-slate-500 font-medium">Active Medical Doctors</div>
              <div className="text-2xl font-extrabold text-indigo-600 mt-1">
                {overall.totalDoctors || 0}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Verified clinical specialists</div>
            </div>
          </div>

          {/* Category Filter Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1.5 rounded-xl border border-slate-200/80 max-w-full">
              <button
                type="button"
                onClick={() => setPendingCategory('ALL')}
                className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center space-x-2 transition-all cursor-pointer whitespace-nowrap ${
                  pendingCategory === 'ALL'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <UserCheck className="w-4 h-4 text-slate-700" />
                <span>All Requests</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold font-mono ${
                    pendingCategory === 'ALL'
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {pendingClinics.length + pendingDoctors.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setPendingCategory('CLINICS')}
                className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center space-x-2 transition-all cursor-pointer whitespace-nowrap ${
                  pendingCategory === 'CLINICS'
                    ? 'bg-white text-teal-800 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Building2 className="w-4 h-4 text-teal-600" />
                <span>Clinic Partners</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold font-mono ${
                    pendingCategory === 'CLINICS'
                      ? 'bg-teal-600 text-white'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {pendingClinics.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setPendingCategory('DOCTORS')}
                className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center space-x-2 transition-all cursor-pointer whitespace-nowrap ${
                  pendingCategory === 'DOCTORS'
                    ? 'bg-white text-indigo-800 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Stethoscope className="w-4 h-4 text-indigo-600" />
                <span>Medical Doctors</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold font-mono ${
                    pendingCategory === 'DOCTORS'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {pendingDoctors.length}
                </span>
              </button>
            </div>

            <div className="text-xs text-slate-500 font-medium">
              Showing{' '}
              <span className="font-semibold text-slate-800">
                {pendingCategory === 'ALL'
                  ? pendingClinics.length + pendingDoctors.length
                  : pendingCategory === 'CLINICS'
                  ? pendingClinics.length
                  : pendingDoctors.length}
              </span>{' '}
              pending application
              {(pendingCategory === 'ALL'
                ? pendingClinics.length + pendingDoctors.length
                : pendingCategory === 'CLINICS'
                ? pendingClinics.length
                : pendingDoctors.length) === 1
                ? ''
                : 's'}
            </div>
          </div>

          {/* Unified Empty State when All Requests is selected and nothing is pending */}
          {pendingCategory === 'ALL' &&
            !loadingPending &&
            !loadingPendingDoctors &&
            pendingClinics.length === 0 &&
            pendingDoctors.length === 0 && (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-10 text-center text-xs text-slate-500">
                <CheckCircle className="w-9 h-9 text-emerald-500 mx-auto mb-2.5" />
                <p className="font-semibold text-slate-800 text-sm">
                  All caught up — no pending applications
                </p>
                <p className="mt-1">
                  All clinic partner facilities and medical doctor registrations have been reviewed.
                </p>
              </div>
            )}

          {/* Clinic Partners Sub-Tabs (Pending vs Approved) */}
          {pendingCategory === 'CLINICS' && (
            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={() => setClinicSubTab('PENDING')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer flex items-center space-x-1.5 ${
                  clinicSubTab === 'PENDING'
                    ? 'bg-amber-50 text-amber-800 border-amber-300 shadow-sm'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Pending Approval ({pendingClinics.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setClinicSubTab('APPROVED')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer flex items-center space-x-1.5 ${
                  clinicSubTab === 'APPROVED'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300 shadow-sm'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <CheckCircle className="w-3.5 h-3.5" />
                <span>Approved Clinics ({approvedClinics.length})</span>
              </button>
            </div>
          )}

          {/* Pending Clinic Applications Console */}
          {((pendingCategory === 'CLINICS' && clinicSubTab === 'PENDING') ||
            (pendingCategory === 'ALL' && (loadingPending || pendingClinics.length > 0))) && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
              <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center space-x-2.5 min-w-0">
                  <div className="p-2 bg-amber-50 rounded-xl text-amber-600 border border-amber-200 flex-shrink-0">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-bold text-slate-900 text-base">
                      Pending Clinic Partner Applications
                    </h2>
                    <p className="text-xs text-slate-500">
                      Facilities waiting for administrative verification before gaining dashboard access.
                    </p>
                  </div>
                </div>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 border border-amber-200 font-mono whitespace-nowrap flex-shrink-0">
                  {pendingClinics.length} Pending
                </span>
              </div>

              {loadingPending ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-teal-600" />
                  Checking pending registrations...
                </div>
              ) : pendingClinics.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  <CheckCircle className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                  <p className="font-semibold text-slate-700">No pending clinic partner applications</p>
                  <p className="mt-1">
                    All registered physical clinics have been verified and granted active access.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {pendingClinics.map((clinic: any) => (
                    <div
                      key={clinic.id}
                      className="p-5 hover:bg-slate-50/70 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5 flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900 text-base">{clinic.name}</span>
                          <span className="font-mono text-[11px] font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                            {clinic.clinicCode}
                          </span>
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 whitespace-nowrap">
                            Awaiting Verification
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                          <span className="flex items-start space-x-1 min-w-0">
                            <MapPin className="w-3.5 h-3.5 text-slate-400 flex-shrink-0 mt-0.5" />
                            <span className="break-words">
                              {clinic.cityName} • {clinic.addressLine} (PIN: {clinic.postalCode})
                            </span>
                          </span>
                          <span className="flex items-center space-x-1">
                            <Phone className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                            <span className="tabular-nums">Clinic Phone: {clinic.phone}</span>
                          </span>
                        </div>

                        {clinic.adminUser && (
                          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 inline-flex flex-wrap items-center gap-x-4 gap-y-1 text-xs max-w-full">
                            <span className="font-semibold text-slate-800 flex items-center space-x-1">
                              <User className="w-3.5 h-3.5 text-teal-600 flex-shrink-0" />
                              <span>In-Charge: {clinic.adminUser.fullName}</span>
                            </span>
                            <span className="text-slate-600 flex items-center space-x-1 min-w-0">
                              <Mail className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                              <span className="break-all">{clinic.adminUser.email}</span>
                            </span>
                            <span className="text-slate-600 flex items-center space-x-1">
                              <Phone className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                              <span className="tabular-nums">{clinic.adminUser.phone}</span>
                            </span>
                          </div>
                        )}

                        <div className="text-[10px] text-slate-400 pt-0.5">
                          Submitted on: {new Date(clinic.createdAt).toLocaleString()}
                        </div>
                      </div>

                      {/* Action Controls */}
                      <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                        <button
                          type="button"
                          disabled={actionLoading === clinic.id}
                          onClick={() => handleApprove(clinic.id, clinic.name)}
                          className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 shadow-sm transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          {actionLoading === clinic.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CheckCircle className="w-3.5 h-3.5" />
                          )}
                          <span>Approve Clinic</span>
                        </button>

                        <button
                          type="button"
                          disabled={actionLoading === clinic.id}
                          onClick={() => handleReject(clinic.id, clinic.name)}
                          className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Approved Clinics Console */}
          {pendingCategory === 'CLINICS' && clinicSubTab === 'APPROVED' && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
              <div className="p-5 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center space-x-2.5">
                  <div className="p-2 bg-emerald-50 rounded-xl text-emerald-600 border border-emerald-200">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-bold text-slate-900 text-base">
                      Approved Partner Clinics
                    </h2>
                    <p className="text-xs text-slate-500">
                      Verified healthcare facilities with active dashboard and consultation access.
                    </p>
                  </div>
                </div>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 font-mono">
                  {approvedClinics.length} Approved
                </span>
              </div>

              {loadingApprovedClinics ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-teal-600" />
                  Loading approved clinics...
                </div>
              ) : approvedClinics.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  <Building2 className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="font-semibold text-slate-700">No approved clinics found</p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {approvedClinics.map((clinic: any) => (
                    <div
                      key={clinic.id}
                      className="p-5 hover:bg-slate-50/70 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900 text-base">{clinic.name}</span>
                          <span className="font-mono text-[11px] font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                            {clinic.clinicCode}
                          </span>
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                            Verified & Active
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                          <span className="flex items-center space-x-1">
                            <MapPin className="w-3.5 h-3.5 text-slate-400" />
                            <span>
                              {clinic.cityName} • {clinic.addressLine} (PIN: {clinic.postalCode})
                            </span>
                          </span>
                          <span className="flex items-center space-x-1">
                            <Phone className="w-3.5 h-3.5 text-slate-400" />
                            <span>Clinic Phone: {clinic.phone}</span>
                          </span>
                        </div>

                        {clinic.adminUser && (
                          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 inline-flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                            <span className="font-semibold text-slate-800 flex items-center space-x-1">
                              <User className="w-3.5 h-3.5 text-teal-600" />
                              <span>In-Charge: {clinic.adminUser.fullName}</span>
                            </span>
                            <span className="text-slate-600 flex items-center space-x-1">
                              <Mail className="w-3.5 h-3.5 text-slate-400" />
                              <span>{clinic.adminUser.email}</span>
                            </span>
                            <span className="text-slate-600 flex items-center space-x-1">
                              <Phone className="w-3.5 h-3.5 text-slate-400" />
                              <span>{clinic.adminUser.phone}</span>
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Medical Doctors Sub-Tabs (Pending vs Approved) */}
          {pendingCategory === 'DOCTORS' && (
            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={() => setDoctorSubTab('PENDING')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer flex items-center space-x-1.5 ${
                  doctorSubTab === 'PENDING'
                    ? 'bg-amber-50 text-amber-800 border-amber-300 shadow-sm'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Pending Approval ({pendingDoctors.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setDoctorSubTab('APPROVED')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer flex items-center space-x-1.5 ${
                  doctorSubTab === 'APPROVED'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300 shadow-sm'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <CheckCircle className="w-3.5 h-3.5" />
                <span>Approved Doctors ({approvedDoctors.length})</span>
              </button>
            </div>
          )}

          {/* Pending Doctor Applications Console */}
          {((pendingCategory === 'DOCTORS' && doctorSubTab === 'PENDING') ||
            (pendingCategory === 'ALL' && (loadingPendingDoctors || pendingDoctors.length > 0))) && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
              <div className="p-5 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center space-x-2.5">
                  <div className="p-2 bg-indigo-50 rounded-xl text-indigo-600 border border-indigo-200">
                    <Stethoscope className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-bold text-slate-900 text-base">
                      Pending Medical Doctor Registrations
                    </h2>
                    <p className="text-xs text-slate-500">
                      Medical specialists and physicians requesting credential verification before accessing the Doctor Console.
                    </p>
                  </div>
                </div>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-indigo-100 text-indigo-800 border border-indigo-200 font-mono">
                  {pendingDoctors.length} Pending
                </span>
              </div>

              {loadingPendingDoctors ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-teal-600" />
                  Checking pending doctor registrations...
                </div>
              ) : pendingDoctors.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  <CheckCircle className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                  <p className="font-semibold text-slate-700">No pending doctor applications</p>
                  <p className="mt-1">
                    All registered medical specialists have been verified and granted active consultation access.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {pendingDoctors.map((doc: any) => (
                    <div
                      key={doc.id}
                      className="p-5 hover:bg-slate-50/70 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5 flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900 text-base">
                            {doc.fullName.startsWith('Dr.') ? doc.fullName : `Dr. ${doc.fullName}`}
                          </span>
                          <span className="font-mono text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                            {doc.registrationNumber}
                          </span>
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 whitespace-nowrap">
                            Awaiting License Review
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                          <span className="font-semibold text-teal-700">
                            {doc.specialization}
                          </span>
                          <span>•</span>
                          <span>{doc.qualifications}</span>
                          <span>•</span>
                          <span className="text-slate-500">Council: {doc.medicalCouncil}</span>
                          <span>•</span>
                          <span className="text-slate-500">{doc.experienceYears} Years Exp</span>
                          <span>•</span>
                          <span className="font-medium text-slate-700 tabular-nums">Fee: ₹{doc.consultationFee}</span>
                        </div>

                        {doc.user && (
                          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 inline-flex flex-wrap items-center gap-x-4 gap-y-1 text-xs max-w-full">
                            <span className="text-slate-600 flex items-center space-x-1 min-w-0">
                              <Mail className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                              <span className="break-all">{doc.user.email}</span>
                            </span>
                            <span className="text-slate-600 flex items-center space-x-1">
                              <Phone className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                              <span className="tabular-nums">{doc.user.phone}</span>
                            </span>
                            {doc.associatedClinics && doc.associatedClinics.length > 0 && (
                              <span className="text-slate-600 flex items-center space-x-1">
                                <Building2 className="w-3.5 h-3.5 text-teal-600 flex-shrink-0" />
                                <span>Clinic: {doc.associatedClinics.join(', ')}</span>
                              </span>
                            )}
                          </div>
                        )}

                        {doc.bio && (
                          <div className="text-xs text-slate-500 italic max-w-xl">
                            "{doc.bio}"
                          </div>
                        )}

                        <div className="text-[10px] text-slate-400 pt-0.5">
                          Submitted on: {new Date(doc.createdAt).toLocaleString()}
                        </div>
                      </div>

                      {/* Action Controls */}
                      <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                        <button
                          type="button"
                          disabled={actionLoading === doc.id}
                          onClick={() => handleApproveDoctor(doc.id, doc.fullName)}
                          className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 shadow-sm transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          {actionLoading === doc.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CheckCircle className="w-3.5 h-3.5" />
                          )}
                          <span>Approve Doctor</span>
                        </button>

                        <button
                          type="button"
                          disabled={actionLoading === doc.id}
                          onClick={() => handleRejectDoctor(doc.id, doc.fullName)}
                          className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Approved Doctors Console */}
          {pendingCategory === 'DOCTORS' && doctorSubTab === 'APPROVED' && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
              <div className="p-5 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center space-x-2.5">
                  <div className="p-2 bg-emerald-50 rounded-xl text-emerald-600 border border-emerald-200">
                    <Stethoscope className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-bold text-slate-900 text-base">
                      Approved Medical Doctors
                    </h2>
                    <p className="text-xs text-slate-500">
                      Verified specialists authorized to conduct telehealth and clinic consultations.
                    </p>
                  </div>
                </div>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 font-mono">
                  {approvedDoctors.length} Approved
                </span>
              </div>

              {loadingApprovedDoctors ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-teal-600" />
                  Loading approved doctors...
                </div>
              ) : approvedDoctors.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  <Stethoscope className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="font-semibold text-slate-700">No approved doctors found</p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {approvedDoctors.map((doc: any) => (
                    <div
                      key={doc.id}
                      className="p-5 hover:bg-slate-50/70 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900 text-base">
                            {doc.fullName.startsWith('Dr.') ? doc.fullName : `Dr. ${doc.fullName}`}
                          </span>
                          <span className="font-mono text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                            {doc.registrationNumber}
                          </span>
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                            Verified & Active
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                          <span className="font-semibold text-teal-700">{doc.specialization}</span>
                          <span>•</span>
                          <span>{doc.qualifications}</span>
                          <span>•</span>
                          <span className="text-slate-500">Council: {doc.medicalCouncil}</span>
                          <span>•</span>
                          <span className="text-slate-500">{doc.experienceYears} Years Exp</span>
                          <span>•</span>
                          <span className="font-medium text-slate-700">Fee: ₹{doc.consultationFee}</span>
                        </div>

                        {doc.user && (
                          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 inline-flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                            <span className="text-slate-600 flex items-center space-x-1">
                              <Mail className="w-3.5 h-3.5 text-slate-400" />
                              <span>{doc.user.email}</span>
                            </span>
                            <span className="text-slate-600 flex items-center space-x-1">
                              <Phone className="w-3.5 h-3.5 text-slate-400" />
                              <span>{doc.user.phone}</span>
                            </span>
                            {doc.associatedClinics && doc.associatedClinics.length > 0 && (
                              <span className="text-slate-600 flex items-center space-x-1">
                                <Building2 className="w-3.5 h-3.5 text-teal-600" />
                                <span>Clinic: {doc.associatedClinics.join(', ')}</span>
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* =========================================================================
          VIEW 2: CLINIC ACTIVITY & MANAGEMENT (/admin/clinic-activity)
          ========================================================================= */}
      {isClinicActivityView && <ClinicActivityPanel />}

      {/* =========================================================================
          VIEW 3: NETWORK OVERVIEW (/admin/dashboard) - CLEAN & WITHOUT PENDING CLUTTER
          ========================================================================= */}
      {!isPendingView && !isAuditView && !isClinicActivityView && (
        <>
          {/* Clean 5 Metric Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
              <div className="text-xs text-slate-500 font-medium">Total Registered Patients</div>
              <div className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
                {overall.totalPatients || 0}
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
              <div className="text-xs text-slate-500 font-medium">Active Partner Clinics</div>
              <div className="text-2xl font-extrabold text-teal-600 mt-1 tabular-nums">
                {overall.totalClinics || 0}
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
              <div className="text-xs text-slate-500 font-medium">Specialist Doctors</div>
              <div className="text-2xl font-extrabold text-blue-600 mt-1 tabular-nums">
                {overall.totalDoctors || 0}
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
              <div className="text-xs text-slate-500 font-medium">Total Appointments</div>
              <div className="text-2xl font-extrabold text-indigo-600 mt-1 tabular-nums">
                {overall.totalAppointments || 0}
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
              <div className="text-xs text-slate-500 font-medium">Completed Encounters</div>
              <div className="text-2xl font-extrabold text-emerald-600 mt-1 tabular-nums">
                {overall.totalConsultationsCompleted || 0}
              </div>
            </div>
          </div>

          {/* Regional City Hubs Grid */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h2 className="text-base font-bold text-slate-900 flex items-center space-x-2">
                <MapPin className="w-5 h-5 text-teal-600 flex-shrink-0" />
                <span>Regional City Hubs Network</span>
              </h2>
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-200">
                {cities.length} {cities.length === 1 ? 'City' : 'Cities'} Active
              </span>
            </div>

            {cities.length === 0 ? (
              <div className="p-6 text-center bg-slate-50 rounded-xl text-xs text-slate-500">
                No active regional city hubs recorded yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {cities.map((city) => (
                  <div key={city.cityId} className="p-4 bg-slate-50 rounded-xl border border-slate-200">
                    <div className="font-bold text-slate-900 text-base">{city.cityName}</div>
                    <div className="mt-2 text-xs text-slate-600 space-y-1">
                      <div className="flex justify-between gap-2">
                        <span>Active Partner Clinics:</span>
                        <span className="font-semibold text-teal-700 tabular-nums">{city.activeClinics}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span>Total Appointments:</span>
                        <span className="font-semibold text-slate-900 tabular-nums">{city.totalAppointments}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {/* =========================================================================
          VIEW 3: FORENSIC AUDIT LOGS (/admin/audit-logs)
          ========================================================================= */}
      {isAuditView && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center space-x-2">
              <Shield className="w-5 h-5 text-purple-600 flex-shrink-0" />
              <h2 className="font-bold text-slate-900 text-base">
                Healthcare Security &amp; Activity Audit Log
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Filter logs by actor, action, details..."
                  className="pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-purple-500 focus:outline-none w-56"
                />
              </div>
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-800 whitespace-nowrap">
                Immutable Audit Trail
              </span>
            </div>
          </div>

          {loadingAuditLogs ? (
            <div className="p-10 text-center text-xs text-slate-400">Loading security audit trail...</div>
          ) : filteredAuditLogs.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              {auditSearch ? `No audit entries match "${auditSearch}".` : 'No security audit entries recorded yet.'}
            </div>
          ) : (
            <div className="overflow-x-auto max-h-[700px]">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200 sticky top-0">
                  <tr>
                    <th className="p-3 pl-5">Timestamp</th>
                    <th className="p-3">Actor / Role</th>
                    <th className="p-3">Action Type</th>
                    <th className="p-3">Resource</th>
                    <th className="p-3 pr-5">Audit Description</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {filteredAuditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/80">
                      <td className="p-3 pl-5 font-mono text-[11px] text-slate-500 whitespace-nowrap tabular-nums">
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                      <td className="p-3 min-w-0">
                        <div className="font-bold text-slate-900 break-all">{log.actorEmail}</div>
                        <div className="text-[10px] text-teal-700 font-semibold">{log.actorRole}</div>
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-mono text-[10px] font-bold whitespace-nowrap">
                          {log.actionType}
                        </span>
                      </td>
                      <td className="p-3 font-semibold text-slate-600 whitespace-nowrap">{log.resourceType}</td>
                      <td className="p-3 pr-5 text-slate-600">{log.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
      <ConfirmModal
        isOpen={Boolean(rejectTarget)}
        title={
          rejectTarget?.kind === 'CLINIC'
            ? 'Reject Clinic Partner Application?'
            : 'Reject Doctor Registration?'
        }
        message={`Are you sure you want to reject and suspend ${
          rejectTarget?.kind === 'DOCTOR' ? `Dr. ${rejectTarget?.name}` : `"${rejectTarget?.name}"`
        }? They will no longer appear in Pending Approvals and cannot log in unless re-activated.`}
        confirmLabel="Confirm Reject"
        tone="danger"
        isPending={Boolean(rejectTarget && actionLoading === rejectTarget.id)}
        onCancel={() => setRejectTarget(null)}
        onConfirm={() => {
          if (rejectTarget) executeReject(rejectTarget);
        }}
      />
    </div>
  );
};
