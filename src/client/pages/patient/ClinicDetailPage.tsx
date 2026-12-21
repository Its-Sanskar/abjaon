import React, { useState, useMemo } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { DoctorSearchModal } from '../../components/patient/DoctorSearchModal';
import {
  ArrowLeft,
  ArrowRight,
  MapPin,
  Clock,
  Phone,
  Mail,
  ShieldCheck,
  Stethoscope,
  Star,
  Calendar,
  Award,
  CheckCircle2,
  MessageSquarePlus,
  Building2,
  AlertCircle,
  IndianRupee,
  Search,
  Users,
  X,
} from 'lucide-react';
import { formatAppointmentDateLabel } from '../../utils/date';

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

const StarRow: React.FC<{ rating: number; size?: 'sm' | 'md' }> = ({ rating, size = 'sm' }) => {
  const iconCls = size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5';
  return (
    <div className="inline-flex items-center space-x-0.5">
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={`${iconCls} ${
            star <= Math.round(rating)
              ? 'text-amber-400 fill-amber-400'
              : 'text-slate-200 fill-slate-200'
          }`}
        />
      ))}
    </div>
  );
};

export const ClinicDetailPage: React.FC = () => {
  const { clinicId } = useParams<{ clinicId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const [showReviewForm, setShowReviewForm] = useState(false);
  const [rating, setRating] = useState<number>(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [visitType, setVisitType] = useState('Specialist Consultation');
  const [reviewComment, setReviewComment] = useState('');
  const [reviewFeedback, setReviewFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Doctor Search Modal State
  const [isDoctorSearchOpen, setIsDoctorSearchOpen] = useState(false);

  const { data: clinic, isLoading, isError } = useQuery({
    queryKey: ['clinic-detail', clinicId],
    queryFn: async () => {
      const res: any = await api.get(`/clinics/${clinicId}`);
      return res?.data;
    },
    enabled: Boolean(clinicId),
  });

  const submitReviewMutation = useMutation({
    mutationFn: async (payload: {
      rating: number;
      title?: string;
      comment: string;
      visitType?: string;
    }) => {
      const res: any = await api.post(`/clinics/${clinicId}/reviews`, payload);
      return res?.data;
    },
    onSuccess: () => {
      setReviewFeedback({
        type: 'success',
        message: 'Thank you! Your review has been published for this clinic.',
      });
      setShowReviewForm(false);
      setRating(5);
      setReviewTitle('');
      setReviewComment('');
      queryClient.invalidateQueries({ queryKey: ['clinic-detail', clinicId] });
      queryClient.invalidateQueries({ queryKey: ['clinics-search'] });
    },
    onError: (err: any) => {
      setReviewFeedback({
        type: 'error',
        message: err?.message || 'Unable to submit review right now.',
      });
    },
  });

  const doctors: any[] = useMemo(() => clinic?.doctors || [], [clinic?.doctors]);
  const reviews: any[] = clinic?.reviews || [];

  // Rank doctors so the most active/experienced appear as Top Doctors on the main clinic page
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

  const topDoctors = useMemo(() => rankedDoctors.slice(0, 2), [rankedDoctors]);

  if (isLoading) {
    return (
      <div className="max-w-5xl mx-auto p-10 text-center text-slate-400 text-sm">
        Loading clinic profile, specialists, and reviews...
      </div>
    );
  }

  if (isError || !clinic) {
    return (
      <div className="max-w-2xl mx-auto bg-white rounded-2xl p-8 border border-slate-200 text-center space-y-4">
        <Building2 className="w-10 h-10 text-slate-300 mx-auto" />
        <h2 className="text-lg font-bold text-slate-900">Clinic Not Found</h2>
        <p className="text-xs text-slate-500">
          This partner clinic may be inactive or unavailable right now.
        </p>
        <Link
          to="/patient/clinics"
          className="inline-flex items-center space-x-1.5 px-4 py-2 bg-teal-600 text-white rounded-xl text-xs font-semibold"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Find Clinics</span>
        </Link>
      </div>
    );
  }
  const summary = clinic.reviewsSummary || {
    averageRating: 0,
    totalReviews: 0,
    distribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
  };
  const lowestFee =
    doctors.length > 0 ? Math.min(...doctors.map((d) => Number(d.consultationFee || 0))) : null;

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-8">
      {/* Top Breadcrumb Bar */}
      <div className="flex items-center justify-between">
        <Link
          to="/patient/clinics"
          className="inline-flex items-center space-x-1.5 text-xs font-semibold text-slate-600 hover:text-teal-700"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Partner Clinics</span>
        </Link>

        <span className="text-[11px] font-semibold text-slate-400">
          {clinic.cityName}
          {clinic.cityState ? `, ${clinic.cityState}` : ''}
        </span>
      </div>

      {/* =========================================================================
          SECTION 1: CLINIC HERO WITH TOP PHOTO & KEY DETAILS
          ========================================================================= */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-card overflow-hidden">
        {/* Clinic Photo Banner */}
        <div className="relative min-h-[16rem] sm:min-h-[20rem] w-full bg-slate-900 flex flex-col justify-between p-4 sm:p-6 gap-6">
          <img
            src={clinic.photoUrl || '/images/clinics/clinic-reception.jpg'}
            alt={clinic.name}
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/40 to-slate-950/20" />

          {/* Top Badges Row */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 rounded-lg bg-white/95 backdrop-blur-sm text-teal-800 text-xs font-extrabold uppercase tracking-wider shadow-sm">
                {clinic.clinicCode}
              </span>
              <span className="inline-flex items-center space-x-1 px-3 py-1 rounded-full bg-emerald-500/95 text-white text-xs font-semibold shadow-sm">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Verified Active Partner</span>
              </span>
            </div>

            {summary.totalReviews > 0 && (
              <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-slate-900/80 backdrop-blur-sm text-white text-xs font-bold border border-white/15 tabular-nums">
                <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                <span>{summary.averageRating.toFixed(1)}</span>
                <span className="text-slate-300 font-normal">
                  ({summary.totalReviews} {summary.totalReviews === 1 ? 'review' : 'reviews'})
                </span>
              </div>
            )}
          </div>

          {/* Bottom Clinic Title & CTA Row */}
          <div className="relative z-10 flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="text-white space-y-1.5 min-w-0">
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                {clinic.name}
              </h1>
              <div className="flex items-start space-x-1.5 text-xs sm:text-sm text-slate-200">
                <MapPin className="w-4 h-4 text-teal-400 flex-shrink-0 mt-0.5" />
                <span className="break-words">
                  {clinic.addressLine}, {clinic.cityName}
                  {clinic.postalCode ? ` - ${clinic.postalCode}` : ''}
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={doctors.length === 0}
              onClick={() => navigate(`/patient/book?clinicId=${clinic.id}`)}
              className="inline-flex items-center justify-center space-x-2 px-5 py-3 bg-teal-500 hover:bg-teal-400 text-slate-950 font-extrabold text-sm rounded-xl shadow-lg transition-all cursor-pointer w-full sm:w-auto flex-shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Calendar className="w-4 h-4" />
              <span>{doctors.length === 0 ? 'No Specialists Assigned' : 'Book a Session'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Clinic Metadata & Diagnostic Facilities Strip */}
        <div className="p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/70">
              <div className="text-[11px] font-bold text-slate-400 uppercase flex items-center space-x-1.5">
                <Clock className="w-3.5 h-3.5 text-teal-600" />
                <span>Clinic Hours</span>
              </div>
              <div className="text-sm font-bold text-slate-900 mt-1">{clinic.openingHours}</div>
              <div className="text-[11px] text-slate-500">On-site vitals & video desk</div>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/70">
              <div className="text-[11px] font-bold text-slate-400 uppercase flex items-center space-x-1.5">
                <Phone className="w-3.5 h-3.5 text-teal-600" />
                <span>Contact Desk</span>
              </div>
              <div className="text-sm font-bold text-slate-900 mt-1">{clinic.phone}</div>
              {clinic.email && (
                <div className="text-[11px] text-slate-500 truncate inline-flex items-center space-x-1 max-w-full">
                  <Mail className="w-3 h-3 flex-shrink-0" />
                  <span className="truncate">{clinic.email}</span>
                </div>
              )}
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/70">
              <div className="text-[11px] font-bold text-slate-400 uppercase flex items-center space-x-1.5">
                <Stethoscope className="w-3.5 h-3.5 text-teal-600" />
                <span>Assigned Specialists</span>
              </div>
              <div className="text-sm font-bold text-slate-900 mt-1">
                {doctors.length} Verified {doctors.length === 1 ? 'Doctor' : 'Doctors'}
              </div>
              <div className="text-[11px] text-emerald-700 font-semibold">
                {clinic.upcomingSlotsCount > 0
                  ? `${clinic.upcomingSlotsCount} open slots available`
                  : 'Check schedule below'}
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/70">
              <div className="text-[11px] font-bold text-slate-400 uppercase flex items-center space-x-1.5">
                <IndianRupee className="w-3.5 h-3.5 text-teal-600" />
                <span>Consultation Fee</span>
              </div>
              <div className="text-sm font-bold text-slate-900 mt-1">
                {lowestFee !== null ? `Starts at ₹${lowestFee}` : 'Pending Doctor Roster'}
              </div>
              <div className="text-[11px] text-slate-500">+ ₹50 clinic facility support</div>
            </div>
          </div>

          {clinic.services && clinic.services.length > 0 && (
            <div className="pt-2 border-t border-slate-100">
              <div className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2.5">
                Available Diagnostic & Clinical Facilities
              </div>
              <div className="flex flex-wrap gap-2">
                {clinic.services.map((srv: string, idx: number) => (
                  <span
                    key={idx}
                    className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-teal-50/70 text-teal-800 border border-teal-200/80 rounded-xl text-xs font-semibold"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-teal-600" />
                    <span>{srv}</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* =========================================================================
          SECTION 2: TOP SPECIALIST DOCTORS + FIND MORE DOCTORS MODAL TRIGGER
          ========================================================================= */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-card space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-extrabold text-slate-900 flex items-center space-x-2">
                <Stethoscope className="w-5 h-5 text-teal-600" />
                <span>Top Specialist Doctors</span>
              </h2>
              <span className="px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-200 text-[11px] font-bold">
                {doctors.length} {doctors.length === 1 ? 'Doctor' : 'Doctors'} Listed
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Showing top available specialists at {clinic.name}. Use Find More Doctors to search by name, specialization, or your health problem.
            </p>
          </div>

          {doctors.length > 0 && (
            <button
              type="button"
              onClick={() => setIsDoctorSearchOpen(true)}
              className="inline-flex items-center space-x-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-sm transition-all cursor-pointer self-start sm:self-auto whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5 text-teal-400" />
              <span>Find More Doctors</span>
            </button>
          )}
        </div>

        {doctors.length === 0 ? (
          <div className="p-8 rounded-2xl bg-amber-50/80 border border-amber-200 text-center space-y-2">
            <div className="text-sm font-bold text-amber-900">
              No specialist doctors assigned to this clinic yet
            </div>
            <p className="text-xs text-amber-800 max-w-lg mx-auto">
              Once a verified specialist is assigned and publishes consultation slots here, you will be able to inspect their profile and book directly.
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {topDoctors.map((doc) => (
                <div
                  key={doc.id}
                  className="rounded-2xl p-5 border border-slate-200 bg-slate-50/60 hover:bg-white hover:border-teal-400 transition-all flex flex-col justify-between h-full"
                >
                  <div className="space-y-3 flex-1 flex flex-col">
                    {/* Doctor Header */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start space-x-3 min-w-0">
                        <div className="w-12 h-12 rounded-2xl bg-teal-600 text-white font-extrabold text-sm flex items-center justify-center flex-shrink-0 shadow-sm">
                          {getInitials(doc.fullName)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="text-base font-extrabold text-slate-900 break-words">
                              {formatDoctorTitle(doc.fullName)}
                            </h3>
                            <span className="inline-flex items-center space-x-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 flex-shrink-0">
                              <ShieldCheck className="w-3 h-3" />
                              <span>Verified</span>
                            </span>
                          </div>
                          <div className="text-xs font-bold text-teal-700 mt-0.5">
                            {doc.specialization}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                            {doc.qualifications}
                          </div>
                        </div>
                      </div>

                      <div className="text-right flex-shrink-0">
                        <div className="text-[10px] font-semibold text-slate-400 uppercase">
                          Consult Fee
                        </div>
                        <div className="text-base font-extrabold text-slate-900 tabular-nums">
                          ₹{doc.consultationFee}
                        </div>
                      </div>
                    </div>

                    {/* Credentials Row */}
                    <div className="flex flex-wrap gap-2 text-[11px]">
                      <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 font-semibold">
                        <Award className="w-3.5 h-3.5 text-teal-600" />
                        <span>{doc.experienceYears} Yrs Exp</span>
                      </span>
                      <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-600 font-mono">
                        Reg: {doc.registrationNumber}
                      </span>
                    </div>

                    {/* Bio (fixed compact preview without empty box stretch) */}
                    {doc.bio && (
                      <p className="text-xs text-slate-600 leading-relaxed bg-white p-3 rounded-xl border border-slate-200/70 line-clamp-2">
                        {doc.bio}
                      </p>
                    )}

                    {/* Upcoming Slots Preview */}
                    <div className="pt-1 mt-auto">
                      <div className="flex items-center justify-between text-[11px] mb-1.5">
                        <span className="font-bold text-slate-500 uppercase">
                          Next Open Slots
                        </span>
                        <span
                          className={`font-bold ${
                            doc.upcomingSlotsCount > 0 ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {doc.upcomingSlotsCount > 0
                            ? `${doc.upcomingSlotsCount} slots available`
                            : 'No slots open'}
                        </span>
                      </div>

                      {doc.upcomingSlotsPreview && doc.upcomingSlotsPreview.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {doc.upcomingSlotsPreview.slice(0, 3).map((slot: any) => (
                            <button
                              key={slot.slotId}
                              type="button"
                              onClick={() =>
                                navigate(
                                  `/patient/book?clinicId=${clinic.id}&doctorId=${doc.id}&slotDate=${slot.slotDate}&slotId=${slot.slotId}`
                                )
                              }
                              className="px-2 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-[11px] font-mono font-semibold transition-colors cursor-pointer"
                            >
                              {formatAppointmentDateLabel(slot.slotDate)} • {slot.startTime}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Book with this Doctor CTA */}
                  <div className="pt-4 mt-4 border-t border-slate-200/80 flex justify-end">
                    <button
                      type="button"
                      onClick={() =>
                        navigate(`/patient/book?clinicId=${clinic.id}&doctorId=${doc.id}`)
                      }
                      className="w-full inline-flex items-center justify-center space-x-2 px-4 py-2.5 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-xl shadow-sm transition-all cursor-pointer"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      <span>Book Session with {formatDoctorTitle(doc.fullName)}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Find More Doctors Action Footer */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center space-x-3">
                <div className="w-9 h-9 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center flex-shrink-0">
                  <Users className="w-4 h-4" />
                </div>
                <div className="text-xs">
                  <div className="font-bold text-slate-900">
                    {doctors.length > 2
                      ? `Explore all ${doctors.length} specialist doctors at ${clinic.name}`
                      : `Looking for a specialist by health problem or name?`}
                  </div>
                  <div className="text-slate-500">
                    Search doctors by name, filter by specialization, or match symptoms & health issues.
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsDoctorSearchOpen(true)}
                className="inline-flex items-center justify-center space-x-1.5 px-4 py-2 bg-white hover:bg-teal-50 text-teal-700 border border-teal-300 rounded-xl text-xs font-bold shadow-sm transition-all cursor-pointer whitespace-nowrap"
              >
                <Search className="w-3.5 h-3.5" />
                <span>
                  {doctors.length > 2
                    ? `Find More Doctors (${doctors.length})`
                    : 'Find More Doctors'}
                </span>
              </button>
            </div>
          </>
        )}
      </div>

      {/* =========================================================================
          SECTION 3: PATIENT & CUSTOMER REVIEWS
          ========================================================================= */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-card space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 flex items-center space-x-2">
              <Star className="w-5 h-5 text-amber-400 fill-amber-400" />
              <span>Patient & Customer Reviews</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Feedback from patients who visited {clinic.name} for consultations and diagnostics.
            </p>
          </div>

          {user?.patientId && (
            <button
              type="button"
              onClick={() => {
                setShowReviewForm((prev) => !prev);
                setReviewFeedback(null);
              }}
              className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-sm cursor-pointer self-start sm:self-auto"
            >
              <MessageSquarePlus className="w-4 h-4" />
              <span>{showReviewForm ? 'Close Review Form' : 'Write a Review'}</span>
            </button>
          )}
        </div>

        {reviewFeedback && (
          <div
            className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 ${
              reviewFeedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            <div className="flex items-center space-x-2">
              {reviewFeedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
              )}
              <span>{reviewFeedback.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setReviewFeedback(null)}
              className="p-1 rounded hover:bg-black/5 cursor-pointer"
              aria-label="Dismiss review notice"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Review Submission Form */}
        {showReviewForm && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitReviewMutation.mutate({
                rating,
                title: reviewTitle.trim() || undefined,
                comment: reviewComment.trim(),
                visitType,
              });
            }}
            className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-slate-700 uppercase">Your Rating</div>
                <div className="flex items-center space-x-1.5 mt-1.5">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      className="p-1 cursor-pointer hover:scale-110 transition-transform"
                    >
                      <Star
                        className={`w-6 h-6 ${
                          star <= rating
                            ? 'text-amber-400 fill-amber-400'
                            : 'text-slate-300 fill-slate-200'
                        }`}
                      />
                    </button>
                  ))}
                  <span className="text-xs font-bold text-slate-700 ml-2">{rating} / 5</span>
                </div>
              </div>

              <div className="w-full sm:w-auto">
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Visit Type
                </label>
                <select
                  value={visitType}
                  onChange={(e) => setVisitType(e.target.value)}
                  className="w-full sm:w-auto px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-teal-500"
                >
                  <option value="Specialist Consultation">Specialist Consultation</option>
                  <option value="Consultation + Diagnostics">Consultation + Diagnostics</option>
                  <option value="Follow-up Visit">Follow-up Visit</option>
                  <option value="Walk-In Visit">Walk-In Visit</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Review Headline (Optional)
              </label>
              <input
                type="text"
                maxLength={120}
                value={reviewTitle}
                onChange={(e) => setReviewTitle(e.target.value)}
                placeholder="e.g. Smooth check-in and helpful specialist"
                className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Your Experience
              </label>
              <textarea
                required
                minLength={5}
                rows={3}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Share your feedback about clinic hygiene, waiting time, staff support, or consultation quality..."
                className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowReviewForm(false)}
                className="px-4 py-2 rounded-xl bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitReviewMutation.isPending || reviewComment.trim().length < 5}
                className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-sm disabled:opacity-50 cursor-pointer"
              >
                {submitReviewMutation.isPending ? 'Publishing...' : 'Submit Review'}
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Rating Score & Breakdown */}
          <div className="lg:col-span-4 lg:sticky lg:top-0 p-5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-4">
            <div className="flex items-center space-x-4">
              <div className="text-4xl font-extrabold text-slate-900">
                {summary.totalReviews > 0 ? summary.averageRating.toFixed(1) : '—'}
              </div>
              <div>
                <StarRow rating={summary.averageRating} size="md" />
                <div className="text-xs text-slate-500 mt-1">
                  Based on {summary.totalReviews}{' '}
                  {summary.totalReviews === 1 ? 'review' : 'reviews'}
                </div>
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-200/70">
              {[5, 4, 3, 2, 1].map((star) => {
                const count = summary.distribution?.[star] || 0;
                const pct =
                  summary.totalReviews > 0 ? Math.round((count / summary.totalReviews) * 100) : 0;
                return (
                  <div key={star} className="flex items-center space-x-2 text-xs">
                    <span className="w-7 font-semibold text-slate-700">{star}★</span>
                    <div className="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-amber-400 rounded-full transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-6 text-right text-slate-500 font-medium">{count}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Column: Review Cards */}
          <div className="lg:col-span-8 space-y-3.5">
            {reviews.length === 0 ? (
              <div className="p-8 rounded-2xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-500">
                No patient reviews yet. Be the first to review {clinic.name}.
              </div>
            ) : (
              reviews.map((rev) => (
                <div
                  key={rev.id}
                  className="p-4 rounded-2xl bg-slate-50/70 border border-slate-200/80 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center space-x-2.5">
                      <div className="w-8 h-8 rounded-full bg-teal-100 text-teal-800 font-bold text-xs flex items-center justify-center flex-shrink-0">
                        {getInitials(rev.authorName)}
                      </div>
                      <div>
                        <div className="flex items-center space-x-2">
                          <span className="text-xs font-bold text-slate-900">
                            {rev.authorName}
                          </span>
                          {rev.isVerified && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                              Verified Visit
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {rev.visitType || 'Patient Visit'} •{' '}
                          {new Date(rev.createdAt).toLocaleDateString()}
                        </div>
                      </div>
                    </div>

                    <StarRow rating={rev.rating} />
                  </div>

                  {rev.title && (
                    <div className="text-xs font-bold text-slate-900">{rev.title}</div>
                  )}
                  <p className="text-xs text-slate-600 leading-relaxed">{rev.comment}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* =========================================================================
          BOTTOM BOOKING ACTION BAR
          ========================================================================= */}
      <div className="bg-gradient-to-r from-teal-700 to-slate-900 text-white rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg">
        <div>
          <div className="text-xs font-semibold text-teal-200 uppercase tracking-wider">
            Ready to Visit {clinic.name}?
          </div>
          <div className="text-lg font-extrabold mt-0.5">
            Reserve your on-site clinic & specialist consultation slot
          </div>
        </div>

        <button
          type="button"
          disabled={doctors.length === 0}
          onClick={() => navigate(`/patient/book?clinicId=${clinic.id}`)}
          className="inline-flex items-center justify-center space-x-2 px-6 py-3 bg-white hover:bg-teal-50 text-teal-900 font-extrabold text-sm rounded-xl shadow-md transition-all cursor-pointer whitespace-nowrap w-full sm:w-auto disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <span>{doctors.length === 0 ? 'No Specialists Yet' : 'Book a Session'}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* Blurred-Backdrop Doctor Search Modal */}
      <DoctorSearchModal
        isOpen={isDoctorSearchOpen}
        onClose={() => setIsDoctorSearchOpen(false)}
        clinicName={clinic.name}
        doctors={doctors}
        actionLabel="Book Session"
        onSelectDoctor={(doc) => {
          setIsDoctorSearchOpen(false);
          navigate(`/patient/book?clinicId=${clinic.id}&doctorId=${doc.id}`);
        }}
      />
    </div>
  );
};
