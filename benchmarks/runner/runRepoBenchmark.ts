/**
 * Deterministic Repository Benchmark Runner (Workstream A)
 * Evaluates RepoGenie's ingestion, static analysis, evidence extraction, and report compilation
 * against independent ground-truth specifications.
 */

import { mkdirSync, readFileSync, writeFileSync } from 'fs';
import { join, resolve } from 'path';

// Isolate benchmark cache away from production .repogenie_cache
process.env.REPOGENIE_CACHE_DIR = resolve(process.cwd(), '.repogenie_benchmark_cache');

import { StaticAnalyzer } from '../../server/src/analysis/staticAnalyzer.ts';
import { EvidenceExtractor } from '../../server/src/evidence/evidenceExtractor.ts';
import { EvidenceStore } from '../../server/src/evidence/evidenceStore.ts';
import { CitationValidator } from '../../server/src/intelligence/citationValidator.ts';
import { CanonicalReportBuilder } from '../../server/src/reports/canonicalReportBuilder.ts';
import { loadFixtureSnapshot } from './fixtureLoader.ts';

interface GroundTruthSpec {
  fixtureName: string;
  category: string;
  totalPhysicalFiles: number;
  expectedLanguages: string[];
  expectedPrimaryLanguage: string;
  expectedFrameworks: string[];
  expectedManifests: string[];
  expectedDependencies: string[];
  expectedEntryPoints: string[];
  expectedRoutes: Array<{ method: string; path: string; sourceFile: string }>;
  expectedDatabasesOrOrms: string[];
  expectedTestFrameworks: string[];
  expectedTestFileCount: number;
  expectedArchitectureBoundaries: string[];
}

interface FixtureBenchmarkResult {
  fixtureName: string;
  category: string;
  durationMs: number;
  fileDiscovery: {
    expectedFiles: number;
    discoveredFiles: number;
    selectedFiles: number;
    discoveryAccuracy: number;
    isPartialScan: boolean;
  };
  languages: {
    expectedPrimary: string;
    detectedPrimary: string;
    primaryMatch: boolean;
  };
  frameworks: {
    expected: string[];
    detected: string[];
    recall: number;
    precision: number;
    missing: string[];
    falsePositives: string[];
  };
  manifestsAndDependencies: {
    expectedManifests: string[];
    detectedManifests: string[];
    manifestRecall: number;
    expectedDependenciesCount: number;
    detectedDependenciesCount: number;
    dependencyRecall: number;
    missingDependencies: string[];
  };
  routes: {
    expectedCount: number;
    detectedCount: number;
    recall: number;
    precision: number;
    missingRoutes: string[];
    falseRoutes: string[];
  };
  dataLayer: {
    expected: string[];
    detected: string[];
    recall: number;
  };
  testing: {
    expectedTestFiles: number;
    detectedTestFiles: number;
    expectedFrameworks: string[];
    detectedFrameworks: string[];
    testingEvidencePaths: string[];
    hardcodedRootPackageBugDetected: boolean;
  };
  evidenceAndTraceability: {
    totalEvidenceRecords: number;
    totalChunks: number;
    validCitationsRate: number;
    ungroundedReportSections: number;
  };
  architecture: {
    expectedBoundaries: string[];
    detectedBoundaries: string[];
    canonicalDiagramNodes: number;
  };
  missingInformationHandling: {
    unavailableMetricsCount: number;
    testCoverageStatus: string;
  };
}

function calcSetMetrics(expected: string[], detected: string[]) {
  const expLower = expected.map((s) => s.toLowerCase());
  const detLower = detected.map((s) => s.toLowerCase());
  const hits = expected.filter((s) => detLower.includes(s.toLowerCase()));
  const missing = expected.filter((s) => !detLower.includes(s.toLowerCase()));
  const falsePositives = detected.filter((s) => !expLower.includes(s.toLowerCase()));

  const recall = expected.length === 0 ? 1 : hits.length / expected.length;
  const precision = detected.length === 0 ? (expected.length === 0 ? 1 : 0) : (detected.length - falsePositives.length) / detected.length;
  return { recall, precision, missing, falsePositives };
}

