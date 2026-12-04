/**
 * Milestone 5 Phase 3 — Real-World Repository Analysis Benchmark Runner
 * Evaluates RepoGenie's deterministic ingestion, classification, static analysis,
 * evidence extraction, and canonical report compilation across 12 pinned real-world repos.
 */

import { readFileSync, writeFileSync } from 'fs';
import { join, resolve } from 'path';
import { StaticAnalyzer } from '../../server/src/analysis/staticAnalyzer.ts';
import { EvidenceExtractor } from '../../server/src/evidence/evidenceExtractor.ts';
import { CitationValidator } from '../../server/src/intelligence/citationValidator.ts';
import { CanonicalReportBuilder } from '../../server/src/reports/canonicalReportBuilder.ts';
import { loadFixtureSnapshot } from '../runner/fixtureLoader.ts';

interface ManifestRepo {
  id: string;
  repoFullName: string;
  url: string;
  license: string;
  commitSha: string;
}

interface ExpectedRoute {
  method: string;
  path: string;
  sourceFile: string;
}

interface GroundTruthSpec {
  repository: string;
  commitSha: string;
  expectedPrimaryLanguage: string;
  expectedSecondaryLanguages: string[];
  expectedManifests: string[];
  expectedFrameworks: string[];
  expectedTestFrameworks: string[];
  expectedMajorDependencies: string[];
  expectedEntryPoints: string[];
  expectedRoutes: ExpectedRoute[];
  expectedModuleBoundaries: string[];
}

interface PRF1 {
  tp: number;
  fp: number;
  fn: number;
  precision: number;
  recall: number;
  f1: number;
}

function calcPRF1(expected: string[], detected: string[]): PRF1 {
  const expSet = new Set(expected.map((s) => s.toLowerCase()));
  const detSet = new Set(detected.map((s) => s.toLowerCase()));

  let tp = 0;
  for (const d of detSet) {
    if (expSet.has(d)) tp++;
  }
  const fp = detSet.size - tp;
  const fn = expSet.size - tp;
  const precision = detSet.size === 0 ? (expSet.size === 0 ? 1 : 0) : tp / detSet.size;
  const recall = expSet.size === 0 ? 1 : tp / expSet.size;
  const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
  return { tp, fp, fn, precision, recall, f1 };
}

function microAverage(items: PRF1[]): { precision: number; recall: number; f1: number } {
  const tp = items.reduce((a, b) => a + b.tp, 0);
  const fp = items.reduce((a, b) => a + b.fp, 0);
  const fn = items.reduce((a, b) => a + b.fn, 0);
  const precision = tp + fp === 0 ? 1 : tp / (tp + fp);
  const recall = tp + fn === 0 ? 1 : tp / (tp + fn);
  const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
  return {
    precision: Number(precision.toFixed(4)),
    recall: Number(recall.toFixed(4)),
    f1: Number(f1.toFixed(4)),
  };
}

function macroAverage(items: PRF1[]): { precision: number; recall: number; f1: number } {
  const n = items.length || 1;
  return {
    precision: Number((items.reduce((a, b) => a + b.precision, 0) / n).toFixed(4)),
    recall: Number((items.reduce((a, b) => a + b.recall, 0) / n).toFixed(4)),
    f1: Number((items.reduce((a, b) => a + b.f1, 0) / n).toFixed(4)),
  };
}

const NON_CODE_LANGUAGES = new Set(['JSON', 'Markdown', 'YAML', 'XML', 'TOML', 'Other']);
const MARKUP_OR_NOTEBOOK_LANGUAGES = new Set(['CSS', 'HTML', 'Jupyter Notebook', 'SQL', 'Shell']);

function pickDetectedPrimaryLanguage(languages: Record<string, number>): string | null {
  const codeRanked = Object.entries(languages)
    .filter(([lang]) => !NON_CODE_LANGUAGES.has(lang) && !MARKUP_OR_NOTEBOOK_LANGUAGES.has(lang))
    .sort((a, b) => b[1] - a[1]);
  if (codeRanked.length > 0) return codeRanked[0][0];

  const fallback = Object.entries(languages)
    .filter(([lang]) => !NON_CODE_LANGUAGES.has(lang))
    .sort((a, b) => b[1] - a[1]);
  return fallback[0]?.[0] ?? null;
}

