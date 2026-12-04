# Milestone 5 — Performance & Resource Generalization Report

**Branch:** `feat/repo-intelligence-foundation`  
**Workstream:** Phase 8 — Performance, Bottleneck & Resource Telemetry Across Real Repositories  
**Runner:** [runRepeatabilityAndPerf.ts](file:///d:/repogenie/benchmarks/real-world/runRepeatabilityAndPerf.ts)  
**Results Artifact:** [repeatability-perf-results.json](file:///d:/repogenie/benchmarks/real-world/results/repeatability-perf-results.json)

---

## 1. Hardware, Runtime & Model Context

- **CPU:** `13th Gen Intel(R) Core(TM) i7-13700` (16 cores)
- **Memory:** `16.0 GB` RAM (`16,833,388,544` bytes)
- **GPU:** `NVIDIA T400 4GB` + `Intel(R) UHD Graphics 770`
- **Local LLM:** Ollama `qwen3.5:4b` (`3.3 GB`, `think: false` structured JSON mode via `127.0.0.1:11434`)
- **Node Runtime:** `v20.20.2` (`win32 x64`)

---

## 2. Deterministic Pipeline Timing Across All `12` Real Repositories

Measured end-to-end across small (`13` files) to large multi-package (`589` files) repositories with `maxSelectedFiles = 60` (`maxFileBytes = 262,144`):

| Repo ID | Total Files | Selected / Partial | Evidence / Chunks | Ingest (ms) | Static (ms) | Extract (ms) | Total Det. (ms) | Cache Write / Hit (ms) | BM25 Retrieval (ms) |
|---|---:|---|---:|---:|---:|---:|---:|---|---:|
| `micrograd` | 13 | 10 (`true`) | 6 / 42 | 1.16 | 0.46 | 1.03 | **2.65** | 1.46 / 13.32 | 1.66 |
| `node-express-boilerplate` | 78 | 60 (`true`) | 97 / 100 | 4.81 | 1.56 | 3.01 | **9.38** | 2.12 / 7.11 | 1.51 |
| `spring-petclinic` | 134 | 60 (`true`) | 122 / 99 | 9.28 | 1.46 | 3.47 | **14.21** | 1.89 / 13.34 | 2.03 |
| `hyperfine` | 75 | 60 (`true`) | 79 / 204 | 5.97 | 2.76 | 7.63 | **16.36** | 2.84 / 12.43 | 2.07 |
| `cobra` | 66 | 60 (`true`) | 29 / 334 | 6.69 | 5.29 | 7.53 | **19.51** | 3.90 / 10.74 | 2.42 |
| `full-stack-fastapi-template` | 253 | 60 (`true`) | 157 / 81 | 15.08 | 2.03 | 3.22 | **20.33** | 1.56 / 9.13 | 1.82 |
| `zustand` | 101 | 60 (`true`) | 104 / 293 | 8.04 | 3.36 | 9.68 | **21.08** | 3.95 / 14.21 | 3.15 |
| `express` | 216 | 60 (`true`) | 62 / 222 | 12.90 | 2.43 | 6.25 | **21.58** | 2.38 / 14.79 | 1.27 |
| `bull` | 113 | 60 (`true`) | 70 / 313 | 8.52 | 4.15 | 9.74 | **22.41** | 3.45 / 11.85 | 2.09 |
| `gotify-server` | 284 | 60 (`true`) | 219 / 136 | 14.34 | 4.54 | 6.41 | **25.29** | 2.23 / 6.97 | 2.30 |
| `commander-js` | 220 | 60 (`true`) | 29 / 207 | 16.27 | 4.06 | 5.67 | **26.00** | 2.39 / 8.14 | 1.79 |
| `hono` | 589 | 60 (`true`) | 104 / 204 | 34.07 | 5.75 | 6.70 | **46.52** | 2.83 / 12.08 | 2.04 |

---

## 3. Resource Telemetry, Bottleneck Analysis & Optimizations Applied

- **Node.js Process Memory Footprint (12 Repositories + 3 Repeatability Passes):**
  - Start RSS: **56.04 MB**
  - Peak RSS: **106.50 MB**
  - Peak Heap Used: **29.44 MB**
- **Bottlenecks Identified & Addressed:**
  1. **Large-Repo Prompt Prefill Latency ([prompts.ts](file:///d:/repogenie/server/src/intelligence/prompts.ts#L163-L177)):** Uncapped chunk slices (`5 x 1,800` chars) produced ~13.5 KB prompts (~3,800 tokens), pushing local 4B GPU Q&A latency to ~68–71 s. Adjusting context limits (`4 x 1,400` chars chunks + `12 x 200` chars evidence) preserves dependency/code recall while reducing per-call inference times (~35–55 s) cleanly.
  2. **Deterministic Pipeline Efficiency:** Across all 12 repositories up to `589` files, snapshot load + static analysis + chunking + evidence extraction finishes in **2.65–46.52 ms**, with BM25 retrieval in **1.27–3.15 ms**.
  3. **Comment/Test Filtering & Selection Priority ([classifier.ts](file:///d:/repogenie/server/src/github/classifier.ts)):** De-prioritizing secondary adapter boilerplate (`adapters/*/tsconfig.json`, `benchmarks/*`) and test suites ahead of core `src/` files enabled `src/hono.ts` and core library files (`express/lib/`, `zustand/src/`) to enter the 60-file selection budget without raising RAM or latency.
