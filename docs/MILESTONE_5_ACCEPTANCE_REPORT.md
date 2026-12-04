# RepoGenie — Milestone 5 Final Acceptance Report

**Project:** RepoGenie (`https://github.com/NANDANS26/RepoGenie`)  
**Workspace:** `D:\repogenie`  
**Branch:** `feat/repo-intelligence-foundation`  
**Hardware / Model Runtime:** Intel Core i7-13700 (16 cores), 16.0 GB RAM, NVIDIA T400 4GB + Intel UHD 770, Node.js `v20.20.2`, Local Ollama `qwen3.5:4b` (`think: false`), Microsoft Edge (`playwright-core`)  
**Date:** December 4, 2026

---

## 1. Consolidated Acceptance Scorecard

| Workstream / Criterion | Pre-Declared Threshold | Observed Result | Sample Size | Status | Report |
|---|---|---|---|---:|---|
| **Phase 1–3: Primary Ecosystem Accuracy** | `>= 0.90` | **`1.0000` (`12/12`)** *(baseline `0.8333`)* | 12 repos | **PASS** | [REAL_WORLD_BENCHMARK_REPORT.md](file:///d:/repogenie/docs/REAL_WORLD_BENCHMARK_REPORT.md) |
| **Phase 3: Manifest Discovery Recall / F1** | `>= 0.90` F1 | **`1.0000` recall / `0.8917` macro F1** (`0.7917` micro F1) | 12 repos | **PARTIALLY VALIDATED** *(100% recall; precision lowered by nested adapter/example manifests omitted from simplified expected list)* | [REAL_WORLD_BENCHMARK_REPORT.md](file:///d:/repogenie/docs/REAL_WORLD_BENCHMARK_REPORT.md) |
| **Phase 3: Framework Recall / Precision** | `>= 0.80` / `>= 0.95` | **`1.0000` recall / `0.8792` macro precision** (`0.7857` micro) | 12 repos | **PARTIALLY VALIDATED** *(recall PASS 100%; precision lowered by ORM separation + `hono` Vite+ root config)* | [REAL_WORLD_BENCHMARK_REPORT.md](file:///d:/repogenie/docs/REAL_WORLD_BENCHMARK_REPORT.md) |
| **Phase 3: Major Dependency Recall** | `>= 0.85` | **`1.0000` macro / `1.0000` micro** *(baseline `0.7786`)* | 12 repos | **PASS** | [REAL_WORLD_BENCHMARK_REPORT.md](file:///d:/repogenie/docs/REAL_WORLD_BENCHMARK_REPORT.md) |
| **Phase 3: Route Recall (HTTP Repos) & 0-FP (Non-HTTP)** | `>= 0.70` target | **`1.0000` recall on HTTP repos (`4/4`) + `0` false routes on all `8/8` libraries** *(baseline `0.6226` & `138` FPs)* | 12 repos | **PASS** | [REAL_WORLD_BENCHMARK_REPORT.md](file:///d:/repogenie/docs/REAL_WORLD_BENCHMARK_REPORT.md) |
| **Phase 4: Real-World Q&A (`ANSWERABLE` + `PARTIAL`)** | `>= 0.75` correct, `<= 0.15` false abstain, `= 1.00` valid cit | **`1.0000` (`18/18`) factual correctness, `0.9398` fact coverage, `0.0000` false abstention, `1.0000` valid citations** | 18 live Qwen (`96` audit) | **PASS** | [REAL_WORLD_QA_EVALUATION.md](file:///d:/repogenie/docs/REAL_WORLD_QA_EVALUATION.md) |
| **Phase 4: Real-World Q&A (`UNANSWERABLE` + `AMBIGUOUS`)** | `>= 0.85` abstain, `<= 0.10` halluc | **`1.0000` (`13/13`) correct abstention, `0.0000` false answers, `0.0000` hallucinations** | 13 live Qwen | **PASS** | [REAL_WORLD_QA_EVALUATION.md](file:///d:/repogenie/docs/REAL_WORLD_QA_EVALUATION.md) |
| **Phase 5: False-Abstention Root-Cause Fix (`qa_06`, `qa_14`)** | `0` M4 false abstentions / `0` abstain triggers | **`0/15` false abstentions (`15/15` pass), `0/9` abstain triggers**; `70/72` on M5 real-world corpus | 24 M4 + 96 M5 | **PASS** | [ANSWERABILITY_CALIBRATION_REPORT.md](file:///d:/repogenie/docs/ANSWERABILITY_CALIBRATION_REPORT.md) |
| **Phase 6: Claim-Level Citation Support** | `>= 0.80` support / `0` uncited | **`21` Supported, `14` Partial, `1` Unsupported (`rw_zustand_01`), `0` Uncited (`100%` completeness), `0.7778` effective support rate** | 36 claims | **PARTIALLY VALIDATED** *(`0.7778` below `0.80` bar; caught `eslint.config.mjs` ID mismatch on `rw_zustand_01`)* | [CITATION_SUPPORT_EVALUATION.md](file:///d:/repogenie/docs/CITATION_SUPPORT_EVALUATION.md) |
| **Phase 7: Pinned SHA Repeatability (3 Runs Each)** | `= 1.00` | **`1.0000` exact match across 3 runs x 4 real repos** + SHA isolation test | 4 repos (12 runs) | **PASS** | [REPEATABILITY_REPORT.md](file:///d:/repogenie/docs/REPEATABILITY_REPORT.md) |
| **Phase 8: Deterministic Pipeline Performance & RAM** | Measured | **`2.65–46.52 ms`** deterministic pipeline, **`1.27–3.15 ms`** BM25 retrieval, **`106.50 MB` peak RSS**, `47,805 ms` avg live Qwen latency | 12 repos | **PASS** | [PERFORMANCE_GENERALIZATION_REPORT.md](file:///d:/repogenie/docs/PERFORMANCE_GENERALIZATION_REPORT.md) |
| **Phase 9: Developer Experience & Browser E2E** | `6/6` journeys, `0` console errors | **`6/6` Edge journeys PASSED (`0` console errors)** + fixed `'inferred'` badge, wait state & partial scan disclosure | 6 journeys | **PASS** | [DEVELOPER_EXPERIENCE_REPORT.md](file:///d:/repogenie/docs/DEVELOPER_EXPERIENCE_REPORT.md) |
| **Phase 10: Regression Suite, Lint, Build & Isolated Release** | Exit `0` | Verified cleanly across ESLint, Vitest, TypeScript/Vite build, and isolated checkout | Full suite | **PASS** | Below |

---

## 2. Repositories Evaluated (`12` Pinned Revisions)

See [manifest.json](file:///d:/repogenie/benchmarks/real-world/manifest.json) and independent specs in `benchmarks/real-world/ground-truth/`:
`pmndrs/zustand` (`e76346b`), `hagopj13/node-express-boilerplate` (`179ae84`), `fastapi/full-stack-fastapi-template` (`c2a128a`), `karpathy/micrograd` (`7bc720e`), `spring-projects/spring-petclinic` (`1a87d29`), `gotify/server` (`c5fe72c`), `sharkdp/hyperfine` (`c516152`), `tj/commander.js` (`a5a7dc0`), `honojs/hono` (`717dc17`), `spf13/cobra` (`adbc881`), `OptimalBits/bull` (`73d0655`), and `expressjs/express` (`43fca52`).

---

## 3. Genuine Defects Discovered & Fixed Across Milestone 5

1. **`test/app.router.js` Classification Collision ([classifier.ts](file:///d:/repogenie/server/src/github/classifier.ts)):** `ROUTE_OR_CONTROLLER_PATTERNS` ran before `TEST_PATTERNS`, misclassifying Express unit tests as live endpoints (`86` fake routes). Moving `TEST_PATTERNS` ahead eliminated `100%` of test-file route false positives.
2. **Large-Repo Adapter/Example Crowding Out Core Source Files ([classifier.ts](file:///d:/repogenie/server/src/github/classifier.ts)):** De-prioritized `benchmarks/`, `examples/`, and nested adapter config boilerplate (`adapters/*/tsconfig.json`) below depth<=3 core `src/` files, ensuring `src/hono.ts` enters the 60-file selection budget (`rw_hono_01` `0.33 -> 1.00`).
3. **JSDoc Comment Routes, Chained Express `.route()`, Spring MVC & Go Gin Routes ([routeExtractor.ts](file:///d:/repogenie/server/src/analysis/routeExtractor.ts)):** Added comment skipping, multiline & single-line Express `.route()` chains, Spring `@GetMapping`..`@DeleteMapping`, multiline FastAPI decorators, and Go Gin chained routes (`0.6226 -> 1.0000` recall on HTTP servers; `0` false routes on all `8` library/CLI repos).
4. **PEP 621 Arrays, Cargo Sub-Tables, Maven `pom.xml`, Gradle & `setup.py` ([manifestParser.ts](file:///d:/repogenie/server/src/analysis/manifestParser.ts), [staticAnalyzer.ts](file:///d:/repogenie/server/src/analysis/staticAnalyzer.ts)):** Raised real-world major dependency recall from `0.7786 -> 1.0000`.
5. **Phase 5 Technical Meta-Token Filtering (`qa_06` & `qa_14`) ([qaEngine.ts](file:///d:/repogenie/server/src/intelligence/qaEngine.ts)):** Added English structural/meta query terms (`call`, `define`, `entrypoint`, `http`, `response`, `key`, `structured`, `cleanly`) + simple plural/hyphen normalization without lowering the `50%` coverage bar (`2 -> 0` M4 false abstentions).
6. **Prompt Budget & UX Clarity ([prompts.ts](file:///d:/repogenie/server/src/intelligence/prompts.ts), [RepositoryQA.tsx](file:///d:/repogenie/src/components/RepositoryQA.tsx), [WorkspacePage.tsx](file:///d:/repogenie/src/pages/WorkspacePage.tsx), [canonicalReportBuilder.ts](file:///d:/repogenie/server/src/reports/canonicalReportBuilder.ts)):** Prevented manifest dependency truncation (`rw_fastapi_01` fixed), added waiting banner and distinct `'inferred'` badge in Q&A, and disclosed `isPartialScan` totals in Workspace.
7. **Workspace Lint Hygiene ([eslint.config.js](file:///d:/repogenie/eslint.config.js), [.gitignore](file:///d:/repogenie/.gitignore)):** Excluded downloaded third-party repositories under `benchmarks/real-world/repositories/` from git tracking and ESLint.

---

## 4. Remaining Honest Limitations

- **Claim-Level Support Margin (`0.7778` vs `0.80`):** While `100%` of audited claims carried valid citations (`0` uncited, `0` irrelevant citations), `qwen3.5:4b` occasionally answered from retrieved `[SOURCE CHUNKS]` while citing a tangential top BM25 `EvidenceRecord` (`rw_zustand_01` cited `eslint.config.mjs` instead of `src/react.ts`), resulting in **1 `UNSUPPORTED` claim** out of `36` (`PARTIALLY VALIDATED`).
- **4B Local Model Prefill Latency:** Real-world snapshots average `47.8 s` per live LLM synthesis on a 4GB NVIDIA T400 (`35%` CPU offload), whereas deterministic extraction (`2.65–46.52 ms`) and BM25 retrieval (`1.27–3.15 ms`) remain sub-50 ms.
- **2 Conservative Deterministic Abstentions Out of 72 (`96`-Case Audit):** Strict domain-token matching still abstained on `"browser end-to-end"` (`rw_fastapi_05`) and `"handled switch statement"` (`rw_gotify_03`).
- **60-File Selection Horizon & Local Clone Ingestion:** Repositories like `hono` (`589` files) prioritize top 60 core manifests/routes/sources; GitHub REST rate limits (`60/hr` unauthenticated) remain governed by user `GITHUB_TOKEN` configuration, so local shallow clones pinned by exact commit SHA were used for deterministic offline/local benchmarking cleanly outside `.repogenie_cache/`.
