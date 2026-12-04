import { describe, expect, it } from 'vitest';
import { FrameworkDetector } from '../server/src/analysis/frameworkDetector.ts';
import { ManifestParser } from '../server/src/analysis/manifestParser.ts';
import { RouteExtractor } from '../server/src/analysis/routeExtractor.ts';
import { SourceMetricsCalculator } from '../server/src/analysis/sourceMetrics.ts';
import { StaticAnalyzer } from '../server/src/analysis/staticAnalyzer.ts';
import type { RepositorySnapshot, SelectedSourceFile } from '../server/src/github/types.ts';

describe('Deterministic Static Analysis Engine', () => {
  describe('ManifestParser', () => {
    it('parses package.json dependencies and detects missing lockfile', () => {
      const pkgJson = JSON.stringify({
        name: 'my-app',
        dependencies: {
          react: '^19.0.0',
          express: '^4.21.0',
        },
        devDependencies: {
          vitest: '^3.0.0',
        },
        scripts: {
          test: 'vitest run',
        },
      });

      const result = ManifestParser.parsePackageJson(pkgJson, 'package.json', ['package.json']);
      expect(result.ecosystem).toBe('npm');
      expect(result.directDependencies.length).toBe(2);
      expect(result.devDependencies.length).toBe(1);
      expect(result.lockfilePresent).toBe(false);
      expect(result.scriptsConfigured?.test).toBe('vitest run');

      // Now with lockfile present
      const resultWithLock = ManifestParser.parsePackageJson(pkgJson, 'package.json', [
        'package.json',
        'package-lock.json',
      ]);
      expect(resultWithLock.lockfilePresent).toBe(true);
      expect(resultWithLock.lockfilePath).toBe('package-lock.json');
    });

    it('parses Python requirements.txt cleanly ignoring flags and comments', () => {
      const reqTxt = `# Dependencies
fastapi==0.110.0
uvicorn>=0.28.0
-r other-requirements.txt
# End`;

      const result = ManifestParser.parseRequirementsTxt(reqTxt);
      expect(result.ecosystem).toBe('pypi');
      expect(result.directDependencies.length).toBe(2);
      expect(result.directDependencies[0].name).toBe('fastapi');
      expect(result.directDependencies[0].version).toBe('==0.110.0');
    });

    it('parses Go go.mod modules and required versions', () => {
      const goMod = `module example.com/myrepo

go 1.22

require (
    github.com/gin-gonic/gin v1.9.1
    github.com/stretchr/testify v1.8.4
)`;

      const result = ManifestParser.parseGoMod(goMod, 'go.mod', ['go.mod', 'go.sum']);
      expect(result.ecosystem).toBe('go');
      expect(result.directDependencies.length).toBe(2);
      expect(result.directDependencies[0].name).toBe('github.com/gin-gonic/gin');
      expect(result.lockfilePresent).toBe(true);
      expect(result.lockfilePath).toBe('go.sum');
    });

    it('parses Rust Cargo.toml dependencies', () => {
      const cargoToml = `[package]
name = "mycrate"
version = "0.1.0"

[dependencies]
tokio = "1.0"
serde = { version = "1.0", features = ["derive"] }

[dev-dependencies]
criterion = "0.4"`;

      const result = ManifestParser.parseCargoToml(cargoToml, 'Cargo.toml', ['Cargo.toml']);
      expect(result.ecosystem).toBe('cargo');
      expect(result.directDependencies.length).toBe(2);
      expect(result.devDependencies.length).toBe(1);
      expect(result.lockfilePresent).toBe(false);
    });
  });

  describe('SourceMetricsCalculator', () => {
    it('calculates reproducible lines, non-empty, and blank lines from actual source', () => {
      const files: SelectedSourceFile[] = [
        {
          path: 'src/app.ts',
          sha: 'sha1',
          size: 100,
          category: 'source',
          content: 'import express from "express";\n\n// Initialize server\nconst app = express();',
          isTruncated: false,
          redactionsCount: 0,
        },
      ];

      const metrics = SourceMetricsCalculator.calculate(files);
      expect(metrics.totalFilesMeasured).toBe(1);
      expect(metrics.physicalLines).toBe(4);
      expect(metrics.blankLines).toBe(1);
      expect(metrics.nonEmptyLines).toBe(3);
      expect(metrics.commentLinesEstimated).toBe(1);
      expect(metrics.filesByLanguage['TypeScript']).toBe(1);
    });
  });

  describe('FrameworkDetector & RouteExtractor', () => {
    it('detects frameworks and endpoints with concrete evidence', () => {
      const manifests = [
        ManifestParser.parsePackageJson(
          JSON.stringify({
            dependencies: { react: '^19.0.0', express: '^4.21.0', '@prisma/client': '^5.0.0' },
            devDependencies: { vite: '^7.0.0', vitest: '^3.0.0' },
          })
        ),
      ];

      const discoveredPaths = [
        'package.json',
        'vite.config.ts',
        'schema.prisma',
        '.github/workflows/ci.yml',
      ];

      const { frameworks } = FrameworkDetector.detectFrameworks(manifests, discoveredPaths);
      const frameworkNames = frameworks.map((f) => f.name);
      expect(frameworkNames).toContain('React');
      expect(frameworkNames).toContain('Vite');
      expect(frameworkNames).toContain('Express');

      const dataLayer = FrameworkDetector.detectDataLayer(manifests, discoveredPaths);
      expect(dataLayer.ormsDetected).toContain('Prisma');
      expect(dataLayer.schemaFiles).toContain('schema.prisma');

      const cicd = FrameworkDetector.detectCICD(discoveredPaths);
      expect(cicd.providers).toContain('GitHub Actions');

      // Route extraction
      const routeFiles: SelectedSourceFile[] = [
        {
          path: 'src/routes/api.ts',
          sha: 'sha_r',
          size: 150,
          category: 'route',
          content: `router.get('/health', (req, res) => res.json({ ok: true }));\nrouter.post('/users', handler);`,
          isTruncated: false,
          redactionsCount: 0,
        },
      ];

      const routes = RouteExtractor.extractRoutes(routeFiles);
      expect(routes.length).toBe(2);
      expect(routes[0].httpMethod).toBe('GET');
      expect(routes[0].path).toBe('/health');
      expect(routes[1].httpMethod).toBe('POST');
      expect(routes[1].path).toBe('/users');
    });
  });

  describe('StaticAnalyzer (Full Canonical Profile)', () => {
    it('compiles full canonical profile and identifies risk indicators honestly', () => {
      const mockSnapshot: RepositorySnapshot = {
        identity: {
          owner: 'NANDANS26',
          repo: 'RepoGenie',
          fullName: 'NANDANS26/RepoGenie',
          defaultBranch: 'main',
          resolvedRef: 'main',
          commitSha: 'c3224ee1234567890abcdef',
          isPrivate: false,
          updatedAt: '2026-11-18T00:00:00Z',
        },
        commitSha: 'c3224ee1234567890abcdef',
        ingestedAt: '2026-11-18T00:00:00Z',
        tree: [
          { path: 'package.json', mode: '100644', type: 'blob', sha: 'sha1' },
          { path: 'src/index.ts', mode: '100644', type: 'blob', sha: 'sha2' },
        ],
        selectedFiles: [
          {
            path: 'src/index.ts',
            sha: 'sha2',
            size: 50,
            category: 'source',
            content: 'console.log("RepoGenie");',
            isTruncated: false,
            redactionsCount: 0,
          },
        ],
        manifests: {
          'package.json': JSON.stringify({ name: 'repogenie', dependencies: { react: '^19.0.0' } }),
        },
        languages: { TypeScript: 100 },
        statistics: {
          totalDiscoveredItems: 2,
          totalFiles: 2,
          totalDirectories: 0,
          selectedFilesCount: 1,
          selectedBytesCount: 50,
          skippedFilesCount: 1,
          truncatedTree: false,
          durationMs: 50,
          isPartialScan: false,
        },
        warnings: [],
      };

      const profile = StaticAnalyzer.analyze(mockSnapshot);
      expect(profile.commitSha).toBe('c3224ee1234567890abcdef');
      expect(profile.totalUniqueDependencies).toBe(1);
      expect(profile.testing.testCoverage).toBeNull();
      expect(profile.testing.coverageStatus).toBe('UNAVAILABLE_WITHOUT_EXECUTION');
      expect(profile.unsupportedOrUnavailableMetrics.length).toBeGreaterThan(0);

      // Should identify missing CI and missing tests as risk indicators
      const riskIds = profile.riskIndicators.map((r) => r.id);
      expect(riskIds).toContain('RISK_NO_CI_WORKFLOW');
      expect(riskIds).toContain('RISK_NO_TESTS_FOUND');
    });
  });
});
