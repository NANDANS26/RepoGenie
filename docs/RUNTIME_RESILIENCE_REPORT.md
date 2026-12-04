# Milestone 4 — Runtime Resilience, Concurrency & Performance Report

**Branch:** `feat/repo-intelligence-foundation`  
**Scope:** Workstream E (Phase 6)  
**Test Suite:** [runtimeResilience.test.ts](file:///d:/repogenie/tests/runtimeResilience.test.ts) (`4/4` tests passing)  
**Measurement Runner:** [runResiliencePerfBenchmark.ts](file:///d:/repogenie/benchmarks/runner/runResiliencePerfBenchmark.ts)  
**Results Artifact:** [runtime-resilience-results.json](file:///d:/repogenie/benchmarks/results/runtime-resilience-results.json)

---

## 1. Fault Injection & Error Recovery Validation

Executed via [runtimeResilience.test.ts](file:///d:/repogenie/tests/runtimeResilience.test.ts):

| Fault Condition Injected | Observed System Behavior | Status |
| :--- | :--- | :--- |
| **Ollama Unreachable (`ECONNREFUSED 127.0.0.1:11434`)** | `OllamaProvider.getStatus()` returns cleanly with `available: false`, `errorCode: 'OLLAMA_UNAVAILABLE'` without unhandled rejection | **PASS** |
| **Missing / Invalid Model Tag (HTTP 404)** | `OllamaProvider.generateText(..., { model: 'nonexistent:99b' })` rejects cleanly with explicit `MODEL_NOT_INSTALLED` / not found error | **PASS** |
| **Empty or Malformed JSON from Model** | `OllamaProvider.generateStructured()` rejects cleanly with `/Failed to parse model output as JSON/` | **PASS** |
| **Inference Timeout (`AbortError`)** | `OllamaProvider.generateText(..., { timeoutMs: 25 })` aborts cleanly and throws explicit timeout error | **PASS** |
| **Corrupt Cached Evidence / Job JSON Files** | `EvidenceStore.getIndex('corrupt_snap')` and `JobManager.getJob('corrupt_job')` log error safely and return `null`; `/api/v1/history/analyses` (`200`, `count=1`) and `/api/v1/history/snapshots` (`200`, `count=0`) remain operational | **PASS** |
| **GitHub API Rate Limit (HTTP 403 `x-ratelimit-remaining: 0`) & `ECONNRESET`** | `GitHubClient.resolveRepository()` surfaces clean errors (`/rate limit exceeded/i` and `/ECONNRESET/`) without crashing process | **PASS** |
| **Non-Blocking Event Loop Under Concurrent Inference** | `/api/v1/health` returns HTTP `200` in `< 25 ms` even while async structured inference is in flight | **PASS** |

---

## 2. Deterministic Analysis, Indexing & Cache Performance

Measured locally on Node `v20.20.2` (`win32 x64`) via [runResiliencePerfBenchmark.ts](file:///d:/repogenie/benchmarks/runner/runResiliencePerfBenchmark.ts):

| Fixture | Files | Evidence Records | Snapshot Load | Static Analysis | Evidence Extract | Cache Write | Cache Read Hit |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `small-service` | 5 | 10 | 9.99 ms | 4.40 ms | 2.11 ms | 1.54 ms | 19.00 ms |
| `medium-fullstack` | 13 | 28 | 11.93 ms | 0.61 ms | 0.73 ms | 1.17 ms | 8.75 ms |
| `large-modular` | 74 | 81 | 8.09 ms | 0.52 ms | 2.30 ms | 1.24 ms | 7.67 ms |
| `monorepo-workspace` | 8 | 25 | 1.24 ms | 1.89 ms | 0.44 ms | 0.89 ms | 11.16 ms |
| `unfamiliar-layout` | 5 | 12 | 0.75 ms | 0.25 ms | 0.19 ms | 0.88 ms | 6.69 ms |

### Concurrency, Live LLM Latency & Memory Telemetry

- **5 Concurrent `/api/v1/health` Requests:** `[206.03 ms, 200.22 ms, 191.77 ms, 201.64 ms, 199.04 ms]` (HTTP `200`, initial health check triggers Ollama status probe).
- **Concurrent `/api/v1/health` During Live Ollama Inference:** **21.64 ms** (`16 ms` HTTP server route timing, non-blocking).
- **Deterministic Q&A Sufficiency Gate Abstention:** **7.28 ms** (avoids unnecessary LLM call on out-of-scope queries).
- **Live Ollama (`qwen3.5:4b`) Simple Text Inference:** **3,663.65 ms** (`Say OK.`).
- **Node.js Process Memory Footprint:**
  - Start RSS: **88.13 MB**
  - End RSS: **102.10 MB**
  - End Heap Used: **24.35 MB**
