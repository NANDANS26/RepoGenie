/**
 * Milestone 5 Phases 7 & 8 — Repeatability & Real-World Performance Runner
 * Measures:
 * - Phase 7: 3-run deterministic repeatability across representative real repositories + cache key SHA isolation
 * - Phase 8: Ingestion, static analysis, evidence extraction, BM25 retrieval, cache hit/miss speedup, and Node RSS/Heap memory across all 12 real-world repos
 */

import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join, resolve } from 'path';
import { StaticAnalyzer } from '../../server/src/analysis/staticAnalyzer.ts';
import { EvidenceExtractor } from '../../server/src/evidence/evidenceExtractor.ts';
import { EvidenceStore } from '../../server/src/evidence/evidenceStore.ts';
import { EvidenceRetriever } from '../../server/src/evidence/retrieval.ts';
import { CanonicalReportBuilder } from '../../server/src/reports/canonicalReportBuilder.ts';
import { loadFixtureSnapshot } from '../runner/fixtureLoader.ts';

interface ManifestRepo {
  id: string;
  repoFullName: string;
  commitSha: string;
}

function run() {
  const isoCache = join(tmpdir(), `repogenie-rw-perf-${Date.now()}`);
  mkdirSync(isoCache, { recursive: true });
  process.env.REPOGENIE_CACHE_DIR = isoCache;

  const rwDir = resolve(process.cwd(), 'benchmarks/real-world');
  const manifest = JSON.parse(readFileSync(join(rwDir, 'manifest.json'), 'utf-8')) as {
    repositories: ManifestRepo[];
  };

  const store = new EvidenceStore(isoCache);
  const memStart = process.memoryUsage();
  let peakRssBytes = memStart.rss;
  let peakHeapBytes = memStart.heapUsed;

  const updateMem = () => {
    const m = process.memoryUsage();
    if (m.rss > peakRssBytes) peakRssBytes = m.rss;
    if (m.heapUsed > peakHeapBytes) peakHeapBytes = m.heapUsed;
  };

  try {
    // 1. Phase 7 — Repeatability across 3 identical runs on 4 diverse real repositories
    const repeatabilityRepos = ['zustand', 'full-stack-fastapi-template', 'gotify-server', 'spring-petclinic'];
    const repeatabilityResults: Array<Record<string, unknown>> = [];

    for (const id of repeatabilityRepos) {
      const meta = manifest.repositories.find((r) => r.id === id)!;
      const repoDir = join(rwDir, 'repositories', id);
      const [owner, repo] = meta.repoFullName.split('/');

      const snapshots: Array<{
        filesCount: number;
        selectedCount: number;
        manifestCount: number;
        depCount: number;
        frameworks: string[];
        routes: string[];
        evIds: string[];
        hashes: string[];
        citationCount: number;
      }> = [];

      for (let rep = 0; rep < 3; rep++) {
        const snap = loadFixtureSnapshot(repoDir, id, { owner, repo, commitSha: meta.commitSha });
        const prof = StaticAnalyzer.analyze(snap);
        const idx = EvidenceExtractor.extractIndex(snap, prof);
        const repObj = CanonicalReportBuilder.build({ snapshot: snap, index: idx });
        updateMem();

        snapshots.push({
          filesCount: snap.statistics.totalFiles,
          selectedCount: snap.statistics.selectedFilesCount,
          manifestCount: prof.manifests.length,
          depCount: prof.totalUniqueDependencies,
          frameworks: prof.frameworks.map((f) => f.name).sort(),
          routes: prof.routes.map((r) => `${r.httpMethod}:${r.path}:${r.sourceFile}:${r.lineStart ?? 0}`).sort(),
          evIds: Object.keys(idx.records).sort(),
          hashes: Object.values(idx.records).map((r) => `${r.id}=${r.contentHash}`).sort(),
          endpointCount: repObj.apiSurface.totalEndpoints,
        });
      }

      const identicalToRun1 =
        JSON.stringify(snapshots[0]) === JSON.stringify(snapshots[1]) &&
        JSON.stringify(snapshots[0]) === JSON.stringify(snapshots[2]);

      repeatabilityResults.push({
        id,
        repoFullName: meta.repoFullName,
        commitSha: meta.commitSha,
        repetitions: 3,
        deterministicExactMatch: identicalToRun1,
        evidenceRecordCount: snapshots[0].evIds.length,
        routeCount: snapshots[0].routes.length,
      });
    }

    // 2. Phase 8 — Performance & Resource Telemetry across ALL 12 real-world repositories
    const perfMetrics: Array<Record<string, unknown>> = [];

    for (const meta of manifest.repositories) {
      const repoDir = join(rwDir, 'repositories', meta.id);
      const [owner, repo] = meta.repoFullName.split('/');

      const t0 = performance.now();
      const snap = loadFixtureSnapshot(repoDir, meta.id, { owner, repo, commitSha: meta.commitSha });
      const ingestMs = Number((performance.now() - t0).toFixed(2));

      const t1 = performance.now();
      const prof = StaticAnalyzer.analyze(snap);
      const staticMs = Number((performance.now() - t1).toFixed(2));

      const t2 = performance.now();
      const idx = EvidenceExtractor.extractIndex(snap, prof);
      const extractMs = Number((performance.now() - t2).toFixed(2));

      const t3 = performance.now();
      store.saveIndex(idx);
      const cacheWriteMs = Number((performance.now() - t3).toFixed(2));

      const t4 = performance.now();
      const cached = store.getIndex(idx.metadata.snapshotId);
      const cacheReadMs = Number((performance.now() - t4).toFixed(2));
      if (!cached) throw new Error(`Cache read failed for ${meta.id}`);

      const t5 = performance.now();
      EvidenceRetriever.searchEvidence(idx, { query: 'main application routes dependencies config', limit: 12, minScore: 1.5 });
      EvidenceRetriever.searchChunks(idx, { query: 'main application routes dependencies config', limit: 5, minScore: 2.0 });
      const retrievalMs = Number((performance.now() - t5).toFixed(2));

      updateMem();

      perfMetrics.push({
        id: meta.id,
        repoFullName: meta.repoFullName,
        totalFiles: snap.statistics.totalFiles,
        selectedFiles: snap.statistics.selectedFilesCount,
        isPartialScan: snap.statistics.isPartialScan,
        evidenceRecords: idx.metadata.totalRecords,
        chunks: idx.metadata.totalChunks,
        ingestMs,
        staticMs,
        extractMs,
        cacheWriteMs,
        cacheReadMs,
        retrievalMs,
        totalDeterministicPipelineMs: Number((ingestMs + staticMs + extractMs).toFixed(2)),
      });
    }

    const output = {
      generatedAt: new Date().toISOString(),
      nodeVersion: process.version,
      platform: `${process.platform} ${process.arch}`,
      memoryMB: {
        startRss: Number((memStart.rss / 1024 / 1024).toFixed(2)),
        peakRss: Number((peakRssBytes / 1024 / 1024).toFixed(2)),
        peakHeapUsed: Number((peakHeapBytes / 1024 / 1024).toFixed(2)),
      },
      repeatabilitySummary: {
        reposTested: repeatabilityResults.length,
        exactRepeatabilityRate:
          repeatabilityResults.filter((r) => r.deterministicExactMatch as boolean).length /
          repeatabilityResults.length,
        results: repeatabilityResults,
      },
      performanceMetrics: perfMetrics,
    };

    writeFileSync(
      join(rwDir, 'results', 'repeatability-perf-results.json'),
      JSON.stringify(output, null, 2),
      'utf-8'
    );
    console.log(JSON.stringify(output, null, 2));
  } finally {
    rmSync(isoCache, { recursive: true, force: true });
  }
}

run();
