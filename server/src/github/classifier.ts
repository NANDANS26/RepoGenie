/**
 * Repository File Classifier and Intelligent Selection Engine
 */

import { SecretScanner } from '../security/secretScanner.ts';
import type { DiscoveredTreeItem, FileCategory } from './types.ts';

const BINARY_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.svg', '.mp4', '.mov', '.avi',
  '.mp3', '.wav', '.pdf', '.zip', '.tar', '.gz', '.tgz', '.bz2', '.7z', '.exe',
  '.dll', '.so', '.dylib', '.class', '.jar', '.war', '.woff', '.woff2', '.ttf', '.eot',
  '.pyc', '.pyd', '.o', '.a', '.obj', '.wasm', '.bin', '.iso', '.dmg',
]);

const VENDOR_OR_GENERATED_PATHS = [
  /(^|\/)node_modules\//i,
  /(^|\/)vendor\//i,
  /(^|\/)dist\//i,
  /(^|\/)dist-ssr\//i,
  /(^|\/)build\//i,
  /(^|\/)out\//i,
  /(^|\/)target\//i,
  /(^|\/)\.git\//i,
  /(^|\/)\.next\//i,
  /(^|\/)\.nuxt\//i,
  /(^|\/)\.svelte-kit\//i,
  /(^|\/)coverage\//i,
  /(^|\/)\.cache\//i,
  /\.min\.(js|css)$/i,
  /\.bundle\.(js|css)$/i,
  /\.map$/i,
];

const MANIFEST_PATTERNS = [
  /(^|\/)package\.json$/i,
  /(^|\/)requirements(\.txt|[-_].*\.txt)$/i,
  /(^|\/)pyproject\.toml$/i,
  /(^|\/)Pipfile$/i,
  /(^|\/)setup\.py$/i,
  /(^|\/)go\.mod$/i,
  /(^|\/)Cargo\.toml$/i,
  /(^|\/)pom\.xml$/i,
  /(^|\/)build\.gradle(\.kts)?$/i,
  /(^|\/)composer\.json$/i,
  /(^|\/)Gemfile$/i,
  /(^|\/)mix\.exs$/i,
];

const CONFIG_PATTERNS = [
  /(^|\/)tsconfig(\..*)?\.json$/i,
  /(^|\/)vite\.config\.(js|ts|mjs|cjs)$/i,
  /(^|\/)next\.config\.(js|ts|mjs)$/i,
  /(^|\/)webpack\.config\.(js|ts)$/i,
  /(^|\/)tailwind\.config\.(js|ts)$/i,
  /(^|\/)postcss\.config\.(js|cjs)$/i,
  /(^|\/)eslint\.config\.(js|mjs|cjs)$/i,
  /(^|\/)\.eslintrc(\..*)?$/i,
  /(^|\/)Dockerfile(\..*)?$/i,
  /(^|\/)docker-compose(\..*)?\.ya?ml$/i,
  /(^|\/)firebase\.json$/i,
  /(^|\/)vercel\.json$/i,
];

const ROUTE_OR_CONTROLLER_PATTERNS = [
  /(routes?|controllers?|endpoints?|handlers?|api)\/.*(\.ts|\.js|\.py|\.go|\.java|\.rb)$/i,
  /.*(route|controller|handler|router|endpoint)\.(ts|js|py|go)$/i,
];

const MODEL_OR_SCHEMA_PATTERNS = [
  /(models?|schemas?|entities?|types?)\/.*(\.ts|\.js|\.py|\.go|\.java|\.rs)$/i,
  /.*(schema|model|entity)\.(ts|js|py|prisma|sql)$/i,
  /(^|\/)schema\.prisma$/i,
];

const TEST_PATTERNS = [
  /(^|\/)(tests?|__tests__|spec)\//i,
  /.*(\.test|\.spec)\.(ts|tsx|js|jsx|py|go|rs)$/i,
  /.*_test\.(py|go|rs)$/i,
];

const CI_CD_PATTERNS = [
  /(^|\/)\.github\/workflows\/.*\.ya?ml$/i,
  /(^|\/)\.gitlab-ci\.yml$/i,
  /(^|\/)Jenkinsfile$/i,
  /(^|\/)\.circleci\/config\.yml$/i,
];

const DOCS_PATTERNS = [
  /(^|\/)README(\..*)?$/i,
  /(^|\/)ARCHITECTURE(\..*)?$/i,
  /(^|\/)CONTRIBUTING(\..*)?$/i,
  /(^|\/)docs\/.*\.md$/i,
];

