# RepoGenie Architectural Migration Plan (Phases 1–3)

**Document Version:** 1.0.0  
**Date:** November 18, 2026  
**Status:** Approved for Implementation  

---

## 1. Migration Goals & Principles

1. **Complete Removal of Gemini:** Eliminate all browser-side Google Gemini SDK calls, API keys, models, and fallback mock generators.
2. **Local LLM Backend with Qwen 3.5 & Ollama:** Build a secure Node.js TypeScript backend running locally, proxying through `/api`, interfacing with Ollama using `qwen3.5:9b-q4_K_M` (with `qwen3.5:4b` fallback), enforcing strict schema validation and bounded timeouts.
3. **Deterministic GitHub Ingestion:** Ingest complete repositories using GitHub's Git Trees API, resolve and pin exact commit SHAs, parse nested structures, classify source files, exclude binaries/generated files, and detect/redact sensitive secrets.
4. **Evidence-Backed Static Analysis:** Parse actual package manifests (`package.json`, `requirements.txt`, `pyproject.toml`, `go.mod`, `Cargo.toml`), count physical and non-empty lines, extract routes, detect frameworks, identify CI/CD and databases, and remove all random or fabricated metrics.
5. **Preservation of Existing Product:** Preserve repository selection, previews, document configurations, analytics visualization, and multi-format exports (PDF, DOCX, PPTX).

---

## 2. Target System Architecture

```
+-------------------------------------------------------------------+
|               React 19 + Vite 7 Frontend (Port 3000)              |
|                                                                   |
|   Repo Selection -> Document Config -> AI Preview -> Analytics    |
|                                                                   |
|   Exports: PDF (jsPDF), DOCX (docx), PPTX (pptxgenjs)             |
+---------------------------------+---------------------------------+
                                  |
               HTTP Requests to   |  Vite Proxy: /api -> :3001/api
                                  v
+-------------------------------------------------------------------+
|            RepoGenie Local Backend API (Express on Port 3001)     |
|                                                                   |
|  [Central Error Handler]    [Request Logger]     [CORS / Loopback] |
|                                                                   |
|  Endpoints:                                                       |
|    GET  /api/v1/health             - System status                |
|    GET  /api/v1/llm/status         - Ollama & model inspection    |
|    POST /api/v1/llm/test           - Health smoke test inference  |
|    POST /api/v1/llm/generate       - Structured analysis via LLM  |
|    POST /api/v1/repo/snapshot      - Ingestion & commit pinning   |
|    POST /api/v1/repo/analyze       - Deterministic static analysis|
|                                                                   |
|  Services:                                                        |
|  +--------------------+  +--------------------+  +---------------+ |
|  | LLM Provider Layer |  | GitHub Ingestion   |  | Static Analysis| |
|  |  - Ollama Adapter  |  |  - Tree recursion  |  |  - Manifests  | |
|  |  - Qwen 3.5 Schema |  |  - Secret redactor |  |  - Line counts| |
|  |  - Error normalizer|  |  - SHA pinning     |  |  - Frameworks | |
|  +---------+----------+  +---------+----------+  +-------+-------+ |
+------------|-----------------------|---------------------|---------+
             |                       |                     |
             v                       v                     |
    +-----------------+     +-----------------+            |
    | Local Ollama    |     | GitHub REST API |            |
    | (127.0.0.1:     |     | (Rate-limited,  |            |
    |  11434)         |     |  Retry, Cache)  |            |
    +-----------------+     +-----------------+            |
             |                                             |
             v                                             v
     qwen3.5:9b-q4_K_M                           Evidence Store &
     (fallback: 4b)                              Canonical Profiles
```

---

## 3. Step-by-Step Migration Phases

### Phase 1: Gemini Removal & LLM Provider Backend
* **Step 1.1:** Update `.gitignore` with `.env`, `.env.*`, and credential exclusions.
* **Step 1.2:** Implement backend directory structure under `server/`:
  * `server/src/config/`: Validated environment variables (Ollama URL, model, ports, GitHub token).
  * `server/src/llm/`: Provider interfaces (`ILLMProvider`), Ollama provider implementation, response validation, prompt templates.
  * `server/src/routes/`: Express router for `/api/v1/health`, `/api/v1/llm/...`.
  * `server/src/index.ts`: Server entrypoint with CORS, JSON body limits, loopback binding.
* **Step 1.3:** Delete `src/services/geminiApi.ts`.
* **Step 1.4:** Create `src/services/apiClient.ts` and `src/services/llmApi.ts` in frontend.
* **Step 1.5:** Update `AIPreviewPage.tsx` and `AnalyticsPage.tsx` to consume the new LLM backend.

### Phase 2: GitHub Repository Ingestion Engine
* **Step 2.1:** Implement backend GitHub API client (`server/src/github/githubClient.ts`):
  * Commit SHA resolution.
  * Git Trees recursive discovery (`/trees/{sha}?recursive=1`) with truncation handling.
  * Git blob fetching with size limits and concurrency bounding.
* **Step 2.2:** File classification & intelligent filtering (`server/src/github/classifier.ts`):
  * Selection of manifests, entry points, routers, configs, and schemas.
  * Exclusion of binaries, vendor folders, build outputs, lockfile bloat where unneeded.
* **Step 2.3:** Secret protection (`server/src/security/secretScanner.ts`):
  * Detection and redaction of `.env`, private keys, API tokens, cloud keys.
* **Step 2.4:** Repository Snapshot model & caching.
* **Step 2.5:** Route `POST /api/v1/repo/snapshot`.

### Phase 3: Deterministic Static Analysis Engine
* **Step 3.1:** Implement manifest parsers (`server/src/analysis/manifests/`):
  * `package.json`: Dependencies, devDependencies, scripts, engines.
  * `requirements.txt` & `pyproject.toml`: Python dependencies and tools.
  * `go.mod`: Go modules and required packages.
  * `Cargo.toml`: Rust crates and features.
* **Step 3.2:** Source code measurements:
  * Physical lines, non-empty lines, byte counts, file count by language.
* **Step 3.3:** Framework and architecture detection (`server/src/analysis/frameworkDetector.ts`):
  * Detect React, Vite, Next.js, Express, Fastify, Django, FastAPI, Spring, etc. with verifiable evidence.
* **Step 3.4:** API Route extractor:
  * Discover Express, Fastify, and common web endpoints.
* **Step 3.5:** Database & ORM detection (Prisma, TypeORM, Mongoose, SQLAlchemy, Postgres, Mongo, Redis).
* **Step 3.6:** Testing and CI/CD discovery (Jest, Vitest, Pytest, GitHub Actions, Dockerfiles).
* **Step 3.7:** Clean up frontend `src/services/githubApi.ts`:
  * Remove `Math.random()` fake calculations.
  * Bind frontend to backend deterministic analysis findings.

---

## 4. Safety & Compatibility Guarantees
* No hardcoded API keys in frontend or client bundles.
* Bounded memory footprint (safe for 16GB RAM + 4GB GPU).
* Full preservation of existing export engines (PDF, DOCX, PPTX).
* Automated test coverage with mocked external dependencies to ensure fast, offline verification.
