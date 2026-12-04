# Repository Intelligence Pipeline & Orchestration Architecture

**Document Version:** 1.0.0  
**Date:** November 18, 2026  
**Module:** `server/src/intelligence/orchestrator.ts` & `server/src/intelligence/jobManager.ts`  

---

## 1. Multi-Stage Pipeline Stages (1 through 8)

The intelligence orchestrator executes 8 sequential, trackable stages:

```
[Snapshot Request]
       │
       ▼
┌────────────────────────────────────────────────────────┐
│ STAGE 1: Snapshot Validation                           │
│  - Resolve repo identity & pin commit SHA              │
│  - Check cached snapshot & tree completeness           │
└──────┬─────────────────────────────────────────────────┘
       │
       ▼
┌────────────────────────────────────────────────────────┐
│ STAGE 2: Deterministic Profile Extraction              │
│  - Parse package manifests, line metrics, frameworks   │
│  - Extract API endpoints and database models           │
└──────┬─────────────────────────────────────────────────┘
       │
       ▼
┌────────────────────────────────────────────────────────┐
│ STAGE 3: Evidence Indexing                             │
│  - Generate deterministic EvidenceRecord items         │
│  - Chunk source files into SourceChunks                │
│  - Persist EvidenceIndex to local store                │
└──────┬─────────────────────────────────────────────────┘
       │
       ▼
┌────────────────────────────────────────────────────────┐
│ STAGE 4: Analysis Planning                             │
│  - Formulate focused domain queries                    │
│  - Retrieve relevant chunks via BM25 lexical engine    │
└──────┬─────────────────────────────────────────────────┘
       │
       ▼
┌────────────────────────────────────────────────────────┐
│ STAGE 5: Focused Domain Reasoning                      │
│  - Construct schema-constrained prompt for Qwen 3.5    │
│  - Enforce untrusted data framing and anti-injection   │
└──────┬─────────────────────────────────────────────────┘
       │
       ▼
┌────────────────────────────────────────────────────────┐
│ STAGE 6: Synthesis                                     │
│  - Merge deterministic facts with verified AI reasoning│
│  - Synthesize 11 core intelligence domains             │
└──────┬─────────────────────────────────────────────────┘
       │
       ▼
┌────────────────────────────────────────────────────────┐
│ STAGE 7: Citation Validation                           │
│  - Audit every cited Evidence ID against the index     │
│  - Strip invalid, hallucinated, or stale commit IDs    │
│  - Record rejected citations in audit metadata         │
└──────┬─────────────────────────────────────────────────┘
       │
       ▼
┌────────────────────────────────────────────────────────┐
│ STAGE 8: Final Report Compilation                      │
│  - Return versioned, traceable intelligence report     │
│  - Complete analysis job and persist result            │
└────────────────────────────────────────────────────────┘
```

---

## 2. The 11 Core Analysis Domains

1. **Project Understanding:** Real implemented purpose, core user capabilities, implemented features, and honest comparison against README claims.
2. **Architecture Analysis:** Frontend/backend patterns, module boundaries, coupling points, and communication paths.
3. **Component and Module Analysis:** File responsibilities, key exports, and caller references.
4. **Data-Flow Analysis:** Request movement from ingress to state management, business logic, and storage.
5. **API Surface Analysis:** Inventory of HTTP methods, paths, handler files, and authentication requirements.
6. **Data and Database Analysis:** Schemas, models, database technologies (PostgreSQL, MongoDB, etc.), and migrations.
7. **Dependency and Integration Analysis:** Core libraries, frameworks, and external API integrations.
8. **Engineering Practices:** Test frameworks, test file counts, CI/CD pipelines, type checking, and explicit `UNAVAILABLE_WITHOUT_EXECUTION` for test coverage.
9. **Security Review:** Static risk indicators categorized as `CONFIRMED_STATIC_OBSERVATION`, `POTENTIAL_RISK`, `REQUIRES_DYNAMIC_VERIFICATION`, or `NOT_ASSESSED`.
10. **Maintainability Debt:** Monolithic files, high coupling, repeated logic, or missing abstractions.
11. **Improvement Roadmap:** Prioritized recommendations citing concrete problems and expected engineering benefits.

---

## 3. Asynchronous Job Management (`JobManager`)

* Tracks jobs: `analysisId`, `snapshotId`, `status` (`queued` | `running` | `completed` | `partial` | `failed`), `currentStage`, `percentComplete`.
* State persisted in `.repogenie_cache/jobs/${analysisId}.json`.
* Client polls `GET /api/v1/analysis/:analysisId` for real progress updates.
