# RepoGenie Current Architecture and System Flow

**Document Version:** 3.0.0  
**Date:** November 18, 2026  
**Status:** Active Implemented Architecture (feat/repo-intelligence-foundation)

---

## 1. System Overview

RepoGenie is an evidence-backed repository intelligence platform that transforms raw source code into structured technical understanding, verifiable evidence records, and professional documentation.

The system is decoupled into four primary layers:
1. **Frontend Client:** React 19 + Vite 7 SPA (Port 3000 in dev; served statically by Express in local production) with Tailwind CSS, Zustand state management, and the Report Studio.
2. **Local Backend API:** Node.js + Express TypeScript server (Port 3001) bound strictly to loopback (`127.0.0.1`).
3. **Evidence Engine & Knowledge Index:** Line-accurate semantic source chunker (~80 lines, 12-line overlap), deterministic BM25 lexical retriever with path/symbol boost scoring, and disk-backed cache in `.repogenie_cache/evidence/`.
4. **Local LLM Inference:** Ollama HTTP client (`http://127.0.0.1:11434`) running `qwen3.5:4b` on the local machine (hybrid 33% CPU / 67% GPU on Intel i7-13700 and NVIDIA T400 4GB).

```
+-----------------------------------------------------------------------------------------+
|                         React 19 + Vite 7 Workspace (Port 3000 / 3001)                  |
|                                                                                         |
|  [Dashboard] -> [RepoWorkspace] -> [ArchitectureExplorer] -> [EvidenceExplorer]         |
|  [GroundedQA] -> [ReportStudio] -> [ExportEngine (PDF / DOCX / PPTX)]                   |
|                                                                                         |
|  State: useAppStore (Zustand) | Services: apiClient.ts, llmApi.ts                       |
+--------------------------------------------+--------------------------------------------+
                                             |
                           HTTP /api/v1/*    | Vite Dev Proxy / Express Static
                                             |
                                             v
+-----------------------------------------------------------------------------------------+
|                       RepoGenie Local Backend (Express on Port 3001)                    |
|                                                                                         |
|   Loopback: 127.0.0.1:3001 only | Origin Validation | Redacted Request Logger           |
|                                                                                         |
|  Endpoints:                                                                             |
|    GET  /api/v1/health                       - Service health & uptime                  |
|    GET  /api/v1/llm/status                   - Ollama daemon, model inspection, context |
|    POST /api/v1/llm/test                     - Controlled small smoke test inference    |
|    POST /api/v1/repo/snapshot                - Commit SHA pinning & recursive ingestion |
|    POST /api/v1/repo/analyze                 - Deterministic static analysis profile    |
|    POST /api/v1/evidence/index               - Build or retrieve EvidenceIndex          |
|    POST /api/v1/evidence/search              - BM25 lexical search over chunks & records|
|    POST /api/v1/analysis                     - Start 8-stage intelligence pipeline      |
|    GET  /api/v1/analysis/:id                 - Asynchronous job stage & percent status  |
|    GET  /api/v1/analysis/:id/result          - Completed validated intelligence report  |
|    GET  /api/v1/analysis/:id/evidence        - All verified cited evidence records      |
|    POST /api/v1/analysis/:id/questions       - Grounded Q&A with sufficiency check      |
|                                                                                         |
|  Internal Core Modules:                                                                 |
|  ┌───────────────────────────┐ ┌───────────────────────────┐ ┌──────────────────────┐  |
|  │ GitHubClient & Ingestion  │ │ EvidenceExtractor         │ │ SourceChunker        │  |
|  │ - Commit SHA pinning (40) │ │ - 12 uppercase categories │ │ - ~80 lines/chunk    │  |
|  │ - Recursive tree traversal│ │ - SHA-256 deterministic ID│ │ - Symbol alignment   │  |
|  │ - SecretScanner redaction │ │ - EvidenceRecord schemas  │ │ - ~800 tokens max    │  |
|  └───────────────────────────┘ └───────────────────────────┘ └──────────────────────┘  |
|  ┌───────────────────────────┐ ┌───────────────────────────┐ ┌──────────────────────┐  |
|  │ EvidenceRetriever (BM25)  │ │ IntelligenceOrchestrator  │ │ GroundedQAEngine     │  |
|  │ - Symbol boost (+25..+30) │ │ - 8 pipeline stages       │ │ - Sufficiency check  │  |
|  │ - Path boost (+8 * IDF)   │ │ - 11 domain agents        │ │ - Compact prompting │  |
|  │ - Heuristic sufficiency   │ │ - CitationValidator       │ │ - Provenance audit   │  |
|  └───────────────────────────┘ └───────────────────────────┘ └──────────────────────┘  |
|  ┌───────────────────────────┐ ┌───────────────────────────┐                            |
|  │ EvidenceStore & Cache     │ │ OllamaProvider            │                            |
|  │ - .repogenie_cache/       │ │ - Model: qwen3.5:4b       │                            |
|  │ - Immutable snapshot keys │ │ - Context: 8192 requested │                            |
|  │ - Atomic file persistence │ │ - Discards raw thinking   │                            |
|  └───────────────────────────┘ └───────────────────────────┘                            |
+-----------------------------------------------------------------------------------------+
                                             |
                                             | HTTP Local Loopback
                                             v
+-----------------------------------------------------------------------------------------+
|                  Local Ollama Daemon (http://127.0.0.1:11434)                           |
|  Active Model: qwen3.5:4b (3.3 GB) | Hybrid Offload (33% CPU / 67% GPU on NVIDIA T400)  |
+-----------------------------------------------------------------------------------------+
```

