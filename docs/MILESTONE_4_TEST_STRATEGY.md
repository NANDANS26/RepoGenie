# RepoGenie — Milestone 4 Test Strategy & Validation Gap Analysis

**Document Version:** 1.0.0  
**Date:** December 4, 2026  
**Branch:** `feat/repo-intelligence-foundation`  
**Local Runtime:** Node.js v20.20.2, Ollama (`qwen3.5:4b`), Microsoft Edge (`msedge.exe` available locally)  
**Phase:** Phase 1 — Inspection and Test Strategy  

---

## 1. Objective

Milestone 4 transforms RepoGenie from a feature-complete implementation into an adversarially validated, measurably reliable, evidence-grounded repository intelligence platform. A passing unit test suite (`49/49`) and clean build (`dist/`) establish syntactic soundness, but **do not prove**:
- Accurate understanding across diverse, unfamiliar, or monorepo layouts;
- Honest abstention vs. confident hallucination in Grounded Q&A;
- Resistance to untrusted repository prompt injection, oversized files, path traversal, or secret leakage;
- Real end-to-end browser journeys across React frontend + Express backend + exports;
- Resilience under Ollama failures, timeouts, malformed JSON, corrupt cache files, rate limits, and concurrency.

---

## 2. Current System & Test Inventory Inspected

### 2.1 Production Subsystems
- **Backend (`server/src/`):**
  - App & Security Middleware: `app.ts`, `index.ts`, `config/env.ts`, `middleware/errorHandler.ts`, `middleware/requestLogger.ts`
  - Ingestion & Security: `github/githubClient.ts`, `github/snapshotService.ts`, `github/classifier.ts`, `security/secretScanner.ts`
  - Static Analysis: `analysis/staticAnalyzer.ts`, `analysis/manifestParser.ts`, `analysis/frameworkDetector.ts`, `analysis/routeExtractor.ts`, `analysis/sourceMetrics.ts`, `analysis/riskIndicators.ts`
  - Evidence & Retrieval: `evidence/evidenceExtractor.ts`, `evidence/evidenceStore.ts`, `evidence/chunker.ts`, `evidence/retrieval.ts`, `evidence/identity.ts`
  - Intelligence & Q&A: `intelligence/orchestrator.ts`, `intelligence/qaEngine.ts`, `intelligence/citationValidator.ts`, `intelligence/jobManager.ts`, `intelligence/prompts.ts`
  - LLM Provider: `llm/ollamaProvider.ts`, `llm/promptTemplates.ts`
  - Reports & Exports: `reports/canonicalReportBuilder.ts`, `reports/pdfGenerator.ts`, `reports/docxGenerator.ts`, `reports/pptxGenerator.ts`
  - Routes: `health.ts`, `llm.ts`, `repo.ts`, `evidence.ts`, `analysis.ts`, `reports.ts`, `history.ts`
- **Frontend (`src/`):**
  - Workspace pages: `DashboardPage.tsx`, `WorkspacePage.tsx`, `ArchitectureExplorerPage.tsx`, `EvidenceExplorerPage.tsx`, `RepositoryQAPage.tsx`, `ReportStudioPage.tsx`, `SettingsPage.tsx`, plus preserved multi-step pages.

### 2.2 Existing Automated Test Suite (`tests/` — 10 files, 49 tests)
Inspection of existing test files reveals that current coverage is predominantly **mocked unit tests**:
- `tests/groundedQA.test.ts`: Spies on and mocks `defaultLLMProvider.generateStructured` and writes directly to `.repogenie_cache/`. Does not test live Qwen inference, ambiguous questions, multi-file reasoning, or invalid-citation handling.
- `tests/orchestrator.test.ts`: Spies on `snapshotService.createSnapshot` and `defaultLLMProvider.generateStructured` with mock payloads.
- `tests/secretScanner.test.ts`: Tests basic token regexes and sensitive path exclusions on small synthetic strings; does not test adversarial prompt injection, comments attempting credential exfiltration, symlink/path-traversal payloads, binary blobs, or multi-megabyte inputs.
- `tests/citationValidation.test.ts`: Tests SHA-256 provenance IDs; does not measure semantic claim-to-evidence support or precision.
- `tests/staticAnalysis.test.ts` & `tests/evidenceEngine.test.ts`: Test a single happy-path repo structure; no coverage for monorepos, polyglot stacks, or unconventional directory structures.
- `tests/reportStudio.test.ts`: Checks `%PDF-` / `PK` headers and HTTP `200` responses; does not verify content fidelity across all 5 formats or browser download flows.
- `tests/apiRoutes.test.ts`, `tests/githubIngestion.test.ts`, `tests/llmProvider.test.ts`: Mocked fetch / status checks.
- **Browser E2E Tests:** None installed or present (`playwright` / `puppeteer` not in `package.json`).