function runRealWorldAnalysis(): void {
  const rwDir = resolve(process.cwd(), 'benchmarks/real-world');
  const manifest = JSON.parse(readFileSync(join(rwDir, 'manifest.json'), 'utf-8')) as {
    repositories: ManifestRepo[];
  };

  const repoResults: Array<Record<string, unknown>> = [];
  const manifestScores: PRF1[] = [];
  const frameworkScores: PRF1[] = [];
  const depScores: PRF1[] = [];
  const routeScoresHttpRepos: PRF1[] = [];
  const routePrecisionAllRepos: number[] = [];

  for (const repoMeta of manifest.repositories) {
    const repoDir = join(rwDir, 'repositories', repoMeta.id);
    const gt = JSON.parse(
      readFileSync(join(rwDir, 'ground-truth', `${repoMeta.id}.ground-truth.json`), 'utf-8')
    ) as GroundTruthSpec;

    const [owner, repo] = repoMeta.repoFullName.split('/');
    const t0 = performance.now();
    const snapshot = loadFixtureSnapshot(repoDir, repoMeta.id, {
      owner,
      repo,
      commitSha: repoMeta.commitSha,
    });
    const tSnap = performance.now() - t0;

    const t1 = performance.now();
    const profile = StaticAnalyzer.analyze(snapshot);
    const tStatic = performance.now() - t1;

    const t2 = performance.now();
    const index = EvidenceExtractor.extractIndex(snapshot, profile);
    const tEvid = performance.now() - t2;

    const report = CanonicalReportBuilder.build({ snapshot, index });

    const detectedPrimaryLang = pickDetectedPrimaryLanguage(snapshot.languages);
    const primaryLangMatch =
      detectedPrimaryLang?.toLowerCase() === gt.expectedPrimaryLanguage.toLowerCase();

    const detectedManifests = profile.manifests.map((m) => m.manifestPath);
    const manifestEval = calcPRF1(gt.expectedManifests, detectedManifests);
    manifestScores.push(manifestEval);

    const detectedFrameworkNames = profile.frameworks.map((f) => f.name);
    // Include detected ORMs that match expectedFrameworks (e.g. Mongoose)
    const detectedFrameworksAndOrms = Array.from(
      new Set([
        ...detectedFrameworkNames,
        ...profile.dataLayer.ormsDetected,
      ])
    );
    const frameworkEval = calcPRF1(gt.expectedFrameworks, detectedFrameworksAndOrms);
    frameworkScores.push(frameworkEval);

    const detectedDeps = new Set<string>();
    for (const m of profile.manifests) {
      for (const d of [...m.directDependencies, ...m.devDependencies]) {
        detectedDeps.add(d.name.toLowerCase());
      }
    }
    const foundMajorDeps = gt.expectedMajorDependencies.filter((d) => detectedDeps.has(d.toLowerCase()));
    const depEval: PRF1 = {
      tp: foundMajorDeps.length,
      fp: 0,
      fn: gt.expectedMajorDependencies.length - foundMajorDeps.length,
      precision: 1,
      recall:
        gt.expectedMajorDependencies.length === 0
          ? 1
          : foundMajorDeps.length / gt.expectedMajorDependencies.length,
      f1: 0,
    };
    depEval.f1 = depEval.recall === 0 ? 0 : (2 * depEval.precision * depEval.recall) / (depEval.precision + depEval.recall);
    depScores.push(depEval);

    // Route evaluation matching (method + path OR normalized path ending)
    const expRouteKeys = gt.expectedRoutes.map((r) => `${r.method.toUpperCase()} ${r.path}`);
    const detRouteKeys = profile.routes.map((r) => `${r.httpMethod.toUpperCase()} ${r.path}`);
    const matchedExpectedRoutes = gt.expectedRoutes.filter((er) =>
      profile.routes.some(
        (dr) =>
          dr.httpMethod.toUpperCase() === er.method.toUpperCase() &&
          (dr.path === er.path || dr.path === `/${er.path}` || `/${dr.path}` === er.path)
      )
    );
    const routeRecall = gt.expectedRoutes.length === 0 ? 1 : matchedExpectedRoutes.length / gt.expectedRoutes.length;
    const routePrecision =
      detRouteKeys.length === 0
        ? gt.expectedRoutes.length === 0
          ? 1
          : 0
        : Math.min(1, matchedExpectedRoutes.length / detRouteKeys.length);
    const routeF1 = routePrecision + routeRecall === 0 ? 0 : (2 * routePrecision * routeRecall) / (routePrecision + routeRecall);
    const routeEval: PRF1 = {
      tp: matchedExpectedRoutes.length,
      fp: Math.max(0, detRouteKeys.length - matchedExpectedRoutes.length),
      fn: gt.expectedRoutes.length - matchedExpectedRoutes.length,
      precision: routePrecision,
      recall: routeRecall,
      f1: routeF1,
    };
    if (gt.expectedRoutes.length > 0) {
      routeScoresHttpRepos.push(routeEval);
    }
    routePrecisionAllRepos.push(routePrecision);

    // Validate all cited evidence IDs in index & report
    const allEvIds = Object.keys(index.records);
    const citationCheck = CitationValidator.validateCitationList(allEvIds, index, {
      repoFullName: snapshot.identity.fullName,
      commitSha: snapshot.commitSha,
    });
    const citationValidityRate = allEvIds.length === 0 ? 1 : citationCheck.resolved.length / allEvIds.length;

    const record = {
      id: repoMeta.id,
      repoFullName: repoMeta.repoFullName,
      commitSha: repoMeta.commitSha,
      totalFiles: snapshot.statistics.totalFiles,
      selectedFiles: snapshot.statistics.selectedFilesCount,
      isPartialScan: snapshot.statistics.isPartialScan,
      timingsMs: {
        snapshotLoadMs: Number(tSnap.toFixed(2)),
        staticAnalysisMs: Number(tStatic.toFixed(2)),
        evidenceExtractionMs: Number(tEvid.toFixed(2)),
      },
      primaryLanguage: {
        expected: gt.expectedPrimaryLanguage,
        detected: detectedPrimaryLang,
        rawLanguageMap: snapshot.languages,
        exactMatch: primaryLangMatch,
      },
      manifests: {
        expected: gt.expectedManifests,
        detected: detectedManifests,
        missing: gt.expectedManifests.filter((m) => !detectedManifests.includes(m)),
        precision: Number(manifestEval.precision.toFixed(4)),
        recall: Number(manifestEval.recall.toFixed(4)),
        f1: Number(manifestEval.f1.toFixed(4)),
      },
      frameworks: {
        expected: gt.expectedFrameworks,
        detected: detectedFrameworksAndOrms,
        missing: gt.expectedFrameworks.filter((f) => !detectedFrameworksAndOrms.map((x) => x.toLowerCase()).includes(f.toLowerCase())),
        falsePositives: detectedFrameworksAndOrms.filter((f) => !gt.expectedFrameworks.map((x) => x.toLowerCase()).includes(f.toLowerCase())),
        precision: Number(frameworkEval.precision.toFixed(4)),
        recall: Number(frameworkEval.recall.toFixed(4)),
        f1: Number(frameworkEval.f1.toFixed(4)),
      },
      dependencies: {
        expectedMajorCount: gt.expectedMajorDependencies.length,
        matchedMajorCount: foundMajorDeps.length,
        missingMajor: gt.expectedMajorDependencies.filter((d) => !detectedDeps.has(d.toLowerCase())),
        totalUniqueDetected: profile.totalUniqueDependencies,
        recall: Number(depEval.recall.toFixed(4)),
      },
      routes: {
        expectedCount: gt.expectedRoutes.length,
        detectedCount: detRouteKeys.length,
        matchedSampleCount: matchedExpectedRoutes.length,
        sampleDetectedRoutes: detRouteKeys.slice(0, 12),
        expectedSample: expRouteKeys.slice(0, 12),
        precision: Number(routeEval.precision.toFixed(4)),
        recall: Number(routeEval.recall.toFixed(4)),
        f1: Number(routeEval.f1.toFixed(4)),
      },
      testing: {
        expected: gt.expectedTestFrameworks,
        detected: profile.testing.testFrameworks,
      },
      architecture: {
        expectedBoundaries: gt.expectedModuleBoundaries,
        detectedBoundaries: report.architecture.moduleBoundaries,
      },
      evidence: {
        totalRecords: index.metadata.totalRecords,
        totalChunks: index.metadata.totalChunks,
        citationValidityRate: Number(citationValidityRate.toFixed(4)),
        citationRejectedCount: citationCheck.rejectedIds.length,
      },
    };

    repoResults.push(record);
    console.log(
      `[${repoMeta.id}] lang=${detectedPrimaryLang}(${primaryLangMatch ? 'OK' : 'MISS:' + gt.expectedPrimaryLanguage}) | man=${manifestEval.recall.toFixed(2)}/${manifestEval.precision.toFixed(2)} | fw=${frameworkEval.recall.toFixed(2)}/${frameworkEval.precision.toFixed(2)} | deps=${depEval.recall.toFixed(2)} | routes=${routeEval.recall.toFixed(2)}(det=${detRouteKeys.length}/exp=${gt.expectedRoutes.length}) | evid=${index.metadata.totalRecords}`
    );
  }

  const primaryLangCorrectCount = repoResults.filter(
    (r) => (r.primaryLanguage as { exactMatch: boolean }).exactMatch
  ).length;

  const summary = {
    generatedAt: new Date().toISOString(),
    repositoriesEvaluated: repoResults.length,
    primaryLanguageAccuracy: Number((primaryLangCorrectCount / repoResults.length).toFixed(4)),
    primaryLanguageCorrectCount: primaryLangCorrectCount,
    manifests: {
      macro: macroAverage(manifestScores),
      micro: microAverage(manifestScores),
    },
    frameworks: {
      macro: macroAverage(frameworkScores),
      micro: microAverage(frameworkScores),
    },
    dependencies: {
      macroRecall: Number((depScores.reduce((a, b) => a + b.recall, 0) / depScores.length).toFixed(4)),
      micro: microAverage(depScores),
    },
    routesOnHttpRepos: {
      repoCount: routeScoresHttpRepos.length,
      macro: macroAverage(routeScoresHttpRepos),
      micro: microAverage(routeScoresHttpRepos),
    },
    zeroRouteReposCount: repoResults.filter((r) => (r.routes as { expectedCount: number }).expectedCount === 0).length,
    avgCitationValidityRate: Number(
      (
        repoResults.reduce((a, b) => a + (b.evidence as { citationValidityRate: number }).citationValidityRate, 0) /
        repoResults.length
      ).toFixed(4)
    ),
  };

  writeFileSync(
    join(rwDir, 'results', 'repository-analysis-results.json'),
    JSON.stringify({ summary, repositories: repoResults }, null, 2),
    'utf-8'
  );
  console.log('\n=== SUMMARY ===\n', JSON.stringify(summary, null, 2));
}

runRealWorldAnalysis();
