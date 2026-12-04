# Performance & Local Model Benchmark

**Active Model:** `qwen3.5:4b` (4.2B parameters, `Q4_K_M`, 3.32 GB disk footprint, SHA digest `d8b0f5e9760c`)  
**Runtime Engine:** Ollama on `http://127.0.0.1:11434`  
**Configured Context Window:** `num_ctx: 8192` tokens (`OLLAMA_NUM_CTX=8192`)  

---

## 1. Local Hardware Profile & VRAM/CPU Partitioning

On the verified local Windows workstation (13th Gen Intel Core i7-13700, 16 GB RAM, NVIDIA T400 4 GB VRAM):

- **Default CLI Modelfile Context:** 4,096 tokens.
- **RepoGenie API Runtime Context:** 8,192 tokens (`options.num_ctx = 8192` passed explicitly per `/api/chat` payload in [ollamaProvider.ts](file:///d:/repogenie/server/src/llm/ollamaProvider.ts)).
- **KV Cache Behavior:** Because the NVIDIA T400 has 4 GB VRAM and the model weights occupy ~3.32 GB, allocating an 8,192-token context splits model layers/KV cache across VRAM and system RAM (observed ~67% GPU / ~33% CPU offload).

---

## 2. Reasoning Overhead & Sanitization

`qwen3.5:4b` advertises `thinking` capability in `GET /api/tags` and produces internal chain-of-thought reasoning tokens in `message.thinking` before emitting final `message.content`.

- **Observed Smoke Latency (`POST /api/v1/llm/test`):** ~55.2s on initial cold-or-thinking inference.
- **Structured JSON Latency (`generateStructured`):** Typically 60–120s under `format: "json"` depending on schema length (`timeoutMs: 120000` in orchestrator).
- **Privacy & Token Stripping:** `OllamaProvider` strictly ignores `data.message?.thinking` and strips any inline `<think>...</think>` blocks via `stripThinkingTags()` so internal reasoning tokens are never exposed in responses, caches, or exported reports.
- **Graceful Deterministic Degradation:** When local LLM generation times out or Ollama is stopped, `IntelligenceOrchestrator` falls back cleanly to deterministic AST + static evidence synthesis (`status: 'PARTIAL'`), ensuring analysis jobs and Report Studio exports remain functional without cloud fallback.

---

## 3. Deterministic Pipeline Performance (Observed Test Metrics)

- Full automated Vitest verification suite (10 files, 49 tests covering ingestion, secret scanning, static analysis, evidence engine, citation validation, Q&A, orchestrator, and PDF/DOCX/PPTX export): **~1.18s** execution duration.
- TypeScript type-check (`tsc -b`) + Vite 7 production bundle build (`npm run build`): **~17.3s**, outputting `dist/` static assets.