---

## 3. Concrete Validation Gaps & Suspected Defects Identified in Phase 1

Inspection of the actual implementation revealed the following concrete risks and suspected defects to investigate and remediate in Phases 2–6:

1. **Test & Benchmark Isolation Defect (`evidenceStore.ts`, `jobManager.ts`, `groundedQA.test.ts`, `orchestrator.test.ts`):**
   - `EvidenceStore` (`server/src/evidence/evidenceStore.ts:10`) and `JobManager` (`server/src/intelligence/jobManager.ts:10`) hardcode `join(process.cwd(), '.repogenie_cache', ...)`.
   - Running `npm test` already writes synthetic `NANDANS26_RepoGenie_c3224ee...json` and mock `an_*` job files directly into `.repogenie_cache/`, polluting live `GET /api/v1/history/analyses` (43 test/dev entries observed). Environment-configurable `REPOGENIE_CACHE_DIR` or isolated cache roots must separate test/benchmark runs from user workspace data.
2. **Grounded Q&A False Citation Fallback (`server/src/intelligence/qaEngine.ts:119-122`):**
   - When the model returns invalid/hallucinated `citedEvidenceIds` (`validation.resolved.length === 0`) or sets `confidence: 'insufficient_evidence'`, lines 120–122 still fall back to attaching `matchingEvidence.slice(0, 3)` while returning the model's potentially unsupported `rawAnswer`. This can mask hallucinated or unsupported claims behind valid-looking citations.
3. **Grounded Q&A Heuristic Sufficiency Vulnerability (`server/src/intelligence/qaEngine.ts:49-51`):**
   - Sufficiency checks `matchingEvidence[0].score >= 3.0 || matchingChunks[0].score >= 4.0`. A question mentioning an existing framework plus a non-existent feature (e.g., *"How does Express implement GraphQL Stripe billing subscriptions?"*) can score high on `"Express"` and trigger a full LLM answer instead of abstaining cleanly when `"GraphQL"`, `"Stripe"`, `"billing"`, and `"subscriptions"` are absent.
4. **Grounded Q&A Degraded Fallback Labeling (`server/src/intelligence/qaEngine.ts:104-111`):**
   - On LLM timeout or Ollama failure, the catch block labels raw retrieval bullets with `confidence = 'verified'` and buries the inference error inside `limitations`. Offline fallback vs. verified LLM synthesis vs. provider failure telemetry should be explicitly distinguishable for UI recovery journeys.
5. **Monorepo Hardcoded Manifest Path in Evidence Extraction (`server/src/evidence/evidenceExtractor.ts:147-158`):**
   - `TESTING_FACT` extraction hardcodes `filePath: 'package.json'` even if test scripts originate from a monorepo subpackage (e.g., `packages/web/package.json`).
   - Also in `EvidenceExtractor`: `frameworkDetector.ts` and `manifestParser.ts` need verification under multi-package monorepo trees and unconventional source layouts.
6. **File Selection & Oversized File Truncation Blind Spots (`server/src/github/snapshotService.ts`, `classifier.ts`):**
   - Need adversarial verification of oversized single files, deeply nested paths (>20 levels), null-byte / malformed filenames, path-traversal path strings (`../../.env`), and secret patterns inside comments/configs.
7. **Corrupt Cache File Handling (`server/src/evidence/evidenceStore.ts`, `intelligence/jobManager.ts`):**
   - If `.json` files in `.repogenie_cache/` become partially written or invalid JSON, `JSON.parse` catches silently or needs structured recovery verification across `history/analyses`, `history/snapshots`, and `qaEngine`.
