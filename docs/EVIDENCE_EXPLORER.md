# RepoGenie — Evidence Explorer

**Component:** [EvidenceExplorerPage.tsx](file:///d:/repogenie/src/pages/EvidenceExplorerPage.tsx)  
**Route:** `/evidence` (supports `?analysisId=...&query=...`)  

---

## 1. Purpose

Every architectural claim, API route, dependency fact, and risk finding surfaced in RepoGenie traces back to an indexed `EvidenceRecord`. The Evidence Explorer exposes this underlying index directly for engineering verification and auditability.

---

## 2. Backend Data Flow

- Endpoint: `GET /api/v1/analysis/:analysisId/evidence` ([analysis.ts](file:///d:/repogenie/server/src/routes/analysis.ts))
- Resolution order:
  1. Loads the complete commit-pinned `EvidenceIndex` from `evidenceStore.getIndex(job.snapshotId)`.
  2. Falls back to `job.result.allCitedEvidence` if the full snapshot index is unavailable.
- Returned fields per record (`EvidenceRecord`):
  - `id`: Deterministic SHA-256 derived identifier (`ev_<cat>_<hash>`)
  - `category`: Canonical uppercase category (`DIRECT_FACT`, `ROUTE_FACT`, `MANIFEST_FACT`, `DATABASE_FACT`, `TESTING_FACT`, `DEPLOYMENT_FACT`, `DEPENDENCY_FACT`, `DETERMINISTIC_RISK`, `CONFIGURATION_FACT`, `SOURCE_CODE_OBSERVATION`, etc.)
  - `filePath`, `startLine`, `endLine`
  - `description`, `sourceSnippet`, `confidence`

---

## 3. Explorer Capabilities

- **Dynamic Category Filtering:** Category pills are dynamically generated from the categories present in the active analysis snapshot.
- **Real-Time Search:** Filters across file path, evidence description, source snippet text, and evidence ID.
- **Copyable Citations:** Each artifact includes a one-click `Copy Citation` button formatting `[Evidence <id>: <filePath>#L<start>-<end>]` to clipboard.
