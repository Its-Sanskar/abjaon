import jwt from 'jsonwebtoken';
import { ENV } from '../config/env.js';
import { AuthSessionUser } from '../../shared/types.js';

export interface JwtPayload extends AuthSessionUser {
  iat?: number;
  exp?: number;
}

export function generateAccessToken(user: AuthSessionUser): string {
  return jwt.sign(user, ENV.JWT_ACCESS_SECRET, {
    expiresIn: '15m',
  });
}

export function generateRefreshToken(userId: string): string {
  return jwt.sign({ userId }, ENV.JWT_REFRESH_SECRET, {
    expiresIn: '7d',
  });
}

export function verifyAccessToken(token: string): JwtPayload | null {
  try {
    return jwt.verify(token, ENV.JWT_ACCESS_SECRET) as JwtPayload;
  } catch (error) {
    return null;
  }
}

export function verifyRefreshToken(token: string): { userId: string } | null {
  try {
    return jwt.verify(token, ENV.JWT_REFRESH_SECRET) as { userId: string };
  } catch (error) {
    return null;
  }
}
