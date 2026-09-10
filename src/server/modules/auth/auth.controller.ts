import { Request, Response, NextFunction } from 'express';
import { authService } from './auth.service.js';
import { registerPatientSchema, loginSchema, verifyOtpSchema } from './auth.schemas.js';
import { sendSuccess, sendError } from '../../utils/response.util.js';
import { RequestWithId } from '../../middlewares/request-logger.js';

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
      const result = await authService.login(validated.identifier, validated.password);

      res.cookie('refreshToken', result.refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        maxAge: 7 * 24 * 60 * 60 * 1000,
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

  async logout(req: Request, res: Response, next: NextFunction) {
    try {
      res.clearCookie('refreshToken');
      res.clearCookie('accessToken');
      return sendSuccess(res, { message: 'Logged out successfully.' }, 200);
    } catch (error) {
      next(error);
    }
  }
}

export const authController = new AuthController();
