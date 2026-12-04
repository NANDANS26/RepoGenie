/**
 * Milestone 5 Regression Test Suite
 * Covers:
 * - Phase 5: False-abstention fixes (qa_06, qa_14), synonyms, misleading assumptions, & abstention guardrails
 * - Phase 3: Polyglot manifest parsing (PEP 621, Cargo sub-tables, Maven pom.xml, setup.py), test/route classification, JSDoc filtering, Spring/Gin/chained routes
 * - Phase 7: Deterministic repeatability & cache key revision isolation
 */

import { mkdirSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join, resolve } from 'path';
import { describe, expect, it, vi } from 'vitest';
import { loadFixtureSnapshot } from '../benchmarks/runner/fixtureLoader.ts';
import { CanonicalReportBuilder } from '../server/src/reports/canonicalReportBuilder.ts';
import { FrameworkDetector } from '../server/src/analysis/frameworkDetector.ts';
import { ManifestParser } from '../server/src/analysis/manifestParser.ts';
import { RouteExtractor } from '../server/src/analysis/routeExtractor.ts';
import { StaticAnalyzer } from '../server/src/analysis/staticAnalyzer.ts';
import { EvidenceExtractor } from '../server/src/evidence/evidenceExtractor.ts';
import { EvidenceStore } from '../server/src/evidence/evidenceStore.ts';
import { EvidenceRetriever } from '../server/src/evidence/retrieval.ts';
import { FileClassifier } from '../server/src/github/classifier.ts';
import { GroundedQAEngine } from '../server/src/intelligence/qaEngine.ts';
import { defaultLLMProvider } from '../server/src/llm/index.ts';

describe('Milestone 5 Phase 5 — False-Abstention & Answerability Calibration Regressions', () => {
  it('passes sufficiency for M4 qa_06_multifile_unfamiliar and qa_14_source_py_endpoint without lowering 50% threshold', () => {
    const unfamiliarSnap = loadFixtureSnapshot(resolve('benchmarks/fixtures/unfamiliar-layout'), 'unfamiliar-layout');
    const unfamiliarProf = StaticAnalyzer.analyze(unfamiliarSnap);
    const unfamiliarIdx = EvidenceExtractor.extractIndex(unfamiliarSnap, unfamiliarProf);

    const q06 = 'Where is the server entrypoint and what dispatch function does it call?';
    const ev06 = EvidenceRetriever.searchEvidence(unfamiliarIdx, { query: q06, limit: 12, minScore: 1.5 });
    const ch06 = EvidenceRetriever.searchChunks(unfamiliarIdx, { query: q06, limit: 5, minScore: 2.0 });
    expect(GroundedQAEngine.assessEvidenceSufficiency(q06, unfamiliarIdx, ev06, ch06).sufficient).toBe(true);

    const monoSnap = loadFixtureSnapshot(resolve('benchmarks/fixtures/monorepo-workspace'), 'monorepo-workspace');
    const monoProf = StaticAnalyzer.analyze(monoSnap);
    const monoIdx = EvidenceExtractor.extractIndex(monoSnap, monoProf);

    const q14 = 'What HTTP route and response key does worker_app.py define?';
    const ev14 = EvidenceRetriever.searchEvidence(monoIdx, { query: q14, limit: 12, minScore: 1.5 });
    const ch14 = EvidenceRetriever.searchChunks(monoIdx, { query: q14, limit: 5, minScore: 2.0 });
    expect(GroundedQAEngine.assessEvidenceSufficiency(q14, monoIdx, ev14, ch14).sufficient).toBe(true);
  });

  it('still blocks unanswerable questions with partial keyword overlap, misleading assumptions, and high-frequency filler', () => {
    const medSnap = loadFixtureSnapshot(resolve('benchmarks/fixtures/medium-fullstack'), 'medium-fullstack');
    const medProf = StaticAnalyzer.analyze(medSnap);
    const medIdx = EvidenceExtractor.extractIndex(medSnap, medProf);

    const unanswerables = [
      'How does Express configure Apollo GraphQL resolvers and Stripe billing subscriptions?',
      'What production Kubernetes Helm replicaCount routes and controllers exist for deployment?',
      'Why does Express store session tokens in Redis Sentinel clusters?',
    ];

    for (const q of unanswerables) {
      const ev = EvidenceRetriever.searchEvidence(medIdx, { query: q, limit: 12, minScore: 1.5 });
      const ch = EvidenceRetriever.searchChunks(medIdx, { query: q, limit: 5, minScore: 2.0 });
      const suf = GroundedQAEngine.assessEvidenceSufficiency(q, medIdx, ev, ch);
      expect(suf.sufficient).toBe(false);
    }
  });

  it('handles plural stems & hyphen/underscore synonyms (routers, rate-limit) across multi-file contexts cleanly', async () => {
    const snap = loadFixtureSnapshot(resolve('benchmarks/fixtures/medium-fullstack'), 'medium-fullstack');
    const prof = StaticAnalyzer.analyze(snap);
    const idx = EvidenceExtractor.extractIndex(snap, prof);

    const store = new EvidenceStore();
    store.saveIndex(idx);

    const firstId = Object.keys(idx.records)[0];
    const spy = vi.spyOn(defaultLLMProvider, 'generateStructured').mockResolvedValueOnce({
      data: {
        answer: 'authRouter and projectsRouter are mounted in server/app.ts.',
        confidence: 'verified',
        citedEvidenceIds: [firstId],
      },
      result: { text: '{}', modelUsed: 'mock', durationMs: 1 },
    });

    try {
      const result = await GroundedQAEngine.answerQuestion({
        analysisId: 'm5_reg_synonym',
        snapshotId: idx.metadata.snapshotId,
        repoFullName: snap.identity.fullName,
        commitSha: snap.commitSha,
        question: 'Which routers expose endpoints in server/app.ts?',
      });
      expect(result.confidence).toBe('verified');
      expect(result.citedEvidence.length).toBeGreaterThan(0);
    } finally {
      spy.mockRestore();
    }
  });
});

