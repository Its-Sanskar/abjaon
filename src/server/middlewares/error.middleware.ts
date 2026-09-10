import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { sendError } from '../utils/response.util.js';
import logger from '../utils/logger.js';

export function errorHandler(
  err: any,
  req: Request,
  res: Response,
  next: NextFunction
) {
  const requestId = (req as any).requestId;

  if (err instanceof ZodError) {
    logger.warn({ requestId, issues: err.issues }, 'Input validation error');
    return sendError(
      res,
      'VALIDATION_ERROR',
      'One or more input fields failed validation.',
      400,
      err.issues.map((i) => ({ field: i.path.join('.'), message: i.message }))
    );
  }

  // Handle specific known business errors
  if (err.statusCode && err.code) {
    logger.warn({ requestId, code: err.code, message: err.message }, 'Application error');
    return sendError(res, err.code, err.message, err.statusCode, err.details);
  }

  // Log uncaught errors internally with full stack
  logger.error({ requestId, err: err.stack || err }, 'Unhandled server error');

  // Return clean, secure error envelope to client
  return sendError(
    res,
    'INTERNAL_SERVER_ERROR',
    process.env.NODE_ENV === 'production'
      ? 'An unexpected error occurred while processing your request.'
      : err.message || 'Internal server error',
    500
  );
}
