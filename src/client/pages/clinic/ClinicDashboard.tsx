import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import {
  Users,
  Clock,
  CheckCircle,
  FileUp,
  UserPlus,
  Activity,
  Calendar,
  Search,
  Upload,
  Video,
  AlertCircle,
} from 'lucide-react';
import { AppointmentStatus } from '../../../shared/enums';

export const ClinicDashboard: React.FC = () => {
  const queryClient = useQueryClient();

  // Modals state
  const [walkInModalOpen, setWalkInModalOpen] = useState(false);
  const [checkInModalData, setCheckInModalData] = useState<any>(null);
  const [uploadReportData, setUploadReportData] = useState<any>(null);

  // Form states
  const [walkInForm, setWalkInForm] = useState({
    fullName: '',
    phone: '',
    age: 35,
    gender: 'MALE',
    address: '',
    emergencyContact: '',
  });

  const [vitalsForm, setVitalsForm] = useState({
    bp: '120/80',
    pulse: 74,
    temperature: '98.6 F',
    spo2: 98,
    weightKg: 68,
  });

  const [reportForm, setReportForm] = useState({
    testName: '',
    testType: 'IMAGING',
    fileName: '',
    technicianNotes: '',
  });

  // 1. Fetch Today's Appointments & Queue
  const { data: todayData, isLoading } = useQuery({
    queryKey: ['clinic-today-ops'],
    queryFn: async () => {
      const res: any = await api.get('/clinic-operations/today');
      return res?.data || { summary: {}, appointments: [] };
    },
    refetchInterval: 5000, // Live poll every 5s
  });

  // 2. Fetch Clinic Diagnostic Orders
  const { data: diagnosticOrdersData } = useQuery({
    queryKey: ['clinic-diagnostic-orders'],
    queryFn: async () => {
      const res: any = await api.get('/diagnostics/clinic-orders');
      return res?.data || [];
    },
    refetchInterval: 5000,
  });

  const appointments: any[] = todayData?.appointments || [];
  const summary = todayData?.summary || {};
  const diagnosticOrders: any[] = diagnosticOrdersData || [];
  const pendingDiagnostics = diagnosticOrders.filter((o) => o.status === 'REQUESTED' || o.status === 'SAMPLE_COLLECTED');

  // Mutations
  const walkInMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res: any = await api.post('/clinic-operations/walk-in', payload);
      return res?.data;
    },
    onSuccess: (data) => {
      alert(`Walk-in patient ${data.patient.fullName} registered successfully!`);
      setWalkInModalOpen(false);
      setWalkInForm({ fullName: '', phone: '', age: 35, gender: 'MALE', address: '', emergencyContact: '' });
      queryClient.invalidateQueries({ queryKey: ['clinic-today-ops'] });
    },
  });

  const checkInMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res: any = await api.post('/clinic-operations/check-in', payload);
      return res?.data;
    },
    onSuccess: (data) => {
      alert(`Patient checked in! Assigned Queue Token #${data.queueToken}`);
      setCheckInModalData(null);
      queryClient.invalidateQueries({ queryKey: ['clinic-today-ops'] });
    },
  });

  const uploadReportMutation = useMutation({
    mutationFn: async (payload: any) => {
      const res: any = await api.post('/diagnostics/upload-report', payload);
      return res?.data;
    },
    onSuccess: () => {
      alert('Diagnostic report uploaded successfully! Notified patient and doctor.');
      setUploadReportData(null);
      queryClient.invalidateQueries({ queryKey: ['clinic-today-ops'] });
      queryClient.invalidateQueries({ queryKey: ['clinic-diagnostic-orders'] });
    },
  });

  return (
    <div className="space-y-6">
      {/* Header & Quick Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Clinic Operations & Queue Desk</h1>
          <p className="text-sm text-slate-500 mt-1">
            Manage daily appointments, walk-in onboarding, vital signs recording, live queue, and report uploads.
          </p>
        </div>
        <button
          onClick={() => setWalkInModalOpen(true)}
          className="inline-flex items-center space-x-2 px-4 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-sm font-semibold shadow-sm transition-all self-start sm:self-auto"
        >
          <UserPlus className="w-4 h-4" />
          <span>Register Walk-In Patient</span>
        </button>
      </div>

      {/* Operational Metrics Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <div className="text-xs text-slate-500 font-medium">Today's Total Bookings</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">{summary.totalToday || 0}</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-amber-200 shadow-sm">
          <div className="text-xs text-amber-700 font-medium">In Live Waiting Queue</div>
          <div className="text-2xl font-extrabold text-amber-600 mt-1">{summary.checkedIn || 0}</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-purple-200 shadow-sm">
          <div className="text-xs text-purple-700 font-medium">In Tele-Consultation</div>
          <div className="text-2xl font-extrabold text-purple-600 mt-1">{summary.inConsultation || 0}</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-emerald-200 shadow-sm">
          <div className="text-xs text-emerald-700 font-medium">Completed Encounters</div>
          <div className="text-2xl font-extrabold text-emerald-600 mt-1">{summary.completed || 0}</div>
        </div>
      </div>

      {/* Today's Appointments & Live Queue Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Users className="w-5 h-5 text-teal-600" />
            <h2 className="font-bold text-slate-900 text-base">Live Patient Flow & Queue</h2>
          </div>
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
            {appointments.length} Total Patients
          </span>
        </div>

        {isLoading ? (
          <div className="p-8 text-center text-slate-400">Loading daily schedule...</div>
        ) : appointments.length === 0 ? (
          <div className="p-8 text-center text-slate-500 text-sm">No appointments scheduled for today.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
                <tr>
                  <th className="p-3.5 pl-5">Token</th>
                  <th className="p-3.5">Patient Details</th>
                  <th className="p-3.5">Assigned Doctor</th>
                  <th className="p-3.5">Slot Time</th>
                  <th className="p-3.5">Live Status</th>
                  <th className="p-3.5 pr-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {appointments.map((apt) => (
                  <tr key={apt.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="p-3.5 pl-5 font-bold text-slate-900">
                      {apt.queueNumber ? (
                        <span className="px-2 py-1 rounded-lg bg-teal-100 text-teal-800 font-mono text-xs">
                          #{apt.queueNumber}
                        </span>
                      ) : (
                        <span className="text-slate-400 font-mono">-</span>
                      )}
                    </td>
                    <td className="p-3.5">
                      <div className="font-bold text-slate-900">{apt.patient?.fullName}</div>
                      <div className="text-[11px] text-slate-500">{apt.patient?.user?.phone}</div>
                    </td>
                    <td className="p-3.5">
                      <div className="font-semibold text-slate-900">{apt.doctor?.fullName}</div>
                      <div className="text-[11px] text-slate-500">{apt.doctor?.specialization}</div>
                    </td>
                    <td className="p-3.5 font-medium">{apt.slot?.startTime} - {apt.slot?.endTime}</td>
                    <td className="p-3.5">
                      <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                        apt.status === 'WAITING' || apt.status === 'CHECKED_IN'
                          ? 'bg-amber-100 text-amber-800'
                          : apt.status === 'CONSULTATION_STARTED'
                          ? 'bg-purple-100 text-purple-800 animate-pulse'
                          : apt.status === 'COMPLETED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-blue-50 text-blue-700'
                      }`}>
                        {apt.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="p-3.5 pr-5 text-right">
                      {apt.status === AppointmentStatus.BOOKED && (
                        <button
                          onClick={() => setCheckInModalData(apt)}
                          className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-lg font-semibold text-xs transition-colors shadow-sm"
                        >
                          Check-In & Vitals
                        </button>
                      )}
                      {(apt.status === AppointmentStatus.WAITING || apt.status === AppointmentStatus.CONSULTATION_STARTED) && (
                        <span className="text-[11px] text-teal-700 font-medium bg-teal-50 px-2 py-1 rounded-md">
                          Doctor In Touch
                        </span>
                      )}
                      {apt.status === AppointmentStatus.COMPLETED && (
                        <span className="text-[11px] text-emerald-700 font-medium">Encounter Done</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Clinic Diagnostics Queue */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-5">
        <div className="flex items-center justify-between mb-4 border-b border-slate-100 pb-3">
          <div className="flex items-center space-x-2">
            <FileUp className="w-5 h-5 text-blue-600" />
            <h2 className="font-bold text-slate-900 text-base">Pending Diagnostic Orders</h2>
          </div>
          <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800">
            {pendingDiagnostics.length} Orders
          </span>
        </div>

        {pendingDiagnostics.length === 0 ? (
          <div className="text-slate-400 text-xs text-center py-4">No pending diagnostic tests to upload.</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {pendingDiagnostics.map((order) => (
              <div key={order.id} className="p-4 bg-slate-50 rounded-xl border border-slate-200/80 flex justify-between items-center">
                <div>
                  <span className="text-[10px] font-bold text-blue-700 bg-blue-100 px-2 py-0.5 rounded uppercase tracking-wider">
                    {order.category}
                  </span>
                  <div className="font-bold text-slate-900 text-sm mt-1">{order.testName}</div>
                  <div className="text-xs text-slate-600 mt-0.5">Patient: {order.patient?.fullName}</div>
                  <div className="text-xs text-slate-500">Ordered by: {order.doctor?.fullName}</div>
                </div>
                <button
                  onClick={() => {
                    setUploadReportData(order);
                    setReportForm({
                      testName: order.testName,
                      testType: order.category,
                      fileName: `${order.testName.replace(/[^a-zA-Z0-9]/g, '_')}_Report.pdf`,
                      technicianNotes: '',
                    });
                  }}
                  className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold text-xs flex items-center space-x-1.5 shadow-sm"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload Report</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal 1: Walk-In Registration */}
      {walkInModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-slate-900">On-Site Walk-In Patient Registration</h3>
            <p className="text-xs text-slate-500">Create a quick patient profile for patients visiting the clinic physically.</p>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Full Name</label>
                <input
                  type="text"
                  value={walkInForm.fullName}
                  onChange={(e) => setWalkInForm({ ...walkInForm, fullName: e.target.value })}
                  placeholder="e.g. Ramesh Kumar"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Mobile Phone</label>
                  <input
                    type="text"
                    value={walkInForm.phone}
                    onChange={(e) => setWalkInForm({ ...walkInForm, phone: e.target.value })}
                    placeholder="+919811223344"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Age</label>
                  <input
                    type="number"
                    value={walkInForm.age}
                    onChange={(e) => setWalkInForm({ ...walkInForm, age: parseInt(e.target.value) || 0 })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Address / Village</label>
                <input
                  type="text"
                  value={walkInForm.address}
                  onChange={(e) => setWalkInForm({ ...walkInForm, address: e.target.value })}
                  placeholder="Village / Locality"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end space-x-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => setWalkInModalOpen(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 rounded-xl text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                onClick={() => walkInMutation.mutate(walkInForm)}
                disabled={!walkInForm.fullName || !walkInForm.phone || walkInMutation.isPending}
                className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-semibold shadow-sm"
              >
                {walkInMutation.isPending ? 'Registering...' : 'Save & Register Walk-In'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: Check-In with Live Vitals */}
      {checkInModalData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-slate-900">Patient Arrival Check-In</h3>
            <p className="text-xs text-slate-500">
              Checking in <span className="font-semibold text-slate-800">{checkInModalData.patient?.fullName}</span>. Record patient vitals to transmit to the remote doctor.
            </p>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Blood Pressure</label>
                  <input
                    type="text"
                    value={vitalsForm.bp}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, bp: e.target.value })}
                    placeholder="120/80"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Pulse (bpm)</label>
                  <input
                    type="number"
                    value={vitalsForm.pulse}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, pulse: parseInt(e.target.value) || 0 })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Temperature</label>
                  <input
                    type="text"
                    value={vitalsForm.temperature}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, temperature: e.target.value })}
                    placeholder="98.6 F"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">SpO2 (%)</label>
                  <input
                    type="number"
                    value={vitalsForm.spo2}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, spo2: parseInt(e.target.value) || 0 })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end space-x-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => setCheckInModalData(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 rounded-xl text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                onClick={() =>
                  checkInMutation.mutate({
                    appointmentId: checkInModalData.id,
                    vitals: vitalsForm,
                  })
                }
                disabled={checkInMutation.isPending}
                className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-semibold shadow-sm"
              >
                {checkInMutation.isPending ? 'Checking in...' : 'Confirm Check-In & Queue'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 3: Report Upload */}
      {uploadReportData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-slate-900">Upload Diagnostic Report</h3>
            <p className="text-xs text-slate-500">
              Uploading verified report for <span className="font-semibold text-slate-800">{uploadReportData.patient?.fullName}</span> ({uploadReportData.testName})
            </p>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">File Name</label>
                <input
                  type="text"
                  value={reportForm.fileName}
                  onChange={(e) => setReportForm({ ...reportForm, fileName: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">Technician Notes</label>
                <textarea
                  rows={2}
                  value={reportForm.technicianNotes}
                  onChange={(e) => setReportForm({ ...reportForm, technicianNotes: e.target.value })}
                  placeholder="e.g. Scanned images show clear lung fields, no fracture."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end space-x-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => setUploadReportData(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 rounded-xl text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                onClick={() =>
                  uploadReportMutation.mutate({
                    diagnosticRequestId: uploadReportData.id,
                    testName: reportForm.testName,
                    testType: reportForm.testType,
                    fileName: reportForm.fileName,
                    technicianNotes: reportForm.technicianNotes,
                  })
                }
                disabled={uploadReportMutation.isPending}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-sm"
              >
                {uploadReportMutation.isPending ? 'Uploading...' : 'Save & Publish Report'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
