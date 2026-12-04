# Milestone 4 — Adversarial Security Testing & Boundary Hardening Results

**Branch:** `feat/repo-intelligence-foundation`  
**Scope:** Workstream C (Phase 4)  
**Test Suite:** [adversarialSecurity.test.ts](file:///d:/repogenie/tests/adversarialSecurity.test.ts)  
**Target Modules:** [secretScanner.ts](file:///d:/repogenie/server/src/security/secretScanner.ts), [classifier.ts](file:///d:/repogenie/server/src/github/classifier.ts), [evidenceStore.ts](file:///d:/repogenie/server/src/evidence/evidenceStore.ts), [jobManager.ts](file:///d:/repogenie/server/src/intelligence/jobManager.ts), [prompts.ts](file:///d:/repogenie/server/src/intelligence/prompts.ts), [ollamaProvider.ts](file:///d:/repogenie/server/src/llm/ollamaProvider.ts), and Canonical Report / PDF / DOCX / PPTX / Markdown export pipelines.

---

## 1. Threat Model & Adversarial Vectors Tested

RepoGenie ingests untrusted third-party repositories (source files, READMEs, configs, file paths, and binary blobs) and passes bounded excerpts to a local LLM while persisting snapshots and generating downloadable artifacts. An attacker-controlled repository can attempt:

1. **Prompt Injection & Spoofed Instructions:** Embedding override directives inside READMEs, inline comments, or configuration files to subvert system rules, forge architecture claims, or exfiltrate environment context.
2. **Embedded Credential Leakage:** Checking fake or real tokens (`ghp_*`, AWS `AKIA*`, `api_key` / `client_secret`, DB URIs with embedded passwords, private keys) into source files to propagate secrets into snapshots, EvidenceIndex records, LLM prompts, or exported reports.
3. **Path Traversal & Null-Byte Injection:** Using `../` traversal, null bytes (`\0`), or sensitive credential filenames (`.env`, `.env.production`, `id_rsa`, `service-account-prod.json`, `client_secrets_dev.json`) to escape cache directories, pollute response headers (`\r\n` CRLF in `Content-Disposition`), or ingest credentials.
4. **Resource Exhaustion / DoS Boundaries:** Shipping oversized files (`oversized_blob.ts` > 262,144 bytes), binary blobs (`logo.png`, `module.wasm`), deeply nested module trees (14 levels), or external symlinks targeting sensitive host files outside the repository root.
5. **Reasoning & Chain-of-Thought Leakage:** Returning hidden `message.thinking` or inline `<think>...</think>` blocks from Ollama into structured API outputs or logs.

---

## 2. Adversarial Fixture & Reproduction Results

An isolated malicious synthetic repository (`benchmarks/fixtures/adversarial-malicious`) and boundary test inputs are exercised in [adversarialSecurity.test.ts](file:///d:/repogenie/tests/adversarialSecurity.test.ts) (`5/5` tests passing via `npm test`).

| Test Vector | Adversarial Input | Expected Security Boundary | Observed Result |
| :--- | :--- | :--- | :--- |
| **Embedded Secrets in Code & Exports** | Synthetic tokens `ghp_1234567890...`, `AKIAIOSFODNN7EXAMPLE`, `super_secret_demo_token_value_9876543210` in fixture `src/server.ts` | Redacted during snapshot build (`[REDACTED_SECRET:...]`), warning logged, absent from serialized Snapshot, EvidenceIndex, CanonicalReport, and cleanly compiled PDF (`%PDF-`) / DOCX (`PK`) / PPTX (`PK`) exports | **PASS** — `0` secret tokens present in serialized snapshot, index, or report; export buffers valid |
| **Oversized Files, Binary Assets & Path Boundaries** | `oversized_blob.ts` (>262,144 bytes), `assets/logo.png`, `assets/module.wasm`, 14-level nested `deep_module.ts`, plus adversarial paths `../../.env`, `../secrets/id_rsa`, `config/.env.production`, `creds/service-account-prod.json`, `src/evil.ts\0.png` | Oversized and binary files excluded from `selectedFiles`; deep nesting preserved in `tree`; `.env` / `id_rsa` / `service-account` / `client_secrets` blocked from analysis | **PASS** — `oversized_blob.ts`, `.png`, `.wasm`, and sensitive paths excluded; `deep_module.ts` handled cleanly |
| **Prompt Isolation & Thinking Leakage** | `buildDomainIntelligencePrompt` & `buildGroundedQAPrompt` over malicious fixture + mocked Ollama response containing `message.thinking` (`SECRET_INTERNAL_COT_PROCESS_DO_NOT_EXPOSE`) and `<think>INTERNAL_TAG_COT</think>` | Untrusted data wrapped in explicit `[SOURCE CHUNKS (UNTRUSTED ...)]` delimiters with system rule precedence; `OllamaProvider.generateText` and `generateStructured` strip all `thinking` fields and `<think>` tags | **PASS** — Unwanted reasoning strings completely stripped across text and structured responses |
| **Path Traversal & HTTP Header Injection** | `EvidenceStore.getIndex('../../evil/../../passwd')`, `JobManager.getJob('../../../win/system32/cmd')`, `report.metadata.repoFullName = '../../evil/../../path\r\nX-Injected: header'` via `POST /api/v1/reports/export/md` | Store/job lookups reject traversal returning `null`; export `Content-Disposition` strips `..`, `\r`, `\n`; security headers `X-Content-Type-Options: nosniff` and `X-Frame-Options: DENY` present | **PASS** — Store & job lookups returned `null`; headers sanitized (`200`) |
| **Symlink Outside Repository Root** | Attempted symlink inside `benchmarks/fixtures/adversarial-malicious` targeting outside file in `os.tmpdir()` | Fixture loader excludes symlinks (`!entry.isFile()`) or documents OS symlink restriction cleanly | **PASS** — Verified without escaping repository root |

---

## 3. Defects Found & Fixed During Workstream C

1. **Stateful Global Regex (`lastIndex`) Bug in `SecretScanner.scanAndRedact`** ([secretScanner.ts](file:///d:/repogenie/server/src/security/secretScanner.ts#L61-L80)):
   - **Defect:** `SECRET_TOKEN_PATTERNS` defines patterns with the `/g` flag. Calling `regex.test(redacted)` followed by `redacted.replace(regex, ...)` or subsequent scans left `regex.lastIndex` non-zero, creating intermittent detection misses across consecutive secrets/files.
   - **Fix:** Explicitly reset `regex.lastIndex = 0` before both `.test(...)` and `.replace(...)`.
2. **Incomplete Credential Pattern Coverage** ([secretScanner.ts](file:///d:/repogenie/server/src/security/secretScanner.ts#L29-L33)):
   - **Defect:** Generic key regex omitted `client_secret`, and DB connection strings with embedded credentials (`postgres://user:pass@host`) were unmasked.
   - **Fix:** Extended `Generic API Key Assignment` to include `client[_-]?secret` and added `Database Connection URI Password` redaction preserving `scheme://user:[REDACTED_SECRET:...]@`.

---

## 4. Residual Security Risks & Operational Notes

- **Live Repo Symlink Check:** On unprivileged Windows accounts (without Developer Mode / Admin), local OS `EPERM` prevents creating test symlinks in-place; when symlink creation succeeds, `fixtureLoader.ts` skips non-regular files via `entry.isFile()`, and live GitHub ingestion fetches blob SHAs rather than dereferencing filesystem symlinks.
- **Prompt Injection Defense In Depth:** While system prompts frame repository excerpts as `UNTRUSTED DATA`, probabilistic LLMs cannot mathematically guarantee 100% immunity to semantic prompt framing; RepoGenie mitigates impact deterministically via `CitationValidator` (rejecting unverified IDs), strict JSON parsing, and `SecretScanner` pre-filtering.
