import React from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  ArrowRight,
  ShieldCheck,
  Database,
  Server,
  Layers,
  Lock,
  Radio,
} from 'lucide-react';
import {
  MILESTONES_DATA,
  PLATFORM_AUDIT_SCORECARD,
  ProgressStatus,
} from '../../../shared/progress-data';

export const DevProgressPage: React.FC = () => {
  const getStatusBadge = (status: ProgressStatus) => {
    switch (status) {
      case 'PRODUCTION_READY':
        return (
          <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 whitespace-nowrap">
            PRODUCTION READY
          </span>
        );
      case 'VERIFIED':
        return (
          <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-teal-100 text-teal-800 border border-teal-300 whitespace-nowrap">
            VERIFIED
          </span>
        );
      case 'TESTED':
        return (
          <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 border border-blue-300 whitespace-nowrap">
            TESTED
          </span>
        );
      case 'IMPLEMENTED':
        return (
          <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800 border border-indigo-300 whitespace-nowrap">
            IMPLEMENTED
          </span>
        );
      case 'IN_PROGRESS':
        return (
          <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 whitespace-nowrap">
            IN PROGRESS
          </span>
        );
      case 'NOT_STARTED':
      default:
        return (
          <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-300 whitespace-nowrap">
            NOT STARTED
          </span>
        );
    }
  };

  const getStatusIcon = (status: ProgressStatus) => {
    switch (status) {
      case 'PRODUCTION_READY':
      case 'VERIFIED':
        return <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />;
      case 'TESTED':
      case 'IMPLEMENTED':
        return <CheckCircle2 className="w-5 h-5 text-blue-600 flex-shrink-0" />;
      case 'IN_PROGRESS':
        return <Clock className="w-5 h-5 text-amber-600 flex-shrink-0" />;
      case 'NOT_STARTED':
      default:
        return <AlertTriangle className="w-5 h-5 text-slate-400 flex-shrink-0" />;
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 p-4 sm:p-6 lg:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
      {/* Header & Scorecard */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-card">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-teal-700 bg-teal-50 px-2.5 py-1 rounded-full uppercase tracking-wider">
                Audited Implementation Radar
              </span>
              <span className="text-xs text-slate-400">Audited: {PLATFORM_AUDIT_SCORECARD.lastAuditedDate}</span>
            </div>
            <h1 className="text-2xl font-extrabold text-slate-900 mt-2">AbjaOn — Online Doctor Consultation Platform</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Production Architecture, Milestone Gates & Security Baseline Verification
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-100">
            <div className="text-center">
              <div className="text-2xl font-black text-teal-600">
                {PLATFORM_AUDIT_SCORECARD.functionalCompletion}%
              </div>
              <div className="text-[10px] font-semibold text-slate-500 uppercase">Functional</div>
            </div>
            <div className="text-center border-x border-slate-200 px-2">
              <div className="text-2xl font-black text-blue-600">
                {PLATFORM_AUDIT_SCORECARD.testedCompletion}%
              </div>
              <div className="text-[10px] font-semibold text-slate-500 uppercase">Tested</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-black text-emerald-600">
                {PLATFORM_AUDIT_SCORECARD.productionReadyCompletion}%
              </div>
              <div className="text-[10px] font-semibold text-slate-500 uppercase">Prod-Ready</div>
            </div>
          </div>
        </div>

        {/* Milestone Cards */}
        <div className="mt-6 space-y-6">
          {MILESTONES_DATA.map((m) => (
            <div
              key={m.id}
              className={`p-5 rounded-xl border transition-all ${
                m.status === 'VERIFIED'
                  ? 'border-teal-200 bg-teal-50/20'
                  : m.status === 'NOT_STARTED'
                  ? 'border-slate-200/80 bg-slate-50/70'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                <div className="flex items-center space-x-3">
                  {getStatusIcon(m.status)}
                  <div>
                    <h2 className="font-bold text-slate-900 text-base">{m.title}</h2>
                    <p className="text-xs text-slate-500">{m.description}</p>
                  </div>
                </div>
                <div className="flex items-center space-x-3 self-end sm:self-center">
                  <div className="text-right">
                    <span className="text-sm font-extrabold text-slate-800">{m.progressPercent}%</span>
                  </div>
                  {getStatusBadge(m.status)}
                </div>
              </div>

              {/* Progress bar */}
              <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden mb-4">
                <div
                  className={`h-full transition-all duration-500 ${
                    m.progressPercent === 100
                      ? 'bg-emerald-500'
                      : m.progressPercent > 0
                      ? 'bg-teal-500'
                      : 'bg-slate-300'
                  }`}
                  style={{ width: `${m.progressPercent}%` }}
                />
              </div>

              {/* Phases */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mt-3">
                {m.phases.map((p, idx) => (
                  <div
                    key={idx}
                    className="flex items-start space-x-2 text-xs p-2.5 rounded-lg bg-white/80 border border-slate-200/60"
                  >
                    <span className="mt-0.5">{getStatusIcon(p.status)}</span>
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-slate-800 flex items-center justify-between gap-2">
                        <span className="truncate">{p.name}</span>
                        <span className="text-[10px] font-bold text-slate-500 uppercase whitespace-nowrap flex-shrink-0">
                          {p.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{p.notes}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Action Bar */}
        <div className="mt-8 pt-5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
          <div className="text-xs text-slate-500">
            Status source: <code className="bg-slate-100 px-1.5 py-0.5 rounded text-slate-700">src/shared/progress-data.ts</code>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/patient/appointments"
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-semibold text-teal-700 bg-teal-50 hover:bg-teal-100 rounded-lg transition whitespace-nowrap"
            >
              <span>Patient Portal</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <Link
              to="/clinic/dashboard"
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition whitespace-nowrap"
            >
              <span>Clinic Desk</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <Link
              to="/doctor/dashboard"
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition whitespace-nowrap"
            >
              <span>Doctor Console</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>
      </div>
    </div>
  );
};
