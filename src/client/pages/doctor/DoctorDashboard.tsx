import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import {
  Stethoscope,
  Video,
  Clock,
  CheckCircle,
  FileText,
  Plus,
  Trash2,
  Activity,
  User,
  AlertCircle,
  Send,
  Sparkles,
} from 'lucide-react';
import { AppointmentStatus } from '../../../shared/enums';

export const DoctorDashboard: React.FC = () => {
  const queryClient = useQueryClient();
  const [activeAppointment, setActiveAppointment] = useState<any>(null);
  const [isRoomConnected, setIsRoomConnected] = useState(false);

  // Clinical Charting Form States
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [diagnosisTitle, setDiagnosisTitle] = useState('');
  const [diagnosisCode, setDiagnosisCode] = useState('J20.9');
  const [clinicalObservations, setClinicalObservations] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');

  // Prescription Items Array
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

  // Diagnostic Requests Array
  const [diagnosticOrders, setDiagnosticOrders] = useState<any[]>([
    {
      category: 'IMAGING',
      testName: 'Chest X-Ray (PA View)',
      urgency: 'ROUTINE',
      clinicalNotes: 'Check for lung infiltrates',
    },
  ]);

  // 1. Fetch Doctor's Live Queue
  const { data: queueData, isLoading } = useQuery({
    queryKey: ['doctor-queue'],
    queryFn: async () => {
      const res: any = await api.get('/doctors/queue');
      return res?.data || { todayAppointments: [], waitingQueue: [], completedToday: [] };
    },
    refetchInterval: 4000,
  });

  const waitingQueue: any[] = queueData?.waitingQueue || [];
  const completedToday: any[] = queueData?.completedToday || [];

  // Start Consultation Mutation
  const startConsultMutation = useMutation({
    mutationFn: async (appointmentId: string) => {
      const res: any = await api.post(`/consultations/${appointmentId}/token`);
      return res?.data;
    },
    onSuccess: (data, appointmentId) => {
      setIsRoomConnected(true);
      const target = waitingQueue.find((a) => a.id === appointmentId);
      if (target) {
        setActiveAppointment(target);
        setChiefComplaint(target.reasonForVisit || '');
      }
    },
  });

  // Finalize Consultation Mutation
  const finalizeMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res: any = await api.post(`/consultations/${activeAppointment.id}/finalize`, payload);
      return res?.data;
    },
    onSuccess: (data) => {
      alert(`Consultation finalized! Issued Rx ${data.prescriptionCode || 'N/A'}. Status: ${data.appointmentStatus}`);
      setActiveAppointment(null);
      setIsRoomConnected(false);
      queryClient.invalidateQueries({ queryKey: ['doctor-queue'] });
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
      setDiagnosticOrders([...diagnosticOrders, { testName, category, urgency: 'ROUTINE', clinicalNotes: '' }]);
    }
  };

  const handleFinalize = (e: React.FormEvent) => {
    e.preventDefault();
    if (!diagnosisTitle) {
      alert('Please enter a clinical diagnosis.');
      return;
    }

    finalizeMutation.mutate({
      chiefComplaint,
      symptoms: [chiefComplaint],
      clinicalObservations,
      followUpInstructions: 'Take prescribed medicines and rest.',
      followUpDate: followUpDate || undefined,
      diagnoses: [
        {
          diagnosisTitle,
          icd10Code: diagnosisCode,
          severity: 'MODERATE',
          isChronic: false,
        },
      ],
      prescriptions: prescriptionItems.filter((p) => p.medicineName.trim().length > 0),
      diagnosticRequests: diagnosticOrders,
    });
  };

  // If in active tele-consultation room
  if (activeAppointment && isRoomConnected) {
    let parsedVitals: any = {};
    try {
      parsedVitals = JSON.parse(activeAppointment.consultation?.vitalsJson || '{}');
    } catch (e) {}

    return (
      <div className="space-y-6">
        {/* Top Consultation Room Header */}
        <div className="bg-slate-900 text-white p-4 sm:p-5 rounded-2xl flex items-center justify-between shadow-xl">
          <div className="flex items-center space-x-3">
            <span className="w-3 h-3 rounded-full bg-rose-500 animate-ping" />
            <div>
              <div className="text-xs text-teal-400 font-bold uppercase tracking-wider">
                Live Video Encounter • {activeAppointment.clinic?.name}
              </div>
              <h2 className="text-lg font-extrabold text-white">
                {activeAppointment.patient?.fullName} ({activeAppointment.patient?.age || 34}y, {activeAppointment.patient?.gender || 'M'})
              </h2>
            </div>
          </div>
          <button
            onClick={() => {
              if (confirm('Are you sure you want to exit the consultation room?')) {
                setIsRoomConnected(false);
                setActiveAppointment(null);
              }
            }}
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-semibold"
          >
            Leave Call
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: WebRTC Video Split-Screen Simulation */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-slate-900 rounded-2xl aspect-video relative overflow-hidden shadow-2xl border border-slate-800 flex items-center justify-center">
              {/* Remote Clinic Patient Camera Stream */}
              <div className="text-center p-4">
                <div className="w-16 h-16 rounded-full bg-teal-500/20 text-teal-400 flex items-center justify-center mx-auto mb-2 ring-2 ring-teal-500/40">
                  <User className="w-8 h-8" />
                </div>
                <div className="text-sm font-bold text-white">{activeAppointment.patient?.fullName}</div>
                <div className="text-xs text-teal-400 mt-0.5">Clinic Patient Stream • 1080p WebRTC (DTLS-SRTP)</div>
              </div>

              {/* PiP Local Doctor Camera */}
              <div className="absolute bottom-3 right-3 w-28 h-20 bg-slate-800 rounded-xl border border-white/20 shadow-lg flex items-center justify-center text-white text-[10px] font-bold">
                Doctor Stream (You)
              </div>
            </div>

            {/* Live On-Site Vitals Box */}
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-2">
              <div className="flex items-center space-x-2 text-xs font-bold text-slate-800 uppercase tracking-wider">
                <Activity className="w-4 h-4 text-teal-600" />
                <span>On-Site Vitals Captured by Clinic Staff</span>
              </div>
              <div className="grid grid-cols-4 gap-2 text-center pt-2">
                <div className="p-2 bg-slate-50 rounded-xl border border-slate-100">
                  <div className="text-[10px] text-slate-500">BP</div>
                  <div className="text-xs font-bold text-slate-900">{parsedVitals.bp || '120/80'}</div>
                </div>
                <div className="p-2 bg-slate-50 rounded-xl border border-slate-100">
                  <div className="text-[10px] text-slate-500">Pulse</div>
                  <div className="text-xs font-bold text-slate-900">{parsedVitals.pulse || 76} bpm</div>
                </div>
                <div className="p-2 bg-slate-50 rounded-xl border border-slate-100">
                  <div className="text-[10px] text-slate-500">Temp</div>
                  <div className="text-xs font-bold text-slate-900">{parsedVitals.temperature || '98.6 F'}</div>
                </div>
                <div className="p-2 bg-slate-50 rounded-xl border border-slate-100">
                  <div className="text-[10px] text-slate-500">SpO2</div>
                  <div className="text-xs font-bold text-slate-900">{parsedVitals.spo2 || 98}%</div>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Real-time Clinical Charting Console */}
          <div className="lg:col-span-7 bg-white p-6 rounded-2xl border border-slate-200 shadow-card space-y-5">
            <h3 className="text-base font-bold text-slate-900 flex items-center space-x-2 border-b border-slate-100 pb-3">
              <FileText className="w-5 h-5 text-teal-600" />
              <span>Clinical Charting & Electronic Prescription</span>
            </h3>

            <form onSubmit={handleFinalize} className="space-y-4">
              {/* Chief Complaint & Observations */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Chief Complaint</label>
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
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Diagnosis (ICD-10)</label>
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
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Clinical Observations & Notes</label>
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
                  <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">Prescribed Medicines</span>
                  <button
                    type="button"
                    onClick={handleAddMedicine}
                    className="inline-flex items-center space-x-1 text-xs text-teal-600 hover:text-teal-700 font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Medicine</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {prescriptionItems.map((item, idx) => (
                    <div key={idx} className="p-2.5 bg-slate-50 rounded-xl border border-slate-200/80 grid grid-cols-12 gap-2 items-center text-xs">
                      <input
                        type="text"
                        placeholder="Medicine Name & Strength"
                        value={item.medicineName}
                        onChange={(e) => {
                          const updated = [...prescriptionItems];
                          updated[idx].medicineName = e.target.value;
                          setPrescriptionItems(updated);
                        }}
                        className="col-span-5 px-2 py-1.5 bg-white border border-slate-200 rounded-lg"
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
                        className="col-span-3 px-2 py-1.5 bg-white border border-slate-200 rounded-lg"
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
                        className="col-span-3 px-2 py-1.5 bg-white border border-slate-200 rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveMedicine(idx)}
                        className="col-span-1 text-rose-500 hover:text-rose-700 p-1"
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
                    className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs rounded-lg font-medium border border-blue-200"
                  >
                    + Chest X-Ray
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddDiagnostic('Complete Blood Count (CBC)', 'PATHOLOGY')}
                    className="px-2.5 py-1 bg-purple-50 hover:bg-purple-100 text-purple-700 text-xs rounded-lg font-medium border border-purple-200"
                  >
                    + CBC Test
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddDiagnostic('12-Lead ECG', 'CARDIOLOGY')}
                    className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs rounded-lg font-medium border border-emerald-200"
                  >
                    + 12-Lead ECG
                  </button>
                </div>

                {diagnosticOrders.length > 0 && (
                  <div className="space-y-1">
                    {diagnosticOrders.map((d, idx) => (
                      <div key={idx} className="flex justify-between items-center px-3 py-1.5 bg-slate-50 rounded-lg text-xs border border-slate-200">
                        <span className="font-semibold text-slate-800">📋 {d.testName} ({d.category})</span>
                        <button
                          type="button"
                          onClick={() => setDiagnosticOrders(diagnosticOrders.filter((_, i) => i !== idx))}
                          className="text-rose-500 hover:text-rose-700 text-[11px]"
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
                  className="px-6 py-2.5 bg-teal-600 hover:bg-teal-700 active:bg-teal-800 text-white rounded-xl font-bold text-sm shadow-md shadow-teal-600/20 flex items-center space-x-2"
                >
                  <Send className="w-4 h-4" />
                  <span>{finalizeMutation.isPending ? 'Finalizing...' : 'Finalize Diagnosis & Issue Rx'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Doctor Tele-Consultation Console</h1>
        <p className="text-sm text-slate-500 mt-1">
          Review waiting clinic queue, connect via remote WebRTC video, record clinical diagnoses, and issue digital prescriptions.
        </p>
      </div>

      {/* Waiting Queue Cards */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-6">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4 mb-4">
          <div className="flex items-center space-x-2">
            <Clock className="w-5 h-5 text-amber-600" />
            <h2 className="font-bold text-slate-900 text-base">Live Waiting Queue (Today)</h2>
          </div>
          <span className="px-3 py-1 bg-amber-100 text-amber-800 rounded-full text-xs font-semibold">
            {waitingQueue.length} Patients Waiting
          </span>
        </div>

        {isLoading ? (
          <div className="p-8 text-center text-slate-400">Loading consultation queue...</div>
        ) : waitingQueue.length === 0 ? (
          <div className="p-8 text-center bg-slate-50 rounded-xl text-slate-500 text-xs">
            No patients currently waiting in your queue.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {waitingQueue.map((apt) => (
              <div
                key={apt.id}
                className="p-5 rounded-2xl border border-slate-200/80 bg-slate-50/50 hover:bg-white hover:border-teal-400 shadow-sm transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="px-2.5 py-1 rounded-lg bg-teal-100 text-teal-800 text-xs font-bold font-mono">
                      Token #{apt.queueNumber || 1}
                    </span>
                    <span className="text-xs font-semibold text-slate-500">{apt.slot?.startTime}</span>
                  </div>

                  <h3 className="font-bold text-slate-900 text-base">{apt.patient?.fullName}</h3>
                  <div className="text-xs text-slate-600 mt-1">
                    <span className="font-semibold text-teal-700">{apt.clinic?.name}</span>
                  </div>
                  <div className="text-xs text-slate-500 mt-2 bg-white p-2.5 rounded-xl border border-slate-200/60">
                    <span className="font-medium text-slate-700">Reason:</span> {apt.reasonForVisit}
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-200/60 flex justify-end">
                  <button
                    onClick={() => startConsultMutation.mutate(apt.id)}
                    disabled={startConsultMutation.isPending}
                    className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-semibold text-xs flex items-center space-x-2 shadow-sm"
                  >
                    <Video className="w-4 h-4" />
                    <span>Start Video Consultation</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Completed Today Section */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-6">
        <h2 className="font-bold text-slate-900 text-base mb-4 flex items-center space-x-2">
          <CheckCircle className="w-5 h-5 text-emerald-600" />
          <span>Completed Consultations Today ({completedToday.length})</span>
        </h2>

        {completedToday.length === 0 ? (
          <div className="text-slate-400 text-xs text-center py-4">No completed encounters yet today.</div>
        ) : (
          <div className="space-y-2">
            {completedToday.map((apt) => (
              <div key={apt.id} className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between text-xs">
                <div>
                  <span className="font-bold text-slate-900">{apt.patient?.fullName}</span>
                  <span className="text-slate-500 ml-2">({apt.clinic?.name})</span>
                </div>
                <span className="px-2.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 font-semibold">
                  {apt.status.replace('_', ' ')}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
