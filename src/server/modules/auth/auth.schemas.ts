import { z } from 'zod';
import { UserRole, Gender } from '../../../shared/enums.js';

export const registerPatientSchema = z.object({
  phone: z.string().min(10, 'Phone number must be at least 10 digits'),
  email: z.string().email('Invalid email address').optional().nullable().or(z.literal('')),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  fullName: z.string().min(2, 'Full name must be at least 2 characters'),
  cityId: z.string().optional().nullable().or(z.literal('')),
  cityName: z.string().optional().nullable().or(z.literal('')),
  dateOfBirth: z.string().optional().nullable().or(z.literal('')),
  gender: z.nativeEnum(Gender).optional().nullable(),
  address: z.string().optional().nullable().or(z.literal('')),
  emergencyContact: z.string().optional().nullable().or(z.literal('')),
});

export const loginSchema = z.object({
  identifier: z.string().min(3, 'Phone or email is required'),
  password: z.string().min(1, 'Password is required'),
});

export const verifyOtpSchema = z.object({
  phone: z.string().min(10),
  otpCode: z.string().length(6, 'OTP must be 6 digits'),
});

export const registerClinicSchema = z.object({
  clinicName: z.string().min(2, 'Clinic name is required (min 2 characters)'),
  cityId: z.string().optional().nullable().or(z.literal('')),
  cityName: z.string().optional().nullable().or(z.literal('')),
  addressLine: z.string().min(5, 'Clinic address is required (min 5 characters)'),
  postalCode: z.string().min(4, 'Valid postal code is required'),
  clinicPhone: z.string().min(10, 'Clinic contact number must be at least 10 digits'),
  clinicEmail: z.string().email('Invalid clinic email address').optional().nullable().or(z.literal('')),
  openingTime: z.string().optional().default('08:00'),
  closingTime: z.string().optional().default('20:00'),
  servicesOffered: z.array(z.string()).optional(),
  adminFullName: z.string().min(2, 'Administrator full name is required'),
  phone: z.string().min(10, 'Admin login phone number must be at least 10 digits'),
  email: z.string().email('Valid administrator email is required'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

export const registerDoctorSchema = z.object({
  fullName: z.string().min(2, 'Doctor full name is required'),
  registrationNumber: z.string().min(3, 'Medical registration / license number is required'),
  medicalCouncil: z.string().min(2, 'Medical council authority is required (e.g. State Medical Council / NMC)'),
  qualifications: z.string().min(2, 'Medical qualifications are required (e.g. MBBS, MD)'),
  specialization: z.string().min(2, 'Medical specialization is required'),
  experienceYears: z.number().int().min(0).default(1),
  consultationFee: z.number().min(0).default(300),
  phone: z.string().min(10, 'Mobile phone number must be at least 10 digits'),
  email: z.string().email('Valid email address is required'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  bio: z.string().optional().nullable(),
  clinicId: z.string().optional().nullable(),
});

export const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').optional(),
  email: z.string().trim().email('Invalid email address').optional().nullable().or(z.literal('')),
  phone: z.string().trim().min(10, 'Phone number must be at least 10 digits').optional(),
  // Doctor profile fields
  specialization: z.string().trim().min(2, 'Specialization must be at least 2 characters').optional(),
  qualifications: z.string().trim().min(2, 'Qualifications must be at least 2 characters').optional(),
  experienceYears: z.number().int().min(0).max(70).optional(),
  consultationFee: z.number().min(0).max(50000).optional(),
  bio: z.string().trim().max(1000).optional().nullable(),
  // Clinic Staff / Clinic Admin fields
  designation: z.string().trim().min(2, 'Designation must be at least 2 characters').optional(),
  clinicPhone: z.string().trim().min(10, 'Clinic phone must be at least 10 digits').optional(),
  clinicEmail: z.string().trim().email('Invalid clinic email address').optional().nullable().or(z.literal('')),
  clinicAddressLine: z.string().trim().min(4, 'Clinic address must be at least 4 characters').optional(),
  openingTime: z.string().regex(/^\d{2}:\d{2}$/, 'Opening time must be HH:MM').optional(),
  closingTime: z.string().regex(/^\d{2}:\d{2}$/, 'Closing time must be HH:MM').optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters'),
});


