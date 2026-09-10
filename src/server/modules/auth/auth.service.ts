import prisma from '../../config/prisma.js';
import { hashPassword, verifyPassword } from '../../utils/password.util.js';
import { generateAccessToken, generateRefreshToken } from '../../utils/jwt.util.js';
import { UserRole } from '../../../shared/enums.js';
import { AuthSessionUser } from '../../../shared/types.js';

export class AuthService {
  async registerPatient(data: {
    phone: string;
    email?: string | null;
    password: string;
    fullName: string;
    cityId?: string | null;
    dateOfBirth?: string | null;
    gender?: string | null;
    address?: string | null;
    emergencyContact?: string | null;
  }) {
    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [
          { phone: data.phone },
          ...(data.email ? [{ email: data.email }] : []),
        ],
      },
    });

    if (existingUser) {
      const error: any = new Error('An account with this phone number or email already exists.');
      error.code = 'USER_ALREADY_EXISTS';
      error.statusCode = 409;
      throw error;
    }

    const passwordHash = await hashPassword(data.password);

    const user = await prisma.user.create({
      data: {
        phone: data.phone,
        email: data.email || null,
        passwordHash,
        role: UserRole.PATIENT,
        status: 'ACTIVE',
        isPhoneVerified: true, // Auto-verify for development
      },
    });

    const patient = await prisma.patient.create({
      data: {
        userId: user.id,
        fullName: data.fullName,
        cityId: data.cityId || null,
        dateOfBirth: data.dateOfBirth || null,
        gender: data.gender || null,
        address: data.address || null,
        emergencyContact: data.emergencyContact || null,
      },
    });

    const sessionUser: AuthSessionUser = {
      userId: user.id,
      phone: user.phone,
      email: user.email,
      role: user.role as UserRole,
      patientId: patient.id,
      fullName: patient.fullName,
    };

    const accessToken = generateAccessToken(sessionUser);
    const refreshToken = generateRefreshToken(user.id);

    return {
      user: sessionUser,
      accessToken,
      refreshToken,
      patient,
    };
  }

  async login(identifier: string, password: string) {
    const user = await prisma.user.findFirst({
      where: {
        OR: [{ phone: identifier }, { email: identifier }],
        deletedAt: null,
      },
      include: {
        patient: true,
        doctor: true,
        clinicStaff: {
          include: {
            clinic: true,
          },
        },
      },
    });

    if (!user) {
      const error: any = new Error('Invalid credentials provided.');
      error.code = 'INVALID_CREDENTIALS';
      error.statusCode = 401;
      throw error;
    }

    const isMatch = await verifyPassword(password, user.passwordHash);
    if (!isMatch) {
      const error: any = new Error('Invalid credentials provided.');
      error.code = 'INVALID_CREDENTIALS';
      error.statusCode = 401;
      throw error;
    }

    let fullName = 'System Administrator';
    let patientId: string | undefined;
    let doctorId: string | undefined;
    let clinicId: string | undefined;

    if (user.patient) {
      fullName = user.patient.fullName;
      patientId = user.patient.id;
    } else if (user.doctor) {
      fullName = user.doctor.fullName;
      doctorId = user.doctor.id;
    } else if (user.clinicStaff) {
      fullName = user.clinicStaff.fullName;
      clinicId = user.clinicStaff.clinicId;
    }

    const sessionUser: AuthSessionUser = {
      userId: user.id,
      phone: user.phone,
      email: user.email,
      role: user.role as UserRole,
      patientId,
      doctorId,
      clinicId,
      fullName,
    };

    const accessToken = generateAccessToken(sessionUser);
    const refreshToken = generateRefreshToken(user.id);

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    return {
      user: sessionUser,
      accessToken,
      refreshToken,
    };
  }

  async getSessionContext(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        patient: true,
        doctor: true,
        clinicStaff: {
          include: { clinic: true },
        },
      },
    });

    if (!user) {
      const error: any = new Error('User not found.');
      error.code = 'USER_NOT_FOUND';
      error.statusCode = 404;
      throw error;
    }

    let fullName = 'System Administrator';
    let patientId: string | undefined;
    let doctorId: string | undefined;
    let clinicId: string | undefined;
    let extraData: any = {};

    if (user.patient) {
      fullName = user.patient.fullName;
      patientId = user.patient.id;
      extraData = { patient: user.patient };
    } else if (user.doctor) {
      fullName = user.doctor.fullName;
      doctorId = user.doctor.id;
      extraData = { doctor: user.doctor };
    } else if (user.clinicStaff) {
      fullName = user.clinicStaff.fullName;
      clinicId = user.clinicStaff.clinicId;
      extraData = {
        clinicStaff: user.clinicStaff,
        clinic: user.clinicStaff.clinic,
      };
    }

    const sessionUser: AuthSessionUser = {
      userId: user.id,
      phone: user.phone,
      email: user.email,
      role: user.role as UserRole,
      patientId,
      doctorId,
      clinicId,
      fullName,
    };

    return {
      user: sessionUser,
      ...extraData,
    };
  }
}

export const authService = new AuthService();
