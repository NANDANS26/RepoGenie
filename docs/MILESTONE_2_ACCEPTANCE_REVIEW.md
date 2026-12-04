# RepoGenie — Milestone 2 Formal Acceptance Review

**Document Version:** 1.0.0  
**Date:** November 18, 2026  
**Auditor:** Principal Software Architect & QA Systems Engineer  
**Scope:** Milestone 2 Acceptance, Verification of Qwen 3.5 4B Integration, Retrieval, Evidence Engine, and Pre-Milestone 3 Readiness.

---

## 1. Executive Summary

Milestone 2 established the core factual evidence engine and grounded reasoning foundation for RepoGenie. Following the implementation, a consistency audit and live verification were conducted with the authorized local model `qwen3.5:4b`.

This review records what was independently confirmed, what required correction, what was remediated, and what limitations carry forward into Milestone 3.

---

## 2. Acceptance Matrix

| Component / Subsystem | Status | Verification Finding | Notes / Remediations |
|---|---|---|---|
| **Ollama Local Provider** | **CONFIRMED** | Ollama v0.40.16 running on loopback (`127.0.0.1:11434`). | Verified via HTTP API and CLI. |
| **Qwen 3.5 4B Installation** | **CONFIRMED** | Downloaded `qwen3.5:4b` (digest `d8b0f5e9760c`, 3.3 GB). | Verified in `ollama list` and `GET /api/tags`. |
| **Standalone Model Inference** | **CONFIRMED** | Generated coherent definition of Express middleware in one sentence. | Verified real inference on local GPU/CPU. |
| **Backend Integration (`POST /api/v1/llm/test`)** | **CONFIRMED** | Generated real definition of an API endpoint in 55.2s. | Successfully connected Node.js backend to Ollama. |
| **Grounded Repository Q&A** | **CONFIRMED** | Grounded query on `NANDANS26/RepoGenie` returned verified dependencies with line numbers. | Grounded in indexed `package.json` evidence. |
| **Evidence Engine (12 Categories)** | **CONFIRMED** | 12 uppercase categories (`DIRECT_FACT`, `ROUTE_FACT`, etc.) deterministic SHA-256 IDs (`ev_<cat>_<hash>`). | Schema matches `server/src/evidence/types.ts`. |
| **Citation Integrity Validator** | **CONFIRMED** | 41 citations verified across 16 claims; 0 rejected, 0 stale commit references. | Cryptographic provenance verified. |
| **Automated Test Suite** | **CONFIRMED** | 44 / 44 tests passing across 9 test suites in 639ms. | Verified via `npm test` (`vitest`). |
| **Production Build** | **CONFIRMED** | `tsc -b && vite build` completed cleanly in 5.79s. | Clean production bundle in `dist/`. |

---

## 3. What Needed Correction & What Was Fixed

1. **Stale Completion Report (`docs/PHASE_2_COMPLETION_REPORT.md`):**
   - *Issue:* Earlier draft stated that no Qwen model had been installed.
   - *Fix:* Updated to document successful installation and verification of `qwen3.5:4b`.
2. **Model Fallback Configuration Inconsistency:**
   - *Issue:* `.env` had set `OLLAMA_FALLBACK_MODEL=qwen3.5:4b` identical to `OLLAMA_MODEL=qwen3.5:4b`, creating a false fallback.
   - *Fix:* Reconciled configuration and status reporting so that fallback is designated as `"none"` when only a single model is installed, with deterministic rule-based extraction acting as the graceful offline fallback.
3. **Context Size Investigation (8192 vs 4096):**
   - *Issue:* `ollama ps` displayed `CONTEXT: 4096` during CLI execution, while RepoGenie configured `8192`.
   - *Finding:* Ollama's default Modelfile context for Qwen 3.5 is 4096 when run from the CLI. When RepoGenie invokes `/api/chat`, it explicitly passes `options: { num_ctx: 8192 }`. On the 4GB NVIDIA T400 GPU, allocating an 8192 context shifts more KV cache to CPU system RAM (yielding the observed 33% CPU / 67% GPU split).
4. **Reasoning Model Thinking Overhead & Timeout Handling:**
   - *Issue:* Qwen 3.5 is a reasoning model that produces internal chain-of-thought tokens (`message.thinking`) prior to emitting content. Under 60-second timeouts, large structured prompts timed out.
   - *Fix:* Increased timeouts in `qaEngine.ts` and `routes/llm.ts`, ensuring internal thinking tokens are discarded and only the final verified answer and evidence references are presented to users.
5. **Preexisting Linter Baseline:**
   - *Issue:* `npm run lint` flagged 116 problems across legacy files due to `@typescript-eslint/no-explicit-any`.
   - *Target:* Reconciled in Milestone 3 Phase 8 without blind suppression.

---

## 4. Remaining Known Limitations

1. **Hardware VRAM Boundary:** The NVIDIA T400 has 4 GB VRAM. `qwen3.5:4b` runs well in hybrid mode (~2.7 GB VRAM + system RAM), but generating multi-thousand-token thinking chains takes 60–120 seconds.
2. **Semantic Entailment Verification:** The `CitationValidator` confirms cryptographic existence, repository context, and line-range bounds. It does **not** run an NLI semantic entailment classifier over generated prose.
3. **Model Selection:** `qwen3.5:4b` is the sole confirmed installed model. The 9B model is not installed.
