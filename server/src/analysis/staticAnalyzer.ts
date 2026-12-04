/**
 * Static Analysis Engine Orchestrator
 * Consumes a RepositorySnapshot and produces the CanonicalRepositoryProfile.
 */

import type { RepositorySnapshot } from '../github/types.ts';
import { FrameworkDetector } from './frameworkDetector.ts';
import { ManifestParser } from './manifestParser.ts';
import { RiskIndicatorGenerator } from './riskIndicators.ts';
import { RouteExtractor } from './routeExtractor.ts';
import { SourceMetricsCalculator } from './sourceMetrics.ts';
import type {
  AnalysisEvidence,
  CanonicalRepositoryProfile,
  ManifestAnalysis,
} from './types.ts';

export class StaticAnalyzer {
  static analyze(snapshot: RepositorySnapshot): CanonicalRepositoryProfile {
    const discoveredPaths = snapshot.tree.map((i) => i.path);
    const manifests: ManifestAnalysis[] = [];
    const allEvidence: AnalysisEvidence[] = [];

    // 1. Parse all discovered package manifests
    for (const [manifestPath, content] of Object.entries(snapshot.manifests)) {
      if (manifestPath.endsWith('package.json')) {
        manifests.push(ManifestParser.parsePackageJson(content, manifestPath, discoveredPaths));
      } else if (manifestPath.endsWith('requirements.txt')) {
        manifests.push(ManifestParser.parseRequirementsTxt(content, manifestPath));
      } else if (manifestPath.endsWith('pyproject.toml')) {
        manifests.push(ManifestParser.parsePyprojectToml(content, manifestPath, discoveredPaths));
      } else if (manifestPath.endsWith('go.mod')) {
        manifests.push(ManifestParser.parseGoMod(content, manifestPath, discoveredPaths));
      } else if (manifestPath.endsWith('Cargo.toml')) {
        manifests.push(ManifestParser.parseCargoToml(content, manifestPath, discoveredPaths));
      } else if (manifestPath.endsWith('pom.xml')) {
        manifests.push(ManifestParser.parsePomXml(content, manifestPath));
      } else if (/build\.gradle(\.kts)?$/i.test(manifestPath)) {
        manifests.push(ManifestParser.parseBuildGradle(content, manifestPath));
      } else if (manifestPath.endsWith('setup.py')) {
        manifests.push(ManifestParser.parseSetupPy(content, manifestPath));
      }
    }

    // Calculate total unique dependencies across all parsed manifests
    const uniqueDependencyNames = new Set<string>();
    for (const m of manifests) {
      for (const d of [...m.directDependencies, ...m.devDependencies]) {
        uniqueDependencyNames.add(`${m.ecosystem}:${d.name.toLowerCase()}`);
      }
    }

    // 2. Compute exact source code measurements from selected files
    const sourceMetrics = SourceMetricsCalculator.calculate(snapshot.selectedFiles);

    // 3. Detect Frameworks and Tooling
    const { frameworks, evidence: frameworkEvidence } = FrameworkDetector.detectFrameworks(
      manifests,
      discoveredPaths
    );
    allEvidence.push(...frameworkEvidence);

    // 4. Detect Database & Data Layer
    const dataLayer = FrameworkDetector.detectDataLayer(manifests, discoveredPaths);
    allEvidence.push(...dataLayer.evidence);

    // 5. Detect Testing Infrastructure
    const testing = FrameworkDetector.detectTesting(manifests, discoveredPaths);
    allEvidence.push(...testing.evidence);

    // 6. Detect CI/CD & Deployments
    const cicd = FrameworkDetector.detectCICD(discoveredPaths);
    allEvidence.push(...cicd.evidence);

    // 7. Extract API Routes
    const routes = RouteExtractor.extractRoutes(snapshot.selectedFiles);

    // 8. Generate Conservative Risk Indicators
    const riskIndicators = RiskIndicatorGenerator.evaluate({
      manifests,
      testing,
      cicd,
      selectedFiles: snapshot.selectedFiles,
    });

    // 9. Transparently document metrics that cannot be verified statically
    const unsupportedOrUnavailableMetrics = [
      'Test Coverage Percentage: Requires active runtime test execution with coverage instrumentors (e.g. c8, istanbul, coverage.py).',
      'Runtime Performance / Latency: Requires live deployment benchmarking under load.',
      'Maintainability Index / Arbitrary Complexity Scores: Omitted to prevent misleading fabrication; rely instead on concrete line metrics and risk findings.',
      'PR Merge Time & Issue Response Time: Omitted where not directly measured from historical GitHub events.',
    ];

    return {
      identity: snapshot.identity,
      commitSha: snapshot.commitSha,
      analyzedAt: new Date().toISOString(),
      sourceMetrics,
      manifests,
      totalUniqueDependencies: uniqueDependencyNames.size,
      frameworks,
      routes,
      dataLayer,
      testing,
      cicd,
      riskIndicators,
      evidenceReferences: allEvidence,
      unsupportedOrUnavailableMetrics,
    };
  }
}
