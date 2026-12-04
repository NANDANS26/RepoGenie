/**
 * Central Error Handler Middleware
 * Normalizes backend error responses into consistent machine-readable codes.
 */

import type { NextFunction, Request, Response } from 'express';

interface AppError extends Error {
  status?: number;
  code?: string;
  resetTime?: string;
}

// Express requires 4 arguments to recognize an error-handling middleware
export function errorHandler(
  err: AppError,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  const status = err.status || (err.code === 'REPOSITORY_NOT_FOUND' ? 404 : 500);
  const code = err.code || 'INTERNAL_ERROR';
  const message = err.message || 'An unexpected error occurred';

  // Log error message safely
  console.error(`[Error] ${code} (${status}): ${message}`);

  res.status(status).json({
    success: false,
    error: message,
    code,
    ...(err.resetTime ? { resetTime: err.resetTime } : {}),
  });
}
