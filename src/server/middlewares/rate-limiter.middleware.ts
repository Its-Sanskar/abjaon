import { Request, Response, NextFunction } from 'express';
import { sendError } from '../utils/response.util.js';

interface RateLimitStoreEntry {
  count: number;
  resetTime: number;
}

interface RateLimitOptions {
  windowMs: number;
  max: number;
  message?: string;
  skipInTests?: boolean;
  keyGenerator?: (req: Request) => string;
}

export function createRateLimiter(options: RateLimitOptions) {
  const {
    windowMs,
    max,
    message = 'Too many requests. Please try again later.',
    skipInTests = true,
    keyGenerator = (req: Request) => {
      const forwarded = req.headers['x-forwarded-for'];
      const ip =
        (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : '') ||
        req.ip ||
        req.socket.remoteAddress ||
        'unknown';
      return ip;
    },
  } = options;

  const hits = new Map<string, RateLimitStoreEntry>();

  // Cleanup expired entries periodically
  const interval = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits.entries()) {
      if (now > entry.resetTime) {
        hits.delete(key);
      }
    }
  }, 5 * 60 * 1000);

  if (interval.unref) {
    interval.unref();
  }

  return (req: Request, res: Response, next: NextFunction) => {
    if (skipInTests && (process.env.NODE_ENV === 'test' || process.env.VITEST === 'true')) {
      return next();
    }

    const key = keyGenerator(req);
    const now = Date.now();
    let record = hits.get(key);

    if (!record || now > record.resetTime) {
      record = { count: 1, resetTime: now + windowMs };
      hits.set(key, record);
    } else {
      record.count += 1;
    }

    const remaining = Math.max(0, max - record.count);
    const resetSeconds = Math.ceil((record.resetTime - now) / 1000);

    res.setHeader('X-RateLimit-Limit', max.toString());
    res.setHeader('X-RateLimit-Remaining', remaining.toString());
    res.setHeader('X-RateLimit-Reset', Math.ceil(record.resetTime / 1000).toString());

    if (record.count > max) {
      res.setHeader('Retry-After', resetSeconds.toString());
      return sendError(res, 'TOO_MANY_REQUESTS', message, 429);
    }

    next();
  };
}

// 10 login attempts per 15 minutes per IP
export const authLoginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Too many login attempts. For security reasons, please try again in 15 minutes.',
});

// 15 registration attempts per hour per IP
export const authRegisterLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: 15,
  message: 'Too many account registrations from this network. Please try again later.',
});

// 5 OTP verification attempts per 10 minutes per IP
export const authOtpLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 5,
  message: 'Too many OTP verification attempts. Please request a new OTP.',
});
