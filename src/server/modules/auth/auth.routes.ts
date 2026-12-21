import { Router } from 'express';
import { authController } from './auth.controller.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import {
  authLoginLimiter,
  authRegisterLimiter,
  authOtpLimiter,
} from '../../middlewares/rate-limiter.middleware.js';

export const authRoutes = Router();

authRoutes.get('/cities', authController.getCities);
authRoutes.post('/register', authRegisterLimiter, authController.register);
authRoutes.post('/register-clinic', authRegisterLimiter, authController.registerClinic);
authRoutes.post('/register-doctor', authRegisterLimiter, authController.registerDoctor);
authRoutes.post('/login', authLoginLimiter, authController.login);
authRoutes.post('/verify-otp', authOtpLimiter, authController.verifyOtp);
authRoutes.get('/me', authenticate, authController.getMe);
authRoutes.put('/profile', authenticate, authController.updateProfile);
authRoutes.post('/change-password', authenticate, authController.changePassword);
authRoutes.post('/refresh', authController.refresh);
authRoutes.post('/logout', authController.logout);

