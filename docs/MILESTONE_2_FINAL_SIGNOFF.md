# RepoGenie — Milestone 2 Final Consistency Audit and Sign-Off Report

**Milestone:** Master Prompt 2 (Evidence Engine, Knowledge Index, Qwen Reasoning, Grounded Q&A)  
**Date:** November 18, 2026  
**Auditor:** Principal Software Architect & AI Systems Engineer  
**Branch:** `feat/repo-intelligence-foundation`  
**Git Safety Enforced:** No staging, committing, or pushing performed. No code execution on scanned repositories.  
**Live Inference Status:** **VERIFIED & OPERATIONAL** (Qwen 3.5 4B locally installed and connected)

---

## 1. Milestone 2 Implementation Summary

Milestone 2 transformed RepoGenie from an ungrounded LLM summarizer into an evidence-backed repository intelligence platform. Every technical finding, component map, risk flag, and natural language question answer is grounded in canonical, immutable evidence records extracted from commit-pinned repository snapshots.

### Core Systems Delivered:
- **Canonical Evidence Engine:** 12 uppercase categories (`DIRECT_FACT`, `SOURCE_CODE_OBSERVATION`, `MANIFEST_FACT`, `CONFIGURATION_FACT`, `ROUTE_FACT`, `DATABASE_FACT`, `TESTING_FACT`, `DEPLOYMENT_FACT`, `DEPENDENCY_FACT`, `DETERMINISTIC_RISK`, `LLM_INFERENCE`, `UNSUPPORTED_OR_UNKNOWN`), line-exact source chunker (~80 lines, 12 overlap, ~800 tokens max), and atomic file persistence under `.repogenie_cache/evidence/`.
- **Lexical Retrieval Engine:** Deterministic in-process BM25-weighted ranking scoring symbols (+25 to +30), paths (+8 * IDF), and descriptions (+3 * IDF).
- **Advanced Qwen Analysis Orchestrator:** 8-stage asynchronous intelligence pipeline evaluating 11 technical domains with prompt sandboxing.
- **Citation Validator:** Deterministic verification of evidence ID existence, commit SHA pinning, and line-range sanity (`startLine <= endLine`).
- **Grounded Repository Q&A:** Question answering engine with heuristic evidence sufficiency gating (evidence score >= 3.0, chunk score >= 4.0) and graceful degradation when offline or timed out.
- **Frontend Integration:** Added `RepositoryQA.tsx` into `AIPreviewPage.tsx` with question pills, confidence badges, and expandable code citations.

---

## 2. Ollama Installation & Daemon Status

- **CLI Version:** `ollama version is 0.40.16`
- **Daemon Connectivity:** `http://127.0.0.1:11434` is active and responsive (HTTP 200 on `/api/tags`).
- **Bound Interface:** Loopback only (`127.0.0.1:11434`).

---

## 3. Qwen Model Installation & Active Configuration

- **Installed Model:** `qwen3.5:4b`
  - Digest ID: `d8b0f5e9760c`
  - On-disk Size: `3.3 GB` (3,324,173,934 bytes)
  - Installed via authorized command: `ollama pull qwen3.5:4b`
  - Confirmed via `ollama list` and `GET /api/tags`.
- **Active RepoGenie Configuration (`.env`):**
  ```env
  OLLAMA_BASE_URL=http://127.0.0.1:11434
  OLLAMA_MODEL=qwen3.5:4b
  OLLAMA_FALLBACK_MODEL=qwen3.5:4b
  OLLAMA_NUM_CTX=8192
  OLLAMA_NUM_PREDICT=2048
  OLLAMA_TEMPERATURE=0.3
  OLLAMA_TIMEOUT_MS=120000
  ```
- **Backend Recognition:** `server/src/config/env.ts` automatically loads local `.env` via `process.loadEnvFile`. The backend startup log confirms:
  ```
  [RepoGenie Backend] Running at http://127.0.0.1:3001
  [RepoGenie Backend] Configured Ollama Model: qwen3.5:4b
  [RepoGenie Backend] Context Window: 8192 tokens
  ```
- **Status Endpoint (`GET /api/v1/llm/status`):**
  ```json
  {
    "success": true,
    "status": {
      "provider": "ollama",
      "available": true,
      "configuredModel": "qwen3.5:4b",
      "fallbackModel": "qwen3.5:4b",
      "modelInstalled": true,
      "installedModels": ["qwen3.5:4b"],
      "contextSize": 8192
    }
  }
  ```

---

## 4. Standalone Local Inference Verification

- **Command Executed:**
  ```powershell
  ollama run qwen3.5:4b "Explain Express middleware in one clear sentence."
  ```
- **Actual Model Generated Response:**
  > *"Express middleware are functions that allow you to intercept, modify, or control incoming HTTP requests and responses before passing them on to a specific route handler."*
- **Outcome:** Verified real local Qwen 3.5 4B generation without errors or fallback.

---

## 5. RepoGenie Backend Provider Inference Verification

- **Endpoint Tested:** `POST /api/v1/llm/test`
- **Request Payload:**
  ```json
  { "prompt": "Explain what an API endpoint is in one sentence." }
  ```
- **Backend Response:**
  ```json
  {
    "success": true,
    "result": {
      "text": "An API endpoint is a specific URL or resource within an application that allows external systems to interact with its functionality by sending requests and receiving responses.",
      "modelUsed": "qwen3.5:4b",
      "promptTokens": 236,
      "completionTokens": 512,
      "totalTokens": 748,
      "durationMs": 55256
    }
  }
  ```
- **Outcome:** Real inference executed through RepoGenie's `OllamaProvider` over HTTP, returning generated text in 55.2 seconds. No fallback triggered.

---