export class FileClassifier {
  /**
   * Classify a discovered file into a structured FileCategory.
   */
  static classify(path: string): FileCategory {
    const normalized = path.replace(/\\/g, '/');

    // 1. Check sensitive secret path
    if (SecretScanner.isSensitivePath(normalized)) {
      return 'sensitive_secret';
    }

    // 2. Check vendor or generated
    if (VENDOR_OR_GENERATED_PATHS.some((p) => p.test(normalized))) {
      return 'vendor_generated';
    }

    // 3. Check binary file
    const dotIndex = normalized.lastIndexOf('.');
    if (dotIndex !== -1) {
      const ext = normalized.slice(dotIndex).toLowerCase();
      if (BINARY_EXTENSIONS.has(ext)) {
        return 'binary_asset';
      }
    }

    // 4. Check manifests
    if (MANIFEST_PATTERNS.some((p) => p.test(normalized))) {
      return 'manifest';
    }

    // 5. Check CI/CD
    if (CI_CD_PATTERNS.some((p) => p.test(normalized))) {
      return 'ci_cd';
    }

    // 6. Check Configs
    if (CONFIG_PATTERNS.some((p) => p.test(normalized))) {
      return 'config';
    }

    // 7. Check Tests (must run before routes/models so e.g. test/app.router.js is classified as test)
    if (TEST_PATTERNS.some((p) => p.test(normalized))) {
      return 'test';
    }

    // 8. Check Routes/Controllers
    if (ROUTE_OR_CONTROLLER_PATTERNS.some((p) => p.test(normalized))) {
      return 'route';
    }

    // 9. Check Models/Schemas
    if (MODEL_OR_SCHEMA_PATTERNS.some((p) => p.test(normalized))) {
      return 'model';
    }

    // 10. Check Documentation
    if (DOCS_PATTERNS.some((p) => p.test(normalized))) {
      return 'documentation';
    }

    // 11. Code source vs other
    if (/\.(ts|tsx|js|jsx|py|go|rs|java|c|cpp|h|hpp|cs|php|rb|swift|kt|sql|html|css)$/i.test(normalized)) {
      return 'source';
    }

    return 'other';
  }

  /**
   * Select candidate files for analysis based on deterministic priorities and resource limits.
   */
  static selectFilesForAnalysis(
    items: DiscoveredTreeItem[],
    options: {
      maxSelectedFiles?: number;
      maxFileBytes?: number;
    } = {}
  ): { selected: DiscoveredTreeItem[]; skipped: DiscoveredTreeItem[] } {
    const maxFiles = options.maxSelectedFiles || 60;
    const maxBytes = options.maxFileBytes || 262144; // 256 KB

    // Score priority for deterministic ranking
    const getPriority = (category: FileCategory, p: string): number => {
      const isSecondarySampleOrBench =
        /(^|\/)(benchmarks?|perf[-_]?measures?|examples?|fixtures?|mocks?|stories|runtime-tests)\//i.test(p);
      const isNestedSubpackageBoilerplate =
        /(^|\/)(adapters?|plugins?|themes?)\//i.test(p) && category !== 'manifest';
      const depth = p.split('/').length;
      const isCoreSource =
        !isSecondarySampleOrBench &&
        !isNestedSubpackageBoilerplate &&
        depth <= 3 &&
        /^(src|lib|app|server|backend|core)\//i.test(p);

      let base = 10;
      switch (category) {
        case 'manifest':
          base = depth <= 2 ? 100 : 76;
          break;
        case 'config':
          base = depth === 1 ? 82 : 48;
          break;
        case 'ci_cd':
          base = 75;
          break;
        case 'route':
          base = isNestedSubpackageBoilerplate ? 46 : 72;
          break;
        case 'model':
          base = 68;
          break;
        case 'documentation':
          base = p.toLowerCase().startsWith('readme') ? 60 : 40;
          break;
        case 'source':
          base = /(index|main|app|server)\.(ts|tsx|js|py|go)$/i.test(p) ? 58 : 50;
          if (isCoreSource) base += 12;
          break;
        case 'test':
          base = 30;
          break;
      }
      if (isSecondarySampleOrBench) {
        base -= 55;
      }
      if (isNestedSubpackageBoilerplate && category === 'config') {
        base -= 10;
      }
      return base;
    };

    const eligible: Array<{ item: DiscoveredTreeItem; priority: number }> = [];
    const skipped: DiscoveredTreeItem[] = [];

    for (const item of items) {
      if (item.type !== 'blob') {
        continue;
      }

      const category = this.classify(item.path);
      item.category = category;

      // Exclude vendor, generated, binary, and sensitive secret files
      if (
        category === 'vendor_generated' ||
        category === 'binary_asset' ||
        category === 'sensitive_secret'
      ) {
        item.selectedForAnalysis = false;
        item.exclusionReason = `Excluded by policy (${category})`;
        skipped.push(item);
        continue;
      }

      // Check size threshold if size is known
      if (item.size && item.size > maxBytes) {
        item.selectedForAnalysis = false;
        item.exclusionReason = `File exceeds size threshold (${item.size} bytes > ${maxBytes} bytes)`;
        skipped.push(item);
        continue;
      }

      const priority = getPriority(category, item.path);
      eligible.push({ item, priority });
    }

    // Sort by priority descending, then by shallow path depth, then path alphabetically
    eligible.sort((a, b) => {
      if (b.priority !== a.priority) return b.priority - a.priority;
      const depthA = a.item.path.split('/').length;
      const depthB = b.item.path.split('/').length;
      if (depthA !== depthB) return depthA - depthB;
      return a.item.path.localeCompare(b.item.path);
    });

    const selected: DiscoveredTreeItem[] = [];
    for (const { item } of eligible) {
      if (selected.length < maxFiles) {
        item.selectedForAnalysis = true;
        selected.push(item);
      } else {
        item.selectedForAnalysis = false;
        item.exclusionReason = `Exceeded max selected files limit (${maxFiles})`;
        skipped.push(item);
      }
    }

    return { selected, skipped };
  }
}
