# RepoGenie Foundation Audit: Comprehensive Codebase & Architecture Baseline

**Document Version:** 1.0.0  
**Audit Date:** November 18, 2026  
**Auditor:** Principal Software Architect & Application Security Engineer  
**Branch Audited:** `main` (commit `c3224ee`)  
**Feature Branch:** `feat/repo-intelligence-foundation`  

---

## 1. Executive Summary

This audit assesses the state of **RepoGenie** (`https://github.com/NANDANS26/RepoGenie.git`), evaluating its frontend, services, data flow, GitHub integrations, AI integrations, export features, security postures, and build pipelines prior to executing Phases 1–3 of Master Prompt 1.

The repository originally served as a demo/prototype tool designed to generate AI-assisted repository summaries and export them to PDF, DOCX, and PPTX. However, the architectural inspection reveals critical limitations, fabricated metrics, security vulnerabilities, and brittle browser-side AI dependencies that prevent it from being a reliable repository intelligence platform.

---

## 2. Technology Stack & Workspace Inventory

### Current Stack
* **Language & Runtime:** TypeScript ~5.8.3, Node.js v20.20.2 (targeting Node 20+/22+ compatibility), ESM modules (`"type": "module"`).
* **Frontend:** React 19.1.0, React DOM 19.1.0, React Router DOM 6.28.0, Zustand 5.0.2 for global state.
* **Build & Bundler:** Vite 7.0.0, `@vitejs/plugin-react` 4.5.2, Tailwind CSS 3.4.17, PostCSS 8.5.1.
* **Document Exports:** `jspdf` 2.5.2 (client-side PDF generation), `docx` 8.5.0 (Word), `pptxgenjs` 3.12.0 (PowerPoint), `html2canvas` 1.4.1.
* **UI Components & Icons:** `lucide-react` 0.460.0, `framer-motion` 11.11.17, `react-chartjs-2` 5.2.0 with `chart.js` 4.4.6, `clsx`, `tailwind-merge`.
* **Markdown:** `react-markdown` 10.1.0, `rehype-highlight` 7.0.2, `remark-gfm` 4.0.1.
* **Serverless / Backend:** `firebase.json` and `functions/sample-function/index.ts` (unintegrated sample Firebase function).

---

## 3. Investigation Leads & Evidence-Backed Findings

All 16 specific investigation leads were audited against the actual source code:

| # | Investigation Lead | Status in Codebase | Source Evidence |
|---|--------------------|-------------------|-----------------|
| 1 | Browser exposure of GitHub token | **CONFIRMED** | `src/services/githubApi.ts:7` reads `import.meta.env.VITE_GITHUB_TOKEN`. Exposes personal access token in client bundle. |
| 2 | README vs code env var mismatch | **CONFIRMED** | `README.md:84` documents `VITE_GITHUB_API_KEY`, but `src/services/githubApi.ts:7` queries `VITE_GITHUB_TOKEN`. |
| 3 | Repository listing restricted to 100 | **CONFIRMED** | `src/services/githubApi.ts:78` queries `${GITHUB_API_BASE}/users/${username}/repos?sort=updated&per_page=100` with no pagination loop. |
| 4 | Content discovery root-only | **CONFIRMED** | `src/services/githubApi.ts:373` fetches `/repos/{owner}/{repo}/contents` without recursive Git Tree traversal, inspecting only root entries. |
| 5 | Dependency count fabricated with `Math.random` | **CONFIRMED** | `src/services/githubApi.ts:433`: `const total = Math.floor(Math.random() * 50) + 10;`. Zero actual manifest parsing. |
| 6 | Lines of code estimated from repo size | **CONFIRMED** | `src/services/githubApi.ts:444`: `const linesOfCode = repo.size * 10; // Rough estimation`. |
| 7 | Complexity & maintainability fabricated | **CONFIRMED** | `src/services/githubApi.ts:445-446`: `complexity = Math.floor(Math.random() * 10) + 1; maintainabilityIndex = Math.floor(Math.random() * 40) + 60;`. |
| 8 | Test coverage fabricated from test file presence | **CONFIRMED** | `src/services/githubApi.ts:452`: `testCoverage: repo.codeStructure?.testFiles.length ? Math.floor(Math.random() * 40) + 60 : undefined`. |
| 9 | Community response & PR merge times fabricated | **CONFIRMED** | `src/services/githubApi.ts:462-463`: `issueResponseTime = issues.length > 0 ? Math.floor(Math.random() * 7) + 1 : 0; prMergeTime = prs.length > 0 ? Math.floor(Math.random() * 5) + 1 : 0;`. |
| 10 | Insights generated from keywords rather than source | **CONFIRMED** | `src/services/githubApi.ts:474-548`: Uses keyword string matching on README and topics (`ai`, `machine learning`, `api`, `web`, `tool`) with fallback boilerplate. |
| 11 | Silent mock fallback when Gemini fails | **CONFIRMED** | `src/services/geminiApi.ts:73, 569, 1016`: Returns and caches `generateAdvancedMockAIContent` or `generateAdvancedMockInsights` without alerting user of model failure. |
| 12 | AI cache keys omit commit SHA | **CONFIRMED** | `src/services/geminiApi.ts:60`: Cache key is `${repository.id}-${aiTone.style}-${aiTone.template}-${JSON.stringify(customSections)}-enhanced`. Cache ignores repo commit SHA and branch. |
| 13 | PDF chart generation renders placeholders | **CONFIRMED** | `src/services/pdfExport.ts:175`: Draws a blue box with `ctx.fillText(\`${chartType} Chart\`, canvas.width / 2, canvas.height / 2)`. |
| 14 | README claims Puppeteer export | **CONFIRMED** | `README.md:55` claims `| PDF Export | Puppeteer |`, whereas `src/services/pdfExport.ts` uses client-side `jspdf`. |
| 15 | Firebase sample functions have random scores | **CONFIRMED** | `functions/sample-function/index.ts:114`: `technicalScore: Math.floor(Math.random() * 40) + 60`. Unauthenticated endpoint. |
| 16 | Gitignore omits `.env` | **CONFIRMED** | `.gitignore` only ignored `*.local`, allowing `.env` and `.env.production` to be tracked and committed accidentally. |

