/**
 * Health Check Routes
 * GET /api/v1/health
 */

import { Router } from 'express';
import { config } from '../config/env.ts';
import { defaultLLMProvider } from '../llm/index.ts';

export const healthRouter = Router();

healthRouter.get('/', async (_req, res) => {
  const status = await defaultLLMProvider.getStatus();

  res.status(200).json({
    status: 'ok',
    service: 'repogenie-intelligence-backend',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
    llm: {
      provider: status.provider,
      configuredModel: status.configuredModel,
      activeModel: status.configuredModel,
      fallbackModel: status.fallbackModel,
      isHealthy: status.available && status.modelInstalled,
      installedModels: status.installedModels,
      contextWindow: config.ollama.numCtx,
    },
  });
});
