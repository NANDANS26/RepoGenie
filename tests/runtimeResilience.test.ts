/**
 * Workstream E — Runtime Resilience, Concurrency & Fault Recovery Tests
 * Tests Ollama failure states, timeouts, malformed JSON, empty output, aborted fetches,
 * concurrent non-blocking health checks, corrupt cache files, and GitHub rate limits.
 */

import { existsSync, mkdirSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../server/src/app.ts';
import { EvidenceStore } from '../server/src/evidence/evidenceStore.ts';
import { GitHubClient } from '../server/src/github/githubClient.ts';
import { SnapshotService } from '../server/src/github/snapshotService.ts';
import { JobManager } from '../server/src/intelligence/jobManager.ts';
import { IntelligenceOrchestrator } from '../server/src/intelligence/orchestrator.ts';
import { defaultLLMProvider } from '../server/src/llm/index.ts';
import { OllamaProvider } from '../server/src/llm/ollamaProvider.ts';

describe('Runtime Resilience, Fault Injection & Concurrency', () => {
  it('handles Ollama unavailable, invalid model 404, empty output, and malformed JSON cleanly', async () => {
    const originalFetch = global.fetch;
    try {
      // 1. Ollama unreachable at startup
      global.fetch = vi.fn().mockRejectedValue(new Error('connect ECONNREFUSED 127.0.0.1:11434'));
      const provider = new OllamaProvider({ baseUrl: 'http://127.0.0.1:11434', model: 'qwen3.5:4b' });
      const offlineStatus = await provider.getStatus();
      expect(offlineStatus.available).toBe(false);
      expect(offlineStatus.errorCode).toBe('OLLAMA_UNAVAILABLE');

      // 2. Invalid model configuration (HTTP 404)
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
        text: async () => 'model "nonexistent:99b" not found',
      } as unknown as Response);
      await expect(provider.generateText('test', { model: 'nonexistent:99b' })).rejects.toThrow(/MODEL_NOT_INSTALLED|not found/i);

      // 3. Empty model response on structured output
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ message: { content: '' } }),
      } as unknown as Response);
      await expect(provider.generateStructured('test', 'JSON')).rejects.toThrow(/Failed to parse model output as JSON/);

      // 4. Malformed JSON response
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ message: { content: '{ invalid json' } }),
      } as unknown as Response);
      await expect(provider.generateStructured('test', 'JSON')).rejects.toThrow(/Failed to parse model output as JSON/);

      // 5. Inference timeout via AbortError
      global.fetch = vi.fn().mockImplementation(async (_url, init) => {
        return await new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const abortErr = new Error('The operation was aborted');
            abortErr.name = 'AbortError';
            reject(abortErr);
          });
        });
      });
      await expect(provider.generateText('test', { timeoutMs: 25 })).rejects.toThrow(/timed out/i);
    } finally {
      global.fetch = originalFetch;
    }
  });

  it('recovers cleanly from corrupt cached evidence and job JSON files without crashing history endpoints', async () => {
    const tempCache = join(tmpdir(), `repogenie-corrupt-cache-${Date.now()}`);
    const evDir = join(tempCache, 'evidence');
    const jobsDir = join(tempCache, 'jobs');
    mkdirSync(evDir, { recursive: true });
    mkdirSync(jobsDir, { recursive: true });

    writeFileSync(join(evDir, 'corrupt_snap.json'), '{ truncated json ::::', 'utf-8');
    writeFileSync(join(jobsDir, 'corrupt_job.json'), '{"analysisId": "bad', 'utf-8');
    writeFileSync(join(jobsDir, 'valid_job.json'), JSON.stringify({
      analysisId: 'valid_job',
      snapshotId: 'o/r@1234567',
      repoFullName: 'o/r',
      commitSha: '1234567',
      status: 'completed',
      currentStage: 'COMPLETED',
      percentComplete: 100,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }));

    const store = new EvidenceStore(tempCache);
    const jm = new JobManager(tempCache);
    expect(store.getIndex('corrupt_snap')).toBeNull();
    expect(jm.getJob('corrupt_job')).toBeNull();
    expect(jm.getJob('valid_job')?.status).toBe('completed');

    const prevCache = process.env.REPOGENIE_CACHE_DIR;
    process.env.REPOGENIE_CACHE_DIR = tempCache;

    const app = createApp();
    let baseUrl = '';
    const server = await new Promise<ReturnType<typeof app.listen>>((resolveListen) => {
      const s = app.listen(0, '127.0.0.1', () => {
        const addr = s.address() as { port: number };
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolveListen(s);
      });
    });

    try {
      const histRes = await fetch(`${baseUrl}/api/v1/history/analyses`);
      expect(histRes.status).toBe(200);
      const histJson = (await histRes.json()) as { success: boolean; count: number; analyses: Array<{ analysisId: string }> };
      expect(histJson.success).toBe(true);
      expect(histJson.count).toBe(1);
      expect(histJson.analyses[0].analysisId).toBe('valid_job');

      const snapRes = await fetch(`${baseUrl}/api/v1/history/snapshots`);
      expect(snapRes.status).toBe(200);
      const snapJson = (await snapRes.json()) as { success: boolean; count: number };
      expect(snapJson.success).toBe(true);
      expect(snapJson.count).toBe(0);
    } finally {
      process.env.REPOGENIE_CACHE_DIR = prevCache;
      await new Promise<void>((r) => server.close(() => r()));
    }
  });

  it('handles GitHub API rate limits (403/429) and network failures cleanly without unhandled rejections', async () => {
    const originalFetch = global.fetch;
    try {
      const futureReset = Math.floor(Date.now() / 1000) + 3600;
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 403,
        statusText: 'Forbidden',
        headers: new Headers({
          'x-ratelimit-remaining': '0',
          'x-ratelimit-reset': String(futureReset),
        }),
        text: async () => 'API rate limit exceeded',
      } as unknown as Response);

      const client = new GitHubClient({ maxRetries: 1 });
      await expect(client.resolveRepository('owner', 'repo')).rejects.toThrow(/rate limit exceeded/i);

      global.fetch = vi.fn().mockRejectedValue(new Error('ECONNRESET network interruption'));
      const clientRetry = new GitHubClient({ maxRetries: 1, initialBackoffMs: 5 });
      await expect(clientRetry.resolveRepository('owner', 'repo')).rejects.toThrow(/ECONNRESET/);
    } finally {
      global.fetch = originalFetch;
    }
  });

  it('keeps /api/v1/health responsive while long-running analysis or concurrent requests are in flight', async () => {
    const snapSpy = vi.spyOn(SnapshotService.prototype, 'createSnapshot').mockResolvedValue({
      identity: {
        owner: 'bench',
        repo: 'concurrent',
        fullName: 'bench/concurrent',
        defaultBranch: 'main',
        resolvedRef: 'main',
        commitSha: '1111222233334444555566667777888899990000',
        isPrivate: false,
        updatedAt: '2026-12-04T00:00:00Z',
      },
      commitSha: '1111222233334444555566667777888899990000',
      ingestedAt: new Date().toISOString(),
      tree: [{ path: 'package.json', mode: '100644', type: 'blob', sha: 's1', size: 60 }],
      selectedFiles: [{
        path: 'package.json',
        sha: 's1',
        size: 60,
        category: 'manifest',
        content: '{"name":"concurrent","dependencies":{"express":"^4.21.0"}}',
        isTruncated: false,
        redactionsCount: 0,
      }],
      manifests: { 'package.json': '{"name":"concurrent","dependencies":{"express":"^4.21.0"}}' },
      languages: { JSON: 60 },
      statistics: {
        totalDiscoveredItems: 1,
        totalFiles: 1,
        totalDirectories: 0,
        selectedFilesCount: 1,
        selectedBytesCount: 60,
        skippedFilesCount: 0,
        truncatedTree: false,
        durationMs: 1,
        isPartialScan: false,
      },
      warnings: [],
    });

    // Simulate slow 350ms non-blocking async inference
    const llmSpy = vi.spyOn(defaultLLMProvider, 'generateStructured').mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 350));
      return {
        data: {
          projectUnderstanding: { purpose: 'Concurrent test', capabilities: [], implementedFeatures: [], readmePromisesVersusReality: 'OK', evidenceIds: [] },
          architecture: { pattern: 'API', moduleBoundaries: [], couplingPoints: [], evidenceIds: [] },
          components: [],
          dataFlows: [],
          apiSurface: [],
          dataLayer: { technologies: [], models: [], schemas: [], migrationsPresent: false, evidenceIds: [] },
          dependencyAnalysis: { coreLibraries: ['express'], frameworks: ['Express'], externalIntegrations: [], evidenceIds: [] },
          engineeringPractices: { testFrameworks: [], ciPipelines: [], typeChecking: false, testFileCount: 0, testCoverageStatus: 'UNAVAILABLE_WITHOUT_EXECUTION', evidenceIds: [] },
          securityReview: [],
          maintainabilityDebt: [],
          improvementRoadmap: [],
        },
        result: { text: '{}', modelUsed: 'mock-slow', durationMs: 350 },
      };
    });

    const app = createApp();
    let baseUrl = '';
    const server = await new Promise<ReturnType<typeof app.listen>>((resolveListen) => {
      const s = app.listen(0, '127.0.0.1', () => {
        const addr = s.address() as { port: number };
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolveListen(s);
      });
    });

    try {
      // Launch 2 duplicate concurrent analyses AND simultaneously hit /health
      const analysisPromise1 = IntelligenceOrchestrator.runAnalysis({ owner: 'bench', repo: 'concurrent' });
      const analysisPromise2 = IntelligenceOrchestrator.runAnalysis({ owner: 'bench', repo: 'concurrent' });

      const tHealth = Date.now();
      const healthRes = await fetch(`${baseUrl}/api/v1/health`);
      const healthMs = Date.now() - tHealth;

      expect(healthRes.status).toBe(200);
      expect(healthMs).toBeLessThan(200);

      const [r1, r2] = await Promise.all([analysisPromise1, analysisPromise2]);
      expect(r1.report.commitSha).toBe('1111222233334444555566667777888899990000');
      expect(r2.report.commitSha).toBe('1111222233334444555566667777888899990000');
      expect(existsSync(process.env.REPOGENIE_CACHE_DIR!)).toBe(true);
    } finally {
      snapSpy.mockRestore();
      llmSpy.mockRestore();
      await new Promise<void>((r) => server.close(() => r()));
    }
  });
});