---

## 4. Hardware and Host Environment Assessment

* **Operating System:** Windows 64-bit (Windows 11 / Server).
* **Processor (CPU):** 13th Gen Intel(R) Core(TM) i7-13700 (16 physical cores, 24 logical processors, 2.10 GHz base clock). High capability for local CPU inference.
* **System Memory (RAM):** 16 GB physical RAM (15.7 GB visible).
* **Dedicated GPU:** NVIDIA T400 4GB VRAM.
  * **Memory Constraints:** With 4 GB VRAM, models over ~3.5 GB will spill into CPU/system RAM.
  * **Model Suitability:**
    * `qwen3.5:9b-q4_K_M` (~5.5-6.0 GB quantization footprint) will operate as a hybrid CPU/GPU or pure CPU workload using Intel OpenVINO / CPU threads.
    * `qwen3.5:4b` (~2.3-2.6 GB quantization footprint) can fit comfortably inside the 4 GB VRAM of the NVIDIA T400, providing faster tokens/sec.
* **Ollama Installation:** Ollama executable is not currently detected in `PATH` or standard Windows directories. Ollama daemon is not running on `127.0.0.1:11434`.

---

## 5. Baseline Build, Lint, and Test Results

### 1. Production Build (`tsc -b && vite build`)
* **Status:** **PASSED** (Exit Code: 0, execution time 5.69s).
* **Bundle Output:**
  * `dist/index.html` (0.48 kB)
  * `dist/assets/index-BlvyUmrL.css` (30.77 kB)
  * `dist/assets/index-DvRB4F9y.js` (1,802.46 kB / 563.38 kB gzip)
* **Warning:** Chunks exceed 500 kB (due to `jspdf`, `docx`, `pptxgenjs`, and `chart.js` all bundled together).

### 2. Linting (`npm run lint` -> `eslint .`)
* **Status:** **FAILED** (Exit Code: 1, 68 problems: 65 errors, 3 warnings).
* **Pre-existing ESLint 9 Rule Violations:**
  * `@typescript-eslint/no-explicit-any`: 47 instances across `githubApi.ts`, `geminiApi.ts`, `AnalyticsPage.tsx`, `useAppStore.ts`, `FormatControlPage.tsx`.
  * `@typescript-eslint/no-unused-vars`: 15 instances across `MarkdownRenderer.tsx`, `geminiApi.ts`, `ExportPage.tsx`.
  * `no-empty-pattern`: 2 instances in `AnalyticsPage.tsx`.
  * `no-control-regex`: 1 instance in `geminiApi.ts:1143`.
  * `@typescript-eslint/no-unsafe-function-type`: 1 instance in `ExportPage.tsx:56`.

### 3. Tests (`npm test`)
* **Status:** **FAILED** (`Missing script: "test"`).
* **Observation:** Zero unit tests, integration tests, or test harness existed in the original repository.

---

## 6. Audit of Existing Feature Branch (`origin/feat/ollama-phi3-local`)

Inspection of commit `47aa1bb` on `feat/ollama-phi3-local` revealed:
1. It attempted to call Ollama directly from the React browser frontend via `fetch('http://localhost:11434/api/chat')`.
2. It hardcoded Phi-3 (`phi3:latest`) as the model.
3. It left browser CORS vulnerabilities and client-side network exposure unresolved.
4. It retained the fabricated metrics in `githubApi.ts` (`Math.random()`, fake LOC, etc.).
5. **Architectural Decision:** Do not merge `feat/ollama-phi3-local`. Adopt the proper backend proxy architecture as mandated in Master Prompt 1.

---

## 7. Migration Preparation Plan

1. **Security & Secrets:** Secure `.gitignore` to protect `.env` and local credentials.
2. **Backend Architecture:** Build a local Express/Node TypeScript backend (`/server`) that hosts:
   - Versioned APIs (`/api/v1/health`, `/api/v1/llm/status`, `/api/v1/llm/test`, `/api/v1/repo/...`).
   - GitHub API Client with rate limiting, commit SHA pinning, recursive tree discovery, and secret redaction.
   - Deterministic Static Analysis Engine (manifest parsers for npm, pip, go, cargo, gradle; AST route & dependency extractors).
   - Provider-independent LLM service with Ollama provider adapter for Qwen 3.5.
3. **Frontend Integration:**
   - Configure Vite proxy for `/api` to route to the local backend.
   - Completely delete `src/services/geminiApi.ts`.
   - Implement `src/services/apiClient.ts` and `src/services/llmApi.ts`.
   - Update `AIPreviewPage.tsx`, `AnalyticsPage.tsx`, and `LandingPage.tsx`.
   - Replace fabricated metrics in `src/services/githubApi.ts` with honest evidence-backed calculations.
4. **Test Harness:** Set up `vitest` for robust automated unit & integration testing across backend, ingestion, and static analysis.