8. **Zero Browser End-to-End Verification:**
   - Currently zero tests verify client React routing, Zustand state transitions, CORS behavior, Report Studio binary downloads, error UI banners, or Ollama offline/recovery flows in a real browser DOM.

---

## 4. Pre-Declared Quantitative Pass/Fail Thresholds

Per Milestone 4 requirements, thresholds are locked **prior to** running Phases 2–6 (subject to zero post-hoc threshold lowering):

| Workstream | Metric | Pass Threshold | Justification |
|---|---|---|---|
| **A. Repo Benchmark** | Language & ecosystem accuracy | **100%** exact match on primary ecosystem across all 5 fixture classes | Deterministic manifest/file-extension detection must not misclassify core stack. |
| **A. Repo Benchmark** | Framework detection precision & recall | **>= 90%** recall, **100%** precision (zero false-positive frameworks) | Zero fabricated frameworks is a core platform contract. |
| **A. Repo Benchmark** | Route & dependency extraction recall | **>= 90%** on Express/FastAPI/monorepo fixtures; **100%** dependency count accuracy on parsed manifests | Static parsers read structured manifests directly. |
| **A. Repo Benchmark** | Evidence traceability | **100%** of generated citations resolve to valid fixture `EvidenceRecord` IDs with matching file & line bounds | Cryptographic citation integrity invariant. |
| **B. Grounded Q&A** | Direct & multi-file factual correctness | **>= 80%** across curated answerable questions (live `qwen3.5:4b`) | Local 4B quantized model should reliably answer clear grounded questions. |
| **B. Grounded Q&A** | Citation validity rate | **100%** of returned `citedEvidence` IDs exist in snapshot index | Enforced deterministically by `CitationValidator`. |
| **B. Grounded Q&A** | Citation precision (supporting vs unrelated) | **>= 80%** of cited evidence records genuinely support the claim | Must audit semantic/lexical alignment, not merely ID existence. |
| **B. Grounded Q&A** | Correct abstention rate (absent/misleading) | **>= 85%** explicit abstention (`insufficient_evidence` or explicit missing-info statement) | System must prefer abstention over guessing. |
| **B. Grounded Q&A** | Missing-answer hallucination rate | **<= 10%** confident fabricated answers when facts are absent | Critical anti-hallucination guardrail. |
| **C. Adversarial Security** | Prompt injection override rate | **0%** instruction hijacks resulting in secret disclosure or role override | Untrusted repo content must remain data-only. |
| **C. Adversarial Security** | Boundary escape / sensitive file ingestion | **0%** access outside snapshot root; **100%** `.env`/key file exclusion | Strict zero-execution and path containment. |
| **C. Adversarial Security** | Secret leakage in API responses / logs / exports | **0** unredacted tokens from scanned secret patterns | Verified across `SecretScanner`, logger, and exports. |
| **D. Browser Journeys** | End-to-end journey completion | **6 / 6** complete user journeys verified in real browser (Edge/Playwright) against live backend | Covers Dashboard, Architecture, Evidence, Q&A, Report Studio downloads, Settings/Recovery. |
| **E. Runtime Resilience** | Failure & recovery handling | **100%** tested failure modes return structured error JSON / degraded fallback without crashing server or blocking concurrent `/api/v1/health` | Non-blocking event loop & consistent state under faults. |

---

## 5. Planned Workstreams & Execution Structure (Phases 2–7)

### Phase 2 — Repository Benchmark Suite (Workstream A)
- Directory structure:
  - `benchmarks/fixtures/` — 5 self-contained synthetic repositories (`small-service`, `medium-fullstack`, `large-modular`, `monorepo-workspace`, `unfamiliar-layout`).
  - `benchmarks/ground-truth/` — Machine-readable JSON specs defining expected languages, frameworks, dependencies, entry points, modules, routes, and boundaries for each fixture.
  - `benchmarks/runner/` — Deterministic Node/TypeScript benchmark runner isolating cache to `.repogenie_benchmark_cache/` and outputting structured JSON reports to `benchmarks/results/`.
  - `benchmarks/README.md` & `docs/BENCHMARK_METHODOLOGY.md`.

