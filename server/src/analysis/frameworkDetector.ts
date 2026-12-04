/**
 * Evidence-Backed Framework, Platform, Database, and Tooling Detector
 * Never infers a framework without concrete manifest, config, or source code evidence.
 */

import type {
  AnalysisEvidence,
  CICDFindings,
  DataLayerFindings,
  DetectedFramework,
  ManifestAnalysis,
  TestingFindings,
} from './types.ts';

interface FrameworkRule {
  name: string;
  category: 'frontend' | 'backend' | 'fullstack' | 'testing' | 'mobile' | 'cli' | 'desktop';
  indicatorPackages?: string[];
  indicatorFiles?: RegExp[];
}

const FRAMEWORK_RULES: FrameworkRule[] = [
  // Frontend
  { name: 'React', category: 'frontend', indicatorPackages: ['react', 'react-dom'] },
  { name: 'Vite', category: 'frontend', indicatorPackages: ['vite', '@vitejs/plugin-react', '@vitejs/plugin-vue'], indicatorFiles: [/vite\.config\.(ts|js|mjs)/] },
  { name: 'Next.js', category: 'fullstack', indicatorPackages: ['next'], indicatorFiles: [/next\.config\.(js|ts|mjs)/] },
  { name: 'Vue.js', category: 'frontend', indicatorPackages: ['vue'], indicatorFiles: [/vue\.config\.js/] },
  { name: 'Angular', category: 'frontend', indicatorPackages: ['@angular/core'], indicatorFiles: [/angular\.json/] },
  { name: 'Svelte', category: 'frontend', indicatorPackages: ['svelte', '@sveltejs/kit'] },
  { name: 'Tailwind CSS', category: 'frontend', indicatorPackages: ['tailwindcss'], indicatorFiles: [/tailwind\.config\.(js|ts)/] },

  // Backend
  { name: 'Express', category: 'backend', indicatorPackages: ['express'] },
  { name: 'Fastify', category: 'backend', indicatorPackages: ['fastify'] },
  { name: 'NestJS', category: 'backend', indicatorPackages: ['@nestjs/core'] },
  { name: 'Koa', category: 'backend', indicatorPackages: ['koa'] },
  { name: 'FastAPI', category: 'backend', indicatorPackages: ['fastapi'] },
  { name: 'Django', category: 'backend', indicatorPackages: ['django'], indicatorFiles: [/manage\.py/] },
  { name: 'Flask', category: 'backend', indicatorPackages: ['flask'] },
  { name: 'Spring Boot', category: 'backend', indicatorPackages: ['spring-boot-starter-web', 'spring-boot-starter-webmvc'], indicatorFiles: [/src\/main\/java\/.*Application\.java/] },
  { name: 'Gin', category: 'backend', indicatorPackages: ['github.com/gin-gonic/gin'] },
];

const DATABASE_ORM_PACKAGES: Record<string, { type: 'orm' | 'database'; name: string }> = {
  prisma: { type: 'orm', name: 'Prisma' },
  '@prisma/client': { type: 'orm', name: 'Prisma' },
  typeorm: { type: 'orm', name: 'TypeORM' },
  mongoose: { type: 'orm', name: 'Mongoose (MongoDB)' },
  drizzle: { type: 'orm', name: 'Drizzle ORM' },
  'drizzle-orm': { type: 'orm', name: 'Drizzle ORM' },
  sequelize: { type: 'orm', name: 'Sequelize' },
  sqlalchemy: { type: 'orm', name: 'SQLAlchemy' },
  sqlmodel: { type: 'orm', name: 'SQLModel' },
  'gorm.io/gorm': { type: 'orm', name: 'GORM' },
  pg: { type: 'database', name: 'PostgreSQL' },
  postgres: { type: 'database', name: 'PostgreSQL' },
  psycopg: { type: 'database', name: 'PostgreSQL' },
  psycopg2: { type: 'database', name: 'PostgreSQL' },
  'gorm.io/driver/postgres': { type: 'database', name: 'PostgreSQL' },
  'postgresql': { type: 'database', name: 'PostgreSQL' },
  mysql2: { type: 'database', name: 'MySQL' },
  'gorm.io/driver/mysql': { type: 'database', name: 'MySQL' },
  mongodb: { type: 'database', name: 'MongoDB' },
  redis: { type: 'database', name: 'Redis' },
  ioredis: { type: 'database', name: 'Redis' },
  sqlite3: { type: 'database', name: 'SQLite' },
  better_sqlite3: { type: 'database', name: 'SQLite' },
  'gorm.io/driver/sqlite': { type: 'database', name: 'SQLite' },
};

