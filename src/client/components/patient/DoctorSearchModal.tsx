import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Stethoscope,
  ShieldCheck,
  Search,
  SlidersHorizontal,
  X,
  HeartPulse,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';

const HEALTH_PROBLEM_FILTERS = [
  {
    id: 'heart',
    label: 'Heart / BP / Chest Pain',
    specializations: ['cardiology', 'cardiologist'],
    keywords: [
      'heart',
      'cardio',
      'cardiac',
      'bp',
      'blood pressure',
      'hypertension',
      'chest',
      'ecg',
      'cholesterol',
      'palpitation',
    ],
  },
  {
    id: 'fever',
    label: 'Fever / Cold / Infection',
    specializations: ['general physician', 'general medicine', 'internal medicine', 'family medicine'],
    keywords: [
      'fever',
      'cough',
      'cold',
      'flu',
      'viral',
      'infection',
      'headache',
      'weakness',
      'throat',
      'fatigue',
    ],
  },
  {
    id: 'breathing',
    label: 'Breathing / Asthma / Lungs',
    specializations: ['pulmonology', 'pulmonologist', 'respiratory', 'general physician'],
    keywords: [
      'asthma',
      'breathing',
      'lung',
      'bronchitis',
      'respiratory',
      'cough',
      'wheezing',
      'shortness of breath',
    ],
  },
  {
    id: 'skin',
    label: 'Skin / Rash / Allergy',
    specializations: ['dermatology', 'dermatologist'],
    keywords: ['skin', 'rash', 'acne', 'itch', 'eczema', 'allergy', 'hair', 'fungal', 'dermat'],
  },
  {
    id: 'ortho',
    label: 'Bone / Joint / Back Pain',
    specializations: ['orthopedics', 'orthopedic'],
    keywords: [
      'bone',
      'joint',
      'knee',
      'back',
      'neck',
      'shoulder',
      'fracture',
      'arthritis',
      'sprain',
      'spine',
    ],
  },
  {
    id: 'pediatrics',
    label: 'Child Health / Pediatric',
    specializations: ['pediatrics', 'pediatrician'],
    keywords: ['child', 'kid', 'baby', 'infant', 'pediatric', 'vaccination'],
  },
  {
    id: 'ent',
    label: 'Ear / Nose / Throat',
    specializations: ['ent', 'ent specialist'],
    keywords: ['ear', 'nose', 'throat', 'sinus', 'tonsil', 'hearing', 'vertigo'],
  },
  {
    id: 'eye',
    label: 'Eye / Vision',
    specializations: ['ophthalmology', 'ophthalmologist'],
    keywords: ['eye', 'vision', 'blur', 'cataract', 'glasses'],
  },
];

function doctorMatchesProblem(doc: any, problemQuery: string, selectedProblemId: string): boolean {
  const haystack = `${doc.fullName || ''} ${doc.specialization || ''} ${doc.qualifications || ''} ${
    doc.bio || ''
  }`.toLowerCase();
  const specLower = (doc.specialization || '').toLowerCase();

  if (selectedProblemId) {
    const preset = HEALTH_PROBLEM_FILTERS.find((p) => p.id === selectedProblemId);
    if (preset) {
      const specHit = preset.specializations.some((sp) => specLower.includes(sp));
      const kwHit = preset.keywords.some((kw) => haystack.includes(kw));
      if (!specHit && !kwHit) return false;
    }
  }

  const trimmed = problemQuery.trim().toLowerCase();
  if (!trimmed) return true;

  const matchingPresets = HEALTH_PROBLEM_FILTERS.filter(
    (p) =>
      p.label.toLowerCase().includes(trimmed) ||
      p.keywords.some((kw) => trimmed.includes(kw) || kw.includes(trimmed))
  );

  const tokens = trimmed.split(/[\s,/]+/).filter((t) => t.length >= 2);
  const directTextHit =
    haystack.includes(trimmed) || (tokens.length > 0 && tokens.some((t) => haystack.includes(t)));
  const presetHit = matchingPresets.some(
    (p) =>
      p.specializations.some((sp) => specLower.includes(sp)) ||
      p.keywords.some((kw) => haystack.includes(kw))
  );

  return directTextHit || presetHit;
}

