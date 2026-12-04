import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Server } from 'http';
import type { AddressInfo } from 'net';
import { createApp } from '../server/src/app.ts';
import { snapshotService } from '../server/src/github/snapshotService.ts';
import type { RepositorySnapshot } from '../server/src/github/types.ts';
import { IntelligenceOrchestrator } from '../server/src/intelligence/orchestrator.ts';
import { defaultLLMProvider } from '../server/src/llm/index.ts';

describe('IntelligenceOrchestrator and Analysis APIs', () => {
  let server: Server;
  let baseUrl: string;

  const mockSnapshot: RepositorySnapshot = {
    identity: {
      owner: 'NANDANS26',
      repo: 'RepoGenie',
      fullName: 'NANDANS26/RepoGenie',
      defaultBranch: 'main',
      resolvedRef: 'main',
      commitSha: 'c3224ee111111111111111111111111111111111',
      isPrivate: false,
      updatedAt: '2026-11-18T00:00:00Z',
    },
    commitSha: 'c3224ee111111111111111111111111111111111',
    ingestedAt: '2026-11-18T00:00:00Z',
    tree: [
      { path: 'package.json', mode: '100644', type: 'blob', sha: 'sha_pkg', size: 250 },
      { path: 'src/routes/api.ts', mode: '100644', type: 'blob', sha: 'sha_api', size: 300 },
    ],
    selectedFiles: [
      {
        path: 'package.json',
        sha: 'sha_pkg',
        size: 250,
        category: 'manifest',
        content: JSON.stringify({
          name: 'repogenie',
          dependencies: { express: '^4.21.0', react: '^19.0.0' },
          devDependencies: { vitest: '^3.0.0' },
          scripts: { test: 'vitest run' },
        }),
        isTruncated: false,
        redactionsCount: 0,
      },
      {
        path: 'src/routes/api.ts',
        sha: 'sha_api',
        size: 300,
        category: 'route',
        content: 'import express from "express";\nconst router = express.Router();\nrouter.get("/status", handleStatus);\nrouter.post("/items", createItem);',
        isTruncated: false,
        redactionsCount: 0,
      },
    ],
    manifests: {
      'package.json': JSON.stringify({
        name: 'repogenie',
        dependencies: { express: '^4.21.0', react: '^19.0.0' },
        devDependencies: { vitest: '^3.0.0' },
        scripts: { test: 'vitest run' },
      }),
    },
    languages: { TypeScript: 550 },
    statistics: {
      totalDiscoveredItems: 2,
      totalFiles: 2,
      totalDirectories: 0,
      selectedFilesCount: 2,
      selectedBytesCount: 550,
      skippedFilesCount: 0,
      truncatedTree: false,
      durationMs: 25,
      isPartialScan: false,
    },
    warnings: [],
  };

  beforeAll(async () => {
    vi.spyOn(snapshotService, 'createSnapshot').mockResolvedValue(mockSnapshot);
    vi.spyOn(defaultLLMProvider, 'generateStructured').mockImplementation(async (prompt: string) => {
      const promptText = typeof prompt === 'string' ? prompt : '';
      const evidMatches = promptText.match(/\[(ev_[A-Za-z0-9_-]+)\]/g) ?? [];
      const firstId = evidMatches[0] ? evidMatches[0].slice(1, -1) : undefined;
      return {
        data: {
          projectUnderstanding: {
            purpose: 'Mock project purpose',
            capabilities: ['Testing'],
            implementedFeatures: ['Feature 1'],
            readmePromisesVersusReality: 'Accurate',
            evidenceIds: [],
          },
          architecture: {
            pattern: 'Modular',
            frontendArchitecture: 'React',
            moduleBoundaries: ['src'],
            couplingPoints: ['API'],
            evidenceIds: [],
          },
          components: [],
          dataFlows: [],
          apiSurface: [{ method: 'GET', route: '/status', handler: 'handleStatus', evidenceIds: [] }],
          dataLayer: { databaseUsed: false, ormLibrary: 'none', schemasFound: [], evidenceIds: [] },
          dependencyAnalysis: { packageCount: 2, directDependencies: ['express', 'react'], outdatedOrVulnerableWarnings: [], evidenceIds: [] },
          engineeringPractices: { testFrameworks: ['vitest'], ciWorkflows: [], containerization: 'none', evidenceIds: [] },
          securityReview: [],
          maintainabilityDebt: [],
          improvementRoadmap: [],
          answer: 'Routes /status (GET) and /items (POST) are declared in src/routes/api.ts.',
          confidence: 'verified',
          citedEvidenceIds: firstId ? [firstId] : [],
        } as Record<string, unknown>,
        result: {
          text: '{}',
          modelUsed: 'mock',
          durationMs: 1,
        },
      };
    });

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

  it('runs complete multi-stage analysis pipeline and returns validated report', async () => {
    const { analysisId, report } = await IntelligenceOrchestrator.runAnalysis({
      owner: 'NANDANS26',
      repo: 'RepoGenie',
    });

    expect(analysisId).toBeDefined();
    expect(report.commitSha).toBe(mockSnapshot.commitSha);
    expect(report.projectUnderstanding).toBeDefined();
    expect(report.architecture).toBeDefined();
    expect(report.apiSurface.length).toBeGreaterThan(0);
    expect(report.allCitedEvidence).toBeDefined();
    expect(report.citationAudit.totalClaims).toBeGreaterThan(0);
  });

  it('GET /api/v1/analysis/:analysisId returns job status', async () => {
    const { analysisId } = await IntelligenceOrchestrator.runAnalysis({
      owner: 'NANDANS26',
      repo: 'RepoGenie',
    });

    const res = await fetch(`${baseUrl}/api/v1/analysis/${analysisId}`);
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      success: boolean;
      job: { analysisId: string; status: string; percentComplete: number };
    };
    expect(data.success).toBe(true);
    expect(data.job.analysisId).toBe(analysisId);
    expect(['completed', 'partial']).toContain(data.job.status);
    expect(data.job.percentComplete).toBe(100);
  });

  it('POST /api/v1/analysis/:analysisId/questions answers grounded questions', async () => {
    const { analysisId } = await IntelligenceOrchestrator.runAnalysis({
      owner: 'NANDANS26',
      repo: 'RepoGenie',
    });

    const res = await fetch(`${baseUrl}/api/v1/analysis/${analysisId}/questions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: 'Which routes are declared in the API?' }),
    });

    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      success: boolean;
      result: { answer: string; citedEvidence: unknown[] };
    };
    expect(data.success).toBe(true);
    expect(data.result.answer).toBeDefined();
    expect(data.result.citedEvidence.length).toBeGreaterThan(0);
  });
});