const TEST_FRAMEWORK_PACKAGES = [
  'vitest', 'jest', 'mocha', 'chai', 'cypress', '@playwright/test', 'playwright',
  'supertest', '@testing-library/react', 'pytest', 'unittest',
  'spring-boot-starter-test', 'github.com/stretchr/testify',
];

const NON_PRIMARY_MANIFEST_OR_CONFIG = /(^|\/)(benchmarks?|perf[-_]?measures?|fixtures?|examples?|runtime-tests)\//i;

export class FrameworkDetector {
  static detectFrameworks(
    manifests: ManifestAnalysis[],
    discoveredPaths: string[]
  ): { frameworks: DetectedFramework[]; evidence: AnalysisEvidence[] } {
    const primaryManifests = manifests.filter((m) => !NON_PRIMARY_MANIFEST_OR_CONFIG.test(m.manifestPath));
    const effectiveManifests = primaryManifests.length > 0 ? primaryManifests : manifests;
    const primaryPaths = discoveredPaths.filter((p) => !NON_PRIMARY_MANIFEST_OR_CONFIG.test(p));
    const effectivePaths = primaryPaths.length > 0 ? primaryPaths : discoveredPaths;

    const allDependencies = new Map<string, string>(); // name -> sourceManifest
    for (const m of effectiveManifests) {
      for (const dep of [...m.directDependencies, ...m.devDependencies]) {
        allDependencies.set(dep.name.toLowerCase(), m.manifestPath);
      }
    }

    const detected: DetectedFramework[] = [];
    const evidenceList: AnalysisEvidence[] = [];

    for (const rule of FRAMEWORK_RULES) {
      const evidence: AnalysisEvidence[] = [];

      // Check package matches
      if (rule.indicatorPackages) {
        for (const pkg of rule.indicatorPackages) {
          const manifestPath = allDependencies.get(pkg.toLowerCase());
          if (manifestPath) {
            evidence.push({
              filePath: manifestPath,
              findingType: 'dependency_match',
              description: `Declared dependency "${pkg}" found in ${manifestPath}`,
              confidence: 'verified',
            });
          }
        }
      }

      // Check config file matches
      if (rule.indicatorFiles) {
        for (const fileRegex of rule.indicatorFiles) {
          const matchedFile = effectivePaths.find((p) => fileRegex.test(p));
          if (matchedFile) {
            evidence.push({
              filePath: matchedFile,
              findingType: 'config_file_match',
              description: `Configuration file matching framework pattern discovered: ${matchedFile}`,
              confidence: 'verified',
            });
          }
        }
      }

      if (evidence.length > 0) {
        detected.push({
          name: rule.name,
          category: rule.category,
          confidence: 'verified',
          evidence,
        });
        evidenceList.push(...evidence);
      }
    }

    return { frameworks: detected, evidence: evidenceList };
  }

  static detectDataLayer(
    manifests: ManifestAnalysis[],
    discoveredPaths: string[]
  ): DataLayerFindings {
    const databases = new Set<string>();
    const orms = new Set<string>();
    const evidence: AnalysisEvidence[] = [];

    for (const m of manifests) {
      for (const dep of [...m.directDependencies, ...m.devDependencies]) {
        const match = DATABASE_ORM_PACKAGES[dep.name.toLowerCase()];
        if (match) {
          if (match.type === 'database') databases.add(match.name);
          if (match.type === 'orm') orms.add(match.name);
          evidence.push({
            filePath: m.manifestPath,
            findingType: `${match.type}_package_match`,
            description: `Declared ${match.type} library "${dep.name}" in ${m.manifestPath}`,
            confidence: 'verified',
          });
        }
      }
    }

    const schemaFiles = discoveredPaths.filter((p) =>
      /(^|\/)(schema\.prisma|schema\.sql|models?\/.*\.ts|models?\/.*\.py)$/i.test(p)
    );
    const migrationFiles = discoveredPaths.filter((p) =>
      /(^|\/)(migrations?\/|db\/migrations\/)/i.test(p)
    );

    return {
      databasesDetected: Array.from(databases),
      ormsDetected: Array.from(orms),
      schemaFiles,
      migrationFiles,
      evidence,
    };
  }

