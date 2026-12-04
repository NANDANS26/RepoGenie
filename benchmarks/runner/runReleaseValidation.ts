/**
 * Workstream F — Isolated Clean-Copy Release & Reproducibility Validator
 * Copies repository source (without node_modules, dist, .env, or caches) into an isolated temp folder,
 * executes README setup steps (`npm ci`, `.env.example` -> `.env`, lint, test, build, prod startup, export),
 * verifies CI/README script parity, and checks repo hygiene.
 */

import { execSync, spawn, type ChildProcess } from 'child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join, resolve } from 'path';

function killProcessTree(proc: ChildProcess | null): void {
  if (!proc || !proc.pid) return;
  try {
    if (process.platform === 'win32') {
      execSync(`taskkill /pid ${proc.pid} /T /F`, { stdio: 'ignore' });
    } else {
      proc.kill('SIGKILL');
    }
  } catch {
    // Already exited
  }
}

async function waitForUrl(url: string, timeoutMs = 15000): Promise<Response> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(url);
      if (r.ok) return r;
    } catch {
      // Wait for boot
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function runReleaseValidation() {
  const repoRoot = process.cwd();
  const isolatedRoot = join(tmpdir(), `repogenie-clean-release-${Date.now()}`);
  mkdirSync(isolatedRoot, { recursive: true });

  const checks: Array<{ name: string; passed: boolean; durationMs: number; detail: string }> = [];
  const runCheck = async (name: string, fn: () => Promise<string> | string) => {
    const t0 = Date.now();
    try {
      const detail = await fn();
      checks.push({ name, passed: true, durationMs: Date.now() - t0, detail });
      console.log(`[PASS] ${name} (${Date.now() - t0}ms): ${detail}`);
    } catch (err: unknown) {
      const detail = err instanceof Error ? err.message : String(err);
      checks.push({ name, passed: false, durationMs: Date.now() - t0, detail });
      console.log(`[FAIL] ${name} (${Date.now() - t0}ms): ${detail}`);
    }
  };

  try {
    // 1. Copy clean working tree without node_modules, dist, .env, caches, or .git
    await runCheck('isolated_clean_copy', () => {
      cpSync(repoRoot, isolatedRoot, {
        recursive: true,
        filter: (src) => {
          const normalizedSrc = src.replace(/^\\\\\?\\/, '');
          const rel = normalizedSrc.slice(repoRoot.length).replace(/\\/g, '/');
          if (!rel) return true;
          const blockedPrefixes = [
            '/node_modules',
            '/dist',
            '/.git',
            '/.repogenie_cache',
            '/.repogenie_benchmark_cache',
            '/benchmarks/real-world/repositories',
            '/coverage',
            '/.env',
          ];
          // Allow .env.example!
          if (rel === '/.env.example') return true;
          return !blockedPrefixes.some((p) => rel === p || rel.startsWith(`${p}/`));
        },
      });
      if (existsSync(join(isolatedRoot, '.env'))) {
        throw new Error('.env accidentally copied into clean checkout');
      }
      return `Copied clean source tree to ${isolatedRoot}`;
    });

    // 2. Setup .env from .env.example (per README step 3)
    await runCheck('env_example_setup', () => {
      copyFileSync(join(isolatedRoot, '.env.example'), join(isolatedRoot, '.env'));
      const envText = readFileSync(join(isolatedRoot, '.env'), 'utf-8');
      if (!envText.includes('OLLAMA_MODEL=qwen3.5:4b')) {
        throw new Error('.env.example missing OLLAMA_MODEL=qwen3.5:4b');
      }
      return 'Copied .env.example to .env cleanly';
    });

    // 3. Clean dependency installation (npm ci)
    await runCheck('npm_ci_install', () => {
      execSync('npm ci --no-audit --no-fund', {
        cwd: isolatedRoot,
        stdio: 'pipe',
        timeout: 180000,
      });
      return 'Clean npm ci succeeded in isolated directory';
    });

    // 4. ESLint in clean directory
    await runCheck('isolated_npm_run_lint', () => {
      execSync('npm run lint', { cwd: isolatedRoot, stdio: 'pipe', timeout: 60000 });
      return 'npm run lint exited 0';
    });

    // 5. Vitest suite in clean directory
    await runCheck('isolated_npm_test', () => {
      const out = execSync('npm test', { cwd: isolatedRoot, stdio: 'pipe', timeout: 120000 }).toString();
      const match = out.match(/Tests\s+(\d+\s+passed)/);
      return `npm test succeeded (${match ? match[1] : 'all passed'})`;
    });

    // 6. Production build in clean directory
    await runCheck('isolated_npm_run_build', () => {
      execSync('npm run build', { cwd: isolatedRoot, stdio: 'pipe', timeout: 120000 });
      if (!existsSync(join(isolatedRoot, 'dist', 'index.html'))) {
        throw new Error('dist/index.html not generated');
      }
      return 'tsc -b && vite build produced dist/index.html cleanly';
    });

    // 7. Single-command production runtime startup & SPA/Health verification
    await runCheck('isolated_production_runtime', async () => {
      const prodPort = 3019;
      const isolatedProdCache = join(isolatedRoot, '.repogenie_release_cache');
      const proc = spawn('npx', ['tsx', 'server/src/index.ts'], {
        cwd: isolatedRoot,
        shell: true,
        env: {
          ...process.env,
          PORT: String(prodPort),
          HOST: '127.0.0.1',
          NODE_ENV: 'production',
          REPOGENIE_CACHE_DIR: isolatedProdCache,
        },
        stdio: 'pipe',
      });

      try {
        const healthRes = await waitForUrl(`http://127.0.0.1:${prodPort}/api/v1/health`, 15000);
        const healthJson = (await healthRes.json()) as { status: string; llm?: { activeModel?: string } };
        const rootRes = await fetch(`http://127.0.0.1:${prodPort}/`);
        const rootHtml = await rootRes.text();
        if (rootRes.status !== 200 || !rootHtml.includes('RepoGenie')) {
          throw new Error(`Expected built SPA HTML on /, got status ${rootRes.status}`);
        }
        return `Production server serving SPA (200) and API health (${healthJson.status}, model=${healthJson.llm?.activeModel})`;
      } finally {
        killProcessTree(proc);
      }
    });

    // 8. Frontend Vite dev server startup check
    await runCheck('isolated_vite_dev_startup', async () => {
      const viteProc = spawn('npx', ['vite', '--host', '127.0.0.1', '--port', '3021', '--strictPort'], {
        cwd: isolatedRoot,
        shell: true,
        stdio: 'pipe',
      });
      try {
        const devRes = await waitForUrl('http://127.0.0.1:3021/', 15000);
        if (devRes.status !== 200) {
          throw new Error(`Vite dev returned ${devRes.status}`);
        }
        return 'Vite dev server booted cleanly on port 3021 (HTTP 200)';
      } finally {
        killProcessTree(viteProc);
      }
    });

    // 9. Package scripts, CI workflow, README & .gitignore hygiene parity
    await runCheck('ci_readme_gitignore_parity', () => {
      const pkg = JSON.parse(readFileSync(join(isolatedRoot, 'package.json'), 'utf-8')) as {
        scripts: Record<string, string>;
      };
      const ci = readFileSync(join(isolatedRoot, '.github/workflows/ci.yml'), 'utf-8');
      const readme = readFileSync(join(isolatedRoot, 'README.md'), 'utf-8');
      const gitignore = readFileSync(join(isolatedRoot, '.gitignore'), 'utf-8');

      for (const cmd of ['lint', 'test', 'build', 'prod', 'start', 'dev', 'server:dev']) {
        if (!pkg.scripts[cmd]) throw new Error(`Missing package.json script: ${cmd}`);
      }
      for (const ciCmd of ['npm ci', 'npm run lint', 'npm test', 'npm run build']) {
        if (!ci.includes(ciCmd)) throw new Error(`CI workflow missing step: ${ciCmd}`);
      }
      for (const docRef of ['npm run prod', 'npm run dev', 'npm run server:dev', 'npm run lint', 'npm test', 'npm run build']) {
        if (!readme.includes(docRef)) throw new Error(`README missing setup/verify command: ${docRef}`);
      }
      for (const ig of ['.env', '.repogenie_cache/', '.repogenie_benchmark_cache/', 'dist/']) {
        if (!gitignore.includes(ig)) throw new Error(`.gitignore missing pattern: ${ig}`);
      }
      return 'package.json, .github/workflows/ci.yml, README.md, and .gitignore verified consistent';
    });

    const summary = {
      generatedAt: new Date().toISOString(),
      totalChecks: checks.length,
      passedChecks: checks.filter((c) => c.passed).length,
      failedChecks: checks.filter((c) => !c.passed).length,
      checks,
    };

    writeFileSync(
      resolve(repoRoot, 'benchmarks/results/release-validation-results.json'),
      JSON.stringify(summary, null, 2),
      'utf-8'
    );
    console.log('\nRelease Summary:', `${summary.passedChecks}/${summary.totalChecks} checks passed`);
    if (summary.failedChecks > 0) process.exitCode = 1;
  } finally {
    rmSync(isolatedRoot, { recursive: true, force: true });
  }
}

runReleaseValidation().catch((err) => {
  console.error(err);
  process.exit(1);
});
