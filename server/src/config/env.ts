import { existsSync } from 'fs';
import { resolve } from 'path';

/**
 * Server Configuration & Environment Variable Validator
 * Ensures all required environment variables are validated at startup without leaking secrets.
 */

// Automatically load local .env file in Node 20+ environments if present
if (typeof process.loadEnvFile === 'function') {
  try {
    const envPath = resolve(process.cwd(), '.env');
    if (existsSync(envPath)) {
      process.loadEnvFile(envPath);
    }
  } catch {
    // Gracefully ignore missing or unparseable .env
  }
}

export interface ServerConfig {
  port: number;
  host: string;
  nodeEnv: string;
  frontendOrigin: string;

  ollama: {
    baseUrl: string;
    model: string;
    fallbackModel?: string;
    numCtx: number;
    numPredict: number;
    temperature: number;
    timeoutMs: number;
    keepAlive: string;
  };

  github: {
    token?: string;
  };

  ingestion: {
    maxTreeItems: number;
    maxFileBytes: number;
    maxSelectedFiles: number;
    concurrencyLimit: number;
    cacheTtlMs: number;
  };

  logLevel: string;
}

export function loadConfig(env = process.env): ServerConfig {
  const port = parseInt(env.PORT || '3001', 10);
  const host = env.HOST || '127.0.0.1';
  const nodeEnv = env.NODE_ENV || 'development';
  const frontendOrigin = env.FRONTEND_ORIGIN || 'http://localhost:3000';

  const ollamaBaseUrl = env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434';
  const ollamaModel = env.OLLAMA_MODEL || 'qwen3.5:4b';
  const rawFallback = env.OLLAMA_FALLBACK_MODEL ? env.OLLAMA_FALLBACK_MODEL.trim() : '';
  const ollamaFallbackModel =
    rawFallback && rawFallback !== ollamaModel && rawFallback.toLowerCase() !== 'none'
      ? rawFallback
      : undefined;
  const ollamaNumCtx = parseInt(env.OLLAMA_NUM_CTX || '8192', 10);
  const ollamaNumPredict = parseInt(env.OLLAMA_NUM_PREDICT || '2048', 10);
  const ollamaTemperature = parseFloat(env.OLLAMA_TEMPERATURE || '0.3');
  const ollamaTimeoutMs = parseInt(env.OLLAMA_TIMEOUT_MS || '120000', 10);
  const ollamaKeepAlive = env.OLLAMA_KEEP_ALIVE || '5m';

  const maxTreeItems = parseInt(env.REPO_MAX_TREE_ITEMS || '3000', 10);
  const maxFileBytes = parseInt(env.REPO_MAX_FILE_BYTES || '262144', 10); // 256 KB
  const maxSelectedFiles = parseInt(env.REPO_MAX_SELECTED_FILES || '60', 10);
  const concurrencyLimit = parseInt(env.REPO_CONCURRENCY_LIMIT || '5', 10);
  const cacheTtlMs = parseInt(env.REPO_CACHE_TTL_MS || '3600000', 10); // 1 hour

  return {
    port,
    host,
    nodeEnv,
    frontendOrigin,
    ollama: {
      baseUrl: ollamaBaseUrl,
      model: ollamaModel,
      fallbackModel: ollamaFallbackModel,
      numCtx: ollamaNumCtx,
      numPredict: ollamaNumPredict,
      temperature: ollamaTemperature,
      timeoutMs: ollamaTimeoutMs,
      keepAlive: ollamaKeepAlive,
    },
    github: {
      token: env.GITHUB_TOKEN ? env.GITHUB_TOKEN.trim() : undefined,
    },
    ingestion: {
      maxTreeItems,
      maxFileBytes,
      maxSelectedFiles,
      concurrencyLimit,
      cacheTtlMs,
    },
    logLevel: env.LOG_LEVEL || 'info',
  };
}

export const config = loadConfig();
