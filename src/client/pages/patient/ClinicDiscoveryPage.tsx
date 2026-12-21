import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import {
  Search,
  MapPin,
  Clock,
  Phone,
  ArrowRight,
  Filter,
  Globe,
  Building2,
  User,
  Star,
  X,
} from 'lucide-react';
import { QueryErrorBanner } from '../../components/ui/QueryErrorBanner';

function formatDoctorDisplayName(name?: string): string {
  if (!name) return 'Specialist Doctor';
  const trimmed = name.trim();
  return /^dr\.?\s/i.test(trimmed) ? trimmed : `Dr. ${trimmed}`;
}

export const ClinicDiscoveryPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedService, setSelectedService] = useState('');
  const [showOtherCities, setShowOtherCities] = useState(false);
  const [selectedOtherCityId, setSelectedOtherCityId] = useState('');

  // Load patient's profile to detect their registered city
  const { data: profileData, isLoading: loadingProfile } = useQuery({
    queryKey: ['patient-profile'],
    queryFn: async () => {
      const res: any = await api.get('/patients/profile');
      return res?.data;
    },
    enabled: Boolean(user?.patientId),
  });

  const patientCityId: string | undefined = profileData?.cityId || undefined;
  const patientCityName: string | undefined = profileData?.cityName || undefined;

  // Load all clinics when exploring other cities so we can list available city options cleanly
  const { data: allCitiesClinics } = useQuery({
    queryKey: ['clinics-city-options'],
    queryFn: async () => {
      const res: any = await api.get('/clinics');
      return res?.data || [];
    },
    enabled: showOtherCities,
  });

  const otherCityOptions: Array<{ id: string; name: string }> = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const c of allCitiesClinics || []) {
      if (c.cityId && c.city && c.cityId !== patientCityId) {
        map.set(c.cityId, c.city);
      }
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [allCitiesClinics, patientCityId]);

  const effectiveCityId = showOtherCities
    ? selectedOtherCityId || undefined
    : patientCityId || undefined;

  const { data: clinicsData, isLoading, isError: clinicsError, refetch: refetchClinics } = useQuery({
    queryKey: [
      'clinics-search',
      searchTerm,
      selectedService,
      effectiveCityId || 'ALL',
      showOtherCities,
    ],
    queryFn: async () => {
      const res: any = await api.get('/clinics', {
        params: {
          cityId: effectiveCityId,
          search: searchTerm || undefined,
          service: selectedService || undefined,
        },
      });
      const list: any[] = res?.data || [];
      if (showOtherCities && !selectedOtherCityId && patientCityId) {
        return list.filter((c) => c.cityId !== patientCityId);
      }
      return list;
    },
    enabled: !user?.patientId || !loadingProfile,
  });

  const clinics: any[] = clinicsData || [];

  const handleToggleOtherCities = () => {
    setShowOtherCities((prev) => {
      const next = !prev;
      if (!next) {
        setSelectedOtherCityId('');
      }
      return next;
    });
  };

  return (
    <div className="max-w-[1600px] mx-auto space-y-6">
      {/* Header + Other Cities Toggle Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Partner Health Clinics</h1>
          <p className="text-sm text-slate-500 mt-1">
            {showOtherCities
              ? 'Exploring partner clinics available in other cities across the network.'
              : patientCityName
              ? `Showing partner clinics available in your city (${patientCityName}).`
              : 'Discover physical clinics equipped with remote doctor consultation facilities and diagnostics.'}
          </p>
        </div>

        {patientCityId && (
          <button
            type="button"
            onClick={handleToggleOtherCities}
            className={`inline-flex items-center space-x-2 px-4 py-2.5 rounded-xl text-xs font-semibold border transition-all whitespace-nowrap self-start sm:self-auto cursor-pointer shadow-sm ${
              showOtherCities
                ? 'bg-teal-600 text-white border-teal-600 hover:bg-teal-700'
                : 'bg-white text-slate-700 border-slate-200 hover:border-teal-400 hover:text-teal-700'
            }`}
          >
            <Globe className="w-4 h-4" />
            <span>
              {showOtherCities
                ? `Back to My City (${patientCityName})`
                : 'Check Clinics in Other Cities'}
            </span>
          </button>
        )}
      </div>

      {/* City Context Banner */}
      {user?.patientId && !loadingProfile && !patientCityId ? (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center space-x-2">
            <MapPin className="w-4 h-4 text-amber-600 flex-shrink-0" />
            <span>
              No city is set in your profile yet, so clinics from all cities are shown. Set your city in{' '}
              <strong>My Profile</strong> to filter local clinics automatically.
            </span>
          </div>
          <Link
            to="/patient/profile"
            className="inline-flex items-center space-x-1 font-semibold text-amber-800 hover:underline whitespace-nowrap"
          >
            <User className="w-3.5 h-3.5" />
            <span>Set My City →</span>
          </Link>
        </div>
      ) : patientCityName ? (
        <div
          className={`p-3.5 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
            showOtherCities
              ? 'bg-indigo-50 border-indigo-200 text-indigo-900'
              : 'bg-teal-50/80 border-teal-200 text-teal-900'
          }`}
        >
          <div className="flex items-center space-x-2">
            {showOtherCities ? (
              <Globe className="w-4 h-4 text-indigo-600 flex-shrink-0" />
            ) : (
              <MapPin className="w-4 h-4 text-teal-600 flex-shrink-0" />
            )}
            <span>
              {showOtherCities ? (
                <>
                  Showing clinics in <strong>other cities</strong> (excluding your city{' '}
                  <strong>{patientCityName}</strong>).
                </>
              ) : (
                <>
                  Filtered to your city: <strong>{patientCityName}</strong>
                </>
              )}
            </span>
          </div>
          <Link
            to="/patient/profile"
            className="text-[11px] font-semibold underline hover:no-underline whitespace-nowrap"
          >
            Change My City in Profile
          </Link>
        </div>
      ) : null}

      {/* Search and Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-sm flex flex-col md:flex-row gap-3">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={
              showOtherCities
                ? 'Search by clinic name, address, or city...'
                : `Search clinics in ${patientCityName || 'your city'}...`
            }
            className="w-full pl-10 pr-9 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white transition-colors"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              aria-label="Clear clinic search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-200/70"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {showOtherCities && (
          <div className="flex items-center space-x-2 w-full md:w-auto">
            <MapPin className="w-4 h-4 text-slate-400 flex-shrink-0" />
            <select
              value={selectedOtherCityId}
              onChange={(e) => setSelectedOtherCityId(e.target.value)}
              className="w-full md:w-48 px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white"
            >
              <option value="">All Other Cities</option>
              {otherCityOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="flex items-center space-x-2 w-full md:w-auto">
          <Filter className="w-4 h-4 text-slate-400 flex-shrink-0" />
          <select
            value={selectedService}
            onChange={(e) => setSelectedService(e.target.value)}
            className="w-full md:w-48 px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white"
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
      {isLoading || (Boolean(user?.patientId) && loadingProfile) ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {[1, 2, 3].map((n) => (
            <div key={n} className="bg-white rounded-2xl border border-slate-200 overflow-hidden animate-pulse">
              <div className="h-44 bg-slate-200" />
              <div className="p-5 space-y-3">
                <div className="h-5 w-2/3 bg-slate-200 rounded" />
                <div className="h-3.5 w-full bg-slate-100 rounded" />
                <div className="h-3.5 w-1/2 bg-slate-100 rounded" />
                <div className="pt-3 flex gap-2">
                  <div className="h-6 w-20 bg-slate-100 rounded-md" />
                  <div className="h-6 w-20 bg-slate-100 rounded-md" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : clinicsError ? (
        <QueryErrorBanner
          message="Could not load partner clinics right now."
          onRetry={() => refetchClinics()}
        />
      ) : clinics.length === 0 ? (
        <div className="p-10 text-center bg-white rounded-2xl border border-slate-200 text-slate-500 space-y-3">
          <Building2 className="w-9 h-9 text-slate-300 mx-auto" />
          <div>
            <p className="font-semibold text-slate-700 text-sm">
              {!showOtherCities && patientCityName
                ? `No partner clinics found in ${patientCityName}`
                : 'No clinics found matching your search criteria'}
            </p>
            {!showOtherCities && patientCityId && (
              <p className="text-xs text-slate-400 mt-1">
                You can check partner clinics available in nearby or other cities.
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {(searchTerm || selectedService || selectedOtherCityId) && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setSelectedService('');
                  setSelectedOtherCityId('');
                }}
                className="inline-flex items-center space-x-1.5 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Clear Search &amp; Filters</span>
              </button>
            )}
            {!showOtherCities && patientCityId && (
              <button
                type="button"
                onClick={() => setShowOtherCities(true)}
                className="inline-flex items-center space-x-2 px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-semibold shadow-sm cursor-pointer"
              >
                <Globe className="w-4 h-4" />
                <span>Check Clinics in Other Cities</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {clinics.map((clinic) => {
            const visibleServices = (clinic.services || []).slice(0, 4);
            const extraServicesCount = Math.max(0, (clinic.services || []).length - 4);
            const visibleDoctors = (clinic.doctors || []).slice(0, 3);
            const extraDoctorsCount = Math.max(0, (clinic.doctors || []).length - 3);

            return (
              <div
                key={clinic.id}
                role="button"
                tabIndex={0}
                onClick={() => navigate(`/patient/clinics/${clinic.id}`)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    navigate(`/patient/clinics/${clinic.id}`);
                  }
                }}
                className="bg-white rounded-2xl border border-slate-200/90 shadow-card hover:border-teal-400 hover:shadow-lg transition-all flex flex-col overflow-hidden cursor-pointer group"
              >
                {/* Clinic Photo Preview */}
                <div className="relative h-44 w-full bg-slate-100 overflow-hidden flex-shrink-0">
                  <img
                    src={clinic.photoUrl || '/images/clinics/clinic-reception.jpg'}
                    alt={clinic.name}
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent" />
                  <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-teal-800 bg-white/95 px-2.5 py-0.5 rounded-md uppercase tracking-wider shadow-sm">
                      {clinic.clinicCode}
                    </span>
                    <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/95 text-white shadow-sm">
                      Active Partner
                    </span>
                  </div>
                  {clinic.reviewCount > 0 && (
                    <div className="absolute bottom-2.5 left-3 inline-flex items-center space-x-1 px-2.5 py-1 rounded-full bg-slate-900/80 text-white text-[11px] font-bold tabular-nums">
                      <Star className="w-3 h-3 text-amber-400 fill-amber-400" />
                      <span>{Number(clinic.averageRating).toFixed(1)}</span>
                      <span className="text-slate-300 font-normal">({clinic.reviewCount})</span>
                    </div>
                  )}
                </div>

                <div className="p-5 flex-1 flex flex-col">
                  <h3 className="text-lg font-bold text-slate-900 group-hover:text-teal-700 transition-colors line-clamp-1">
                    {clinic.name}
                  </h3>

                  <div className="mt-2.5 space-y-1.5 text-xs text-slate-600">
                    <div className="flex items-start space-x-2 min-w-0">
                      <MapPin className="w-4 h-4 text-slate-400 flex-shrink-0 mt-0.5" />
                      <span className="line-clamp-2 min-w-0">
                        {clinic.address}, {clinic.city}
                      </span>
                    </div>
                    <div className="flex items-center space-x-2 min-w-0">
                      <Clock className="w-4 h-4 text-slate-400 flex-shrink-0" />
                      <span className="truncate">Open: {clinic.openingHours}</span>
                    </div>
                    <div className="flex items-center space-x-2 min-w-0">
                      <Phone className="w-4 h-4 text-slate-400 flex-shrink-0" />
                      <span className="truncate tabular-nums">{clinic.phone}</span>
                    </div>
                  </div>

                  <div className="mt-4">
                    <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                      Available Diagnostic Facilities
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {visibleServices.map((srv: string, idx: number) => (
                        <span
                          key={idx}
                          className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded-md text-[11px] font-medium"
                        >
                          {srv}
                        </span>
                      ))}
                      {extraServicesCount > 0 && (
                        <span className="px-2 py-0.5 bg-teal-50 text-teal-700 rounded-md text-[11px] font-semibold">
                          +{extraServicesCount} more
                        </span>
                      )}
                    </div>
                  </div>

                  {clinic.doctors && clinic.doctors.length > 0 ? (
                    <div className="mt-4 pt-3.5 border-t border-slate-100">
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                          Available Doctors ({clinic.doctors.length})
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap tabular-nums ${
                            clinic.upcomingSlotsCount > 0
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {clinic.upcomingSlotsCount > 0
                            ? `${clinic.upcomingSlotsCount} Open Slots`
                            : 'No Slots Published'}
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {visibleDoctors.map((d: any) => (
                          <div
                            key={d.id}
                            className="text-xs text-slate-700 flex items-center justify-between gap-2 min-w-0"
                          >
                            <span className="font-semibold text-slate-900 truncate">
                              {formatDoctorDisplayName(d.fullName)}
                            </span>
                            <span className="text-slate-500 whitespace-nowrap flex-shrink-0 tabular-nums">
                              {d.specialization} (₹{d.consultationFee})
                            </span>
                          </div>
                        ))}
                        {extraDoctorsCount > 0 && (
                          <div className="text-[11px] font-semibold text-teal-700">
                            +{extraDoctorsCount} more specialist(s)
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4 pt-3.5 border-t border-slate-100 text-[11px] text-amber-700 font-medium">
                      No verified specialist doctors assigned to this clinic yet.
                    </div>
                  )}

                  <div className="mt-auto pt-4 mt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <Link
                      to={`/patient/clinics/${clinic.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="text-xs font-bold text-teal-700 hover:text-teal-800 hover:underline whitespace-nowrap"
                    >
                      View Clinic, Doctors &amp; Reviews →
                    </Link>

                    <Link
                      to={`/patient/book?clinicId=${clinic.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className={`inline-flex items-center justify-center space-x-1.5 px-4 py-2 text-xs font-semibold rounded-xl shadow-sm transition-all w-full sm:w-auto flex-shrink-0 ${
                        clinic.doctors && clinic.doctors.length > 0
                          ? 'bg-teal-600 hover:bg-teal-700 text-white'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                      }`}
                    >
                      <span>Book a Session</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
