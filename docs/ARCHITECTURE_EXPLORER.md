# RepoGenie — Architecture Explorer

**Component:** [ArchitectureExplorerPage.tsx](file:///d:/repogenie/src/pages/ArchitectureExplorerPage.tsx)  
**Route:** `/architecture` (supports `?analysisId=...`)  

---

## 1. Purpose

The Architecture Explorer visualizes how a repository is structured by combining:
1. Synthesized architectural metadata (`RepositoryIntelligenceReport.architecture` and `RepositoryIntelligenceReport.components` from `GET /api/v1/analysis/:analysisId/result`).
2. Canonical topology nodes, edges, and Mermaid flowchart definitions (`CanonicalReport.architecture.diagram` from `POST /api/v1/reports/build`).

---

## 2. Interactive Features

- **Analysis Switcher:** Allows switching across any previously analyzed repository commit cached under `.repogenie_cache/jobs/`.
- **Pattern & Tier Overview:** Displays the identified architectural pattern along with detected frontend and backend architecture layers.
- **Structural Nodes & Modules Grid:** Combines structural tiers (e.g., Frontend, Backend, Database, Config) and discovered code modules into interactive cards showing module responsibility and primary file paths.
- **Component Inspector Panel:** Clicking any node highlights its tier, implementation file anchor, and provides a direct jump (`View Supporting Evidence`) into `/evidence` pre-filtered to that component or file path.
- **Module Boundaries & Coupling Points:** Displays observed directory/module boundaries alongside integration and coupling points.
- **Mermaid Graph Definition:** Renders the generated `flowchart TD` Mermaid graph specification derived directly from `CanonicalReportBuilder.buildArchitectureDiagram()`.