async function runBenchmark() {
  const fixturesRoot = resolve(process.cwd(), 'benchmarks/fixtures');
  const gtRoot = resolve(process.cwd(), 'benchmarks/ground-truth');
  const resultsDir = resolve(process.cwd(), 'benchmarks/results');
  mkdirSync(resultsDir, { recursive: true });

  const fixtureNames = [
    'small-service',
    'medium-fullstack',
    'large-modular',
    'monorepo-workspace',
    'unfamiliar-layout',
  ];

  const store = new EvidenceStore(resolve(process.cwd(), '.repogenie_benchmark_cache'));
  const results: FixtureBenchmarkResult[] = [];

  for (const name of fixtureNames) {
    const t0 = Date.now();
    const gtPath = join(gtRoot, `${name}.ground-truth.json`);
    const gt = JSON.parse(readFileSync(gtPath, 'utf-8')) as GroundTruthSpec;

    const snapshot = loadFixtureSnapshot(join(fixturesRoot, name), name);
    const profile = StaticAnalyzer.analyze(snapshot);
    const index = EvidenceExtractor.extractIndex(snapshot, profile);
    store.saveIndex(index);

    const canonical = CanonicalReportBuilder.build({ snapshot, index });

    // Evaluate framework recall/precision
    const detectedFrameworks = profile.frameworks.map((f) => f.name);
    const fwMetrics = calcSetMetrics(gt.expectedFrameworks, detectedFrameworks);

    // Evaluate manifest & dependency recall
    const detectedManifests = profile.manifests.map((m) => m.manifestPath);
    const manifestMetrics = calcSetMetrics(gt.expectedManifests, detectedManifests);
    const detectedDeps = Array.from(
      new Set(
        profile.manifests.flatMap((m) =>
          [...m.directDependencies, ...m.devDependencies].map((d) => d.name.toLowerCase())
        )
      )
    );
    const depMetrics = calcSetMetrics(gt.expectedDependencies, detectedDeps);

    // Evaluate routes
    const expRoutesStr = gt.expectedRoutes.map((r) => `${r.method} ${r.path}@${r.sourceFile}`);
    const detRoutesStr = profile.routes.map((r) => `${r.httpMethod} ${r.path}@${r.sourceFile}`);
    const routeMetrics = calcSetMetrics(expRoutesStr, detRoutesStr);

    // Evaluate data layer
    const detDataLayer = Array.from(new Set([...profile.dataLayer.databasesDetected, ...profile.dataLayer.ormsDetected]));
    const dlMetrics = calcSetMetrics(gt.expectedDatabasesOrOrms, detDataLayer);

    // Evaluate testing evidence file paths for monorepo root hardcoding bug
    const testingRecords = Object.values(index.records).filter((r) => r.category === 'TESTING_FACT');
    const testingEvidencePaths = testingRecords.map((r) => r.filePath);
    const hardcodedRootBug =
      name === 'monorepo-workspace' &&
      testingRecords.some((r) => r.sourceSnippet.includes('test:api') && r.filePath === 'package.json');

    // Evaluate citation traceability on all extracted evidence IDs
    const allEvIds = Object.keys(index.records);
    const citationCheck = CitationValidator.validateCitationList(allEvIds, index, {
      repoFullName: snapshot.identity.fullName,
      commitSha: snapshot.commitSha,
    });
    const validCitationsRate = allEvIds.length > 0 ? citationCheck.validIds.length / allEvIds.length : 1;

    // Language primary
    const detectedPrimaryLang = canonical.projectOverview.primaryLanguage;

    results.push({
      fixtureName: name,
      category: gt.category,
      durationMs: Date.now() - t0,
      fileDiscovery: {
        expectedFiles: gt.totalPhysicalFiles,
        discoveredFiles: snapshot.statistics.totalFiles,
        selectedFiles: snapshot.statistics.selectedFilesCount,
        discoveryAccuracy: Math.min(snapshot.statistics.totalFiles, gt.totalPhysicalFiles) / gt.totalPhysicalFiles,
        isPartialScan: snapshot.statistics.isPartialScan,
      },
      languages: {
        expectedPrimary: gt.expectedPrimaryLanguage,
        detectedPrimary: detectedPrimaryLang,
        primaryMatch: detectedPrimaryLang.toLowerCase() === gt.expectedPrimaryLanguage.toLowerCase(),
      },
      frameworks: {
        expected: gt.expectedFrameworks,
        detected: detectedFrameworks,
        recall: Number(fwMetrics.recall.toFixed(3)),
        precision: Number(fwMetrics.precision.toFixed(3)),
        missing: fwMetrics.missing,
        falsePositives: fwMetrics.falsePositives,
      },
      manifestsAndDependencies: {
        expectedManifests: gt.expectedManifests,
        detectedManifests,
        manifestRecall: Number(manifestMetrics.recall.toFixed(3)),
        expectedDependenciesCount: gt.expectedDependencies.length,
        detectedDependenciesCount: detectedDeps.length,
        dependencyRecall: Number(depMetrics.recall.toFixed(3)),
        missingDependencies: depMetrics.missing,
      },
      routes: {
        expectedCount: gt.expectedRoutes.length,
        detectedCount: profile.routes.length,
        recall: Number(routeMetrics.recall.toFixed(3)),
        precision: Number(routeMetrics.precision.toFixed(3)),
        missingRoutes: routeMetrics.missing,
        falseRoutes: routeMetrics.falsePositives,
      },
      dataLayer: {
        expected: gt.expectedDatabasesOrOrms,
        detected: detDataLayer,
        recall: Number(dlMetrics.recall.toFixed(3)),
      },
      testing: {
        expectedTestFiles: gt.expectedTestFileCount,
        detectedTestFiles: profile.testing.testFileCount,
        expectedFrameworks: gt.expectedTestFrameworks,
        detectedFrameworks: profile.testing.testFrameworks,
        testingEvidencePaths,
        hardcodedRootPackageBugDetected: hardcodedRootBug,
      },
      evidenceAndTraceability: {
        totalEvidenceRecords: index.metadata.totalRecords,
        totalChunks: index.metadata.totalChunks,
        validCitationsRate: Number(validCitationsRate.toFixed(3)),
        ungroundedReportSections: canonical.limitationsAndUnknowns.length === 0 ? 1 : 0,
      },
      architecture: {
        expectedBoundaries: gt.expectedArchitectureBoundaries,
        detectedBoundaries: canonical.architecture.moduleBoundaries,
        canonicalDiagramNodes: canonical.architecture.diagram.nodes.length,
      },
      missingInformationHandling: {
        unavailableMetricsCount: profile.unsupportedOrUnavailableMetrics.length,
        testCoverageStatus: profile.testing.coverageStatus,
      },
    });
  }

  const output = {
    generatedAt: new Date().toISOString(),
    thresholds: {
      languageAccuracyRequired: 1.0,
      frameworkRecallRequired: 0.9,
      frameworkPrecisionRequired: 1.0,
      routeRecallRequired: 0.9,
      dependencyRecallRequired: 1.0,
      citationTraceabilityRequired: 1.0,
    },
    summary: {
      fixturesEvaluated: results.length,
      avgFrameworkRecall: Number((results.reduce((a, b) => a + b.frameworks.recall, 0) / results.length).toFixed(3)),
      avgFrameworkPrecision: Number((results.reduce((a, b) => a + b.frameworks.precision, 0) / results.length).toFixed(3)),
      avgRouteRecall: Number((results.reduce((a, b) => a + b.routes.recall, 0) / results.length).toFixed(3)),
      avgDependencyRecall: Number((results.reduce((a, b) => a + b.manifestsAndDependencies.dependencyRecall, 0) / results.length).toFixed(3)),
      monorepoHardcodedTestManifestBugCount: results.filter((r) => r.testing.hardcodedRootPackageBugDetected).length,
    },
    results,
  };

  const outFile = join(resultsDir, 'repo-benchmark-results.json');
  writeFileSync(outFile, JSON.stringify(output, null, 2), 'utf-8');
  console.log(JSON.stringify(output.summary, null, 2));
  for (const r of results) {
    console.log(
      `[${r.fixtureName}] files=${r.fileDiscovery.discoveredFiles}/${r.fileDiscovery.expectedFiles} (selected=${r.fileDiscovery.selectedFiles}), fwRecall=${r.frameworks.recall}, routeRecall=${r.routes.recall} missingRoutes=${JSON.stringify(r.routes.missingRoutes)}, depRecall=${r.manifestsAndDependencies.dependencyRecall}, testFiles=${r.testing.detectedTestFiles}/${r.testing.expectedTestFiles}, hardcodedPkgBug=${r.testing.hardcodedRootPackageBugDetected}`
    );
  }
}

runBenchmark().catch((err) => {
  console.error(err);
  process.exit(1);
});
