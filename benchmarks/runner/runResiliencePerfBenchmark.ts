/**
 * Workstream E — Runtime Resilience & Performance Measurement Runner
 * Measures actual static analysis latency, evidence indexing latency, cache hit/miss speedup,
 * non-blocking /api/v1/health latency under load, live Ollama smoke/TTFB latency, and Node memory footprint.
 */

import { mkdirSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join, resolve } from 'path';
import { loadFixtureSnapshot } from './fixtureLoader.ts';
import { createApp } from '../../server/src/app.ts';
import { StaticAnalyzer } from '../../server/src/analysis/staticAnalyzer.ts';
import { EvidenceExtractor } from '../../server/src/evidence/evidenceExtractor.ts';
import { EvidenceStore } from '../../server/src/evidence/evidenceStore.ts';
import { GroundedQAEngine } from '../../server/src/intelligence/qaEngine.ts';
import { defaultLLMProvider } from '../../server/src/llm/index.ts';

async function run() {
  const tempCache = join(tmpdir(), `repogenie-perf-cache-${Date.now()}`);
  mkdirSync(tempCache, { recursive: true });
  process.env.REPOGENIE_CACHE_DIR = tempCache;

  const store = new EvidenceStore(tempCache);
  const fixturesRoot = resolve(process.cwd(), 'benchmarks/fixtures');
  const resultsDir = resolve(process.cwd(), 'benchmarks/results');
  mkdirSync(resultsDir, { recursive: true });

  const memStart = process.memoryUsage();
  const fixtureMetrics: Array<{
    fixture: string;
    filesCount: number;
    snapshotLoadMs: number;
    staticAnalysisMs: number;
    evidenceExtractMs: number;
    cacheWriteMs: number;
    cacheReadHitMs: number;
    evidenceCount: number;
  }> = [];

  try {
    for (const name of ['small-service', 'medium-fullstack', 'large-modular', 'monorepo-workspace', 'unfamiliar-layout']) {
      const tLoad = performance.now();
      const snap = loadFixtureSnapshot(join(fixturesRoot, name), name);
      const snapshotLoadMs = Number((performance.now() - tLoad).toFixed(2));

      const tStatic = performance.now();
      const profile = StaticAnalyzer.analyze(snap);
      const staticAnalysisMs = Number((performance.now() - tStatic).toFixed(2));

      const tExtract = performance.now();
      const index = EvidenceExtractor.extractIndex(snap, profile);
      const evidenceExtractMs = Number((performance.now() - tExtract).toFixed(2));

      const tWrite = performance.now();
      store.saveIndex(index);
      const cacheWriteMs = Number((performance.now() - tWrite).toFixed(2));

      const tRead = performance.now();
      const loaded = store.getIndex(index.metadata.snapshotId);
      const cacheReadHitMs = Number((performance.now() - tRead).toFixed(2));
      if (!loaded) throw new Error(`Cache miss immediately after saving ${name}`);

      fixtureMetrics.push({
        fixture: name,
        filesCount: snap.statistics.totalFiles,
        snapshotLoadMs,
        staticAnalysisMs,
        evidenceExtractMs,
        cacheWriteMs,
        cacheReadHitMs,
        evidenceCount: index.metadata.totalRecords,
      });
    }

    // Measure /api/v1/health latency concurrency while local server is running
    const app = createApp();
    let baseUrl = '';
    const server = await new Promise<ReturnType<typeof app.listen>>((resolveListen) => {
      const s = app.listen(0, '127.0.0.1', () => {
        const addr = s.address() as { port: number };
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolveListen(s);
      });
    });

    let liveInferenceMs: number | null = null;
    let liveQAAbstainMs: number | null = null;
    let concurrentHealthLatenciesMs: number[] = [];

    try {
      // Measure 5 concurrent health checks
      const healthPromises = Array.from({ length: 5 }, async () => {
        const t0 = performance.now();
        const r = await fetch(`${baseUrl}/api/v1/health`);
        if (r.status !== 200) throw new Error(`Health failed: ${r.status}`);
        return Number((performance.now() - t0).toFixed(2));
      });
      concurrentHealthLatenciesMs = await Promise.all(healthPromises);

      // Measure fast deterministic Q&A abstention speed
      const mediumSnap = loadFixtureSnapshot(join(fixturesRoot, 'medium-fullstack'), 'medium-fullstack');
      const mediumProf = StaticAnalyzer.analyze(mediumSnap);
      const mediumIdx = EvidenceExtractor.extractIndex(mediumSnap, mediumProf);
      store.saveIndex(mediumIdx);

      const tAbstain = performance.now();
      await GroundedQAEngine.answerQuestion({
        analysisId: 'perf_abstain',
        snapshotId: mediumIdx.metadata.snapshotId,
        repoFullName: mediumSnap.identity.fullName,
        commitSha: mediumSnap.commitSha,
        question: 'How is Stripe webhook signature verification configured?',
      });
      liveQAAbstainMs = Number((performance.now() - tAbstain).toFixed(2));

      // Measure 1 live Ollama inference call & verify non-blocking health concurrently
      const llmStatus = await defaultLLMProvider.getStatus();
      if (llmStatus.available && llmStatus.modelInstalled) {
        const tInf = performance.now();
        const infPromise = defaultLLMProvider.generateText('Say OK.', { maxTokens: 32, timeoutMs: 45000 });
        const tConcurrentH = performance.now();
        const hRes = await fetch(`${baseUrl}/api/v1/health`);
        const hDuringInf = Number((performance.now() - tConcurrentH).toFixed(2));
        if (hRes.status === 200) concurrentHealthLatenciesMs.push(hDuringInf);
        await infPromise;
        liveInferenceMs = Number((performance.now() - tInf).toFixed(2));
      }
    } finally {
      await new Promise<void>((r) => server.close(() => r()));
    }

    const memEnd = process.memoryUsage();
    const output = {
      generatedAt: new Date().toISOString(),
      nodeVersion: process.version,
      platform: `${process.platform} ${process.arch}`,
      memoryUsageMB: {
        startRss: Number((memStart.rss / 1024 / 1024).toFixed(2)),
        endRss: Number((memEnd.rss / 1024 / 1024).toFixed(2)),
        endHeapUsed: Number((memEnd.heapUsed / 1024 / 1024).toFixed(2)),
      },
      fixtureMetrics,
      runtimeLatenciesMs: {
        concurrentHealthLatenciesMs,
        qaDeterministicAbstainMs: liveQAAbstainMs,
        liveOllamaTextInferenceMs: liveInferenceMs,
      },
    };

    writeFileSync(
      join(resultsDir, 'runtime-resilience-results.json'),
      JSON.stringify(output, null, 2),
      'utf-8'
    );
    console.log(JSON.stringify(output, null, 2));
  } finally {
    rmSync(tempCache, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
