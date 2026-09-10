import { Response, NextFunction } from 'express';
import { RequestWithId } from './request-logger.js';
import { verifyAccessToken } from '../utils/jwt.util.js';
import { sendError } from '../utils/response.util.js';

export function authenticate(
  req: RequestWithId,
  res: Response,
  next: NextFunction
) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    // Check if token is in cookie
    const cookieToken = req.cookies?.accessToken;
    if (!cookieToken) {
      return sendError(res, 'UNAUTHORIZED', 'Authentication token is missing or invalid.', 401);
    }
    const payload = verifyAccessToken(cookieToken);
    if (!payload) {
      return sendError(res, 'TOKEN_EXPIRED', 'Session expired. Please log in again.', 401);
    }
    req.user = payload;
    return next();
  }

  const token = authHeader.split(' ')[1];
  const payload = verifyAccessToken(token);

  if (!payload) {
    return sendError(res, 'TOKEN_EXPIRED', 'Session expired or token invalid. Please log in again.', 401);
  }

  req.user = payload;
  next();
}
