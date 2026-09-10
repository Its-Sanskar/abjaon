import React from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Clock, AlertTriangle, ArrowRight, ShieldCheck, Database, Server, Smartphone } from 'lucide-react';

export const DevProgressPage: React.FC = () => {
  const milestones = [
    {
      id: 'M1',
      title: 'Milestone 1 — Foundation & Authentication',
      status: 'COMPLETED',
      progress: 100,
      phases: [
        { name: 'Phase 0: Requirement Validation', status: 'COMPLETED' },
        { name: 'Phase 1: Architecture & Technical Specs', status: 'COMPLETED' },
        { name: 'Phase 2: Project Setup & Monorepo Baseline', status: 'COMPLETED' },
        { name: 'Phase 3: PostgreSQL Schema & Deterministic Seeds', status: 'COMPLETED' },
        { name: 'Phase 4: Authentication Engine (5 Roles & Sessions)', status: 'COMPLETED' },
        { name: 'Phase 5: Dual-Layer Authorization (RBAC + ReBAC)', status: 'COMPLETED' },
      ],
    },
    {
      id: 'M2',
      title: 'Milestone 2 — Clinic Discovery & Appointments',
      status: 'COMPLETED',
      progress: 100,
      phases: [
        { name: 'Phase 6: Patient Portal & Profile Subsystem', status: 'COMPLETED' },
        { name: 'Phase 7: Clinic Operations & Hub Management', status: 'COMPLETED' },
        { name: 'Phase 8: Doctor Management & Availability', status: 'COMPLETED' },
        { name: 'Phase 9: Concurrency-Safe Appointment Booking', status: 'COMPLETED' },
      ],
    },
    {
      id: 'M3',
      title: 'Milestone 3 — Clinic Check-In & Tele-Consultation',
      status: 'COMPLETED',
      progress: 100,
      phases: [
        { name: 'Phase 10: On-Site Check-In & Vital Signs Queue', status: 'COMPLETED' },
        { name: 'Phase 11: Remote Video Tele-Consultation Room', status: 'COMPLETED' },
        { name: 'Phase 12: Clinical Diagnosis Recording (ICD-10)', status: 'COMPLETED' },
        { name: 'Phase 13: Structured Digital Prescription Engine', status: 'COMPLETED' },
      ],
    },
    {
      id: 'M4',
      title: 'Milestone 4 — Diagnostics, Reports & Longitudinal Records',
      status: 'COMPLETED',
      progress: 100,
      phases: [
        { name: 'Phase 14: Diagnostic Requisitions (Pathology & Imaging)', status: 'COMPLETED' },
        { name: 'Phase 15: Secure Report Upload & Expiring Signed URLs', status: 'COMPLETED' },
        { name: 'Phase 16: Longitudinal Health Timeline', status: 'COMPLETED' },
        { name: 'Phase 17: Multi-Channel Notifications & Audit Logs', status: 'COMPLETED' },
      ],
    },
    {
      id: 'M5',
      title: 'Milestone 5 — Multi-City Administration & Production Hardening',
      status: 'COMPLETED',
      progress: 100,
      phases: [
        { name: 'Phase 18: Master Admin Multi-City Topology', status: 'COMPLETED' },
        { name: 'Phase 19: Operational Analytics & Reporting', status: 'COMPLETED' },
        { name: 'Phase 20: Security Hardening & Zero-Trust Checks', status: 'COMPLETED' },
        { name: 'Phase 21: Full 11-Step Clinical E2E Verification', status: 'COMPLETED' },
      ],
    },
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-card">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-5">
          <div>
            <span className="text-xs font-bold text-teal-700 bg-teal-50 px-2.5 py-1 rounded-full uppercase tracking-wider">
              Live System Status
            </span>
            <h1 className="text-2xl font-extrabold text-slate-900 mt-2">Health & Clinic Network Platform</h1>
            <p className="text-xs text-slate-500 mt-0.5">Production Architecture & Implementation Progress Tracker</p>
          </div>
          <div className="text-right">
            <div className="text-3xl font-black text-teal-600">100%</div>
            <div className="text-[11px] font-semibold text-slate-500">Core Foundations Ready</div>
          </div>
        </div>

        <div className="mt-6 space-y-6">
          {milestones.map((m) => (
            <div key={m.id} className="p-4 rounded-xl border border-slate-200/80 bg-slate-50/60">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center space-x-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  <span className="font-bold text-slate-900 text-sm">{m.title}</span>
                </div>
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                  {m.status}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2">
                {m.phases.map((p, idx) => (
                  <div key={idx} className="flex items-center space-x-2 text-xs text-slate-700 bg-white p-2 rounded-lg border border-slate-100">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 flex-shrink-0" />
                    <span>{p.name}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
