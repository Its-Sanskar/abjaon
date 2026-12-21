import React from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { UserRole } from '../../../shared/enums';
import { AbjaOnLogo } from '../../components/brand/AbjaOnBrand';
import {
  Video,
  Stethoscope,
  Building2,
  ShieldCheck,
  FileText,
  Clock,
  ArrowRight,
  CheckCircle2,
  Sparkles,
  HeartPulse,
  PhoneCall,
} from 'lucide-react';

export const LandingPage: React.FC = () => {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center space-y-3">
          <AbjaOnLogo variant="card" />
          <div className="text-sm font-semibold text-teal-700 animate-pulse">Loading AbjaOn...</div>
        </div>
      </div>
    );
  }

  // Authenticated users go directly to their portal dashboard
  if (user) {
    switch (user.role) {
      case UserRole.DOCTOR:
        return <Navigate to="/doctor/dashboard" replace />;
      case UserRole.CLINIC_STAFF:
      case UserRole.CLINIC_ADMIN:
        return <Navigate to="/clinic/dashboard" replace />;
      case UserRole.MASTER_ADMIN:
        return <Navigate to="/admin/dashboard" replace />;
      default:
        return <Navigate to="/patient/dashboard" replace />;
    }
  }

  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col">
      {/* Top Sticky Brand Navigation */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex-shrink-0">
            <AbjaOnLogo variant="navbar" />
          </Link>

          <nav className="hidden md:flex items-center space-x-7 text-sm font-semibold text-slate-600">
            <a href="#how-it-works" className="hover:text-teal-700 transition-colors">
              How It Works
            </a>
            <a href="#who-its-for" className="hover:text-teal-700 transition-colors">
              Care Network
            </a>
            <Link to="/register-clinic" className="hover:text-teal-700 transition-colors">
              Partner Clinics
            </Link>
          </nav>

          <div className="flex items-center space-x-2.5 flex-shrink-0">
            <Link
              to="/login"
              className="px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold text-slate-700 hover:text-teal-700 hover:bg-slate-100 transition-colors"
            >
              Sign In
            </Link>
            <Link
              to="/register"
              className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-bold shadow-md shadow-teal-600/20 transition-all"
            >
              <span>Book Doctor</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#0b1f33] via-[#0f2942] to-[#0a3b38] text-white">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(16,185,129,0.22),transparent_45%)] pointer-events-none" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 lg:py-24 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Copy & CTAs */}
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center space-x-2 px-3.5 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-xs font-bold tracking-wide uppercase">
                <PhoneCall className="w-3.5 h-3.5" />
                <span>Online Doctor Consultation • Doctor On Call</span>
              </div>

              <h1
                className="text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.08] text-white"
                style={{ fontFamily: "'Outfit', 'Inter', sans-serif" }}
              >
                Healthcare Powered <span className="text-emerald-400">On.</span>
                <span className="block mt-1 text-slate-100">Specialists Ready On Call.</span>
              </h1>

              <p className="text-sm sm:text-base text-slate-300 max-w-2xl leading-relaxed">
                <strong className="text-white">AbjaOn</strong> connects patients and neighborhood partner clinics directly with verified medical specialists via encrypted HD video consultations, digital prescriptions, and unified diagnostic records.
              </p>

              <div className="flex flex-col sm:flex-row flex-wrap gap-3 pt-1">
                <Link
                  to="/register"
                  className="inline-flex items-center justify-center space-x-2 px-6 py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm shadow-xl shadow-emerald-500/25 transition-all"
                >
                  <Video className="w-4 h-4" />
                  <span>Book Consultation Now</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>

                <Link
                  to="/register-clinic"
                  className="inline-flex items-center justify-center space-x-2 px-6 py-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-white border border-white/20 font-bold text-sm backdrop-blur-sm transition-all"
                >
                  <Building2 className="w-4 h-4 text-emerald-300" />
                  <span>Partner Your Clinic</span>
                </Link>

                <Link
                  to="/login"
                  className="inline-flex items-center justify-center space-x-1.5 px-5 py-3.5 rounded-xl text-teal-200 hover:text-white hover:bg-white/5 font-semibold text-sm transition-all"
                >
                  <span>Already registered? Sign In →</span>
                </Link>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-4 border-t border-white/10 text-xs">
                <div className="flex items-center space-x-2 text-slate-200">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                  <span>Verified Specialists</span>
                </div>
                <div className="flex items-center space-x-2 text-slate-200">
                  <Video className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                  <span>HD WebRTC Video Call</span>
                </div>
                <div className="flex items-center space-x-2 text-slate-200 col-span-2 sm:col-span-1">
                  <FileText className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                  <span>Instant Digital Rx</span>
                </div>
              </div>
            </div>

            {/* Right Brand Showcase Card */}
            <div className="lg:col-span-5">
              <div className="bg-white/10 backdrop-blur-xl border border-white/20 rounded-3xl p-6 sm:p-7 shadow-2xl space-y-5">
                <div className="flex items-center justify-between gap-4 bg-white rounded-2xl p-4 shadow-md">
                  <img
                    src="/images/abjaon-logo.jpg"
                    alt="AbjaOn — Online Doctor Consultation & Doctor On Call"
                    className="h-20 w-20 sm:h-24 sm:w-24 object-contain rounded-xl flex-shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div
                      className="text-2xl font-extrabold tracking-tight"
                      style={{ fontFamily: "'Outfit', 'Inter', sans-serif" }}
                    >
                      <span className="text-[#0f2942]">Abja</span>
                      <span className="text-emerald-600">On</span>
                    </div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-teal-700 mt-0.5">
                      Doctor On Call Network
                    </div>
                    <p className="text-xs text-slate-600 mt-1.5 leading-snug">
                      Seamless clinic check-in, live doctor video call, and digital health records.
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5 text-xs">
                  <div className="p-3.5 rounded-2xl bg-slate-950/45 border border-white/10 flex items-center justify-between gap-3">
                    <div className="flex items-center space-x-3">
                      <span className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center font-bold">
                        <HeartPulse className="w-4 h-4" />
                      </span>
                      <div>
                        <div className="font-bold text-white">Clinic Vitals &amp; Queue Token</div>
                        <div className="text-slate-300 text-[11px]">BP, Pulse, Temp, SpO2 synced live</div>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold text-[10px]">
                      Real-Time
                    </span>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-slate-950/45 border border-white/10 flex items-center justify-between gap-3">
                    <div className="flex items-center space-x-3">
                      <span className="w-8 h-8 rounded-xl bg-teal-500/20 text-teal-300 flex items-center justify-center font-bold">
                        <Video className="w-4 h-4" />
                      </span>
                      <div>
                        <div className="font-bold text-white">Multi-Device Video Booth</div>
                        <div className="text-slate-300 text-[11px]">Camera &amp; mic switch, screen share</div>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-teal-500/20 text-teal-300 font-bold text-[10px]">
                      Encrypted
                    </span>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-slate-950/45 border border-white/10 flex items-center justify-between gap-3">
                    <div className="flex items-center space-x-3">
                      <span className="w-8 h-8 rounded-xl bg-blue-500/20 text-blue-300 flex items-center justify-center font-bold">
                        <FileText className="w-4 h-4" />
                      </span>
                      <div>
                        <div className="font-bold text-white">E-Prescription &amp; Lab Timeline</div>
                        <div className="text-slate-300 text-[11px]">Printable Rx &amp; verified lab uploads</div>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 font-bold text-[10px]">
                      24/7 Access
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How AbjaOn Works */}
      <section id="how-it-works" className="py-16 sm:py-20 bg-slate-50 border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <span className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-teal-50 border border-teal-200 text-teal-700 text-xs font-bold uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Simple 3-Step Care Experience</span>
            </span>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-slate-900">
              How AbjaOn Delivers Specialist Care Faster
            </h2>
            <p className="text-sm text-slate-600">
              No long travel or waiting lines—get verified specialist care from home or your neighborhood partner clinic.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-3">
              <div className="w-10 h-10 rounded-xl bg-teal-600 text-white font-extrabold flex items-center justify-center text-sm shadow-sm">
                01
              </div>
              <h3 className="text-lg font-bold text-slate-900">Choose Clinic &amp; Specialist</h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Search verified partner clinics in your city, compare consultation fees, check reviews, and pick an available time slot.
              </p>
            </div>

            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white font-extrabold flex items-center justify-center text-sm shadow-sm">
                02
              </div>
              <h3 className="text-lg font-bold text-slate-900">Connect on Live HD Video</h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Visit the clinic booth for vitals check-in or join directly from your phone or laptop via encrypted WebRTC consultation.
              </p>
            </div>

            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-3">
              <div className="w-10 h-10 rounded-xl bg-[#0f2942] text-white font-extrabold flex items-center justify-center text-sm shadow-sm">
                03
              </div>
              <h3 className="text-lg font-bold text-slate-900">Get Digital Rx &amp; Reports</h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Receive signed electronic prescriptions and diagnostic test orders immediately—stored securely in your medical timeline.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Audience Value Proposition Section */}
      <section id="who-its-for" className="py-16 sm:py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <h2 className="text-2xl sm:text-4xl font-extrabold text-slate-900">
              One Connected Network for Patients, Clinics &amp; Doctors
            </h2>
            <p className="text-sm text-slate-600">
              Every role gets a dedicated, fast workspace tailored to real-world healthcare delivery.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Patients */}
            <div className="rounded-3xl p-7 border border-slate-200 bg-slate-50/70 flex flex-col justify-between space-y-6 hover:border-teal-400 transition-colors">
              <div className="space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-teal-600 text-white flex items-center justify-center shadow-md shadow-teal-600/20">
                  <Clock className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-xl font-extrabold text-slate-900">For Patients</h3>
                  <p className="text-xs text-teal-700 font-bold uppercase tracking-wider mt-0.5">
                    Doctor On Call &amp; Clinic Visits
                  </p>
                </div>
                <ul className="space-y-2 text-xs sm:text-sm text-slate-600">
                  <li className="flex items-start space-x-2">
                    <CheckCircle2 className="w-4 h-4 text-teal-600 flex-shrink-0 mt-0.5" />
                    <span>Find verified clinics &amp; specialists in your city</span>
                  </li>
                  <li className="flex items-start space-x-2">
                    <CheckCircle2 className="w-4 h-4 text-teal-600 flex-shrink-0 mt-0.5" />
                    <span>Join live video calls from phone or clinic booth</span>
                  </li>
                  <li className="flex items-start space-x-2">
                    <CheckCircle2 className="w-4 h-4 text-teal-600 flex-shrink-0 mt-0.5" />
                    <span>Lifetime digital prescriptions &amp; verified lab reports</span>
                  </li>
                </ul>
              </div>
              <Link
                to="/register"
                className="inline-flex items-center justify-center space-x-2 w-full py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-bold shadow-sm transition-colors"
              >
                <span>Register as Patient</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            {/* Clinics */}
            <div className="rounded-3xl p-7 border border-emerald-200 bg-emerald-50/40 flex flex-col justify-between space-y-6 hover:border-emerald-400 transition-colors">
              <div className="space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-md shadow-emerald-600/20">
                  <Building2 className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-xl font-extrabold text-slate-900">For Partner Clinics</h3>
                  <p className="text-xs text-emerald-700 font-bold uppercase tracking-wider mt-0.5">
                    Multi-Specialty Hub Operations
                  </p>
                </div>
                <ul className="space-y-2 text-xs sm:text-sm text-slate-600">
                  <li className="flex items-start space-x-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                    <span>Offer specialist consultations without full-time overhead</span>
                  </li>
                  <li className="flex items-start space-x-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                    <span>Live check-in tokens, vitals capture &amp; Video Booth</span>
                  </li>
                  <li className="flex items-start space-x-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                    <span>Publish diagnostic reports &amp; manage doctor slots</span>
                  </li>
                </ul>
              </div>
              <Link
                to="/register-clinic"
                className="inline-flex items-center justify-center space-x-2 w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-sm transition-colors"
              >
                <span>Become a Clinic Partner</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            {/* Doctors */}
            <div className="rounded-3xl p-7 border border-slate-200 bg-slate-50/70 flex flex-col justify-between space-y-6 hover:border-blue-400 transition-colors">
              <div className="space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-[#0f2942] text-white flex items-center justify-center shadow-md">
                  <Stethoscope className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-xl font-extrabold text-slate-900">For Specialist Doctors</h3>
                  <p className="text-xs text-[#0f2942] font-bold uppercase tracking-wider mt-0.5">
                    Tele-Consultation &amp; Rx Suite
                  </p>
                </div>
                <ul className="space-y-2 text-xs sm:text-sm text-slate-600">
                  <li className="flex items-start space-x-2">
                    <CheckCircle2 className="w-4 h-4 text-[#0f2942] flex-shrink-0 mt-0.5" />
                    <span>Consult patients across multiple partner clinics remotely</span>
                  </li>
                  <li className="flex items-start space-x-2">
                    <CheckCircle2 className="w-4 h-4 text-[#0f2942] flex-shrink-0 mt-0.5" />
                    <span>View pre-recorded vitals &amp; medical alerts during call</span>
                  </li>
                  <li className="flex items-start space-x-2">
                    <CheckCircle2 className="w-4 h-4 text-[#0f2942] flex-shrink-0 mt-0.5" />
                    <span>Issue structured e-prescriptions &amp; lab orders in 1 click</span>
                  </li>
                </ul>
              </div>
              <Link
                to="/register"
                className="inline-flex items-center justify-center space-x-2 w-full py-3 rounded-xl bg-[#0f2942] hover:bg-slate-800 text-white text-xs sm:text-sm font-bold shadow-sm transition-colors"
              >
                <span>Join as Medical Specialist</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Bottom CTA Banner */}
      <section className="py-12 bg-gradient-to-r from-[#0f2942] via-[#0d5a53] to-teal-700 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
              Ready to Experience AbjaOn?
            </h2>
            <p className="text-sm text-teal-100">
              Start an online doctor consultation or onboard your healthcare clinic in minutes.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 flex-shrink-0">
            <Link
              to="/register"
              className="px-6 py-3 rounded-xl bg-white hover:bg-teal-50 text-[#0f2942] font-extrabold text-sm shadow-lg transition-all"
            >
              Get Started Free
            </Link>
            <Link
              to="/login"
              className="px-6 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/25 font-bold text-sm transition-all"
            >
              Sign In
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-slate-950 text-slate-400 py-8 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <AbjaOnLogo variant="dark" />
          <div className="text-xs text-center sm:text-right">
            <div>AbjaOn — Online Doctor Consultation &amp; Doctor On Call</div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              256-bit TLS &amp; DTLS-SRTP Encrypted Healthcare Platform
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};
