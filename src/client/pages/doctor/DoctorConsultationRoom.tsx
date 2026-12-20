import React, { useState, useEffect } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import { parseJsonObject, parseJsonArray } from './doctor-utils';
import {
  TeleConsultVideoRoom,
  VideoRoomGrant,
} from '../../components/consultation/TeleConsultVideoRoom';
import {
  FileText,
  Plus,
  Trash2,
  Activity,
  AlertCircle,
  Send,
  ShieldAlert,
  ClipboardList,
} from 'lucide-react';

interface DoctorConsultationRoomProps {
  appointment: any;
  initialTokenData?: VideoRoomGrant | null;
  onExit: () => void;
  onFinalized: (summaryMessage: string) => void;
}

export const DoctorConsultationRoom: React.FC<DoctorConsultationRoomProps> = ({
  appointment,
  initialTokenData = null,
  onExit,
  onFinalized,
}) => {
  const queryClient = useQueryClient();

  const [chiefComplaint, setChiefComplaint] = useState(appointment?.reasonForVisit || '');
  const [diagnosisTitle, setDiagnosisTitle] = useState('');
  const [diagnosisCode, setDiagnosisCode] = useState('J20.9');
  const [clinicalObservations, setClinicalObservations] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [consultError, setConsultError] = useState<string | null>(null);

  const [prescriptionItems, setPrescriptionItems] = useState<any[]>([
    {
      medicineName: 'Amoxicillin + Clavulanate 625mg',
      dosage: '1 Tab',
      frequency: '1-0-1',
      duration: '5 Days',
      timingRelation: 'AFTER_FOOD',
      specialInstructions: 'Complete full course',
    },
  ]);

  const [diagnosticOrders, setDiagnosticOrders] = useState<any[]>([
    {
      category: 'IMAGING',
      testName: 'Chest X-Ray (PA View)',
      urgency: 'ROUTINE',
      clinicalNotes: 'Check for lung infiltrates',
    },
  ]);

  useEffect(() => {
    setChiefComplaint(appointment?.reasonForVisit || '');
  }, [appointment?.id, appointment?.reasonForVisit]);

  const finalizeMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res: any = await api.post(`/consultations/${appointment.id}/finalize`, payload);
      return res?.data;
    },
    onSuccess: (data) => {
      setConsultError(null);
      queryClient.invalidateQueries({ queryKey: ['doctor-queue'] });
      queryClient.invalidateQueries({ queryKey: ['doctor-completed-history'] });
      onFinalized(
        `Consultation finalized! Issued Rx ${data.prescriptionCode || 'N/A'} • ${
          data.diagnosticRequestsCount || 0
        } diagnostic order(s) • Status: ${String(data.appointmentStatus || '').replace(/_/g, ' ')}`
      );
    },
    onError: (err: any) => {
      setConsultError(err?.message || 'Failed to finalize diagnosis & diagnostics. Please check all fields.');
    },
  });

  const handleAddMedicine = () => {
    setPrescriptionItems([
      ...prescriptionItems,
      {
        medicineName: '',
        dosage: '1 Tab',
        frequency: '1-0-1',
        duration: '3 Days',
        timingRelation: 'AFTER_FOOD',
        specialInstructions: '',
      },
    ]);
  };

  const handleRemoveMedicine = (index: number) => {
    setPrescriptionItems(prescriptionItems.filter((_, idx) => idx !== index));
  };

  const handleAddDiagnostic = (testName: string, category: string) => {
    if (!diagnosticOrders.some((d) => d.testName === testName)) {
      setDiagnosticOrders([
        ...diagnosticOrders,
        { testName, category, urgency: 'ROUTINE', clinicalNotes: '' },
      ]);
    }
  };

  const handleFinalize = (e: React.FormEvent) => {
    e.preventDefault();
    setConsultError(null);
    if (!diagnosisTitle.trim() || diagnosisTitle.trim().length < 2) {
      setConsultError('Please enter a clinical diagnosis (at least 2 characters).');
      return;
    }

    finalizeMutation.mutate({
      chiefComplaint: chiefComplaint.trim() || 'General consultation',
      symptoms: [chiefComplaint.trim() || 'General consultation'],
      clinicalObservations,
      followUpInstructions: 'Take prescribed medicines and rest.',
      followUpDate: followUpDate || undefined,
      diagnoses: [
        {
          diagnosisTitle: diagnosisTitle.trim(),
          icd10Code: diagnosisCode,
          severity: 'MODERATE',
          isChronic: false,
        },
      ],
      prescriptions: prescriptionItems.filter((p) => p.medicineName.trim().length > 0),
      diagnosticRequests: diagnosticOrders,
    });
  };

  const parsedVitals = parseJsonObject(appointment.consultation?.vitalsJson);
  const allergies = parseJsonArray(appointment.patient?.allergies);
  const existingConditions = parseJsonArray(appointment.patient?.existingConditions);

  return (
    <div className="space-y-6">
      {/* Top Consultation Room Header */}
      <div className="bg-slate-900 text-white p-4 sm:p-5 rounded-2xl flex flex-wrap items-center justify-between gap-3 shadow-xl">
        <div className="flex items-center space-x-3 min-w-0">
          <span className="w-3 h-3 rounded-full bg-rose-500 animate-ping flex-shrink-0" />
          <div className="min-w-0">
            <div className="text-xs text-teal-400 font-bold uppercase tracking-wider truncate">
              Live Video Encounter • {appointment.clinic?.name}
            </div>
            <h2 className="text-lg font-extrabold text-white truncate">
              {appointment.patient?.fullName} ({appointment.patient?.age || 'Adult'}y,{' '}
              {appointment.patient?.gender || 'Unspecified'})
            </h2>
          </div>
        </div>
        <button
          type="button"
          onClick={async () => {
            if (window.confirm('Are you sure you want to exit the consultation room?')) {
              try {
                await api.post(`/consultations/${appointment.id}/end-call`);
              } catch {
                // ignore close errors
              }
              onExit();
            }
          }}
          className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap flex-shrink-0"
        >
          Leave Call
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Live Video Stream + Vitals + Clinical Alerts */}
        <div className="lg:col-span-5 space-y-4">
          <TeleConsultVideoRoom
            appointmentId={appointment.id}
            appointmentNumber={appointment.appointmentNumber}
            roomTitle={appointment.patient?.fullName || 'Patient Consultation'}
            roomSubtitle={`${appointment.clinic?.name || 'Partner Clinic'} • Live Encounter`}
            initialTokenData={initialTokenData}
            onCallEnded={onExit}
          />

          {/* On-Site Vitals */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-2">
            <div className="flex items-center space-x-2 text-xs font-bold text-slate-800 uppercase tracking-wider">
              <Activity className="w-4 h-4 text-teal-600" />
              <span>On-Site Vitals Captured by Clinic Staff</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center pt-2">
              <div className="p-2 bg-slate-50 rounded-xl border border-slate-100">
                <div className="text-[10px] text-slate-500">BP</div>
                <div className="text-xs font-bold text-slate-900 tabular-nums">{parsedVitals.bp || '—'}</div>
              </div>
              <div className="p-2 bg-slate-50 rounded-xl border border-slate-100">
                <div className="text-[10px] text-slate-500">Pulse</div>
                <div className="text-xs font-bold text-slate-900 tabular-nums">
                  {parsedVitals.pulse ? `${parsedVitals.pulse} bpm` : '—'}
                </div>
              </div>
              <div className="p-2 bg-slate-50 rounded-xl border border-slate-100">
                <div className="text-[10px] text-slate-500">Temp</div>
                <div className="text-xs font-bold text-slate-900 tabular-nums">
                  {parsedVitals.temperature || '—'}
                </div>
              </div>
              <div className="p-2 bg-slate-50 rounded-xl border border-slate-100">
                <div className="text-[10px] text-slate-500">SpO2</div>
                <div className="text-xs font-bold text-slate-900 tabular-nums">
                  {parsedVitals.spo2 ? `${parsedVitals.spo2}%` : '—'}
                </div>
              </div>
            </div>
          </div>

          {/* Patient Medical Alerts (Allergies & Conditions) */}
          {(allergies.length > 0 || existingConditions.length > 0 || appointment.patient?.bloodGroup) && (
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-2.5 text-xs">
              <div className="flex items-center space-x-2 font-bold text-slate-800 uppercase tracking-wider">
                <ShieldAlert className="w-4 h-4 text-rose-600" />
                <span>Patient Medical Alerts</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {appointment.patient?.bloodGroup && (
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-bold">
                    Blood: {appointment.patient.bloodGroup}
                  </span>
                )}
                {allergies.map((al, i) => (
                  <span
                    key={i}
                    className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 font-bold"
                  >
                    Allergy: {al}
                  </span>
                ))}
                {existingConditions.map((cond, i) => (
                  <span
                    key={i}
                    className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 font-semibold"
                  >
                    History: {cond}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: Clinical Charting Form */}
        <div className="lg:col-span-7 bg-white p-6 rounded-2xl border border-slate-200 shadow-card space-y-5">
          <h3 className="text-base font-bold text-slate-900 flex items-center space-x-2 border-b border-slate-100 pb-3">
            <FileText className="w-5 h-5 text-teal-600" />
            <span>Clinical Charting & Electronic Prescription</span>
          </h3>

          {consultError && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{consultError}</span>
            </div>
          )}

          <form onSubmit={handleFinalize} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  Chief Complaint
                </label>
                <input
                  type="text"
                  required
                  value={chiefComplaint}
                  onChange={(e) => setChiefComplaint(e.target.value)}
                  placeholder="e.g. Fever and dry cough"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  Diagnosis (ICD-10)
                </label>
                <input
                  type="text"
                  required
                  value={diagnosisTitle}
                  onChange={(e) => setDiagnosisTitle(e.target.value)}
                  placeholder="e.g. Acute Bronchitis (J20.9)"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                Clinical Observations & Notes
              </label>
              <textarea
                rows={2}
                value={clinicalObservations}
                onChange={(e) => setClinicalObservations(e.target.value)}
                placeholder="e.g. Bilateral rhonchi in lower lung zones. Throat congested. Advised warm fluids."
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
              />
            </div>

            {/* Prescription Items Builder */}
            <div className="border-t border-slate-100 pt-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                  Prescribed Medicines
                </span>
                <button
                  type="button"
                  onClick={handleAddMedicine}
                  className="inline-flex items-center space-x-1 text-xs text-teal-600 hover:text-teal-700 font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Medicine</span>
                </button>
              </div>

              <div className="space-y-2">
                {prescriptionItems.map((item, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 bg-slate-50 rounded-xl border border-slate-200/80 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center text-xs"
                  >
                    <input
                      type="text"
                      placeholder="Medicine Name & Strength"
                      value={item.medicineName}
                      onChange={(e) => {
                        const updated = [...prescriptionItems];
                        updated[idx].medicineName = e.target.value;
                        setPrescriptionItems(updated);
                      }}
                      className="sm:col-span-5 px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                    <input
                      type="text"
                      placeholder="Frequency (e.g. 1-0-1)"
                      value={item.frequency}
                      onChange={(e) => {
                        const updated = [...prescriptionItems];
                        updated[idx].frequency = e.target.value;
                        setPrescriptionItems(updated);
                      }}
                      className="sm:col-span-3 px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                    <input
                      type="text"
                      placeholder="Duration (e.g. 5d)"
                      value={item.duration}
                      onChange={(e) => {
                        const updated = [...prescriptionItems];
                        updated[idx].duration = e.target.value;
                        setPrescriptionItems(updated);
                      }}
                      className="sm:col-span-3 px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveMedicine(idx)}
                      aria-label="Remove medicine row"
                      className="sm:col-span-1 flex items-center justify-center text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg p-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Diagnostic Orders Quick Tray */}
            <div className="border-t border-slate-100 pt-3">
              <span className="text-xs font-bold text-slate-800 uppercase tracking-wider block mb-2">
                Order Clinic Diagnostic Tests
              </span>
              <div className="flex flex-wrap gap-2 mb-2">
                <button
                  type="button"
                  onClick={() => handleAddDiagnostic('Chest X-Ray (PA View)', 'IMAGING')}
                  className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs rounded-lg font-medium border border-blue-200 cursor-pointer"
                >
                  + Chest X-Ray
                </button>
                <button
                  type="button"
                  onClick={() => handleAddDiagnostic('Complete Blood Count (CBC)', 'PATHOLOGY')}
                  className="px-2.5 py-1 bg-purple-50 hover:bg-purple-100 text-purple-700 text-xs rounded-lg font-medium border border-purple-200 cursor-pointer"
                >
                  + CBC Test
                </button>
                <button
                  type="button"
                  onClick={() => handleAddDiagnostic('12-Lead ECG', 'OTHER')}
                  className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs rounded-lg font-medium border border-emerald-200 cursor-pointer"
                >
                  + 12-Lead ECG
                </button>
              </div>

              {diagnosticOrders.length > 0 && (
                <div className="space-y-1">
                  {diagnosticOrders.map((d, idx) => (
                    <div
                      key={idx}
                      className="flex justify-between items-center px-3 py-1.5 bg-slate-50 rounded-lg text-xs border border-slate-200"
                    >
                      <span className="font-semibold text-slate-800 inline-flex items-center space-x-1.5">
                        <ClipboardList className="w-3.5 h-3.5 text-teal-600 flex-shrink-0" />
                        <span>{d.testName} ({d.category})</span>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setDiagnosticOrders(diagnosticOrders.filter((_, i) => i !== idx))
                        }
                        className="text-rose-500 hover:text-rose-700 text-[11px] cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-slate-100 flex justify-end">
              <button
                type="submit"
                disabled={finalizeMutation.isPending}
                className="w-full sm:w-auto justify-center px-6 py-2.5 bg-teal-600 hover:bg-teal-700 active:bg-teal-800 text-white rounded-xl font-bold text-sm shadow-md shadow-teal-600/20 flex items-center space-x-2 disabled:opacity-50 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>
                  {finalizeMutation.isPending ? 'Finalizing...' : 'Finalize Diagnosis & Issue Rx'}
                </span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