---

## 2. Evidence Data Model & Provenance Guarantee

Every finding references a canonical `EvidenceRecord`:
- **12 Categories:** `DIRECT_FACT`, `SOURCE_CODE_OBSERVATION`, `MANIFEST_FACT`, `CONFIGURATION_FACT`, `ROUTE_FACT`, `DATABASE_FACT`, `TESTING_FACT`, `DEPLOYMENT_FACT`, `DEPENDENCY_FACT`, `DETERMINISTIC_RISK`, `LLM_INFERENCE`, `UNSUPPORTED_OR_UNKNOWN`.
- **Cryptographic Identifier:** `ev_<category>_<sha256[0..16]>` derived from repository full name, commit SHA, normalized file path, line numbers, category, and content hash.
- **Source Chunk Model:** Line-accurate blocks (`chk_<sha256[0..16]>`) indexed with exported and declared symbols.
- **Citation Validator:** Audits all LLM claims; ensures every cited ID exists in the commit snapshot's index, belongs to the exact commit SHA, and matches line-range boundaries.

---

## 3. Data Storage & Cache Isolation

Local cache is isolated under `.repogenie_cache/` (ignored by Git):
- `.repogenie_cache/snapshots/${repoFullName}@${commitSha}.json` — File contents and tree structures.
- `.repogenie_cache/evidence/${repoFullName}@${commitSha}.json` — Evidence records, source chunks, and BM25 index.
- `.repogenie_cache/jobs/${analysisId}.json` — Asynchronous job status, stage logs, and compiled reports.

---

## 4. Security & Runtime Constraints

1. **Zero Code Execution:** Untrusted repository code is analyzed as text only. No build tools or package managers are executed.
2. **Secret Redaction:** 15 path regexes exclude sensitive files; 6 regex patterns redact API keys, tokens, and private keys into `[REDACTED_SECRET:<type>]`.
3. **Internal Thinking Privacy:** Raw `message.thinking` traces from reasoning models (such as Qwen 3.5) are stripped from client responses and stored reports; only final validated answers and evidence citations are retained.
4. **Local Network Boundary:** Backend binds strictly to `127.0.0.1:3001`; Ollama runs on `127.0.0.1:11434`.
