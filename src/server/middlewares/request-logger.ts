import { Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';
import logger from '../utils/logger.js';

export interface RequestWithId extends Request {
  requestId?: string;
  user?: any;
}

export function requestLogger(req: RequestWithId, res: Response, next: NextFunction) {
  const requestId = (req.headers['x-request-id'] as string) || uuidv4();
  req.requestId = requestId;
  res.setHeader('X-Request-ID', requestId);

  const start = Date.now();

  res.on('finish', () => {
    const duration = Date.now() - start;
    const { method, originalUrl, ip } = req;
    const { statusCode } = res;

    logger.info({
      requestId,
      method,
      url: originalUrl,
      statusCode,
      durationMs: duration,
      ip,
      userAgent: req.headers['user-agent'],
    }, `${method} ${originalUrl} ${statusCode} - ${duration}ms`);
  });

  next();
}