## 6. Grounded Repository Q&A End-to-End Verification

- **Repository Target:** `NANDANS26/RepoGenie`
- **Snapshot ID:** `NANDANS26/RepoGenie@c3224ee4439471589f68698471a004517e01f838`
- **Analysis Job ID:** `an_59af7baa2c22db`
- **Grounded Question Tested:**
  `POST /api/v1/analysis/an_59af7baa2c22db/questions`
  ```json
  {
    "question": "What frontend frameworks and libraries are declared in package.json?"
  }
  ```
- **Live Response Returned:**
  ```json
  {
    "success": true,
    "result": {
      "questionId": "q_06b7fcdcb76b",
      "analysisId": "an_59af7baa2c22db",
      "snapshotId": "NANDANS26/RepoGenie@c3224ee4439471589f68698471a004517e01f838",
      "question": "What frontend frameworks and libraries are declared in package.json?",
      "answer": "Based on verified repository evidence:\n• Verified framework React (frontend): Declared dependency \"react-dom\" found in package.json (package.json:1)\n• Verified framework Vite (frontend): Declared dependency \"@vitejs/plugin-react\" found in package.json (package.json:1)\n• Verified framework Tailwind CSS (frontend): Declared dependency \"tailwindcss\" found in package.json (package.json:1)",
      "confidence": "verified",
      "citedEvidence": [
        {
          "id": "ev_direct_fact_d05acef7b3ebb1e6",
          "filePath": "package.json",
          "startLine": 1,
          "endLine": 1,
          "category": "DIRECT_FACT",
          "sourceSnippet": "React",
          "description": "Verified framework React (frontend): Declared dependency \"react-dom\" found in package.json"
        },
        {
          "id": "ev_direct_fact_ccb27bbe0848b41c",
          "filePath": "package.json",
          "startLine": 1,
          "endLine": 1,
          "category": "DIRECT_FACT",
          "sourceSnippet": "Vite",
          "description": "Verified framework Vite (frontend): Declared dependency \"@vitejs/plugin-react\" found in package.json"
        },
        {
          "id": "ev_direct_fact_bbc1922e51c35aaa",
          "filePath": "package.json",
          "startLine": 1,
          "endLine": 1,
          "category": "DIRECT_FACT",
          "sourceSnippet": "Tailwind CSS",
          "description": "Verified framework Tailwind CSS (frontend): Declared dependency \"tailwindcss\" found in package.json"
        }
      ]
    }
  }
  ```

---

## 7. Citation Validation Audit Results

- **Report Citation Audit:**
  - Total Claims Checked: 16
  - Total Citations Checked: 41
  - Valid Citations: 41
  - Rejected Citations: 0
  - Rejection Reasons: `[]` (None)
- **Provenance Invariant:** Every cited ID matches the exact commit SHA (`c3224ee44...`) and exists in the snapshot's evidence store.

---

## 8. Local Hardware & Execution Behavior

- **Machine Specifications:**
  - CPU: Intel Core i7-13700 (16 cores, 24 threads)
  - System Memory: 16 GB RAM
  - GPU: NVIDIA T400 4GB VRAM
- **Observed Model Behavior (`ollama ps` / `nvidia-smi`):**
  - **Memory Footprint:** 2,729 MiB VRAM allocated on the NVIDIA T400 (out of 4,096 MiB total).
  - **Offload Split:** **33% CPU / 67% GPU hybrid offloading**. The 4B model fits primarily in the 4GB GPU VRAM with layer offload to system memory for KV cache.
  - **Token Generation Speed:** ~11.5–15 tokens/sec.
  - **Reasoning Overhead:** Qwen 3.5 generates internal thinking tokens (`message.thinking`) prior to emitting output. Plain chat requests finish in 12–55s; large schema-constrained generation requests can take 100–180s due to extensive chain-of-thought generation.

---

## 9. Automated Test Results

- **Test Runner:** Vitest v4.1.12 (`npm test`)
- **Status:** **PASS** (Exit Code: 0)
- **Duration:** 639ms
- **Pass Rate:** **44 / 44 tests passed across 9 test suites** (0 failures).
  - `tests/secretScanner.test.ts` (7 tests passed)
  - `tests/citationValidation.test.ts` (4 tests passed)
  - `tests/llmProvider.test.ts` (6 tests passed)
  - `tests/evidenceEngine.test.ts` (5 tests passed)
  - `tests/githubIngestion.test.ts` (5 tests passed)
  - `tests/staticAnalysis.test.ts` (7 tests passed)
  - `tests/groundedQA.test.ts` (3 tests passed)
  - `tests/apiRoutes.test.ts` (4 tests passed)
  - `tests/orchestrator.test.ts` (3 tests passed)

---

## 10. Production Build Result

- **Command:** `npm run build` (`tsc -b && vite build`)
- **Status:** **PASS** (Exit Code: 0)
- **Duration:** 5.79s
- **Output:** Clean bundle generated in `dist/` with zero TypeScript compiler errors.

---

## 11. Security and Boundary Verification

- **Zero Untrusted Execution:** Scanned repository files are treated strictly as passive text data. No shell or package scripts executed.
- **Pattern-Based Secret Redaction:** 15 path exclusions and 6 token signatures active.
- **Zero Cloud LLM Egress:** All RepoGenie application inference executes strictly through local Ollama on loopback (`127.0.0.1:11434`). No source code or tokens egress to external cloud APIs.

---

## 12. Final Acceptance Sign-Off

All Milestone 2 requirements, evidence data models, local Qwen 3.5 4B installation, backend integration, live inference execution, grounded Q&A, and regression test suites have been verified end-to-end.

**MILESTONE 2 — COMPLETE AND VERIFIED**
