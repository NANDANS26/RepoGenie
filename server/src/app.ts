/**
 * Express Application Setup
 * Local-First, Security-Hardened API Server & Production Single-Command Runtime.
 */

import { existsSync } from 'fs';
import { join } from 'path';
import cors from 'cors';
import express from 'express';
import { config } from './config/env.ts';
import { errorHandler } from './middleware/errorHandler.ts';
import { requestLogger } from './middleware/requestLogger.ts';
import { analysisRouter } from './routes/analysis.ts';
import { evidenceRouter } from './routes/evidence.ts';
import { healthRouter } from './routes/health.ts';
import { historyRouter } from './routes/history.ts';
import { llmRouter } from './routes/llm.ts';
import { repoRouter } from './routes/repo.ts';
import { reportsRouter } from './routes/reports.ts';

export function createApp() {
  const app = express();

  // Security Response Headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // 1. Host Header Validation Middleware (DNS Rebinding & Host Injection Protection)
  app.use((req, res, next) => {
    const host = req.headers.host || '';
    const cleanHost = host.split(':')[0].toLowerCase();
    const allowedHosts = new Set(['127.0.0.1', 'localhost', '0.0.0.0']);

    // Allow configured host if specified
    if (config.host) {
      allowedHosts.add(config.host.toLowerCase());
    }

    if (!allowedHosts.has(cleanHost) && process.env.NODE_ENV === 'production') {
      res.status(403).json({
        success: false,
        error: 'Forbidden: Invalid or unauthorized Host header.',
      });
      return;
    }
    next();
  });

  // 2. Strict CORS Configuration
  const allowedOrigins = new Set([
    config.frontendOrigin,
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    `http://localhost:${config.port}`,
    `http://127.0.0.1:${config.port}`,
  ]);

  app.use(
    cors({
      origin: (origin, callback) => {
        // Allow requests with no origin (like mobile apps, curl, or same-origin SPA)
        if (!origin || allowedOrigins.has(origin)) {
          callback(null, true);
        } else {
          callback(new Error('Blocked by CORS policy.'));
        }
      },
      methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      credentials: true,
    })
  );

  // 3. Body Parsing & Logging
  app.use(express.json({ limit: '10mb' }));
  app.use(requestLogger);

  // 4. Versioned API Routes
  app.use('/api/v1/health', healthRouter);
  app.use('/api/v1/llm', llmRouter);
  app.use('/api/v1/repo', repoRouter);
  app.use('/api/v1/evidence', evidenceRouter);
  app.use('/api/v1/analysis', analysisRouter);
  app.use('/api/v1/reports', reportsRouter);
  app.use('/api/v1/history', historyRouter);

  // 5. Production Static Asset Serving & SPA Fallback
  const distPath = join(process.cwd(), 'dist');
  if (existsSync(distPath)) {
    app.use(express.static(distPath));

    // Client-side SPA routing fallback for non-API routes
    app.use((req, res, next) => {
      if (req.method === 'GET' && !req.path.startsWith('/api/')) {
        return res.sendFile(join(distPath, 'index.html'));
      }
      next();
    });
  }

  // API 404 Handler (ensures /api/* never returns HTML)
  app.use('/api', (req, res) => {
    res.status(404).json({
      success: false,
      error: `API endpoint not found: ${req.method} ${req.originalUrl}`,
      code: 'NOT_FOUND',
    });
  });

  // 6. Central Error Handler
  app.use(errorHandler);

  return app;
}
