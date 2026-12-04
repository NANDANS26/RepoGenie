# Canonical Report Model

**Schema Definition:** [server/src/reports/types.ts](file:///d:/repogenie/server/src/reports/types.ts)  
**Builder Implementation:** [server/src/reports/canonicalReportBuilder.ts](file:///d:/repogenie/server/src/reports/canonicalReportBuilder.ts)  

---

## 1. Architectural Principle

Rather than allowing PDF, DOCX, PPTX, Markdown, and UI preview views to interpret raw analysis outputs independently, RepoGenie routes every document representation through a single authoritative **CanonicalReport** schema.

---

## 2. Top-Level Schema Sections

| Field | Contents |
|---|---|
| `metadata` | `reportId`, `generatedAt`, `version`, `profile`, `repoFullName`, `defaultBranch`, `commitSha`, `analysisId`, `modelUsed`, `customization` |
| `executiveSummary` | `overview`, `keyHighlights`, `primaryTechnologies`, `riskPosture` (`low` / `moderate` / `elevated` / `critical`), `topRisks`, `topRecommendations` |
| `projectOverview` | `purpose`, `measuredFilesCount`, `totalPhysicalLines`, `primaryLanguage`, `ecosystems`, `license` |
| `architecture` | `patternName`, `frontendArchitecture`, `moduleBoundaries`, `couplingPoints`, `diagram` (`nodes`, `edges`, `mermaidDefinition`) |
| `apiSurface` | `totalEndpoints`, `endpoints` (`method`, `route`, `filePath`, `line`) |
| `dataLayer` | `databaseUsed`, `ormLibrary`, `schemasFound`, `description` |
| `dependencies` | `totalCount`, `directCount`, `manifests`, `keyDependencies` (`name`, `version`, `category`) |
| `engineeringPractices` | `testFrameworks`, `hasTests`, `ciWorkflows`, `hasContainerization`, `lintersAndFormatters` |
| `risksAndSecurity` | `totalFindings`, `findings` (`id`, `title`, `severity`, `category`, `description`, `evidenceId`, `remediation`) |
| `charts` | Real quantitative `MetricChartData[]` (`labels`, `values`, `unit`, `measurementMethod`) |
| `customSections` | User-defined custom sections (`CanonicalReportSection[]`) |
| `limitationsAndUnknowns` | Explicit declaration of unmeasured or runtime-only gaps |
| `evidenceAppendix` | Up to 50 traceable `EvidenceRecord` entries with file path, line range, description, and truncated source snippet |

---

## 3. Deterministic Chart Generation

`CanonicalReportBuilder.buildDeterministicCharts()` derives real numeric arrays strictly from observed repository inputs:
- Language composition (`snapshot.languages`)
- Indexed evidence category distribution (`allEvidence`)
- File category composition (`snapshot.selectedFiles`)

## 4. Offline / Cached Snapshot Fallback

If a live GitHub refresh fails (for instance, due to rate limits or offline operation), `resolveCanonicalReport` in [server/src/routes/reports.ts](file:///d:/repogenie/server/src/routes/reports.ts) reconstructs the snapshot from local cached `EvidenceIndex` chunks and records under `.repogenie_cache/`, deriving language weights and file lists directly from persisted facts without inventing synthetic metrics.