describe('Milestone 5 Phase 3 — Polyglot Manifest, Classification & Route Extraction Generalization', () => {
  it('parses PEP 621 pyproject.toml arrays, Cargo sub-tables, Maven pom.xml, and Python setup.py', () => {
    const py = ManifestParser.parsePyprojectToml(`
[project]
name = "app"
dependencies = [
  "fastapi[standard]>=0.141.1,<1.0.0",
  "sqlmodel>=0.0.46",
]
[dependency-groups]
dev = [
  "pytest>=8.0.0",
]`);
    expect(py.directDependencies.map((d) => d.name)).toEqual(['fastapi', 'sqlmodel']);
    expect(py.devDependencies.map((d) => d.name)).toEqual(['pytest']);

    const cargo = ManifestParser.parseCargoToml(`
[dependencies]
serde = "1.0"
[dependencies.clap]
version = "4"
[dev-dependencies]
tempfile = "3.27"`);
    expect(cargo.directDependencies.map((d) => d.name)).toEqual(['serde', 'clap']);
    expect(cargo.devDependencies.map((d) => d.name)).toEqual(['tempfile']);

    const pom = ManifestParser.parsePomXml(`
<project><dependencies>
  <dependency><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-webmvc</artifactId></dependency>
  <dependency><groupId>org.junit.jupiter</groupId><artifactId>junit-jupiter</artifactId><scope>test</scope></dependency>
</dependencies></project>`);
    expect(pom.directDependencies.map((d) => d.name)).toEqual(['spring-boot-starter-webmvc']);
    expect(pom.devDependencies.map((d) => d.name)).toEqual(['junit-jupiter']);

    const setup = ManifestParser.parseSetupPy(`import setuptools\nsetuptools.setup(name="pkg", install_requires=["numpy>=1.0"])`);
    expect(setup.directDependencies.map((d) => d.name)).toEqual(['setuptools', 'numpy']);
  });

  it('classifies test files with router names as test and filters JSDoc comments & example dirs from routes', () => {
    expect(FileClassifier.classify('test/app.router.js')).toBe('test');
    expect(FileClassifier.classify('tests/user.route.spec.ts')).toBe('test');

    const routes = RouteExtractor.extractRoutes([
      {
        path: 'lib/application.js',
        sha: 's1',
        size: 100,
        category: 'source',
        isTruncated: false,
        redactionsCount: 0,
        content: `/**\n * app.get('/foo', handler)\n */\nexport function init() {}\n`,
      },
      {
        path: 'examples/demo/server.js',
        sha: 's2',
        size: 100,
        category: 'source',
        isTruncated: false,
        redactionsCount: 0,
        content: `import express from 'express';\nconst app = express();\napp.get('/example', () => {});`,
      },
      {
        path: 'src/routes/user.route.js',
        sha: 's3',
        size: 200,
        category: 'route',
        isTruncated: false,
        redactionsCount: 0,
        content: `const express = require('express');\nconst router = express.Router();\nrouter.route('/:id').get(getUser).patch(updateUser);`,
      },
      {
        path: 'src/OwnerController.java',
        sha: 's4',
        size: 150,
        category: 'source',
        isTruncated: false,
        redactionsCount: 0,
        content: `@Controller class OwnerController {\n@GetMapping("/owners")\npublic String list() { return "owners"; }\n}`,
      },
      {
        path: 'router/router.go',
        sha: 's5',
        size: 150,
        category: 'route',
        isTruncated: false,
        redactionsCount: 0,
        content: `import "github.com/gin-gonic/gin"\nfunc setup(g *gin.Engine) {\ng.Group("/").Use(auth()).POST("/message", h)\n}`,
      },
    ]);

    expect(routes.map((r) => `${r.httpMethod} ${r.path}`)).toEqual([
      'GET /:id',
      'PATCH /:id',
      'GET /owners',
      'POST /message',
    ]);
  });

  it('excludes benchmark manifests from polluting primary framework detection when primary manifests exist', () => {
    const fw = FrameworkDetector.detectFrameworks(
      [
        ManifestParser.parsePackageJson('{"name":"core-lib","dependencies":{}}', 'package.json'),
        ManifestParser.parsePackageJson('{"name":"bench-cmp","dependencies":{"express":"^4.0.0","react":"^19.0.0"}}', 'benchmarks/cmp/package.json'),
      ],
      ['package.json', 'benchmarks/cmp/package.json', 'src/index.ts']
    );
    expect(fw.frameworks.length).toBe(0);
  });
});

