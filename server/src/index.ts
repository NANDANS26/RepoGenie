/**
 * Server Entrypoint
 * Binds strictly to 127.0.0.1 and configured PORT.
 */

import { createApp } from './app.ts';
import { config } from './config/env.ts';

const app = createApp();

const server = app.listen(config.port, config.host, () => {
  console.log(`[RepoGenie Backend] Running at http://${config.host}:${config.port}`);
  console.log(`[RepoGenie Backend] Configured Ollama Model: ${config.ollama.model}`);
  console.log(`[RepoGenie Backend] Context Window: ${config.ollama.numCtx} tokens`);
});

// Graceful shutdown handling
process.on('SIGTERM', () => {
  console.log('[RepoGenie Backend] SIGTERM received. Closing HTTP server...');
  server.close(() => {
    console.log('[RepoGenie Backend] HTTP server closed.');
    process.exit(0);
  });
});
