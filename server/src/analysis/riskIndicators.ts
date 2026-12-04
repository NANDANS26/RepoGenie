/**
 * Conservative Engineering Risk Indicator Generator
 * Replaces fabricated "quality scores" with verified, actionable findings.
 */

import type { SelectedSourceFile } from '../github/types.ts';
import type { CICDFindings, ManifestAnalysis, RiskIndicator, TestingFindings } from './types.ts';

export class RiskIndicatorGenerator {
  static evaluate(data: {
    manifests: ManifestAnalysis[];
    testing: TestingFindings;
    cicd: CICDFindings;
    selectedFiles: SelectedSourceFile[];
  }): RiskIndicator[] {
    const indicators: RiskIndicator[] = [];

    // 1. Check CI/CD Presence
    if (data.cicd.workflowFiles.length === 0 && data.cicd.providers.length === 0) {
      indicators.push({
        id: 'RISK_NO_CI_WORKFLOW',
        category: 'maintenance',
        severity: 'medium',
        title: 'No CI/CD Workflows Detected',
        description:
          'No automated CI/CD pipeline configuration (such as GitHub Actions or GitLab CI) was discovered in the repository.',
        confidence: 'verified',
      });
    }

    // 2. Check Testing Infrastructure
    if (data.testing.testFileCount === 0 && data.testing.testFrameworks.length === 0) {
      indicators.push({
        id: 'RISK_NO_TESTS_FOUND',
        category: 'testing',
        severity: 'high',
        title: 'No Automated Tests Detected',
        description:
          'No test files (*.test.*, *.spec.*) or test framework dependencies were identified in the repository snapshot.',
        confidence: 'verified',
      });
    } else if (data.testing.testFileCount > 0 && data.testing.testScriptsConfigured.length === 0) {
      indicators.push({
        id: 'RISK_TEST_FILES_WITHOUT_SCRIPTS',
        category: 'testing',
        severity: 'low',
        title: 'Test Files Present Without Configured Test Scripts',
        description: `Discovered ${data.testing.testFileCount} test files, but no manifest script (e.g. "npm test") is configured to run them.`,
        confidence: 'verified',
      });
    }

    // 3. Check Lockfile Presence
    for (const m of data.manifests) {
      if (!m.lockfilePresent && (m.ecosystem === 'npm' || m.ecosystem === 'cargo')) {
        indicators.push({
          id: `RISK_MISSING_LOCKFILE_${m.manifestPath.replace(/[^A-Za-z0-9]/g, '_')}`,
          category: 'maintenance',
          severity: 'medium',
          title: `Missing Dependency Lockfile for ${m.manifestPath}`,
          description: `Manifest "${m.manifestPath}" declared ${m.totalDependencies} dependencies, but no matching lockfile (e.g. package-lock.json) was found. This can lead to non-deterministic builds.`,
          evidenceSource: m.manifestPath,
          confidence: 'verified',
        });
      }
    }

    // 4. Check Secrets Detected During Ingestion
    for (const file of data.selectedFiles) {
      if (file.redactionsCount > 0) {
        indicators.push({
          id: `RISK_SECRET_REDACTED_${file.path.replace(/[^A-Za-z0-9]/g, '_')}`,
          category: 'security',
          severity: 'high',
          title: `Potential Secret Credentials Found in ${file.path}`,
          description: `During ingestion, ${file.redactionsCount} credential/token pattern(s) were detected and redacted. Inspect this file to ensure secrets are not committed into version control.`,
          evidenceSource: file.path,
          confidence: 'high',
        });
      }
    }

    // 5. Check for Excessively Large Source Files (>2000 lines)
    for (const file of data.selectedFiles) {
      const lineCount = file.content.split(/\r?\n/).length;
      if (lineCount > 2000 && !file.path.endsWith('.json') && !file.path.endsWith('.lock')) {
        indicators.push({
          id: `RISK_OVERSIZED_FILE_${file.path.replace(/[^A-Za-z0-9]/g, '_')}`,
          category: 'quality',
          severity: 'low',
          title: `Large Source File (${lineCount} lines): ${file.path}`,
          description: `File contains ${lineCount} lines. Large monolithic files can increase cognitive load and complexity.`,
          evidenceSource: file.path,
          confidence: 'verified',
        });
      }
    }

    return indicators;
  }
}