describe('Milestone 5 Phase 7 — Repeatability & Commit-Pinned Cache Isolation', () => {
  it('produces byte-identical static profiles, evidence IDs, and content hashes across 3 consecutive runs', () => {
    const runs = [1, 2, 3].map(() => {
      const snap = loadFixtureSnapshot(resolve('benchmarks/fixtures/medium-fullstack'), 'medium-fullstack');
      const prof = StaticAnalyzer.analyze(snap);
      const idx = EvidenceExtractor.extractIndex(snap, prof);
      return {
        commitSha: snap.commitSha,
        treeCount: snap.tree.length,
        depCount: prof.totalUniqueDependencies,
        routes: prof.routes.map((r) => `${r.httpMethod} ${r.path} ${r.sourceFile}`),
        evIds: Object.keys(idx.records).sort(),
        hashes: Object.values(idx.records).map((r) => `${r.id}:${r.contentHash}`).sort(),
      };
    });

    expect(runs[1]).toEqual(runs[0]);
    expect(runs[2]).toEqual(runs[0]);
  });

  it('isolates cached EvidenceIndex cleanly across different commit SHAs for the same repository', () => {
    const tmpCache = join(tmpdir(), `repogenie-sha-iso-${Date.now()}`);
    mkdirSync(tmpCache, { recursive: true });
    try {
      const store = new EvidenceStore(tmpCache);
      const s1 = loadFixtureSnapshot(resolve('benchmarks/fixtures/small-service'), 'small-service');
      const s2 = {
        ...s1,
        commitSha: 'ffffffffffffffffffffffffffffffffffffffff',
        identity: { ...s1.identity, commitSha: 'ffffffffffffffffffffffffffffffffffffffff' },
      };
      const i1 = EvidenceExtractor.extractIndex(s1, StaticAnalyzer.analyze(s1));
      const i2 = EvidenceExtractor.extractIndex(s2, StaticAnalyzer.analyze(s2));
      store.saveIndex(i1);
      store.saveIndex(i2);

      expect(store.getIndex(i1.metadata.snapshotId)?.metadata.commitSha).toBe(s1.commitSha);
      expect(store.getIndex(i2.metadata.snapshotId)?.metadata.commitSha).toBe(s2.commitSha);
      expect(i1.metadata.snapshotId).not.toBe(i2.metadata.snapshotId);
    } finally {
      rmSync(tmpCache, { recursive: true, force: true });
    }
  });

  it('discloses partial scan bounds cleanly in CanonicalReport.projectOverview for repositories exceeding cap', () => {
    const largeSnap = loadFixtureSnapshot(resolve('benchmarks/fixtures/large-modular'), 'large-modular');
    const prof = StaticAnalyzer.analyze(largeSnap);
    const idx = EvidenceExtractor.extractIndex(largeSnap, prof);
    const rep = CanonicalReportBuilder.build({ snapshot: largeSnap, index: idx });
    expect(rep.projectOverview.isPartialScan).toBe(true);
    expect(rep.projectOverview.totalDiscoveredFiles).toBeGreaterThan(rep.projectOverview.measuredFilesCount);
  });
});
