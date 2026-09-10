import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import api from '../../services/api';
import { Search, MapPin, Clock, Phone, Stethoscope, ArrowRight, Filter } from 'lucide-react';

export const ClinicDiscoveryPage: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedService, setSelectedService] = useState('');

  const { data: clinicsData, isLoading } = useQuery({
    queryKey: ['clinics-search', searchTerm, selectedService],
    queryFn: async () => {
      const res: any = await api.get('/clinics', {
        params: {
          search: searchTerm || undefined,
          service: selectedService || undefined,
        },
      });
      return res?.data || [];
    },
  });

  const clinics: any[] = clinicsData || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Partner Health Clinics</h1>
        <p className="text-sm text-slate-500 mt-1">
          Discover physical clinics equipped with remote doctor consultation facilities and diagnostics.
        </p>
      </div>

      {/* Search and Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by clinic name, address, or city..."
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white"
          />
        </div>

        <div className="flex items-center space-x-2">
          <Filter className="w-4 h-4 text-slate-400" />
          <select
            value={selectedService}
            onChange={(e) => setSelectedService(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 focus:bg-white"
          >
            <option value="">All Services</option>
            <option value="General Medicine">General Medicine</option>
            <option value="X-Ray">X-Ray</option>
            <option value="Blood Tests">Blood Tests</option>
            <option value="ECG">ECG</option>
            <option value="Ultrasound">Ultrasound</option>
            <option value="CT Scan">CT Scan</option>
            <option value="MRI">MRI</option>
          </select>
        </div>
      </div>

      {/* Clinic Cards Grid */}
      {isLoading ? (
        <div className="p-8 text-center text-slate-400">Loading clinics network...</div>
      ) : clinics.length === 0 ? (
        <div className="p-8 text-center bg-white rounded-2xl border border-slate-200 text-slate-500">
          No clinics found matching your search criteria.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {clinics.map((clinic) => (
            <div
              key={clinic.id}
              className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-card hover:border-teal-400 transition-all flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-[11px] font-bold text-teal-600 bg-teal-50 px-2 py-0.5 rounded-md uppercase tracking-wider">
                      {clinic.clinicCode}
                    </span>
                    <h3 className="text-lg font-bold text-slate-900 mt-1">{clinic.name}</h3>
                  </div>
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                    Active Partner
                  </span>
                </div>

                <div className="mt-3 space-y-1.5 text-xs text-slate-600">
                  <div className="flex items-center space-x-2">
                    <MapPin className="w-4 h-4 text-slate-400 flex-shrink-0" />
                    <span>{clinic.address}, {clinic.city}</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <Clock className="w-4 h-4 text-slate-400 flex-shrink-0" />
                    <span>Open: {clinic.openingHours}</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <Phone className="w-4 h-4 text-slate-400 flex-shrink-0" />
                    <span>{clinic.phone}</span>
                  </div>
                </div>

                <div className="mt-4">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                    Available Diagnostic Facilities:
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {clinic.services.map((srv: string, idx: number) => (
                      <span
                        key={idx}
                        className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded-md text-[11px] font-medium"
                      >
                        {srv}
                      </span>
                    ))}
                  </div>
                </div>

                {clinic.doctors && clinic.doctors.length > 0 && (
                  <div className="mt-3.5 pt-3 border-t border-slate-100">
                    <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                      Available Doctors ({clinic.doctors.length}):
                    </div>
                    <div className="space-y-1">
                      {clinic.doctors.map((d: any) => (
                        <div key={d.id} className="text-xs text-slate-700 flex items-center justify-between">
                          <span className="font-medium text-slate-900">{d.fullName}</span>
                          <span className="text-slate-500">{d.specialization} (₹{d.consultationFee})</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-5 pt-3 border-t border-slate-100 flex justify-end">
                <Link
                  to={`/patient/book?clinicId=${clinic.id}`}
                  className="inline-flex items-center space-x-1.5 px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold rounded-xl shadow-sm transition-all"
                >
                  <span>Select Clinic & Book Doctor Slot</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
