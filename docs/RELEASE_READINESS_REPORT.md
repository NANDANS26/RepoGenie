# Milestone 4 — Clean-Copy Release Readiness Report

**Branch:** `feat/repo-intelligence-foundation`  
**Scope:** Workstream F (Phase 7 — Clean-Copy & Release Validation)  
**Runner:** [runReleaseValidation.ts](file:///d:/repogenie/benchmarks/runner/runReleaseValidation.ts)  
**Results Artifact:** [release-validation-results.json](file:///d:/repogenie/benchmarks/results/release-validation-results.json)

---

## 1. Clean Isolated Checkout Procedure

To simulate a fresh developer checkout with zero leftover artifacts:
1. Copied working source tree into a temporary directory excluding `node_modules/`, `dist/`, `.git/`, `.repogenie_cache/`, `.repogenie_benchmark_cache/`, `coverage/`, and `.env` (preserving `.env.example`).
2. Copied `.env.example` to `.env` and verified default `OLLAMA_MODEL=qwen3.5:4b`.
3. Installed exact lockfile dependencies with `npm ci --no-audit --no-fund`.
4. Executed static lint, full unit/integration tests, TypeScript + Vite production build, production single-command server startup, Vite frontend dev server startup, and configuration parity checks inside the isolated directory.

---

## 2. Release Validation Results (`9 / 9` Checks Passed)

| Check ID | Duration | Result | Observed Verification Detail |
| :--- | :---: | :---: | :--- |
| `isolated_clean_copy` | 178 ms | **PASS** | Clean source tree copied without `.env`, `.git`, `node_modules`, `dist`, or caches |
| `env_example_setup` | 5 ms | **PASS** | `.env.example` copied to `.env` cleanly with `OLLAMA_MODEL=qwen3.5:4b` |
| `npm_ci_install` | 25,193 ms | **PASS** | Clean `npm ci` succeeded from lockfile in isolated workspace |
| `isolated_npm_run_lint` | 3,726 ms | **PASS** | `npm run lint` exited `0` |
| `isolated_npm_test` | 3,445 ms | **PASS** | `npm test` succeeded cleanly in isolated workspace |
| `isolated_npm_run_build` | 20,536 ms | **PASS** | `tsc -b && vite build` produced `dist/index.html` cleanly |
| `isolated_production_runtime` | 2,752 ms | **PASS** | Express production server served SPA (`/` -> `200`) and `/api/v1/health` (`ok`, `model=qwen3.5:4b`) |
| `isolated_vite_dev_startup` | 2,379 ms | **PASS** | Vite dev server booted cleanly on port `3021` (`HTTP 200`) |
| `ci_readme_gitignore_parity` | 37 ms | **PASS** | `package.json` scripts, `.github/workflows/ci.yml`, `README.md`, and `.gitignore` verified consistent |

---

## 3. Defects Uncovered & Fixed in Release Validation Harness

1. **Windows Extended Path Prefix (`\\?\`) in `fs.cpSync` Filter ([runReleaseValidation.ts](file:///d:/repogenie/benchmarks/runner/runReleaseValidation.ts#L64-L66)):** On Node.js v20 on Windows, `fs.cpSync` passes paths prefixed with `\\?\` into `filter(src)`, causing prefix-slicing against `process.cwd()` to miss `/.env`, `/.git`, and `/node_modules` exclusions during the initial run. Normalizing `src.replace(/^\\\\\?\\/, '')` fixed the exclusion filter cleanly (`23,794 ms` -> `178 ms`).
2. **Vite Dev Host Loopback & Child Tree Termination ([runReleaseValidation.ts](file:///d:/repogenie/benchmarks/runner/runReleaseValidation.ts#L10-L22,L156-L170)):** Added `--host 127.0.0.1` to the isolated Vite smoke check and Windows `taskkill /pid <pid> /T /F` cleanup so child server trees release file locks prior to temporary directory removal.

---

## 4. Release Sign-Off

From a clean checkout with only `.env.example`, `npm ci`, `npm run lint`, `npm test`, `npm run build`, single-process production serving, and dev mode startup all succeed reproducibly with `0` failures (`9/9` checks passing).
