import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { QueryErrorBanner } from '../../components/ui/QueryErrorBanner';
import {
  FileText,
  Search,
  CheckCircle2,
  Pill,
  ClipboardList,
  User,
  Building2,
  Clock,
  Activity,
  Printer,
  Download,
  X,
  ChevronDown,
  ChevronUp,
  Stethoscope,
} from 'lucide-react';

function formatTiming(timing?: string): string {
  switch (timing) {
    case 'BEFORE_FOOD':
      return 'Before Food';
    case 'WITH_FOOD':
      return 'With Food';
    case 'AFTER_FOOD':
    default:
      return 'After Food';
  }
}

export const DoctorCompletedConsultationsPage: React.FC = () => {
  const { user } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'COMPLETED' | 'DIAGNOSTICS_PENDING'>('ALL');
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});
  const [printRxRecord, setPrintRxRecord] = useState<any>(null);
  const [downloadingReportId, setDownloadingReportId] = useState<string | null>(null);
  const [reportError, setReportError] = useState<string | null>(null);

  const handleViewDiagnosticReport = async (reportId: string) => {
    setReportError(null);
    setDownloadingReportId(reportId);
    try {
      const res: any = await api.get(`/diagnostics/reports/${reportId}/download`);
      const signedUrl = res?.data?.signedDownloadUrl;
      if (!signedUrl) {
        setReportError('Could not generate a signed download link for this report.');
        return;
      }
      window.open(signedUrl, '_blank', 'noopener,noreferrer');
    } catch (err: any) {
      setReportError(err?.message || 'Failed to open diagnostic report.');
    } finally {
      setDownloadingReportId(null);
    }
  };

  useEffect(() => {
    if (!printRxRecord) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPrintRxRecord(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [printRxRecord]);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['doctor-completed-history'],
    queryFn: async () => {
      const res: any = await api.get('/doctors/consultations/history');
      return (
        res?.data || {
          stats: {
            totalCompleted: 0,
            prescriptionsIssued: 0,
            diagnosticsOrdered: 0,
            uniquePatients: 0,
          },
          history: [],
        }
      );
    },
    refetchInterval: 10000,
  });

  const stats = data?.stats || {};
  const history: any[] = useMemo(() => data?.history || [], [data?.history]);

  const filteredHistory = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return history.filter((item) => {
      if (statusFilter === 'COMPLETED' && item.status !== 'COMPLETED' && item.status !== 'CONSULTATION_COMPLETED') {
        return false;
      }
      if (statusFilter === 'DIAGNOSTICS_PENDING' && item.status !== 'DIAGNOSTICS_PENDING' && item.status !== 'REPORT_UPLOADED') {
        return false;
      }
      if (!q) return true;

      const diagText = (item.consultation?.diagnoses || [])
        .map((d: any) => `${d.diagnosisTitle} ${d.icd10Code || ''}`)
        .join(' ');
      const medText = (item.prescription?.items || [])
        .map((m: any) => m.medicineName)
        .join(' ');

      const haystack = `${item.appointmentNumber} ${item.patient?.fullName} ${item.patient?.phone || ''} ${
        item.clinic?.name
      } ${item.prescription?.prescriptionCode || ''} ${diagText} ${medText}`.toLowerCase();

      return haystack.includes(q);
    });
  }, [history, searchTerm, statusFilter]);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'COMPLETED':
      case 'CONSULTATION_COMPLETED':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'DIAGNOSTICS_PENDING':
        return 'bg-indigo-50 text-indigo-700 border-indigo-200';
      case 'REPORT_UPLOADED':
        return 'bg-teal-50 text-teal-700 border-teal-200';
      default:
        return 'bg-slate-50 text-slate-700 border-slate-200';
    }
  };

  return (
    <div className={printRxRecord ? 'space-y-6 print:hidden' : 'space-y-6'}>
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Completed Consultations & Rx History</h1>
        <p className="text-sm text-slate-500 mt-1">
          Review finalized patient encounters, recorded clinical diagnoses, issued electronic prescriptions, and diagnostic orders.
        </p>
      </div>

      {isError && (
        <QueryErrorBanner
          message="Could not load completed consultations right now."
          onRetry={() => refetch()}
        />
      )}

      {reportError && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center justify-between gap-2">
          <span>{reportError}</span>
          <button
            type="button"
            onClick={() => setReportError(null)}
            className="p-1 rounded hover:bg-rose-100 cursor-pointer"
            aria-label="Dismiss report error"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-card">
          <div className="text-xs text-slate-500 font-semibold">Completed Consultations</div>
          <div className="text-2xl font-extrabold text-emerald-600 mt-1">
            {stats.totalCompleted ?? 0}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Total finalized encounters</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-card">
          <div className="text-xs text-slate-500 font-semibold">Prescriptions Issued</div>
          <div className="text-2xl font-extrabold text-teal-700 mt-1">
            {stats.prescriptionsIssued ?? 0}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Signed e-prescriptions</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-card">
          <div className="text-xs text-slate-500 font-semibold">Diagnostics Ordered</div>
          <div className="text-2xl font-extrabold text-indigo-600 mt-1">
            {stats.diagnosticsOrdered ?? 0}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Lab & imaging requisitions</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-card">
          <div className="text-xs text-slate-500 font-semibold">Patients Treated</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">
            {stats.uniquePatients ?? 0}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Unique patients served</div>
        </div>
      </div>

      {/* Search & Status Filters */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row gap-3">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by patient name, Rx code, appointment #, diagnosis, or medicine..."
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white"
          />
        </div>

        <div className="inline-flex max-w-full overflow-x-auto p-1 bg-slate-100 rounded-xl border border-slate-200 self-start md:self-auto">
          {(
            [
              { key: 'ALL', label: `All (${history.length})` },
              {
                key: 'DIAGNOSTICS_PENDING',
                label: `Lab Follow-Ups (${history.filter((i) => i.status === 'DIAGNOSTICS_PENDING' || i.status === 'REPORT_UPLOADED').length})`,
              },
              {
                key: 'COMPLETED',
                label: `Completed (${history.filter((i) => i.status === 'COMPLETED' || i.status === 'CONSULTATION_COMPLETED').length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                statusFilter === tab.key
                  ? 'bg-white text-teal-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Consultation History List */}
      {isLoading ? (
        <div className="p-10 text-center text-slate-400 text-sm">
          Loading completed consultations and prescriptions...
        </div>
      ) : filteredHistory.length === 0 ? (
        <div className="bg-white rounded-2xl p-10 border border-slate-200 text-center space-y-2">
          <FileText className="w-10 h-10 text-slate-300 mx-auto" />
          <div className="text-sm font-bold text-slate-800">
            No completed consultations found
          </div>
          <p className="text-xs text-slate-500">
            {searchTerm || statusFilter !== 'ALL'
              ? 'Try clearing your search filter to see all finalized encounters.'
              : 'Finalized consultations, diagnoses, and issued prescriptions will appear here.'}
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {filteredHistory.map((item) => {
            const isExpanded = !collapsedIds[item.id];
            const vitals = item.consultation?.vitals || {};
            const diagnoses: any[] = item.consultation?.diagnoses || [];
            const rxItems: any[] = item.prescription?.items || [];
            const diagnostics: any[] = item.diagnosticRequests || [];

            return (
              <div
                key={item.id}
                className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden"
              >
                {/* Card Header */}
                <div className="p-5 bg-slate-50/70 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-1 rounded-lg bg-teal-50 text-teal-800 border border-teal-200 text-xs font-mono font-bold">
                        {item.appointmentNumber}
                      </span>
                      {item.prescription?.prescriptionCode && (
                        <span className="px-2.5 py-1 rounded-lg bg-purple-50 text-purple-800 border border-purple-200 text-xs font-mono font-bold inline-flex items-center space-x-1">
                          <Pill className="w-3.5 h-3.5" />
                          <span>{item.prescription.prescriptionCode}</span>
                        </span>
                      )}
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${getStatusBadge(
                          item.status
                        )}`}
                      >
                        {item.status.replace(/_/g, ' ')}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 pt-1">
                      <span className="inline-flex items-center space-x-1.5 font-bold text-slate-900 text-sm">
                        <User className="w-4 h-4 text-teal-600" />
                        <span>
                          {item.patient?.fullName}
                          {item.patient?.age ? ` (${item.patient.age}y` : ''}
                          {item.patient?.gender ? `${item.patient?.age ? ', ' : ' ('}${item.patient.gender})` : item.patient?.age ? ')' : ''}
                        </span>
                      </span>
                      <span className="inline-flex items-center space-x-1 text-slate-600">
                        <Building2 className="w-3.5 h-3.5 text-slate-400" />
                        <span>
                          {item.clinic?.name}
                          {item.clinic?.cityName ? ` (${item.clinic.cityName})` : ''}
                        </span>
                      </span>
                      <span className="inline-flex items-center space-x-1 text-slate-500">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        <span>
                          {item.slot?.slotDate} • {item.slot?.startTime} - {item.slot?.endTime}
                        </span>
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0 self-start lg:self-center">
                    {item.prescription && (
                      <button
                        type="button"
                        onClick={() => setPrintRxRecord(item)}
                        className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold shadow-sm cursor-pointer whitespace-nowrap"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>View / Print Rx</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setCollapsedIds((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                      }
                      className="inline-flex items-center space-x-1 px-3 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
                    >
                      {isExpanded ? (
                        <>
                          <ChevronUp className="w-3.5 h-3.5" />
                          <span>Collapse</span>
                        </>
                      ) : (
                        <>
                          <ChevronDown className="w-3.5 h-3.5" />
                          <span>Details</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="p-5 space-y-5">
                    {/* Clinical Charting & Diagnosis Grid */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                      <div className="lg:col-span-7 p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3 text-xs">
                        <div className="font-bold text-slate-800 uppercase tracking-wider flex items-center space-x-1.5">
                          <Stethoscope className="w-4 h-4 text-teal-600" />
                          <span>Clinical Assessment & Diagnosis</span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <div className="text-[11px] font-semibold text-slate-400 uppercase">
                              Chief Complaint
                            </div>
                            <div className="font-semibold text-slate-900 mt-0.5">
                              {item.consultation?.chiefComplaint || item.reasonForVisit}
                            </div>
                          </div>

                          <div>
                            <div className="text-[11px] font-semibold text-slate-400 uppercase">
                              Diagnosis
                            </div>
                            <div className="space-y-1 mt-0.5">
                              {diagnoses.length > 0 ? (
                                diagnoses.map((d) => (
                                  <div
                                    key={d.id}
                                    className="font-bold text-slate-900 flex items-center space-x-1.5"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                                    <span>{d.diagnosisTitle}</span>
                                    {d.icd10Code && (
                                      <span className="text-[10px] font-mono bg-white border border-slate-200 px-1.5 py-0.5 rounded text-slate-600">
                                        {d.icd10Code}
                                      </span>
                                    )}
                                  </div>
                                ))
                              ) : (
                                <span className="text-slate-500">Recorded</span>
                              )}
                            </div>
                          </div>
                        </div>

                        {item.consultation?.clinicalObservations && (
                          <div className="pt-2 border-t border-slate-200/70">
                            <div className="text-[11px] font-semibold text-slate-400 uppercase">
                              Clinical Observations
                            </div>
                            <p className="text-slate-700 mt-0.5 leading-relaxed">
                              {item.consultation.clinicalObservations}
                            </p>
                          </div>
                        )}
                      </div>

                      {/* Recorded Vitals & Follow-up */}
                      <div className="lg:col-span-5 p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3 text-xs">
                        <div className="font-bold text-slate-800 uppercase tracking-wider flex items-center space-x-1.5">
                          <Activity className="w-4 h-4 text-teal-600" />
                          <span>Vitals & Follow-up</span>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                          <div className="p-2 bg-white rounded-xl border border-slate-200">
                            <div className="text-[10px] text-slate-400">BP</div>
                            <div className="font-bold text-slate-900 tabular-nums">{vitals.bp || '—'}</div>
                          </div>
                          <div className="p-2 bg-white rounded-xl border border-slate-200">
                            <div className="text-[10px] text-slate-400">Pulse</div>
                            <div className="font-bold text-slate-900 tabular-nums">
                              {vitals.pulse ? `${vitals.pulse} bpm` : '—'}
                            </div>
                          </div>
                          <div className="p-2 bg-white rounded-xl border border-slate-200">
                            <div className="text-[10px] text-slate-400">Temp</div>
                            <div className="font-bold text-slate-900 tabular-nums">
                              {vitals.temperature || '—'}
                            </div>
                          </div>
                          <div className="p-2 bg-white rounded-xl border border-slate-200">
                            <div className="text-[10px] text-slate-400">SpO2</div>
                            <div className="font-bold text-slate-900 tabular-nums">
                              {vitals.spo2 ? `${vitals.spo2}%` : '—'}
                            </div>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-slate-200/70 text-[11px] text-slate-600 space-y-0.5">
                          <div>
                            <span className="font-semibold text-slate-700">Instructions:</span>{' '}
                            {item.prescription?.generalInstructions ||
                              item.consultation?.followUpInstructions ||
                              'Take prescribed medicines and rest.'}
                          </div>
                          {(item.prescription?.followUpDate || item.consultation?.followUpDate) && (
                            <div>
                              <span className="font-semibold text-slate-700">Follow-up Date:</span>{' '}
                              {item.prescription?.followUpDate || item.consultation?.followUpDate}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Electronic Prescription Section */}
                    <div className="rounded-2xl border border-slate-200 overflow-hidden">
                      <div className="px-4 py-3 bg-teal-50/70 border-b border-teal-100 flex items-center justify-between">
                        <div className="flex items-center space-x-2 text-xs font-bold text-teal-900 uppercase tracking-wider">
                          <Pill className="w-4 h-4 text-teal-700" />
                          <span>
                            Electronic Prescription{' '}
                            {item.prescription?.prescriptionCode
                              ? `(${item.prescription.prescriptionCode})`
                              : ''}
                          </span>
                        </div>
                        <span className="text-[11px] font-semibold text-teal-800">
                          {rxItems.length} {rxItems.length === 1 ? 'Medicine' : 'Medicines'}
                        </span>
                      </div>

                      {rxItems.length === 0 ? (
                        <div className="p-4 text-xs text-slate-500">
                          No medicines prescribed for this encounter.
                        </div>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
                              <tr>
                                <th className="p-3 pl-4">#</th>
                                <th className="p-3">Medicine Name</th>
                                <th className="p-3">Dosage</th>
                                <th className="p-3">Frequency</th>
                                <th className="p-3">Duration</th>
                                <th className="p-3">Timing</th>
                                <th className="p-3 pr-4">Instructions</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 text-slate-700">
                              {rxItems.map((med, idx) => (
                                <tr key={med.id} className="hover:bg-slate-50/70">
                                  <td className="p-3 pl-4 font-bold text-slate-400">{idx + 1}</td>
                                  <td className="p-3 font-bold text-slate-900">
                                    {med.medicineName}
                                  </td>
                                  <td className="p-3">{med.dosage}</td>
                                  <td className="p-3 font-mono font-semibold text-teal-700 whitespace-nowrap">
                                    {med.frequency}
                                  </td>
                                  <td className="p-3 whitespace-nowrap">{med.duration}</td>
                                  <td className="p-3 whitespace-nowrap">
                                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-medium whitespace-nowrap">
                                      {formatTiming(med.timingRelation)}
                                    </span>
                                  </td>
                                  <td className="p-3 pr-4 text-slate-500">
                                    {med.specialInstructions || '—'}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>

                    {/* Diagnostic Orders Section */}
                    {diagnostics.length > 0 && (
                      <div className="rounded-2xl border border-slate-200 p-4 bg-slate-50/50 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <div className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center space-x-1.5">
                            <ClipboardList className="w-4 h-4 text-indigo-600" />
                            <span>Diagnostic Orders ({diagnostics.length})</span>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {diagnostics.map((req) => (
                            <div
                              key={req.id}
                              className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs flex items-center space-x-2"
                            >
                              <span className="font-bold text-slate-900">{req.testName}</span>
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                                {req.category}
                              </span>
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap ${
                                  req.status === 'COMPLETED' || req.status === 'REPORT_UPLOADED' || req.status === 'REVIEWED'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {req.status.replace(/_/g, ' ')}
                              </span>
                              {req.report?.id && (
                                <button
                                  type="button"
                                  onClick={() => handleViewDiagnosticReport(req.report.id)}
                                  disabled={downloadingReportId === req.report.id}
                                  className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-semibold text-[11px] transition disabled:opacity-50"
                                >
                                  <Download className="w-3 h-3" />
                                  <span>{downloadingReportId === req.report.id ? 'Opening...' : 'View Report'}</span>
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Printable Prescription Modal */}
      {printRxRecord &&
        createPortal(
          <div
            onClick={() => setPrintRxRecord(null)}
            className="fixed inset-0 z-[100] !m-0 flex items-center justify-center bg-slate-950/60 backdrop-blur-md p-4 print:static print:bg-white print:p-0 print:block"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200 p-6 sm:p-8 space-y-5 print:max-w-none print:max-h-none print:overflow-visible print:shadow-none print:border-0 print:rounded-none print:p-0"
            >
              <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-teal-700 uppercase tracking-wider">
                    AbjaOn • Electronic Medical Prescription
                  </div>
                  <h2 className="text-xl font-extrabold text-slate-900 mt-0.5">
                    {printRxRecord.clinic?.name}
                  </h2>
                  <div className="text-xs text-slate-500">
                    Prescribing Doctor: <strong>{user?.fullName}</strong> • Rx Code:{' '}
                    <span className="font-mono font-bold text-slate-800">
                      {printRxRecord.prescription?.prescriptionCode}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPrintRxRecord(null)}
                  aria-label="Close prescription preview"
                  className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer flex-shrink-0 print:hidden"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs">
                <div>
                  <span className="text-slate-400 font-semibold uppercase text-[10px]">Patient</span>
                  <div className="font-bold text-slate-900 text-sm">
                    {printRxRecord.patient?.fullName}
                  </div>
                  <div className="text-slate-500">
                    {[
                      printRxRecord.patient?.age ? `${printRxRecord.patient.age} yrs` : null,
                      printRxRecord.patient?.gender,
                      printRxRecord.patient?.phone,
                    ]
                      .filter(Boolean)
                      .join(' • ')}
                  </div>
                </div>
                <div className="sm:text-right">
                  <span className="text-slate-400 font-semibold uppercase text-[10px]">
                    Consultation Date
                  </span>
                  <div className="font-bold text-slate-900">{printRxRecord.slot?.slotDate}</div>
                  <div className="text-slate-500">{printRxRecord.appointmentNumber}</div>
                </div>
              </div>

              <div className="text-xs space-y-1">
                <div className="font-bold text-slate-700 uppercase">Diagnosis</div>
                <div className="font-semibold text-slate-900">
                  {(printRxRecord.consultation?.diagnoses || [])
                    .map((d: any) =>
                      d.icd10Code ? `${d.diagnosisTitle} (${d.icd10Code})` : d.diagnosisTitle
                    )
                    .join(', ') || 'General Consultation'}
                </div>
              </div>

              <div className="border border-slate-200 rounded-2xl overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="p-3 pl-4">Rx Medicine</th>
                      <th className="p-3">Dosage</th>
                      <th className="p-3">Frequency</th>
                      <th className="p-3">Duration</th>
                      <th className="p-3 pr-4">Timing</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(printRxRecord.prescription?.items || []).map((med: any) => (
                      <tr key={med.id}>
                        <td className="p-3 pl-4 font-bold text-slate-900">{med.medicineName}</td>
                        <td className="p-3 whitespace-nowrap">{med.dosage}</td>
                        <td className="p-3 font-mono font-semibold whitespace-nowrap">{med.frequency}</td>
                        <td className="p-3 whitespace-nowrap">{med.duration}</td>
                        <td className="p-3 pr-4 whitespace-nowrap">{formatTiming(med.timingRelation)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="text-xs text-slate-600 bg-teal-50/70 border border-teal-100 p-3.5 rounded-xl">
                <strong>General Advice:</strong>{' '}
                {printRxRecord.prescription?.generalInstructions ||
                  'Take prescribed medicines and rest.'}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 print:hidden">
                <button
                  type="button"
                  onClick={() => setPrintRxRecord(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-sm cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Prescription</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
