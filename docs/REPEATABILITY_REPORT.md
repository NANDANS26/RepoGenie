# Milestone 5 — Repeatability & Snapshot Consistency Report

**Branch:** `feat/repo-intelligence-foundation`  
**Workstream:** Phase 7 — Repeatability & Commit-Pinned Cache Isolation  
**Runner:** [runRepeatabilityAndPerf.ts](file:///d:/repogenie/benchmarks/real-world/runRepeatabilityAndPerf.ts)  
**Results Artifact:** [repeatability-perf-results.json](file:///d:/repogenie/benchmarks/real-world/results/repeatability-perf-results.json)  
**Regression Tests:** [milestone5Regressions.test.ts](file:///d:/repogenie/tests/milestone5Regressions.test.ts) (`2/2` repeatability/cache tests passing)

---

## 1. Deterministic Extraction vs. Model Variability Separation

RepoGenie separates its intelligence pipeline into:
- **Deterministic Extraction Tier (`Snapshot -> StaticAnalyzer -> EvidenceExtractor -> CanonicalReportBuilder`):** Uses SHA-256 content hashes and fixed file selection sorting, guaranteeing `1.00` repeatability at a fixed commit SHA.
- **Probabilistic Synthesis Tier (`Ollama qwen3.5:4b`):** Even at low temperature (`0.2`), local LLM prose phrasing varies across invocations; determinism is enforced on the backing evidence graph (`EvidenceIndex`), cache identity (`owner/repo@commitSha`), and citation verification (`CitationValidator`).

---

## 2. Three-Run Repeatability Verification (`4` Real Repositories)

Each repository was ingested and analyzed **3 consecutive times** independently at its pinned commit SHA comparing total files, selected files, manifest counts, unique dependency counts, frameworks, extracted routes, sorted `EvidenceRecord` IDs, SHA-256 `contentHash` values, and canonical endpoint totals:

| Repo ID | Repository | Pinned Commit SHA | Runs | Evidence Records | Routes | Exact Byte-Level Match |
|---|---|---|---|---:|---:| :---: |
| `zustand` | `pmndrs/zustand` | `e76346b36c1e29e4de747996748fda3b22cda6d9` | 3 | 104 | 0 | **100% Identical** |
| `full-stack-fastapi-template` | `fastapi/full-stack-fastapi-template` | `c2a128a5298df9f0a86732a056139196b57d8942` | 3 | 157 | 23 | **100% Identical** |
| `gotify-server` | `gotify/server` | `c5fe72c7e2f955a5b4920aa75a312f675db6a150` | 3 | 219 | 45 | **100% Identical** |
| `spring-petclinic` | `spring-projects/spring-petclinic` | `1a87d2987d2cb7bd4247859db286b068cad1c40c` | 3 | 122 | 17 | **100% Identical** |

- **Overall Deterministic Repeatability Rate (`Pre-Declared Threshold = 1.00`):** **`1.00` (`4/4` real repositories, `12/12` runs exact match — PASS)**.

---

## 3. Revision & Cache Key Isolation Audit

- **Snapshot ID Schema:** `${owner}/${repo}@${commitSha}` (persisted cleanly under `<cacheDir>/evidence/<sanitized_snapshotId>.json`).
- **Revision Isolation Test ([milestone5Regressions.test.ts](file:///d:/repogenie/tests/milestone5Regressions.test.ts)):** Saving an `EvidenceIndex` under `commitSha = ffffffff...` alongside the base commit stores two non-colliding index entries; `EvidenceStore.getIndex(snapshotId)` verifies commit SHA binding and never serves stale revision artifacts across different SHAs.
- **Note on LLM Q&A Cache:** `GroundedQAEngine.questionCache` keys questions by `sha256("${snapshotId}:${question}")`, binding cached Q&A results strictly to the exact repository + commit SHA revision.
