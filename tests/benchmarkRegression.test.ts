/**
 * Regression Tests for Benchmark-Discovered Static Analysis & Extractor Defects
 */

import { resolve } from 'path';
import { describe, expect, it } from 'vitest';
import { loadFixtureSnapshot } from '../benchmarks/runner/fixtureLoader.ts';
import { StaticAnalyzer } from '../server/src/analysis/staticAnalyzer.ts';
import { EvidenceExtractor } from '../server/src/evidence/evidenceExtractor.ts';
import { CanonicalReportBuilder } from '../server/src/reports/canonicalReportBuilder.ts';

describe('Workstream A Regression Tests', () => {
  it('extracts Express routes from custom router variables (authRouter, r1) and unfamiliar directories', () => {
    const mediumSnap = loadFixtureSnapshot(
      resolve(process.cwd(), 'benchmarks/fixtures/medium-fullstack'),
      'medium-fullstack'
    );
    const mediumProfile = StaticAnalyzer.analyze(mediumSnap);
    expect(mediumProfile.routes.length).toBe(4);
    expect(mediumProfile.routes.map((r) => `${r.httpMethod} ${r.path}`)).toEqual(
      expect.arrayContaining(['POST /login', 'POST /logout', 'GET /projects', 'POST /projects'])
    );

    const unfamiliarSnap = loadFixtureSnapshot(
      resolve(process.cwd(), 'benchmarks/fixtures/unfamiliar-layout'),
      'unfamiliar-layout'
    );
    const unfamiliarProfile = StaticAnalyzer.analyze(unfamiliarSnap);
    expect(unfamiliarProfile.routes.length).toBe(2);
    expect(unfamiliarProfile.routes[0].sourceFile).toBe('core_logic/dispatch_center.ts');
  });

  it('attributes monorepo test scripts to their exact subpackage manifest path instead of root package.json', () => {
    const monoSnap = loadFixtureSnapshot(
      resolve(process.cwd(), 'benchmarks/fixtures/monorepo-workspace'),
      'monorepo-workspace'
    );
    const monoProfile = StaticAnalyzer.analyze(monoSnap);
    const index = EvidenceExtractor.extractIndex(monoSnap, monoProfile);

    const testingFacts = Object.values(index.records).filter((r) => r.category === 'TESTING_FACT');
    const apiScriptFact = testingFacts.find((r) => r.sourceSnippet.includes('test:api'));
    expect(apiScriptFact).toBeDefined();
    expect(apiScriptFact?.filePath).toBe('packages/api/package.json');
  });

  it('derives moduleBoundaries from real discovered tree directories instead of hardcoded defaults', () => {
    const unfamiliarSnap = loadFixtureSnapshot(
      resolve(process.cwd(), 'benchmarks/fixtures/unfamiliar-layout'),
      'unfamiliar-layout'
    );
    const profile = StaticAnalyzer.analyze(unfamiliarSnap);
    const index = EvidenceExtractor.extractIndex(unfamiliarSnap, profile);
    const canonical = CanonicalReportBuilder.build({ snapshot: unfamiliarSnap, index });

    expect(canonical.architecture.moduleBoundaries).toEqual(
      expect.arrayContaining(['boot', 'core_logic', 'persistence', 'verification'])
    );
    expect(canonical.architecture.moduleBoundaries).not.toContain('server');
  });
});
