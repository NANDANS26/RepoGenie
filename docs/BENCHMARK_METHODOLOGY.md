# Benchmark Methodology & Repository Evaluation Results

**Date:** December 4, 2026  
**Workstream:** Workstream A (Phase 2 — Repository Benchmark Suite)  
**Runner:** [runRepoBenchmark.ts](file:///d:/repogenie/benchmarks/runner/runRepoBenchmark.ts)  
**Results Artifact:** [repo-benchmark-results.json](file:///d:/repogenie/benchmarks/results/repo-benchmark-results.json)  

---

## 1. Benchmark Design

Five deterministic synthetic repository fixtures were constructed to evaluate RepoGenie's end-to-end static analysis, classification, evidence extraction, citation validation, and canonical report compilation without external network flakiness:

| Fixture | Class | Files | Characteristics |
|---|---|---|---|
| `small-service` | Small | 5 | Single Express TypeScript service, 2 routes, 1 test file |
| `medium-fullstack` | Medium | 13 | React + Vite + Express (`authRouter`, `projectsRouter`) + Prisma PostgreSQL + CI workflow |
| `large-modular` | Large | 74 | Exceeds default `maxSelectedFiles=60` cap; 12 route modules (`r1..r12`), 15 services, 15 models, 15 utils, 12 tests, Mongoose + Redis + Dockerfile |
| `monorepo-workspace` | Monorepo | 8 | Root `package.json` + `packages/api` (Fastify + `pg`) + `packages/web` (React + Vite) + `packages/py-worker` (`requirements.txt` + FastAPI `@app.get('/jobs')`) |
| `unfamiliar-layout` | Unconventional | 5 | Non-standard directories (`boot/`, `core_logic/`, `persistence/`, `verification/`) without `src/`, `routes/`, or `tests/` folders |

---

## 2. Evaluation Formulas

- **Recall:** $|\text{Expected} \cap \text{Detected}| / |\text{Expected}|$ (or `1.0` when $|\text{Expected}| = 0$)
- **Precision:** $|\text{Expected} \cap \text{Detected}| / |\text{Detected}|$ (or `1.0` when both sets empty)
- **Citation Traceability Rate:** Fraction of generated `EvidenceRecord` IDs passing `CitationValidator.validateCitationList()` for the pinned commit SHA and repository identity.

---

## 3. Baseline Run vs. Post-Fix Results

### Initial Baseline Run (Exposed 3 Real Defects)
Running the benchmark before analyzer remediation yielded:
- `avgFrameworkRecall`: `1.000`, `avgFrameworkPrecision`: `1.000`
- `avgDependencyRecall`: `1.000`
- **`avgRouteRecall`: `0.400` (FAILED pre-declared `>= 0.90` threshold):**
  - `medium-fullstack`: `0.000` (missed `authRouter.post` / `projectsRouter.get`)
  - `large-modular`: `0.000` (missed `r1.get`..`r12.get`)
  - `unfamiliar-layout`: `0.000` (missed `core_logic/dispatch_center.ts` because file path lacked `/route|controller|app|api/`)
- **`monorepoHardcodedTestManifestBugCount`: `1`:** `TESTING_FACT` for `@mono/api` `test:api` attributed to root `'package.json'` instead of `'packages/api/package.json'`.
- **Hardcoded Fallback Boundaries:** `CanonicalReportBuilder` defaulted `moduleBoundaries` to `['server', 'src']` even when `server/` did not exist (e.g., `small-service`).

### Fixes Implemented
1. Updated [routeExtractor.ts](file:///d:/repogenie/server/src/analysis/routeExtractor.ts) to scan all non-test/non-doc code files when HTTP framework context or router variable conventions exist, matching any valid Express/Fastify/Koa router variable with `'/'`-prefixed paths while rejecting HTTP client calls (`axios`, `fetch`, `supertest`, etc.).
2. Updated [frameworkDetector.ts](file:///d:/repogenie/server/src/analysis/frameworkDetector.ts), [analysis/types.ts](file:///d:/repogenie/server/src/analysis/types.ts), and [evidenceExtractor.ts](file:///d:/repogenie/server/src/evidence/evidenceExtractor.ts) to preserve exact `manifestPath` per test script (`testScriptsDetailed`).
3. Updated [canonicalReportBuilder.ts](file:///d:/repogenie/server/src/reports/canonicalReportBuilder.ts) with `deriveModuleBoundaries(snapshot)` computed from real tree paths.

### Final Post-Fix Benchmark Results

| Fixture | Discovered / Selected | Primary Lang Match | Framework Recall / Prec | Route Recall / Prec | Dep Recall | Valid Citations | Status |
|---|---|---|---|---|---|---|---|
| `small-service` | 5 / 5 | `TypeScript` (Match) | `1.0` / `1.0` | `1.0` / `1.0` (2/2) | `1.0` | `1.0` | **PASS** |
| `medium-fullstack` | 13 / 13 | `TypeScript` (Match) | `1.0` / `1.0` | `1.0` / `1.0` (4/4) | `1.0` | `1.0` | **PASS** |
| `large-modular` | 74 / 60 (Partial Scan) | `TypeScript` (Match) | `1.0` / `1.0` | `1.0` / `1.0` (12/12) | `1.0` | `1.0` | **PASS** |
| `monorepo-workspace` | 8 / 8 | `TypeScript` (Match) | `1.0` / `1.0` | `1.0` / `1.0` (3/3) | `1.0` | `1.0` | **PASS** |
| `unfamiliar-layout` | 5 / 5 | `TypeScript` (Match) | `1.0` / `1.0` | `1.0` / `1.0` (2/2) | `1.0` | `1.0` | **PASS** |

- **`monorepoHardcodedTestManifestBugCount`:** `0` (`packages/api/package.json` accurately attributed).
- **`large-modular` Selection Prioritization:** At `maxSelectedFiles=60`, `FileClassifier` automatically retained all manifests, entry points, all `12` route files, all `15` model files, and `12` test files (`isPartialScan: true` accurately flagged).
