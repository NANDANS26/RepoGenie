<h1 align="center">⚡ RepoGenie</h1>

<p align="center">
  <b>Evidence-Backed Repository Intelligence & Publication-Grade Software Documentation Platform</b><br/>
  🔍 Commit-Pinned Ingestion · 📊 Deterministic Static Analysis · 🧾 Traceable Evidence Explorer · 🤖 Local Qwen 3.5 & Ollama · 📄 PDF, DOCX & PPTX Report Studio
</p>

---

## 🧠 What is RepoGenie?

**RepoGenie** transforms GitHub repositories into verifiable architectural intelligence dossiers and stakeholder-ready documents (`PDF`, `DOCX`, `PPTX`, `Markdown`, and `JSON`).

Every technical claim produced by RepoGenie is anchored to deterministic repository facts:
1. **Pins immutable commit SHAs** via the GitHub REST & Git Trees APIs so analyses are strictly reproducible.
2. **Never executes target repository code** — inspects manifests, configurations, routes, and source files statically while redacting secrets via `SecretScanner`.
3. **Extracts a multi-tier `EvidenceIndex`** categorizing routes, dependencies, databases, tests, CI pipelines, and deterministic risks with exact line numbers (`L<start>-L<end>`).
4. **Runs privacy-first local LLM reasoning via Ollama** (`qwen3.5:4b`, 8,192-token runtime context on `127.0.0.1:11434`) with prompt-injection delimiters, internal `message.thinking` stripping, and deterministic offline fallback.
5. **Drives all exports from a single `CanonicalReport` schema**, powering interactive Architecture & Evidence Explorers, Grounded Q&A, and native PDF (`jspdf`), Word (`docx`), and PowerPoint (`pptxgenjs`) document generation.

---

## 🧩 Architecture & Workspace Features

| Workspace / Subsystem | Implementation | Responsibilities |
|---|---|---|
| **Dashboard & Launcher** | `DashboardPage.tsx`, `/api/v1/history/*` | Repository launcher, live Ollama health badges, recent analysis history. |
| **Analysis Workspace** | `WorkspacePage.tsx`, `IntelligenceOrchestrator` | 8-stage execution tracker, quantitative metrics, and explorer navigation. |
| **Architecture Explorer** | `ArchitectureExplorerPage.tsx` | Pattern identification, component tiers, module boundaries, coupling points, Mermaid diagram. |
| **Evidence Explorer** | `EvidenceExplorerPage.tsx`, `EvidenceStore` | Full searchable evidence index with dynamic category filters and copyable line-level citations. |
| **Grounded Q&A** | `RepositoryQAPage.tsx`, `GroundedQAEngine` | Repository Q&A grounded strictly in retrieved source chunks and cited evidence IDs. |
| **Report Studio & Exports** | `ReportStudioPage.tsx`, `CanonicalReportBuilder` | 5 publication profiles, 4 themes, live structured/Markdown preview, and binary PDF/DOCX/PPTX download. |
| **Local Runtime & Security** | `server/src/app.ts`, `SecretScanner` | Loopback `127.0.0.1` binding, Host/CORS/header hardening, secret redaction, single-command SPA serving. |

---

## 🚀 Quick Start Guide

### 1. Prerequisites
- **Node.js:** v20.x or v22.x LTS
- **Ollama:** Installed locally ([https://ollama.com](https://ollama.com))

### 2. Pull Qwen 3.5 Model in Ollama
```bash
ollama pull qwen3.5:4b
```

### 3. Clone, Install, and Configure
```bash
git clone https://github.com/NANDANS26/RepoGenie.git
cd repogenie
npm install
cp .env.example .env
```
*(All environment variables in `.env` are server-side only; zero secret tokens are bundled in the frontend.)*

### 4. Run RepoGenie

**Single-Command Production Mode (API + Built UI on Port 3001):**
```bash
npm run prod
```
Visit **`http://127.0.0.1:3001`**.

**Development Mode (Hot Module Reload):**
```bash
# Terminal 1: Backend API (Port 3001)
npm run server:dev

# Terminal 2: Frontend Vite Dev Server (Port 3000)
npm run dev
```
Visit **`http://localhost:3000`**.

---

## 🧪 Verification & CI

```bash
# Lint codebase (ESLint 9 + typescript-eslint)
npm run lint

# Run full unit & integration test suite (Vitest)
npm test

# TypeScript compilation check + Vite production bundle
npm run build
```

---

## 📚 Technical Documentation

Detailed architecture, security, runtime, and audit documentation lives under `docs/`:
- [Final Acceptance Report (Milestone 3)](docs/FINAL_ACCEPTANCE_REPORT.md)
- [Product Experience & Developer Workspace](docs/PRODUCT_EXPERIENCE.md)
- [Architecture Explorer](docs/ARCHITECTURE_EXPLORER.md)
- [Evidence Explorer](docs/EVIDENCE_EXPLORER.md)
- [Report Studio](docs/REPORT_STUDIO.md)
- [Canonical Report Model](docs/CANONICAL_REPORT_MODEL.md)
- [Export Pipeline (PDF, DOCX, PPTX)](docs/EXPORT_PIPELINE.md)
- [Local Ollama & Qwen 3.5 Setup](docs/LOCAL_OLLAMA_SETUP.md)
- [Performance & Model Benchmark](docs/PERFORMANCE_AND_MODEL_BENCHMARK.md)
- [Security Review](docs/SECURITY_REVIEW.md)
- [Local Production Runtime](docs/LOCAL_PRODUCTION_RUNTIME.md)
- [CI & Release Engineering](docs/CI_AND_RELEASE.md)

---

## 📄 License

MIT
