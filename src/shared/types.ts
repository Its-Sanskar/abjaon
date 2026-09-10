import { UserRole, UserStatus, Gender, AppointmentStatus, DiagnosticCategory, DiagnosticStatus, DiagnosticUrgency, PaymentStatus } from './enums.js';

export interface UserDto {
  id: string;
  email: string | null;
  phone: string;
  role: UserRole;
  status: UserStatus;
  isPhoneVerified: boolean;
  isEmailVerified: boolean;
  createdAt: string;
}

export interface AuthSessionUser {
  userId: string;
  phone: string;
  email: string | null;
  role: UserRole;
  patientId?: string;
  doctorId?: string;
  clinicId?: string;
  fullName: string;
}

export interface PatientProfileDto {
  id: string;
  userId: string;
  fullName: string;
  dateOfBirth?: string | null;
  age?: number | null;
  gender?: Gender | null;
  address?: string | null;
  cityId?: string | null;
  cityName?: string | null;
  emergencyContact?: string | null;
  bloodGroup?: string | null;
  allergies: string[];
  existingConditions: string[];
  emergencyNotes?: string | null;
}

export interface DoctorProfileDto {
  id: string;
  userId: string;
  fullName: string;
  registrationNumber: string;
  medicalCouncil: string;
  qualifications: string;
  specialization: string;
  experienceYears: number;
  consultationFee: number;
  bio?: string | null;
  isActive: boolean;
  isVerified: boolean;
}

export interface ClinicDto {
  id: string;
  cityId: string;
  cityName: string;
  name: string;
  clinicCode: string;
  addressLine: string;
  postalCode: string;
  phone: string;
  email?: string | null;
  openingTime: string;
  closingTime: string;
  servicesOffered: string[];
  isActive: boolean;
  isVerified: boolean;
  distanceKm?: number;
  availableDoctorsCount?: number;
}

export interface DoctorAvailabilitySlotDto {
  id: string;
  doctorId: string;
  doctorName: string;
  specialization: string;
  clinicId: string;
  clinicName: string;
  slotDate: string;
  startTime: string;
  endTime: string;
  isBooked: boolean;
  consultationFee: number;
}

export interface AppointmentDto {
  id: string;
  appointmentNumber: string;
  patientId: string;
  patientName: string;
  patientPhone: string;
  patientAge?: number | null;
  patientGender?: string | null;
  clinicId: string;
  clinicName: string;
  clinicAddress: string;
  doctorId: string;
  doctorName: string;
  doctorSpecialization: string;
  slotId: string;
  slotDate: string;
  slotStartTime: string;
  slotEndTime: string;
  reasonForVisit: string;
  status: AppointmentStatus;
  queueNumber?: number | null;
  bookedAt: string;
  confirmedAt?: string | null;
  arrivedAt?: string | null;
  checkedInAt?: string | null;
  consultationStartedAt?: string | null;
  consultationEndedAt?: string | null;
  completedAt?: string | null;
  cancelledAt?: string | null;
  cancellationReason?: string | null;
}

export interface ClinicalVitals {
  bp?: string; // e.g. "120/80"
  pulse?: number; // bpm
  temperature?: string; // "98.6 F"
  spo2?: number; // percentage
  weightKg?: number;
  heightCm?: number;
}

export interface PrescriptionItemDto {
  id?: string;
  medicineName: string;
  genericName?: string;
  dosage: string;
  frequency: string;
  duration: string;
  timingRelation: 'BEFORE_FOOD' | 'AFTER_FOOD' | 'WITH_FOOD';
  specialInstructions?: string;
}

export interface DiagnosticRequestDto {
  id: string;
  category: DiagnosticCategory;
  testName: string;
  urgency: DiagnosticUrgency;
  clinicalNotes?: string;
  status: DiagnosticStatus;
  report?: MedicalReportDto | null;
}

export interface MedicalReportDto {
  id: string;
  diagnosticRequestId: string;
  testName: string;
  testType: string;
  originalFileName: string;
  fileMimeType: string;
  fileSizeBytes: number;
  technicianNotes?: string | null;
  reportDate: string;
  uploadedAt: string;
  downloadUrl?: string;
}

export interface MedicalTimelineEventDto {
  id: string;
  date: string;
  appointmentId: string;
  clinicName: string;
  doctorName: string;
  doctorSpecialization: string;
  chiefComplaint: string;
  vitals?: ClinicalVitals;
  diagnosis?: string;
  prescriptionCode?: string;
  medicines?: PrescriptionItemDto[];
  reports?: {
    reportId: string;
    testName: string;
    reportDate: string;
  }[];
}
