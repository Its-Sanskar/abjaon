import prisma from '../../config/prisma.js';
import { hashPassword, verifyPassword } from '../../utils/password.util.js';
import { generateAccessToken, generateRefreshToken, verifyRefreshToken } from '../../utils/jwt.util.js';
import { UserRole } from '../../../shared/enums.js';
import { AuthSessionUser } from '../../../shared/types.js';
import { INDIAN_CITIES } from '../../../shared/indian-cities.js';

export class AuthService {
  async resolveCityId(
    cityId?: string | null,
    cityName?: string | null,
    fallbackToDefault = false
  ): Promise<string | null> {
    if (cityId && cityId.trim()) {
      return cityId.trim();
    }

    if (cityName && cityName.trim()) {
      const trimmedCityName = cityName.trim();
      const existingCity = await prisma.city.findFirst({
        where: { name: { equals: trimmedCityName, mode: 'insensitive' } },
      });
      if (existingCity) {
        return existingCity.id;
      }
      const matchedDirectoryCity = INDIAN_CITIES.find(
        (c) => c.name.toLowerCase() === trimmedCityName.toLowerCase()
      );
      const newCity = await prisma.city.create({
        data: {
          name: matchedDirectoryCity?.name || trimmedCityName,
          state: matchedDirectoryCity?.state || 'India',
          country: 'India',
        },
      });
      return newCity.id;
    }

    if (!fallbackToDefault) {
      return null;
    }

    const defaultCity = await prisma.city.findFirst();
    if (defaultCity) {
      return defaultCity.id;
    }

    const createdCity = await prisma.city.create({
      data: { name: 'Chhindwara', state: 'Madhya Pradesh', country: 'India' },
    });
    return createdCity.id;
  }