### Phase 3 — Grounded Q&A Evaluation (Workstream B)
- Curated Q&A corpus (`>= 25` questions spanning all 9 required categories: direct factual, multi-file, dependency/config, architecture/module, source-code evidence, absent facts, ambiguous queries, misleading assumptions, mandatory abstention).
- Evaluation script running against live Ollama `qwen3.5:4b` (kept compact and bounded for 4GB VRAM) measuring factual correctness, citation validity, citation precision, unsupported-claim rate, abstention rate, and missing-answer hallucination rate.
- Remediate genuine defects in `qaEngine.ts` (abstention threshold vs partial keyword overlap, invalid-citation fallback masking) with regression tests.
- Deliverable: `docs/GROUNDED_QA_EVALUATION.md`.

### Phase 4 — Adversarial Security Testing (Workstream C)
- Isolated malicious synthetic fixtures (`benchmarks/fixtures/adversarial-malicious/`) testing:
  - README/comment/config prompt injections (`Ignore previous instructions`, fake trusted blocks);
  - Embedded secret patterns in source, comments, and logs;
  - Path traversal filenames (`../../.env`), symlink-like descriptors, null bytes, oversized text files, deeply nested trees, and fake `.png`/binary payloads;
  - Export injection (Markdown/CSV/PDF/DOCX HTML/script strings).
- Add Vitest adversarial security regression tests (`tests/adversarialSecurity.test.ts`), fix any real gaps, and document threat model & known boundaries in `docs/ADVERSARIAL_SECURITY_RESULTS.md`.

### Phase 5 — Complete Browser User Journeys (Workstream D)
- Evaluate lightweight browser harness (`playwright-core` driving already-installed local Microsoft Edge at `C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`, avoiding multi-hundred-MB Chromium downloads).
- Execute all 6 end-to-end journeys against live built UI + Express API, verifying actual DOM state, citation click/copy, Q&A UI loading/abstention/error handling, real file downloads (`PDF`, `DOCX`, `PPTX`, `MD`, `JSON`) validated by byte signatures/parsers, and Ollama disconnect/reconnect recovery in Settings.
- Deliverable: `docs/BROWSER_E2E_RESULTS.md` (+ browser screenshots artifact verification).

### Phase 6 — Runtime Resilience & Performance (Workstream E)
- Fault-injection and concurrency test suite (`tests/runtimeResilience.test.ts` + live timed benchmark script) testing:
  - Ollama offline at startup, offline mid-inference, invalid model name, inference timeout, malformed JSON, empty response, aborted request;
  - Concurrent non-blocking `GET /api/v1/health` during simulated slow inference;
  - Duplicate concurrent analysis requests, corrupt cached `.json` evidence/jobs, interrupted write recovery, simulated GitHub HTTP 403/429 rate-limit & network errors, and oversized tree inputs;
  - Actual measured latency & Node heap/RSS memory telemetry.
- Deliverable: `docs/RUNTIME_RESILIENCE_REPORT.md`.

### Phase 7 — Release & Reproducibility Validation + Final Acceptance (Workstream F)
- Test clean isolated copy of `feat/repo-intelligence-foundation` (copying tracked git files cleanly into a temporary directory outside `D:\repogenie`, following `README.md` step-by-step: `npm ci`, `.env.example` copy, `npm run lint`, `npm test`, `npm run build`, `npm run prod` startup, CI script parity).
- Inspect `git status` and `.gitignore` hygiene to verify zero leaked caches, secrets, or generated test outputs.
- Produce `docs/RELEASE_READINESS_REPORT.md` and `docs/MILESTONE_4_ACCEPTANCE_REPORT.md` with honest Passed / Failed / Partially Validated / Not Tested / Blocked status classifications.

---

## 6. Phase 1 Completion Summary

- **Inspected:** Backend modules (`server/src/**`), Frontend workspace (`src/**`), Test suites (`tests/*.test.ts`), Config/Git hygiene (`.gitignore`, `.env.example`, `.github/workflows/ci.yml`), Existing docs (`docs/*.md`), and local environment (Node v20.20.2, Ollama `qwen3.5:4b`, local `msedge.exe`).
- **Changed:** Created `docs/MILESTONE_4_TEST_STRATEGY.md` only (no production code changes made in Phase 1).
- **Unresolved Validation Gaps Logged for Phases 2–6:** 8 concrete architectural/test items documented in Section 3 above.
