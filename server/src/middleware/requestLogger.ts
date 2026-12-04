/**
 * Redacted Request Logger Middleware
 * Safe logging that never outputs credentials, API keys, or raw repository file content.
 */

import type { NextFunction, Request, Response } from 'express';

export function requestLogger(req: Request, res: Response, next: NextFunction) {
  const start = Date.now();
  const { method, originalUrl } = req;

  res.on('finish', () => {
    const duration = Date.now() - start;
    const status = res.statusCode;
    // Safe structured log without request body secrets or headers
    console.log(`[HTTP] ${method} ${originalUrl} -> ${status} (${duration}ms)`);
  });

  next();
}
