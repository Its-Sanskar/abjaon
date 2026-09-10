import React from 'react';
import { useQuery } from '@tanstack/react-query';
import api from '../../services/api';
import { Shield, Building2, Users, Stethoscope, Activity, MapPin, FileCheck } from 'lucide-react';

export const AdminDashboard: React.FC = () => {
  const { data: analyticsData, isLoading } = useQuery({
    queryKey: ['admin-analytics'],
    queryFn: async () => {
      const res: any = await api.get('/admin/analytics');
      return res?.data || { overall: {}, cities: [] };
    },
  });

  const { data: auditLogsData } = useQuery({
    queryKey: ['admin-audit-logs'],
    queryFn: async () => {
      const res: any = await api.get('/admin/audit-logs');
      return res?.data || [];
    },
  });

  const overall = analyticsData?.overall || {};
  const cities: any[] = analyticsData?.cities || [];
  const auditLogs: any[] = auditLogsData || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Master Admin Command Center</h1>
        <p className="text-sm text-slate-500 mt-1">
          Central network administration, regional hub performance, and forensic security audit trails.
        </p>
      </div>

      {/* Network Overview Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <div className="text-xs text-slate-500 font-medium">Total Registered Patients</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">{overall.totalPatients || 0}</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <div className="text-xs text-slate-500 font-medium">Partner Clinics</div>
          <div className="text-2xl font-extrabold text-teal-600 mt-1">{overall.totalClinics || 0}</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <div className="text-xs text-slate-500 font-medium">Specialist Doctors</div>
          <div className="text-2xl font-extrabold text-blue-600 mt-1">{overall.totalDoctors || 0}</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <div className="text-xs text-slate-500 font-medium">Total Appointments</div>
          <div className="text-2xl font-extrabold text-indigo-600 mt-1">{overall.totalAppointments || 0}</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm col-span-2 lg:col-span-1">
          <div className="text-xs text-slate-500 font-medium">Completed Encounters</div>
          <div className="text-2xl font-extrabold text-emerald-600 mt-1">{overall.totalConsultationsCompleted || 0}</div>
        </div>
      </div>

      {/* Regional City Hubs Grid */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-card">
        <h2 className="text-base font-bold text-slate-900 mb-4 flex items-center space-x-2">
          <MapPin className="w-5 h-5 text-teal-600" />
          <span>Regional City Hubs Network (Chhindwara, Jabalpur, Bhopal)</span>
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {cities.map((city) => (
            <div key={city.cityId} className="p-4 bg-slate-50 rounded-xl border border-slate-200">
              <div className="font-bold text-slate-900 text-base">{city.cityName}</div>
              <div className="mt-2 text-xs text-slate-600 space-y-1">
                <div className="flex justify-between">
                  <span>Active Partner Clinics:</span>
                  <span className="font-semibold text-teal-700">{city.activeClinics}</span>
                </div>
                <div className="flex justify-between">
                  <span>Total Appointments:</span>
                  <span className="font-semibold text-slate-900">{city.totalAppointments}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Forensic Audit Logs Ledger */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Shield className="w-5 h-5 text-purple-600" />
            <h2 className="font-bold text-slate-900 text-base">Healthcare Security & Activity Audit Log</h2>
          </div>
          <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-800">
            Immutable Audit Trail
          </span>
        </div>

        <div className="overflow-x-auto max-h-96">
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
              {auditLogs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/80">
                  <td className="p-3 pl-5 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleTimeString()}
                  </td>
                  <td className="p-3">
                    <div className="font-bold text-slate-900">{log.actorEmail}</div>
                    <div className="text-[10px] text-teal-700 font-semibold">{log.actorRole}</div>
                  </td>
                  <td className="p-3">
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-mono text-[10px] font-bold">
                      {log.actionType}
                    </span>
                  </td>
                  <td className="p-3 font-semibold text-slate-600">{log.resourceType}</td>
                  <td className="p-3 pr-5 text-slate-600">{log.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