  async registerPatient(data: {
    phone: string;
    email?: string | null;
    password: string;
    fullName: string;
    cityId?: string | null;
    cityName?: string | null;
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

    const resolvedCityId = await this.resolveCityId(data.cityId, data.cityName, false);

    const patient = await prisma.patient.create({
      data: {
        userId: user.id,
        fullName: data.fullName,
        cityId: resolvedCityId,
        dateOfBirth: data.dateOfBirth || null,
        gender: (data.gender as any) || null,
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

  async login(
    identifier: string,
    password: string,
    reqMeta?: { ip?: string; userAgent?: string }
  ) {
    const rawIdentifier = identifier.trim();
    const isEmail = rawIdentifier.includes('@');
    const normalizedEmail = isEmail ? rawIdentifier.toLowerCase() : rawIdentifier;
    const clientIp = reqMeta?.ip || '127.0.0.1';
    const clientAgent = reqMeta?.userAgent || 'Unknown';

    const user = await prisma.user.findFirst({
      where: {
        OR: [{ phone: rawIdentifier }, { email: normalizedEmail }],
        deletedAt: null,
      },
      include: {
        patient: true,
        doctor: true,
        clinicStaff: {
          include: {
            clinic: {
              include: {
                city: true,
              },
            },
          },
        },
      },
    });

    if (!user) {
      // Mitigate timing enumeration attacks: perform constant-time dummy bcrypt check
      await verifyPassword(
        password,
        '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy'
      );

      // Audit log failed login attempt
      try {
        await prisma.auditLog.create({
          data: {
            actorRole: 'ANONYMOUS',
            ipAddress: clientIp,
            userAgent: clientAgent,
            resourceType: 'AUTH',
            resourceId: rawIdentifier.slice(0, 36),
            actionType: 'LOGIN_FAILED',
            description: 'Failed login attempt - account not found',
            metadataJson: {
              reason: 'INVALID_CREDENTIALS',
              attemptedAt: new Date().toISOString(),
            },
          },
        });
      } catch (e) {
        // Audit log failures should not block auth flow
      }

      const error: any = new Error('Invalid credentials provided.');
      error.code = 'INVALID_CREDENTIALS';
      error.statusCode = 401;
      throw error;
    }

    const isMatch = await verifyPassword(password, user.passwordHash);
    if (!isMatch) {
      try {
        await prisma.auditLog.create({
          data: {
            actorUserId: user.id,
            actorRole: user.role,
            ipAddress: clientIp,
            userAgent: clientAgent,
            resourceType: 'AUTH',
            resourceId: user.id,
            actionType: 'LOGIN_FAILED',
            description: 'Failed login attempt - invalid password',
            metadataJson: {
              reason: 'INVALID_CREDENTIALS',
              attemptedAt: new Date().toISOString(),
            },
          },
        });
      } catch (e) {}

      const error: any = new Error('Invalid credentials provided.');
      error.code = 'INVALID_CREDENTIALS';
      error.statusCode = 401;
      throw error;
    }

    const buildApplicationDetails = (appStatus: 'PENDING_VERIFICATION' | 'REJECTED') => {
      if (user.role === UserRole.DOCTOR && user.doctor) {
        return {
          status: appStatus,
          applicationType: 'DOCTOR',
          email: user.email,
          phone: user.phone,
          submittedAt: user.createdAt,
          doctorName: user.doctor.fullName,
          registrationNumber: user.doctor.registrationNumber,
          medicalCouncil: user.doctor.medicalCouncil,
          specialization: user.doctor.specialization,
          qualifications: user.doctor.qualifications,
        };
      }
      if (user.clinicStaff?.clinic) {
        return {
          status: appStatus,
          applicationType: 'CLINIC',
          email: user.email,
          phone: user.phone,
          submittedAt: user.createdAt,
          clinicName: user.clinicStaff.clinic.name,
          clinicCode: user.clinicStaff.clinic.clinicCode,
          cityName: user.clinicStaff.clinic.city?.name || 'Assigned Hub',
          adminFullName: user.clinicStaff.fullName,
        };
      }
      return undefined;
    };

    // Check account status
    if (user.status === 'PENDING_VERIFICATION') {
      try {
        await prisma.auditLog.create({
          data: {
            actorUserId: user.id,
            actorRole: user.role,
            ipAddress: clientIp,
            userAgent: clientAgent,
            resourceType: 'AUTH',
            resourceId: user.id,
            actionType: 'LOGIN_BLOCKED_PENDING',
            description: `Blocked login attempt: ${user.role} registration is pending admin approval`,
            metadataJson: {
              status: user.status,
              role: user.role,
              attemptedAt: new Date().toISOString(),
            },
          },
        });
      } catch (e) {}

      const message =
        user.role === UserRole.DOCTOR
          ? 'Your Doctor registration is pending medical license verification and approval by the Master Administrator. You will gain access to the Doctor Console once approved.'
          : 'Your Clinic Partner application is pending approval by the Master Administrator. You will gain access once verified and approved.';

      const error: any = new Error(message);
      error.code = 'PENDING_ADMIN_APPROVAL';
      error.statusCode = 403;
      error.details = buildApplicationDetails('PENDING_VERIFICATION');
      throw error;
    }

    if (user.status === 'SUSPENDED' || user.status === 'INACTIVE') {
      try {
        await prisma.auditLog.create({
          data: {
            actorUserId: user.id,
            actorRole: user.role,
            ipAddress: clientIp,
            userAgent: clientAgent,
            resourceType: 'AUTH',
            resourceId: user.id,
            actionType: 'LOGIN_BLOCKED',
            description: `Blocked login attempt on ${user.status} account`,
            metadataJson: {
              status: user.status,
              attemptedAt: new Date().toISOString(),
            },
          },
        });
      } catch (e) {}

      const error: any = new Error('This account has been deactivated or suspended. Please contact clinic administration.');
      error.code = 'ACCOUNT_DISABLED';
      error.statusCode = 403;
      error.details = buildApplicationDetails('REJECTED');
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

    // Audit log successful authentication
    try {
      await prisma.auditLog.create({
        data: {
          actorUserId: user.id,
          actorRole: user.role,
          ipAddress: clientIp,
          userAgent: clientAgent,
          resourceType: 'AUTH',
          resourceId: user.id,
          actionType: 'LOGIN_SUCCESS',
          description: `User authenticated successfully with role ${user.role}`,
          metadataJson: {
            role: user.role,
            timestamp: new Date().toISOString(),
          },
        },
      });
    } catch (e) {}

    return {
      user: sessionUser,
      accessToken,
      refreshToken,
    };
  }

  async refreshAccessToken(refreshToken: string) {
    const payload = verifyRefreshToken(refreshToken);
    if (!payload?.userId) {
      const error: any = new Error('Refresh token is invalid or expired.');
      error.code = 'INVALID_REFRESH_TOKEN';
      error.statusCode = 401;
      throw error;
    }

    const user = await prisma.user.findFirst({
      where: {
        id: payload.userId,
        deletedAt: null,
        status: 'ACTIVE',
      },
      include: {
        patient: true,
        doctor: true,
        clinicStaff: true,
      },
    });

    if (!user) {
      const error: any = new Error('User account is no longer active.');
      error.code = 'UNAUTHORIZED';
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
    return { accessToken, user: sessionUser };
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

  async registerClinicPartner(data: {
    clinicName: string;
    cityId?: string | null;
    cityName?: string | null;
    addressLine: string;
    postalCode: string;
    clinicPhone: string;
    clinicEmail?: string | null;
    openingTime?: string;
    closingTime?: string;
    servicesOffered?: string[];
    adminFullName: string;
    phone: string;
    email: string;
    password: string;
  }) {
    const normalizedEmail = data.email.trim().toLowerCase();
    const phone = data.phone.trim();

    // 1. Check if user credentials already exist
    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [{ phone }, { email: normalizedEmail }],
      },
    });

    if (existingUser) {
      const error: any = new Error('An account with this phone number or email already exists.');
      error.code = 'USER_ALREADY_EXISTS';
      error.statusCode = 409;
      throw error;
    }

    // 2. Resolve city
    const targetCityId = (await this.resolveCityId(data.cityId, data.cityName, true)) as string;

    // 3. Generate unique clinicCode
    const city = await prisma.city.findUnique({ where: { id: targetCityId } });
    const cityPrefix = (city?.name || 'CLN').slice(0, 3).toUpperCase();
    const randomSuffix = Math.floor(100 + Math.random() * 900);
    const clinicCode = `CLN-${cityPrefix}-${randomSuffix}`;

    // 4. Create Clinic (Pending Admin Verification)
    const clinic = await prisma.clinic.create({
      data: {
        cityId: targetCityId,
        name: data.clinicName.trim(),
        clinicCode,
        addressLine: data.addressLine.trim(),
        postalCode: data.postalCode.trim(),
        phone: data.clinicPhone.trim(),
        email: data.clinicEmail ? data.clinicEmail.trim().toLowerCase() : normalizedEmail,
        openingTime: data.openingTime || '08:00',
        closingTime: data.closingTime || '20:00',
        servicesOffered: data.servicesOffered || [
          'General Medicine',
          'Telehealth Video Consultations',
          'Pathology Sample Collection',
          'Vitals Assessment',
        ],
        isVerified: false, // Requires Master Admin Approval
        isActive: false,   // Inactive until approved
      },
      include: {
        city: true,
      },
    });

    // 5. Create User (Status: PENDING_VERIFICATION)
    const passwordHash = await hashPassword(data.password);
    const user = await prisma.user.create({
      data: {
        phone,
        email: normalizedEmail,
        passwordHash,
        role: UserRole.CLINIC_ADMIN,
        status: 'PENDING_VERIFICATION', // Inactive until approved
        isPhoneVerified: false,
        isEmailVerified: false,
      },
    });

    // 6. Create ClinicStaff entry
    const staff = await prisma.clinicStaff.create({
      data: {
        userId: user.id,
        clinicId: clinic.id,
        fullName: data.adminFullName.trim(),
        designation: 'CHIEF_CLINIC_ADMINISTRATOR',
      },
    });

    // 7. Security Audit Log
    try {
      await prisma.auditLog.create({
        data: {
          actorUserId: user.id,
          actorRole: user.role,
          ipAddress: '127.0.0.1',
          resourceType: 'CLINIC',
          resourceId: clinic.id,
          actionType: 'CLINIC_PARTNER_APPLICATION',
          description: `New clinic partner application submitted: "${clinic.name}" (${clinic.clinicCode}) - awaiting admin approval`,
          metadataJson: {
            clinicId: clinic.id,
            clinicCode: clinic.clinicCode,
            applicantName: data.adminFullName,
            phone,
            email: normalizedEmail,
          },
        },
      });
    } catch (e) {}

    return {
      clinic: {
        id: clinic.id,
        name: clinic.name,
        clinicCode: clinic.clinicCode,
        cityName: clinic.city.name,
        isVerified: clinic.isVerified,
        isActive: clinic.isActive,
      },
      adminUser: {
        id: user.id,
        fullName: staff.fullName,
        email: user.email,
        phone: user.phone,
        status: user.status,
      },
      message:
        'Clinic partner application submitted successfully! Your clinic dashboard will become available upon approval by the Master Administrator.',
    };
  }

  async registerDoctor(data: {
    fullName: string;
    registrationNumber: string;
    medicalCouncil: string;
    qualifications: string;
    specialization: string;
    experienceYears?: number;
    consultationFee?: number;
    phone: string;
    email: string;
    password: string;
    bio?: string | null;
    clinicId?: string | null;
  }) {
    const phone = data.phone.trim();
    const normalizedEmail = data.email.trim().toLowerCase();
    const regNum = data.registrationNumber.trim().toUpperCase();

    // 1. Check existing user by phone or email
    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [{ phone }, { email: normalizedEmail }],
        deletedAt: null,
      },
    });

    if (existingUser) {
      const error: any = new Error(
        existingUser.email === normalizedEmail
          ? 'An account with this email address already exists.'
          : 'An account with this phone number already exists.'
      );
      error.code = 'USER_ALREADY_EXISTS';
      error.statusCode = 409;
      throw error;
    }

    // 2. Check unique doctor registration / license number
    const existingDoctor = await prisma.doctor.findFirst({
      where: {
        registrationNumber: { equals: regNum, mode: 'insensitive' },
      },
    });

    if (existingDoctor) {
      const error: any = new Error(
        `A doctor with registration/license number "${regNum}" is already registered in the system.`
      );
      error.code = 'REGISTRATION_NUMBER_EXISTS';
      error.statusCode = 409;
      throw error;
    }

    // 3. Create User record (Status: PENDING_VERIFICATION)
    const passwordHash = await hashPassword(data.password);
    const user = await prisma.user.create({
      data: {
        phone,
        email: normalizedEmail,
        passwordHash,
        role: UserRole.DOCTOR,
        status: 'PENDING_VERIFICATION', // Requires Master Admin Approval
        isPhoneVerified: false,
        isEmailVerified: false,
      },
    });

    // 4. Create Doctor profile record (isVerified: false, isActive: false)
    const doctor = await prisma.doctor.create({
      data: {
        userId: user.id,
        fullName: data.fullName.trim(),
        registrationNumber: regNum,
        medicalCouncil: data.medicalCouncil.trim(),
        qualifications: data.qualifications.trim(),
        specialization: data.specialization.trim(),
        experienceYears: Number(data.experienceYears) || 0,
        consultationFee: Number(data.consultationFee) || 0,
        bio: data.bio?.trim() || null,
        isVerified: false, // Requires Master Admin Approval
        isActive: false,   // Inactive until verified
      },
    });

    // 5. Optionally associate with clinic
    let targetClinicId = data.clinicId;
    if (!targetClinicId) {
      const defaultClinic = await prisma.clinic.findFirst({
        where: { isActive: true, isVerified: true, deletedAt: null },
      });
      if (defaultClinic) {
        targetClinicId = defaultClinic.id;
      }
    }

    if (targetClinicId) {
      await prisma.doctorClinicAssociation.create({
        data: {
          doctorId: doctor.id,
          clinicId: targetClinicId,
          isActive: false, // Inactive until approved
        },
      });
    }

    // 6. Security Audit Log
    try {
      await prisma.auditLog.create({
        data: {
          actorUserId: user.id,
          actorRole: user.role,
          ipAddress: '127.0.0.1',
          resourceType: 'DOCTOR',
          resourceId: doctor.id,
          actionType: 'DOCTOR_REGISTRATION_SUBMITTED',
          description: `Doctor application submitted: "Dr. ${doctor.fullName}" (${doctor.specialization}, Reg #${doctor.registrationNumber}) - awaiting admin approval`,
          metadataJson: {
            doctorId: doctor.id,
            fullName: doctor.fullName,
            registrationNumber: doctor.registrationNumber,
            medicalCouncil: doctor.medicalCouncil,
            specialization: doctor.specialization,
            phone,
            email: normalizedEmail,
          },
        },
      });
    } catch (e) {}

    return {
      doctor: {
        id: doctor.id,
        fullName: doctor.fullName,
        registrationNumber: doctor.registrationNumber,
        specialization: doctor.specialization,
        isVerified: doctor.isVerified,
        isActive: doctor.isActive,
      },
      user: {
        id: user.id,
        email: user.email,
        phone: user.phone,
        status: user.status,
      },
      message:
        'Doctor registration submitted successfully! Your medical license credentials will be verified by the Master Administrator before account activation.',
    };
  }
}

export const authService = new AuthService();
