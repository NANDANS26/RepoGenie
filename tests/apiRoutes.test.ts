import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Server } from 'http';
import type { AddressInfo } from 'net';
import { createApp } from '../server/src/app.ts';

describe('Backend API Routes', () => {
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
  });

  it('GET /api/v1/health returns 200 with service status', async () => {
    const res = await fetch(`${baseUrl}/api/v1/health`);
    expect(res.status).toBe(200);
    const data = (await res.json()) as { status: string; service: string; timestamp: string };
    expect(data.status).toBe('ok');
    expect(data.service).toBe('repogenie-intelligence-backend');
    expect(data.timestamp).toBeDefined();
  });

  it('GET /api/v1/llm/status returns status structure', async () => {
    const res = await fetch(`${baseUrl}/api/v1/llm/status`);
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      success: boolean;
      status: { provider: string; configuredModel: string; contextSize: number };
    };
    expect(data.success).toBe(true);
    expect(data.status.provider).toBe('ollama');
    expect(data.status.configuredModel).toBeDefined();
    expect(data.status.contextSize).toBe(8192);
  });

  it('POST /api/v1/llm/generate returns 400 when fullName is missing', async () => {
    const res = await fetch(`${baseUrl}/api/v1/llm/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(400);
    const data = (await res.json()) as { success: boolean; code: string };
    expect(data.success).toBe(false);
    expect(data.code).toBe('INVALID_REQUEST');
  });

  it('POST /api/v1/repo/snapshot returns 400 when owner or repo is missing', async () => {
    const res = await fetch(`${baseUrl}/api/v1/repo/snapshot`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ owner: 'NANDANS26' }),
    });
    expect(res.status).toBe(400);
    const data = (await res.json()) as { success: boolean; code: string };
    expect(data.success).toBe(false);
    expect(data.code).toBe('INVALID_REQUEST');
  });
});
