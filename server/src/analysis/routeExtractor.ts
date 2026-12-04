/**
 * API and Route Discovery Extractor
 * Extracts verified HTTP endpoints from Express/Fastify/Koa, Python FastAPI/Flask,
 * Go Gin, Next.js App Router, and Java Spring MVC source files.
 */

import type { SelectedSourceFile } from '../github/types.ts';
import type { DiscoveredRoute } from './types.ts';

const CODE_FILE_EXT = /\.(ts|tsx|js|jsx|mjs|cjs|py|go|java)$/i;
const EXCLUDED_SAMPLE_OR_BENCH_DIRS =
  /(^|\/)(examples?|benchmarks?|perf[-_]?measures?|fixtures?|mocks?|stories|runtime-tests)\//i;

export class RouteExtractor {
  static extractRoutes(selectedFiles: SelectedSourceFile[]): DiscoveredRoute[] {
    const routes: DiscoveredRoute[] = [];
    const seen = new Set<string>();

    const pushUnique = (route: DiscoveredRoute) => {
      const key = `${route.httpMethod}:${route.path}:${route.sourceFile}:${route.lineStart ?? 0}`;
      if (!seen.has(key)) {
        seen.add(key);
        routes.push(route);
      }
    };

    const candidateFiles = selectedFiles.filter(
      (f) =>
        CODE_FILE_EXT.test(f.path) &&
        f.category !== 'test' &&
        f.category !== 'documentation' &&
        f.category !== 'binary_asset' &&
        f.category !== 'vendor_generated' &&
        f.category !== 'sensitive_secret' &&
        !EXCLUDED_SAMPLE_OR_BENCH_DIRS.test(f.path)
    );

    for (const file of candidateFiles) {
      const lines = file.content.split(/\r?\n/);

      // 1. Next.js App Router API convention
      const appRouteMatch = file.path.match(/app\/(.+)\/route\.(ts|js)$/i);
      if (appRouteMatch) {
        const routePath = '/' + appRouteMatch[1];
        for (let i = 0; i < lines.length; i++) {
          const exportMatch = lines[i].match(
            /export\s+(async\s+)?function\s+(GET|POST|PUT|DELETE|PATCH)\b/
          );
          if (exportMatch) {
            pushUnique({
              httpMethod: exportMatch[2],
              path: routePath,
              sourceFile: file.path,
              lineStart: i + 1,
              extractionMethod: 'framework_ast',
              confidence: 'verified',
            });
          }
        }
        continue;
      }

      // 2. Java Spring MVC controllers (@Controller / @RestController)
      if (/\.java$/i.test(file.path) && /@(RestController|Controller)\b/.test(file.content)) {
        let classPrefix = '';
        const classReqMatch = file.content.match(
          /@RequestMapping\s*\(\s*(?:value\s*=\s*)?['"]([^'"]+)['"]\s*\)[\s\S]{0,120}\bclass\b/
        );
        if (classReqMatch) {
          classPrefix = classReqMatch[1].replace(/\/+$/, '');
        }
        for (let i = 0; i < lines.length; i++) {
          const springMatch = lines[i].match(
            /@(Get|Post|Put|Delete|Patch)Mapping\s*\(\s*(?:\{\s*)?(?:value\s*=\s*)?['"]([^'"]+)['"]/i
          );
          if (springMatch) {
            const method = springMatch[1].toUpperCase();
            const subPath = springMatch[2];
            const combined =
              classPrefix && !subPath.startsWith(classPrefix)
                ? `${classPrefix}${subPath.startsWith('/') ? subPath : '/' + subPath}`
                : subPath;
            pushUnique({
              httpMethod: method,
              path: combined,
              sourceFile: file.path,
              lineStart: i + 1,
              extractionMethod: 'pattern_match',
              confidence: 'verified',
            });
          }
        }
        continue;
      }

      const isGoFile = /\.go$/i.test(file.path);
      const isPyFile = /\.py$/i.test(file.path);
      const hasHttpFrameworkContext =
        file.category === 'route' ||
        /(express|fastify|koa|hono|Router\s*\(|from\s+['"]express['"]|from\s+['"]fastify['"]|from\s+fastapi|flask|github\.com\/gin-gonic\/gin|\*gin\.(Engine|RouterGroup))/i.test(
          file.content
        );

      // Track active Express router.route('/path') chains across lines
      let activeChainBasePath: string | null = null;
      let chainBraceDepth = 0;

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const trimmed = line.trim();
        // Skip comments and JSDoc blocks to prevent false-positive routes from documentation examples
        if (
          !trimmed ||
          trimmed.startsWith('//') ||
          trimmed.startsWith('/*') ||
          trimmed.startsWith('*') ||
          trimmed.startsWith('#')
        ) {
          continue;
        }

        // 3. Python FastAPI / Flask decorators (single-line or multiline)
        if (isPyFile && hasHttpFrameworkContext) {
          const pyWindow = `${line} ${lines[i + 1] ?? ''}`;
          const pySingle = line.match(
            /@([A-Za-z_][\w]*)\.(get|post|put|delete|patch)\s*\(\s*['"]([^'"]+)['"]/i
          );
          const pyMulti = !pySingle
            ? pyWindow.match(
                /@([A-Za-z_][\w]*)\.(get|post|put|delete|patch)\s*\(\s*\n?\s*['"]([^'"]+)['"]/i
              )
            : null;
          const pyMatch = pySingle || pyMulti;
          if (pyMatch) {
            pushUnique({
              httpMethod: pyMatch[2].toUpperCase(),
              path: pyMatch[3],
              sourceFile: file.path,
              lineStart: i + 1,
              extractionMethod: 'pattern_match',
              confidence: 'verified',
            });
            continue;
          }
        }

        // 4. Go Gin routes (g.GET("/...", ...), .Use(...).POST("/message", ...), etc.)
        if (isGoFile && hasHttpFrameworkContext) {
          const ginMatch = line.match(
            /(?:\b[A-Za-z_][\w]*|\))\.(GET|POST|PUT|DELETE|PATCH|OPTIONS|HEAD)\s*\(\s*"([^"]*)"/
          );
          if (ginMatch) {
            const rawPath = ginMatch[2];
            const normalizedPath = rawPath === '' ? '/' : rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
            pushUnique({
              httpMethod: ginMatch[1],
              path: normalizedPath,
              sourceFile: file.path,
              lineStart: i + 1,
              extractionMethod: 'pattern_match',
              confidence: 'verified',
            });
            continue;
          }
        }

        // 5. Express chained .route('/path') tracking
        const chainStart = line.match(/\.route\s*\(\s*['"`](\/[^'"`]*)['"`]\s*\)/);
        if (chainStart && hasHttpFrameworkContext) {
          activeChainBasePath = chainStart[1];
          chainBraceDepth = 1;
        }
        if (activeChainBasePath) {
          for (const chainedMethod of line.matchAll(/\.(get|post|put|delete|patch)\s*\(/gi)) {
            pushUnique({
              httpMethod: chainedMethod[1].toUpperCase(),
              path: activeChainBasePath,
              sourceFile: file.path,
              lineStart: i + 1,
              extractionMethod: 'pattern_match',
              confidence: 'verified',
            });
          }
          if (line.includes(';') || (!line.trim().endsWith(')') && !line.trim().startsWith('.') && chainBraceDepth > 0 && !chainStart)) {
            if (line.includes(';')) {
              activeChainBasePath = null;
              chainBraceDepth = 0;
            }
          }
          continue;
        }

        // 6. Standard Express / Fastify / Koa single-line route registration
        const jsRouteMatch = line.match(
          /\b([A-Za-z_$][\w$]*)\.(get|post|put|delete|patch|options|head)\s*\(\s*['"`](\/[^'"`]*)['"`]/i
        );
        if (jsRouteMatch) {
          const receiver = jsRouteMatch[1].toLowerCase();
          const isExplicitRouterIdent = /(app|router|server|api|fastify|route)$/.test(receiver);
          const isClientReceiver = /^(axios|http|https|got|ky|supertest|request|client|fetch)$/i.test(
            receiver
          );

          if (!isClientReceiver && (hasHttpFrameworkContext || isExplicitRouterIdent)) {
            pushUnique({
              httpMethod: jsRouteMatch[2].toUpperCase(),
              path: jsRouteMatch[3],
              sourceFile: file.path,
              lineStart: i + 1,
              extractionMethod: 'pattern_match',
              confidence: 'verified',
            });
          }
        }
      }
    }

    return routes;
  }
}