function formatDoctorTitle(name?: string): string {
  if (!name) return 'Doctor';
  return name.startsWith('Dr.') ? name : `Dr. ${name}`;
}

function getInitials(name?: string): string {
  if (!name) return 'DR';
  const cleaned = name.replace(/^Dr\.\s*/i, '').trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'DR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

interface DoctorSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  clinicName: string;
  doctors: any[];
  selectedDoctorId?: string;
  actionLabel?: string;
  onSelectDoctor: (doctor: any) => void;
}

export const DoctorSearchModal: React.FC<DoctorSearchModalProps> = ({
  isOpen,
  onClose,
  clinicName,
  doctors,
  selectedDoctorId,
  actionLabel = 'Book Session',
  onSelectDoctor,
}) => {
  const [doctorNameQuery, setDoctorNameQuery] = useState('');
  const [selectedSpecialization, setSelectedSpecialization] = useState('ALL');
  const [problemQuery, setProblemQuery] = useState('');
  const [selectedProblemId, setSelectedProblemId] = useState('');
  const [doctorSortBy, setDoctorSortBy] = useState<'RECOMMENDED' | 'FEE_LOW' | 'EXPERIENCE'>(
    'RECOMMENDED'
  );

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const rankedDoctors = useMemo(() => {
    return [...doctors].sort((a, b) => {
      const aHasSlots = (a.upcomingSlotsCount || 0) > 0 ? 1 : 0;
      const bHasSlots = (b.upcomingSlotsCount || 0) > 0 ? 1 : 0;
      if (aHasSlots !== bHasSlots) return bHasSlots - aHasSlots;
      if ((b.experienceYears || 0) !== (a.experienceYears || 0)) {
        return (b.experienceYears || 0) - (a.experienceYears || 0);
      }
      return (b.upcomingSlotsCount || 0) - (a.upcomingSlotsCount || 0);
    });
  }, [doctors]);

  const specializationOptions = useMemo(() => {
    const set = new Set<string>();
    doctors.forEach((d) => {
      if (d.specialization) set.add(d.specialization);
    });
    return Array.from(set).sort();
  }, [doctors]);

  const modalFilteredDoctors = useMemo(() => {
    const nameQ = doctorNameQuery.trim().toLowerCase();
    const filtered = rankedDoctors.filter((doc) => {
      if (selectedSpecialization !== 'ALL' && doc.specialization !== selectedSpecialization) {
        return false;
      }
      if (nameQ) {
        const nameHaystack = `${doc.fullName || ''} ${doc.qualifications || ''} ${
          doc.registrationNumber || ''
        }`.toLowerCase();
        if (!nameHaystack.includes(nameQ)) return false;
      }
      if (!doctorMatchesProblem(doc, problemQuery, selectedProblemId)) {
        return false;
      }
      return true;
    });

    if (doctorSortBy === 'FEE_LOW') {
      return [...filtered].sort((a, b) => (a.consultationFee || 0) - (b.consultationFee || 0));
    }
    if (doctorSortBy === 'EXPERIENCE') {
      return [...filtered].sort((a, b) => (b.experienceYears || 0) - (a.experienceYears || 0));
    }
    return filtered;
  }, [
    rankedDoctors,
    selectedSpecialization,
    doctorNameQuery,
    problemQuery,
    selectedProblemId,
    doctorSortBy,
  ]);

  if (!isOpen) return null;

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[100] !m-0 flex items-center justify-center bg-slate-950/60 backdrop-blur-md p-3 sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-3xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden"
      >
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3 bg-slate-50/70 flex-shrink-0">
          <div className="min-w-0">
            <h3 className="text-lg font-extrabold text-slate-900 flex items-center space-x-2">
              <Stethoscope className="w-5 h-5 text-teal-600 flex-shrink-0" />
              <span className="truncate">Find Specialist Doctors at {clinicName}</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Search listed doctors by name, specialization, or filter by your health problem.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close doctor search modal"
            className="p-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-500 hover:text-slate-800 transition-colors cursor-pointer flex-shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search & Filter Controls */}
        <div className="p-4 sm:p-5 border-b border-slate-100 space-y-3 bg-white flex-shrink-0">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            {/* Filter 1: Search by Doctor Name */}
            <div className="md:col-span-5 relative">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="text"
                value={doctorNameQuery}
                onChange={(e) => setDoctorNameQuery(e.target.value)}
                placeholder="Search doctor by name (e.g. Ananya, Amit)..."
                className="w-full pl-10 pr-8 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white"
              />
              {doctorNameQuery && (
                <button
                  type="button"
                  onClick={() => setDoctorNameQuery('')}
                  aria-label="Clear doctor name search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Filter 2: Search / Filter by Health Problem */}
            <div className="md:col-span-5 relative">
              <HeartPulse className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-rose-500 pointer-events-none" />
              <input
                type="text"
                value={problemQuery}
                onChange={(e) => setProblemQuery(e.target.value)}
                placeholder="Filter by problem (e.g. fever, chest pain, BP, ECG)..."
                className="w-full pl-10 pr-8 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white"
              />
              {problemQuery && (
                <button
                  type="button"
                  onClick={() => setProblemQuery('')}
                  aria-label="Clear health problem filter"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Sort Selector */}
            <div className="md:col-span-2">
              <select
                value={doctorSortBy}
                onChange={(e) => setDoctorSortBy(e.target.value as any)}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-500"
              >
                <option value="RECOMMENDED">Best Match</option>
                <option value="FEE_LOW">Fee: Low–High</option>
                <option value="EXPERIENCE">Most Exp.</option>
              </select>
            </div>
          </div>

          {/* Filter 3: Specialization Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-400 uppercase mr-1 inline-flex items-center space-x-1">
              <SlidersHorizontal className="w-3 h-3" />
              <span>Specialization:</span>
            </span>
            <button
              type="button"
              onClick={() => setSelectedSpecialization('ALL')}
              className={`px-3 py-1 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                selectedSpecialization === 'ALL'
                  ? 'bg-teal-600 text-white border-teal-600 shadow-sm'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-teal-400'
              }`}
            >
              All ({doctors.length})
            </button>
            {specializationOptions.map((spec) => (
              <button
                key={spec}
                type="button"
                onClick={() => setSelectedSpecialization(spec)}
                className={`px-3 py-1 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                  selectedSpecialization === spec
                    ? 'bg-teal-600 text-white border-teal-600 shadow-sm'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-teal-400'
                }`}
              >
                {spec}
              </button>
            ))}
          </div>

          {/* Quick Problem Chips */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-400 uppercase mr-1">
              By Problem:
            </span>
            {HEALTH_PROBLEM_FILTERS.map((prob) => {
              const active = selectedProblemId === prob.id;
              return (
                <button
                  key={prob.id}
                  type="button"
                  onClick={() => setSelectedProblemId(active ? '' : prob.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer ${
                    active
                      ? 'bg-rose-50 text-rose-700 border-rose-300 ring-1 ring-rose-300'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {prob.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Modal Doctor Results List */}
        <div className="flex-1 overflow-y-auto p-5 bg-slate-50/60 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-500 px-1">
            <span>
              Showing <strong className="text-slate-800">{modalFilteredDoctors.length}</strong> of{' '}
              {doctors.length} listed specialists
            </span>
            {(doctorNameQuery ||
              selectedSpecialization !== 'ALL' ||
              problemQuery ||
              selectedProblemId) && (
              <button
                type="button"
                onClick={() => {
                  setDoctorNameQuery('');
                  setSelectedSpecialization('ALL');
                  setProblemQuery('');
                  setSelectedProblemId('');
                }}
                className="text-teal-700 font-semibold hover:underline cursor-pointer"
              >
                Clear All Filters
              </button>
            )}
          </div>

          {modalFilteredDoctors.length === 0 ? (
            <div className="bg-white rounded-2xl p-8 border border-slate-200 text-center space-y-2.5">
              <Stethoscope className="w-8 h-8 text-slate-300 mx-auto" />
              <div className="text-sm font-bold text-slate-800">
                No doctors at {clinicName} match your filters
              </div>
              <p className="text-xs text-slate-500">
                Try clearing one of the filters or search with a broader problem keyword.
              </p>
              <button
                type="button"
                onClick={() => {
                  setDoctorNameQuery('');
                  setSelectedSpecialization('ALL');
                  setProblemQuery('');
                  setSelectedProblemId('');
                }}
                className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            modalFilteredDoctors.map((doc) => {
              const isCurrent = selectedDoctorId === doc.id;
              return (
                <div
                  key={doc.id}
                  className={`bg-white rounded-2xl p-4 sm:p-5 border shadow-sm transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    isCurrent
                      ? 'border-teal-500 ring-2 ring-teal-500/20 bg-teal-50/20'
                      : 'border-slate-200 hover:border-teal-400'
                  }`}
                >
                  <div className="flex items-start space-x-3.5 flex-1 min-w-0">
                    <div className="w-11 h-11 rounded-2xl bg-teal-600 text-white font-extrabold text-sm flex items-center justify-center flex-shrink-0">
                      {getInitials(doc.fullName)}
                    </div>
                    <div className="space-y-1 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-extrabold text-slate-900 text-sm">
                          {formatDoctorTitle(doc.fullName)}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-200 text-[11px] font-bold">
                          {doc.specialization}
                        </span>
                        <span className="inline-flex items-center space-x-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                          <ShieldCheck className="w-3 h-3" />
                          <span>Verified</span>
                        </span>
                        {isCurrent && (
                          <span className="inline-flex items-center space-x-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-600 text-white">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Selected</span>
                          </span>
                        )}
                      </div>

                      <div className="text-xs text-slate-600">
                        {[
                          doc.qualifications,
                          doc.experienceYears ? `${doc.experienceYears} Years Exp` : null,
                        ]
                          .filter(Boolean)
                          .join(' • ')}
                        {doc.registrationNumber && (
                          <>
                            {' • Reg: '}
                            <span className="font-mono">{doc.registrationNumber}</span>
                          </>
                        )}
                      </div>

                      {doc.bio && (
                        <p className="text-xs text-slate-500 leading-relaxed line-clamp-2">{doc.bio}</p>
                      )}

                      {doc.upcomingSlotsPreview && doc.upcomingSlotsPreview.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <span className="text-[10px] font-bold text-slate-400 uppercase mr-1">
                            Next Slots:
                          </span>
                          {doc.upcomingSlotsPreview.slice(0, 3).map((slot: any) => (
                            <span
                              key={slot.slotId}
                              className="px-2 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200 text-[10px] font-mono font-semibold"
                            >
                              {slot.slotDate.slice(5)} • {slot.startTime}
                            </span>
                          ))}
                        </div>
                      ) : doc.nextAvailableDate ? (
                        <div className="text-[11px] text-teal-700 font-semibold pt-0.5">
                          Next available date: {doc.nextAvailableDate}
                        </div>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 flex-shrink-0 border-t sm:border-t-0 pt-3 sm:pt-0 border-slate-100">
                    <div className="sm:text-right">
                      <div className="text-base font-extrabold text-slate-900">
                        ₹{doc.consultationFee}
                      </div>
                      <div
                        className={`text-[11px] font-semibold ${
                          doc.upcomingSlotsCount > 0 ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {doc.upcomingSlotsCount > 0
                          ? `${doc.upcomingSlotsCount} slots open`
                          : 'No open slots'}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectDoctor(doc)}
                      className="inline-flex items-center space-x-1.5 px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold shadow-sm transition-all cursor-pointer whitespace-nowrap"
                    >
                      <span>{isCurrent ? 'Keep Selected' : actionLabel}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
