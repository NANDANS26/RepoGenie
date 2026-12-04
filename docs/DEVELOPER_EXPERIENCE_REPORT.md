# Milestone 5 — Developer Experience & Usability Validation Report

**Branch:** `feat/repo-intelligence-foundation`  
**Workstream:** Phase 9 — Interface Usability Under Real-World Repository Conditions  
**Browser E2E Results:** [browser-e2e-results.json](file:///d:/repogenie/benchmarks/results/browser-e2e-results.json) (`6/6` Edge journeys passing, `0` console errors)

---

## 1. Usability Criteria Audited

1. **Understandability of Repository Analysis & Bounds:** Does the developer see pinned commit SHA, model identity, and whether a large real repository hit the `maxSelectedFiles=60` partial-scan ceiling?
2. **Architecture Explorer Navigation & Utility:** Can developers inspect components (`authRouter`, etc.), module boundaries, coupling points, Mermaid topology, and pivot straight to supporting evidence?
3. **Citation Inspectability:** Can developers filter records by category, search by file path/snippet, expand line-bounded code snippets directly inside Q&A answers, and copy formatted citations cleanly?
4. **Uncertainty & Abstention Clarity:** Does the UI clearly distinguish verified citations, degraded/`inferred` fallback answers, and `insufficient_evidence` abstentions?
5. **Latency Feedback During Local 4B Inference:** Do multi-second Q&A queries against real repositories (measured at `~35–80 s` on local `qwen3.5:4b`) provide clear in-flight feedback rather than silent button spinners?
6. **Error Recovery & Settings:** Does disconnecting Ollama transition UI state cleanly and recover without page reload?

---

## 2. Genuine UX Gaps Found & Fixed in Milestone 5

Audit of [RepositoryQA.tsx](file:///d:/repogenie/src/components/RepositoryQA.tsx), [WorkspacePage.tsx](file:///d:/repogenie/src/pages/WorkspacePage.tsx), and [canonicalReportBuilder.ts](file:///d:/repogenie/server/src/reports/canonicalReportBuilder.ts) exposed three genuine usability defects fixed without decorative redesign:

1. **Silent Degraded Fallback Labeling in Q&A ([RepositoryQA.tsx](file:///d:/repogenie/src/components/RepositoryQA.tsx#L120-L152)):**
   - **Problem:** When the backend downgraded an LLM timeout/provider error to `confidence: 'inferred'`, the React UI still rendered the identical green `Grounded Citation` badge used for `'verified'` responses.
   - **Fix:** Separated badge rendering across `'insufficient_evidence'` (amber warning), `'inferred'` (sky warning `"Inferred / Fallback (inferred)"`), and `'verified'`/`'high'` (emerald `"Grounded Citation (<confidence>)"`).
2. **Opaque Wait State During 35–60s Local Qwen Inference ([RepositoryQA.tsx](file:///d:/repogenie/src/components/RepositoryQA.tsx#L105-L110)):**
   - **Problem:** During 36-second real browser Q&A execution (Journey 4), only a small spinner inside the `Ask` button indicated progress.
   - **Fix:** Added a clear inline waiting banner (`"Retrieving repository evidence and synthesizing grounded response via local Ollama..."`) visible throughout active inference.
3. **Undisclosed Partial-Scan Ceiling on Large Repositories ([WorkspacePage.tsx](file:///d:/repogenie/src/pages/WorkspacePage.tsx#L340-L344), [canonicalReportBuilder.ts](file:///d:/repogenie/server/src/reports/canonicalReportBuilder.ts#L128-L130)):**
   - **Problem:** Repositories like `honojs/hono` (`589` files) or `gotify/server` (`284` files) cap file analysis at `60` selected files, yet `WorkspacePage` rendered `"Analyzed Files: 60 — Source, route & config files"` without noting that total repository files exceeded `60`.
   - **Fix:** Added optional `totalDiscoveredFiles` and `isPartialScan` to `CanonicalReport.projectOverview` and surfaced `"Partial scan: 60 of <total> discovered files"` whenever `isPartialScan === true` (regression-tested in [milestone5Regressions.test.ts](file:///d:/repogenie/tests/milestone5Regressions.test.ts)).

---

## 3. Re-Verified Browser End-to-End Validation (Post-Fix)

Re-executed [runBrowserE2E.ts](file:///d:/repogenie/benchmarks/runner/runBrowserE2E.ts) against the rebuilt `dist/` bundle (`Microsoft Edge`, `playwright-core`):
- **Total Journeys Passed:** **`6 / 6`** (`consoleErrorsCount = 0`)
- Journey 1 (Dashboard & Workspace): `2,383 ms` — **PASS**
- Journey 2 (Architecture Explorer & Evidence Pivot): `817 ms` — **PASS**
- Journey 3 (Evidence Explorer Filtering & Copy Citation): `775 ms` — **PASS**
- Journey 4 (Stripe Abstention + Live Qwen `/login` Citation Expansion): `36,337 ms` — **PASS**
- Journey 5 (`architecture_review` Preview & Verified `PDF`/`DOCX`/`PPTX`/`MD`/`JSON` Downloads): `1,445 ms` — **PASS**
- Journey 6 (Ollama Proxy Outage -> `Offline`, Restore -> `Connected`, Purge Cache -> `0`): `890 ms` — **PASS**
