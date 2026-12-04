/**
 * Report Studio & Document Exporter Test Suite
 */

import type { Server } from 'http';
import type { AddressInfo } from 'net';
import { describe, expect, it } from 'vitest';
import { createApp } from '../server/src/app.ts';
import { CanonicalReportBuilder } from '../server/src/reports/canonicalReportBuilder.ts';
import { DocxReportGenerator } from '../server/src/reports/docxGenerator.ts';
import { PdfReportGenerator } from '../server/src/reports/pdfGenerator.ts';
import { PptxReportGenerator } from '../server/src/reports/pptxGenerator.ts';
import type { RepositorySnapshot } from '../server/src/github/types.ts';
import type { EvidenceIndex } from '../server/src/evidence/types.ts';

describe('Canonical Report Builder & Document Generators', () => {
  const mockSnapshot: RepositorySnapshot = {
    identity: {
      owner: 'testowner',
      repo: 'testrepo',
      fullName: 'testowner/testrepo',
      defaultBranch: 'main',
      resolvedRef: 'main',
      commitSha: 'a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2',
      isPrivate: false,
      updatedAt: new Date().toISOString(),
    },
    commitSha: 'a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2',
    ingestedAt: new Date().toISOString(),
    tree: [
      { path: 'src/index.ts', mode: '100644', type: 'blob', sha: 's1' },
      { path: 'server/app.ts', mode: '100644', type: 'blob', sha: 's2' },
      { path: 'package.json', mode: '100644', type: 'blob', sha: 's3' },
    ],
    selectedFiles: [
      {
        path: 'src/index.ts',
        sha: 's1',
        size: 500,
        category: 'source',
        content: 'import express from "express";\nconst app = express();\napp.get("/api/ping", (req, res) => res.send("pong"));',
        isTruncated: false,
        redactionsCount: 0,
      },
    ],
    manifests: {
      'package.json': JSON.stringify({
        name: 'testrepo',
        version: '1.0.0',
        dependencies: { express: '^4.21.0' },
      }),
    },
    languages: { TypeScript: 80, JavaScript: 20 },
    warnings: [],
    statistics: {
      totalDiscoveredItems: 3,
      totalFiles: 3,
      totalDirectories: 0,
      selectedFilesCount: 1,
      selectedBytesCount: 500,
      skippedFilesCount: 2,
      truncatedTree: false,
      durationMs: 15,
      isPartialScan: false,
    },
  };

  const mockIndex: EvidenceIndex = {
    metadata: {
      snapshotId: 'testowner/testrepo@a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2',
      commitSha: 'a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2',
      repoFullName: 'testowner/testrepo',
      totalRecords: 2,
      totalChunks: 2,
      categoriesCount: { ROUTE_FACT: 1, DEPENDENCY_FACT: 1 },
      indexedAt: new Date().toISOString(),
      extractionVersion: '1.0.0',
    },
    records: {
      ev_1: {
        id: 'ev_1',
        repoFullName: 'testowner/testrepo',
        snapshotId: 'testowner/testrepo@a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2',
        commitSha: 'a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2',
        filePath: 'src/index.ts',
        fileBlobSha: 's1',
        contentHash: 'h1',
        startLine: 3,
        endLine: 3,
        category: 'ROUTE_FACT',
        extractionMethod: 'ast_parser',
        sourceSnippet: 'app.get("/api/ping", ...)',
        description: 'GET /api/ping route handler',
        confidence: 'verified',
        timestamp: new Date().toISOString(),
        extractionVersion: '1.0.0',
      },
      ev_2: {
        id: 'ev_2',
        repoFullName: 'testowner/testrepo',
        snapshotId: 'testowner/testrepo@a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2',
        commitSha: 'a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2',
        filePath: 'package.json',
        fileBlobSha: 's3',
        contentHash: 'h3',
        startLine: 1,
        endLine: 5,
        category: 'DEPENDENCY_FACT',
        extractionMethod: 'manifest_parser',
        sourceSnippet: '"express": "^4.21.0"',
        description: 'Dependency express pinned',
        confidence: 'verified',
        timestamp: new Date().toISOString(),
        extractionVersion: '1.0.0',
      },
    },
    chunks: [],
  };

  it('CanonicalReportBuilder builds complete publication model', () => {
    const report = CanonicalReportBuilder.build({
      snapshot: mockSnapshot,
      index: mockIndex,
      customization: { profile: 'complete_dossier' },
    });

    expect(report).toBeDefined();
    expect(report.metadata.repoFullName).toBe('testowner/testrepo');
    expect(report.metadata.profile).toBe('complete_dossier');
    expect(report.executiveSummary.overview).toBeDefined();
    expect(report.architecture.diagram.nodes.length).toBeGreaterThan(0);
    expect(report.apiSurface.totalEndpoints).toBeGreaterThanOrEqual(1);
    expect(report.charts.length).toBeGreaterThan(0);
    expect(report.evidenceAppendix.length).toBe(2);
  });

  it('PdfReportGenerator produces valid PDF binary buffer', () => {
    const report = CanonicalReportBuilder.build({
      snapshot: mockSnapshot,
      index: mockIndex,
    });
    const buffer = PdfReportGenerator.generate(report);

    expect(buffer).toBeInstanceOf(Buffer);
    expect(buffer.length).toBeGreaterThan(1000);
    // Check %PDF header signature
    expect(buffer.slice(0, 5).toString('ascii')).toBe('%PDF-');
  });

  it('DocxReportGenerator produces valid DOCX buffer', async () => {
    const report = CanonicalReportBuilder.build({
      snapshot: mockSnapshot,
      index: mockIndex,
    });
    const buffer = await DocxReportGenerator.generate(report);

    expect(buffer).toBeInstanceOf(Buffer);
    expect(buffer.length).toBeGreaterThan(1000);
    // Check zip header signature (PK)
    expect(buffer.slice(0, 2).toString('ascii')).toBe('PK');
  });

  it('PptxReportGenerator produces valid PPTX buffer', async () => {
    const report = CanonicalReportBuilder.build({
      snapshot: mockSnapshot,
      index: mockIndex,
    });
    const buffer = await PptxReportGenerator.generate(report);

    expect(buffer).toBeInstanceOf(Buffer);
    expect(buffer.length).toBeGreaterThan(1000);
    // Check zip header signature (PK)
    expect(buffer.slice(0, 2).toString('ascii')).toBe('PK');
  });

  it('Reports and History API routes handle requests', async () => {
    const app = createApp();
    let server: Server;
    let baseUrl = '';

    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });

    try {
      // 1. Templates endpoint
      const resTemplates = await fetch(`${baseUrl}/api/v1/reports/templates`);
      expect(resTemplates.status).toBe(200);
      const bodyTemplates = (await resTemplates.json()) as { success: boolean; profiles: unknown[]; themes: unknown[] };
      expect(bodyTemplates.success).toBe(true);
      expect(bodyTemplates.profiles.length).toBe(5);
      expect(bodyTemplates.themes.length).toBe(4);

      // 2. History analyses endpoint
      const resHist = await fetch(`${baseUrl}/api/v1/history/analyses`);
      expect(resHist.status).toBe(200);
      const bodyHist = (await resHist.json()) as { success: boolean; analyses: unknown[] };
      expect(bodyHist.success).toBe(true);
      expect(Array.isArray(bodyHist.analyses)).toBe(true);

      // 3. Build report directly with mock report payload
      const mockReport = CanonicalReportBuilder.build({
        snapshot: mockSnapshot,
        index: mockIndex,
      });

      const resBuild = await fetch(`${baseUrl}/api/v1/reports/build`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ report: mockReport }),
      });
      expect(resBuild.status).toBe(200);
      const bodyBuild = (await resBuild.json()) as { success: boolean; report: { metadata: { repoFullName: string } } };
      expect(bodyBuild.success).toBe(true);
      expect(bodyBuild.report.metadata.repoFullName).toBe('testowner/testrepo');
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
