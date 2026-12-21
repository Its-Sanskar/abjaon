import { Request, Response, NextFunction } from 'express';
import { authService } from './auth.service.js';
import {
  registerPatientSchema,
  loginSchema,
  verifyOtpSchema,
  registerClinicSchema,
  registerDoctorSchema,
  updateProfileSchema,
  changePasswordSchema,
} from './auth.schemas.js';
import { sendSuccess, sendError } from '../../utils/response.util.js';
import { RequestWithId } from '../../middlewares/request-logger.js';
import prisma from '../../config/prisma.js';
import { INDIAN_CITIES } from '../../../shared/indian-cities.js';

export class AuthController {
  async register(req: Request, res: Response, next: NextFunction) {
    try {
      const validated = registerPatientSchema.parse(req.body);
      const result = await authService.registerPatient(validated);

      // Set refresh token in secure HTTP-only cookie
      res.cookie('refreshToken', result.refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });

      return sendSuccess(res, result, 201);
    } catch (error) {
      next(error);
    }
  }

  async login(req: Request, res: Response, next: NextFunction) {
    try {
      const validated = loginSchema.parse(req.body);
      const ip =
        (typeof req.headers['x-forwarded-for'] === 'string'
          ? req.headers['x-forwarded-for'].split(',')[0].trim()
          : '') ||
        req.ip ||
        req.socket.remoteAddress ||
        '127.0.0.1';
      const userAgent = (req.headers['user-agent'] as string) || 'Unknown';

      const result = await authService.login(validated.identifier, validated.password, {
        ip,
        userAgent,
      });

      // Set refresh token in secure HTTP-only cookie
      res.cookie('refreshToken', result.refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        path: '/',
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });

      // Set access token in secure HTTP-only cookie
      res.cookie('accessToken', result.accessToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
        maxAge: 15 * 60 * 1000,
      });

      return sendSuccess(res, result, 200);
    } catch (error) {
      next(error);
    }
  }

  async getMe(req: RequestWithId, res: Response, next: NextFunction) {
    try {
      if (!req.user) {
        return sendError(res, 'UNAUTHORIZED', 'Not authenticated', 401);
      }
      const context = await authService.getSessionContext(req.user.userId);
      return sendSuccess(res, context, 200);
    } catch (error) {
      next(error);
    }
  }

  async updateProfile(req: RequestWithId, res: Response, next: NextFunction) {
    try {
      if (!req.user) {
        return sendError(res, 'UNAUTHORIZED', 'Not authenticated', 401);
      }
      const validated = updateProfileSchema.parse(req.body);
      const context = await authService.updateProfile(req.user.userId, validated, {
        ip: req.ip,
        userAgent: req.headers['user-agent'],
      });
      return sendSuccess(res, context, 200);
    } catch (error) {
      next(error);
    }
  }

  async changePassword(req: RequestWithId, res: Response, next: NextFunction) {
    try {
      if (!req.user) {
        return sendError(res, 'UNAUTHORIZED', 'Not authenticated', 401);
      }
      const validated = changePasswordSchema.parse(req.body);
      const result = await authService.changePassword(
        req.user.userId,
        validated.currentPassword,
        validated.newPassword,
        {
          ip: req.ip,
          userAgent: req.headers['user-agent'],
        }
      );
      return sendSuccess(res, result, 200);
    } catch (error) {
      next(error);
    }
  }

  async verifyOtp(req: Request, res: Response, next: NextFunction) {
    try {
      const validated = verifyOtpSchema.parse(req.body);
      // In dev mode, accept 123456 as valid OTP
      if (validated.otpCode === '123456') {
        return sendSuccess(res, { verified: true, message: 'OTP verified successfully.' }, 200);
      }
      return sendError(res, 'INVALID_OTP', 'The entered OTP is incorrect.', 400);
    } catch (error) {
      next(error);
    }
  }

  async registerClinic(req: Request, res: Response, next: NextFunction) {
    try {
      const validated = registerClinicSchema.parse(req.body);
      const result = await authService.registerClinicPartner(validated);
      return sendSuccess(res, result, 201);
    } catch (error) {
      next(error);
    }
  }

  async registerDoctor(req: Request, res: Response, next: NextFunction) {
    try {
      const validated = registerDoctorSchema.parse(req.body);
      const result = await authService.registerDoctor(validated);
      return sendSuccess(res, result, 201);
    } catch (error) {
      next(error);
    }
  }

  async getCities(req: Request, res: Response, next: NextFunction) {
    try {
      const dbCities = await prisma.city.findMany({
        orderBy: { name: 'asc' },
        select: { id: true, name: true, state: true },
      });

      const byName = new Map<string, { id: string; name: string; state: string }>();
      for (const c of dbCities) {
        byName.set(c.name.toLowerCase(), c);
      }
      for (const entry of INDIAN_CITIES) {
        const key = entry.name.toLowerCase();
        if (!byName.has(key)) {
          byName.set(key, { id: '', name: entry.name, state: entry.state });
        }
      }

      const merged = Array.from(byName.values()).sort((a, b) => a.name.localeCompare(b.name));
      return sendSuccess(res, merged);
    } catch (error) {
      next(error);
    }
  }

  async refresh(req: Request, res: Response, next: NextFunction) {
    try {
      const refreshToken = req.cookies?.refreshToken;
      if (!refreshToken) {
        return sendError(res, 'UNAUTHORIZED', 'Refresh token missing.', 401);
      }
      const result = await authService.refreshAccessToken(refreshToken);

      res.cookie('accessToken', result.accessToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
        maxAge: 15 * 60 * 1000,
      });

      return sendSuccess(res, result, 200);
    } catch (error) {
      next(error);
    }
  }

  async logout(req: Request, res: Response, next: NextFunction) {
    try {
      res.clearCookie('refreshToken', { path: '/' });
      res.clearCookie('accessToken', { path: '/' });
      return sendSuccess(res, { message: 'Logged out successfully.' }, 200);
    } catch (error) {
      next(error);
    }
  }
}

export const authController = new AuthController();
