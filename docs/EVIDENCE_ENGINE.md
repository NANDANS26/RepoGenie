# RepoGenie Evidence Engine Architecture

**Document Version:** 1.1.0  
**Date:** November 18, 2026  
**Status:** Implemented & Verified in Test Suite  
**Module:** `server/src/evidence/`  
**Authoritative Types:** `server/src/evidence/types.ts`  

---

## 1. Architectural Purpose

The Evidence Engine is the core factual foundation of RepoGenie. It enforces the system's foundational principle: **every important technical claim must be traceable to repository evidence**.

Instead of feeding unverified repositories directly to an LLM, the Evidence Engine:
1. Extracts line-accurate, content-hashed evidence records across 12 canonical categories (`DIRECT_FACT`, `SOURCE_CODE_OBSERVATION`, `MANIFEST_FACT`, `CONFIGURATION_FACT`, `ROUTE_FACT`, `DATABASE_FACT`, `TESTING_FACT`, `DEPLOYMENT_FACT`, `DEPENDENCY_FACT`, `DETERMINISTIC_RISK`, `LLM_INFERENCE`, `UNSUPPORTED_OR_UNKNOWN`).
2. Derives 100% deterministic, reproducible SHA-256 identifiers (`ev_<category>_<hash>` and `chk_<hash>`).
3. Indexes and structures source chunks with exact line numbers for lexical retrieval.
4. Performs deterministic BM25-weighted ranking to retrieve relevant evidence blocks for downstream Qwen reasoning and grounded Q&A.
5. Persists indexes atomically on disk keyed by immutable snapshot identity (`${repoFullName}@${commitSha}`).

---

## 2. Evidence Engine Workflow

```
[Repository Snapshot (Commit-Pinned)]
               │
               ▼
┌───────────────────────────────────────────────────────────┐
│ EvidenceExtractor (server/src/evidence/evidenceExtractor) │
└──────┬────────────────────────────────────────────────────┘
       │
       ├─► 1. Manifest Facts: Dependencies, devDependencies, versions, scripts.
       ├─► 2. Direct Facts: Framework matches with exact manifest/config citations.
       ├─► 3. Route Facts: HTTP methods, route paths, handlers, line numbers.
       ├─► 4. Database Facts: Schema files, migrations, database/ORM libraries.
       ├─► 5. Testing Facts: Test scripts, framework packages, test directories.
       ├─► 6. Deployment Facts: CI/CD workflow definitions, container configs.
       ├─► 7. Deterministic Risks: Actionable risk findings (e.g. exposed secrets).
       └─► 8. Source Chunks: Line-accurate source chunks bounded by symbols (~800 tokens).
               │
               ▼
┌───────────────────────────────────────────────────────────┐
│ EvidenceStore (server/src/evidence/evidenceStore.ts)      │
│ - Atomic JSON disk persistence: .repogenie_cache/evidence/│
│ - Keyed strictly by: `${owner}/${repo}@${commitSha}`      │
└──────┬────────────────────────────────────────────────────┘
       │
       ▼
┌───────────────────────────────────────────────────────────┐
│ EvidenceRetriever (server/src/evidence/retrieval.ts)      │
│ - BM25 Lexical Retrieval with Path & Symbol Boosts        │
│ - Returns ScoredEvidence[] & ScoredChunk[] for Reasoning   │
└───────────────────────────────────────────────────────────┘
```

---

## 3. Evidence API Endpoints

* `POST /api/v1/evidence/index`: Generates or returns cached `EvidenceIndex` for a snapshot.
* `GET  /api/v1/evidence/:snapshotId`: Retrieves index metadata, total record counts, and category breakdowns.
* `POST /api/v1/evidence/search`: Searches evidence records and source chunks using BM25 ranking.
* `GET  /api/v1/evidence/:snapshotId/:evidenceId`: Retrieves a specific evidence record by ID.