  static detectTesting(
    manifests: ManifestAnalysis[],
    discoveredPaths: string[]
  ): TestingFindings {
    const testFrameworks: string[] = [];
    const evidence: AnalysisEvidence[] = [];

    for (const m of manifests) {
      for (const dep of [...m.directDependencies, ...m.devDependencies]) {
        if (TEST_FRAMEWORK_PACKAGES.includes(dep.name.toLowerCase())) {
          testFrameworks.push(dep.name);
          evidence.push({
            filePath: m.manifestPath,
            findingType: 'test_framework_dependency',
            description: `Testing package "${dep.name}" declared in ${m.manifestPath}`,
            confidence: 'verified',
          });
        }
      }
    }

    const testFiles = discoveredPaths.filter((p) =>
      /(^|\/)(tests?|__tests__|spec)\/|.*(\.test|\.spec)\.(ts|tsx|js|jsx|py|go)/i.test(p)
    );

    const testDirectories = Array.from(
      new Set(
        testFiles
          .map((p) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : ''))
          .filter(Boolean)
      )
    );

    const testScripts: string[] = [];
    const testScriptsDetailed: Array<{ script: string; manifestPath: string }> = [];
    for (const m of manifests) {
      if (m.scriptsConfigured) {
        for (const [scriptName, scriptCmd] of Object.entries(m.scriptsConfigured)) {
          if (/test|vitest|jest|mocha|pytest/i.test(scriptName)) {
            const formatted = `${scriptName}: "${scriptCmd}"`;
            testScripts.push(formatted);
            testScriptsDetailed.push({ script: formatted, manifestPath: m.manifestPath });
          }
        }
      }
    }

    const testConfigDiscovered = discoveredPaths.some((p) =>
      /(vitest\.config|jest\.config|pytest\.ini|\.mocharc)/i.test(p)
    );

    return {
      testFrameworks: Array.from(new Set(testFrameworks)),
      testFileCount: testFiles.length,
      testDirectories,
      testScriptsConfigured: testScripts,
      testScriptsDetailed,
      testConfigDiscovered,
      testCoverage: null,
      coverageStatus: 'UNAVAILABLE_WITHOUT_EXECUTION',
      evidence,
    };
  }

  static detectCICD(
    discoveredPaths: string[]
  ): CICDFindings {
    const providers: string[] = [];
    const workflowFiles = discoveredPaths.filter((p) =>
      p.startsWith('.github/workflows/') && (p.endsWith('.yml') || p.endsWith('.yaml'))
    );
    if (workflowFiles.length > 0) providers.push('GitHub Actions');

    const hasDockerfile = discoveredPaths.some((p) => /(^|\/)Dockerfile(\..*)?$/i.test(p));
    const hasDockerCompose = discoveredPaths.some((p) =>
      /(^|\/)docker-compose(\..*)?\.ya?ml$/i.test(p)
    );
    const hasFirebase = discoveredPaths.some((p) => /(^|\/)firebase\.json$/i.test(p));
    const hasVercel = discoveredPaths.some((p) => /(^|\/)vercel\.json$/i.test(p));

    const evidence: AnalysisEvidence[] = [];
    if (workflowFiles.length > 0) {
      evidence.push({
        filePath: workflowFiles[0],
        findingType: 'ci_workflow_discovered',
        description: `GitHub Actions workflow file detected: ${workflowFiles[0]}`,
        confidence: 'verified',
      });
    }
    if (hasDockerfile) {
      evidence.push({
        filePath: 'Dockerfile',
        findingType: 'container_dockerfile_discovered',
        description: 'Dockerfile container configuration present in repository',
        confidence: 'verified',
      });
    }

    return {
      providers,
      workflowFiles,
      hasDockerfile,
      hasDockerCompose,
      hasFirebase,
      hasVercel,
      evidence,
    };
  }
}
