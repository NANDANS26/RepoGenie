# Security Review & Threat Mitigation Summary

**Scope:** Backend API (`server/`), Frontend Client (`src/`), Report Automation (`server/src/reports/`), and Cache Layer (`.repogenie_cache/`)

---

## 1. Threat Controls Verified in Code

| Threat Vector | Mitigation Implemented | Location |
|---|---|---|
| **Remote / LAN Exposure & Host Injection** | Server binds exclusively to loopback `127.0.0.1` (`HOST=127.0.0.1`). In `NODE_ENV=production`, requests with non-local `Host` headers are rejected with HTTP `403`. | [server/src/index.ts](file:///d:/repogenie/server/src/index.ts), [server/src/app.ts](file:///d:/repogenie/server/src/app.ts) |
| **Cross-Origin API Abuse** | Strict CORS origin allowlist permitting only local Vite (`localhost:3000`) and same-origin Express ports (`localhost:3001` / `127.0.0.1`). | [server/src/app.ts](file:///d:/repogenie/server/src/app.ts) |
| **MIME Sniffing & Clickjacking** | Response middleware sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, and `Referrer-Policy: strict-origin-when-cross-origin`. | [server/src/app.ts](file:///d:/repogenie/server/src/app.ts) |
| **Client-Side Credential Exposure** | All Gemini browser SDK code and `VITE_GITHUB_TOKEN` / `VITE_GEMINI_API_KEY` browser env reads were removed. `GITHUB_TOKEN` is read server-side only. | [server/src/config/env.ts](file:///d:/repogenie/server/src/config/env.ts), [src/services/githubApi.ts](file:///d:/repogenie/src/services/githubApi.ts) |
| **Arbitrary Code Execution on Target Repos** | Target repositories are ingested strictly as Git tree/blob UTF-8 text via GitHub API and scanned via read-only string/AST parsers; `npm install` or child-process execution on target code is never invoked. | [server/src/github/snapshotService.ts](file:///d:/repogenie/server/src/github/snapshotService.ts), [server/src/analysis/staticAnalyzer.ts](file:///d:/repogenie/server/src/analysis/staticAnalyzer.ts) |
| **Secret Exfiltration to LLM or Reports** | `FileClassifier` excludes `.env*`, keystores, PEMs, and credential files; `SecretScanner` redacts embedded tokens (`ghp_*`, `sk-*`, `AIza*`, `AKIA*`, PEM blocks) before indexing or prompting. | [server/src/security/secretScanner.ts](file:///d:/repogenie/server/src/security/secretScanner.ts) |
| **Prompt Injection via Untrusted Code** | Prompts isolate repository snippets under explicit untrusted data delimiters and enforce `format: "json"` schema parsing. | [server/src/intelligence/prompts.ts](file:///d:/repogenie/server/src/intelligence/prompts.ts), [server/src/llm/ollamaProvider.ts](file:///d:/repogenie/server/src/llm/ollamaProvider.ts) |
| **Reasoning Token (`message.thinking`) Leakage** | `OllamaProvider` discards `data.message.thinking` and strips inline `<think>...</think>` blocks. | [server/src/llm/ollamaProvider.ts](file:///d:/repogenie/server/src/llm/ollamaProvider.ts) |
| **Path Traversal in Cache & Export Filenames** | Snapshot cache keys sanitize characters via `replace(/[^a-zA-Z0-9_.-]/g, '_')`; export `Content-Disposition` filenames sanitize repo slugs (`replace(/[^a-zA-Z0-9_-]/g, '_')`); cache purge (`DELETE /api/v1/history/cache`) only unlinks `.json`/`.tmp` files inside `.repogenie_cache/{jobs,evidence}`. | [server/src/evidence/evidenceStore.ts](file:///d:/repogenie/server/src/evidence/evidenceStore.ts), [server/src/routes/reports.ts](file:///d:/repogenie/server/src/routes/reports.ts), [server/src/routes/history.ts](file:///d:/repogenie/server/src/routes/history.ts) |

---

## 2. Cloud LLM Egress Boundary

During runtime operation, RepoGenie executes all LLM reasoning locally against `http://127.0.0.1:11434` (`OllamaProvider`). No external cloud LLM provider SDK remains in `package.json` or source code.
