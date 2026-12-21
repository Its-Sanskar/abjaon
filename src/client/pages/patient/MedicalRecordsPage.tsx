import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import { FileText, Download, Pill, AlertCircle, X, ArrowRight, Search } from 'lucide-react';
import { QueryErrorBanner } from '../../components/ui/QueryErrorBanner';

export const MedicalRecordsPage: React.FC = () => {
  const { user } = useAuth();
  const [downloadingReportId, setDownloadingReportId] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [timelineSearch, setTimelineSearch] = useState('');

  const { data: timelineData, isLoading, isError, refetch } = useQuery({
    queryKey: ['patient-timeline', user?.patientId],
    queryFn: async () => {
      if (!user?.patientId) return [];
      const res: any = await api.get(`/medical-records/${user.patientId}/timeline`);
      return res?.data || [];
    },
    enabled: Boolean(user?.patientId),
  });

  const timeline: any[] = timelineData || [];
  const q = timelineSearch.trim().toLowerCase();
  const filteredTimeline = q
    ? timeline.filter(
        (ev) =>
          ev.clinic?.name?.toLowerCase().includes(q) ||
          ev.doctor?.fullName?.toLowerCase().includes(q) ||
          ev.chiefComplaint?.toLowerCase().includes(q) ||
          (ev.diagnoses || []).some((d: any) => d.diagnosisTitle?.toLowerCase().includes(q)) ||
          (ev.prescription?.items || []).some((m: any) => m.medicineName?.toLowerCase().includes(q))
      )
    : timeline;

  const handleDownloadReport = async (reportId: string, _fileName: string) => {
    try {
      setDownloadError(null);
      setDownloadingReportId(reportId);
      const res: any = await api.get(`/diagnostics/reports/${reportId}/download`);
      if (res?.data?.signedDownloadUrl) {
        // Open download link in new tab or trigger download
        window.open(res.data.signedDownloadUrl, '_blank', 'noopener,noreferrer');
      } else {
        setDownloadError('Report download URL could not be generated. Please try again.');
      }
    } catch (e: any) {
      setDownloadError(e.message || 'Failed to generate download URL');
    } finally {
      setDownloadingReportId(null);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Longitudinal Medical History Timeline</h1>
          <p className="text-sm text-slate-500 mt-1">
            Chronological record of all physical clinic visits, remote doctor diagnoses, prescriptions, and verified diagnostic reports.
          </p>
        </div>
        {timeline.length > 0 && (
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={timelineSearch}
              onChange={(e) => setTimelineSearch(e.target.value)}
              placeholder="Search doctor, diagnosis, Rx..."
              className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-teal-500 focus:outline-none"
            />
          </div>
        )}
      </div>

      {isError && (
        <QueryErrorBanner
          message="Could not load your medical timeline right now."
          onRetry={() => refetch()}
        />
      )}

      {downloadError && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center justify-between gap-3">
          <div className="flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{downloadError}</span>
          </div>
          <button
            type="button"
            onClick={() => setDownloadError(null)}
            aria-label="Dismiss error"
            className="p-1 rounded hover:bg-rose-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-4">
          {[1, 2].map((n) => (
            <div key={n} className="bg-white rounded-2xl p-6 border border-slate-200 animate-pulse space-y-4">
              <div className="h-4 w-48 bg-slate-200 rounded" />
              <div className="h-16 bg-slate-100 rounded-xl" />
              <div className="h-10 bg-slate-100 rounded-xl w-2/3" />
            </div>
          ))}
        </div>
      ) : isError ? null : timeline.length === 0 ? (
        <div className="p-10 text-center bg-white rounded-2xl border border-slate-200 text-slate-500 space-y-3">
          <FileText className="w-10 h-10 text-slate-300 mx-auto" />
          <div className="text-sm font-bold text-slate-800">No medical consultation history yet</div>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Completed clinic visits, e-prescriptions, and verified diagnostic lab reports will automatically appear here.
          </p>
          <Link
            to="/patient/clinics"
            className="inline-flex items-center space-x-2 px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-semibold shadow-sm"
          >
            <span>Explore Partner Clinics</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      ) : filteredTimeline.length === 0 ? (
        <div className="p-8 text-center bg-white rounded-2xl border border-slate-200 text-xs text-slate-500">
          No medical records match "{timelineSearch}".
        </div>
      ) : (
        <div className="relative border-l-2 border-teal-200 ml-2.5 sm:ml-4 pl-5 sm:pl-6 space-y-8">
          {filteredTimeline.map((event) => (
            <div key={event.id} className="relative">
              {/* Timeline Marker */}
              <div className="absolute -left-[29px] sm:-left-[33px] top-1.5 w-4 h-4 rounded-full bg-teal-500 border-4 border-white shadow-sm" />

              <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200 shadow-card space-y-4">
                {/* Header: Date & Clinic */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-100 pb-3 gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900 tabular-nums">{event.date}</span>
                    <span className="text-xs text-slate-400">•</span>
                    <span className="text-xs font-semibold text-teal-700 bg-teal-50 px-2.5 py-0.5 rounded-md font-mono">
                      {event.appointmentNumber}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 font-medium">
                    {event.clinicName}
                  </div>
                </div>

                {/* Doctor & Diagnosis Summary */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-100">
                  <div>
                    <div className="text-xs text-slate-500 font-medium">Treating Doctor</div>
                    <div className="font-bold text-slate-900 text-sm">{event.doctorName}</div>
                    <div className="text-xs text-teal-700">{event.doctorSpecialization}</div>
                  </div>

                  <div>
                    <div className="text-xs text-slate-500 font-medium">Diagnosis Recorded</div>
                    <div className="space-y-1 mt-0.5">
                      {event.diagnoses && event.diagnoses.length > 0 ? (
                        event.diagnoses.map((d: any) => (
                          <div key={d.id} className="text-xs font-semibold text-slate-800 flex items-center space-x-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-teal-600" />
                            <span>{d.title}</span>
                            {d.code && <span className="text-[10px] text-slate-500 font-mono">({d.code})</span>}
                          </div>
                        ))
                      ) : (
                        <div className="text-xs text-slate-500">General Consultation</div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Recorded Vitals */}
                {event.vitals && Object.keys(event.vitals).length > 0 && (
                  <div className="flex flex-wrap gap-2 text-xs">
                    {event.vitals.bp && (
                      <span className="px-2.5 py-1 bg-slate-100 text-slate-700 rounded-lg font-medium">
                        BP: {event.vitals.bp}
                      </span>
                    )}
                    {event.vitals.pulse && (
                      <span className="px-2.5 py-1 bg-slate-100 text-slate-700 rounded-lg font-medium">
                        Pulse: {event.vitals.pulse} bpm
                      </span>
                    )}
                    {event.vitals.temperature && (
                      <span className="px-2.5 py-1 bg-slate-100 text-slate-700 rounded-lg font-medium">
                        Temp: {event.vitals.temperature}
                      </span>
                    )}
                    {event.vitals.spo2 && (
                      <span className="px-2.5 py-1 bg-slate-100 text-slate-700 rounded-lg font-medium">
                        SpO2: {event.vitals.spo2}%
                      </span>
                    )}
                  </div>
                )}

                {/* Digital Prescription Items */}
                {event.prescription && event.prescription.items.length > 0 && (
                  <div className="border-t border-slate-100 pt-3">
                    <div className="flex items-center justify-between mb-2">
                      <div className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center space-x-1.5">
                        <Pill className="w-4 h-4 text-teal-600" />
                        <span>Prescription ({event.prescription.code})</span>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      {event.prescription.items.map((item: any, idx: number) => (
                        <div
                          key={idx}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 p-2.5 bg-slate-50 rounded-xl text-xs border border-slate-100"
                        >
                          <div className="min-w-0">
                            <span className="font-bold text-slate-900">{item.medicineName}</span>
                            {item.dosage && <span className="text-slate-500 ml-2">({item.dosage})</span>}
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {[item.frequency, item.duration, item.timingRelation?.replace(/_/g, ' ')]
                                .filter(Boolean)
                                .join(' • ')}
                            </div>
                          </div>
                          {item.specialInstructions && (
                            <span className="text-[11px] text-teal-700 font-medium italic sm:text-right flex-shrink-0">
                              {item.specialInstructions}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Verified Diagnostic Reports */}
                {event.reports && event.reports.length > 0 && (
                  <div className="border-t border-slate-100 pt-3">
                    <div className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-2 flex items-center space-x-1.5">
                      <FileText className="w-4 h-4 text-blue-600" />
                      <span>Verified Diagnostic Reports ({event.reports.length})</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {event.reports.map((rep: any) => (
                        <div
                          key={rep.id}
                          className="p-3 bg-blue-50/60 rounded-xl border border-blue-100 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 text-xs truncate">{rep.testName}</div>
                            <div className="text-[11px] text-slate-500 mt-0.5">Verified on: {rep.reportDate}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDownloadReport(rep.id, rep.fileName)}
                            disabled={downloadingReportId === rep.id}
                            className="inline-flex items-center space-x-1 px-3 py-1.5 bg-white hover:bg-blue-100 text-blue-700 rounded-lg text-xs font-semibold border border-blue-200 transition-colors cursor-pointer disabled:opacity-50 flex-shrink-0"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>{downloadingReportId === rep.id ? 'Signing...' : 'View'}</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
