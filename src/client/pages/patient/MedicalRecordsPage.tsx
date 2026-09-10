import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import { FileText, Download, Activity, Calendar, Stethoscope, Pill, CheckCircle, ExternalLink } from 'lucide-react';

export const MedicalRecordsPage: React.FC = () => {
  const { user } = useAuth();
  const [downloadingReportId, setDownloadingReportId] = useState<string | null>(null);

  const { data: timelineData, isLoading } = useQuery({
    queryKey: ['patient-timeline', user?.patientId],
    queryFn: async () => {
      if (!user?.patientId) return [];
      const res: any = await api.get(`/medical-records/${user.patientId}/timeline`);
      return res?.data || [];
    },
    enabled: Boolean(user?.patientId),
  });

  const timeline: any[] = timelineData || [];

  const handleDownloadReport = async (reportId: string, fileName: string) => {
    try {
      setDownloadingReportId(reportId);
      const res: any = await api.get(`/diagnostics/reports/${reportId}/download`);
      if (res?.data?.signedDownloadUrl) {
        // Open download link in new tab or trigger download
        window.open(res.data.signedDownloadUrl, '_blank');
      }
    } catch (e: any) {
      alert(e.message || 'Failed to generate download URL');
    } finally {
      setDownloadingReportId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Longitudinal Medical History Timeline</h1>
        <p className="text-sm text-slate-500 mt-1">
          Chronological record of all physical clinic visits, remote doctor diagnoses, prescriptions, and verified diagnostic reports.
        </p>
      </div>

      {isLoading ? (
        <div className="p-8 text-center text-slate-400">Loading clinical history...</div>
      ) : timeline.length === 0 ? (
        <div className="p-8 text-center bg-white rounded-2xl border border-slate-200 text-slate-500">
          No medical consultation history found yet.
        </div>
      ) : (
        <div className="relative border-l-2 border-teal-200 ml-4 pl-6 space-y-8">
          {timeline.map((event) => (
            <div key={event.id} className="relative">
              {/* Timeline Marker */}
              <div className="absolute -left-[33px] top-1.5 w-4 h-4 rounded-full bg-teal-500 border-4 border-white shadow-sm" />

              <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-card space-y-4">
                {/* Header: Date & Clinic */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-100 pb-3 gap-2">
                  <div className="flex items-center space-x-2">
                    <span className="text-sm font-bold text-slate-900">{event.date}</span>
                    <span className="text-xs text-slate-400">•</span>
                    <span className="text-xs font-semibold text-teal-700 bg-teal-50 px-2.5 py-0.5 rounded-md">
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
                          className="flex items-center justify-between p-2.5 bg-slate-50 rounded-xl text-xs border border-slate-100"
                        >
                          <div>
                            <span className="font-bold text-slate-900">{item.medicineName}</span>
                            <span className="text-slate-500 ml-2">({item.dosage})</span>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {item.frequency} • {item.duration} • {item.timingRelation.replace('_', ' ')}
                            </div>
                          </div>
                          {item.specialInstructions && (
                            <span className="text-[11px] text-teal-700 font-medium italic">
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
                          className="p-3 bg-blue-50/60 rounded-xl border border-blue-100 flex items-center justify-between"
                        >
                          <div>
                            <div className="font-bold text-slate-900 text-xs">{rep.testName}</div>
                            <div className="text-[11px] text-slate-500 mt-0.5">Verified on: {rep.reportDate}</div>
                          </div>
                          <button
                            onClick={() => handleDownloadReport(rep.id, rep.fileName)}
                            disabled={downloadingReportId === rep.id}
                            className="inline-flex items-center space-x-1 px-3 py-1.5 bg-white hover:bg-blue-100 text-blue-700 rounded-lg text-xs font-semibold border border-blue-200 transition-colors"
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
