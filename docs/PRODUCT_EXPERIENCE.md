# RepoGenie — Product Experience & Developer Workspace

**Document Version:** 1.0.0  
**Status:** Implemented (`src/`)  

---

## 1. Overview

RepoGenie provides a dark-first developer workspace designed around traceable repository intelligence rather than opaque generative prose. The application integrates legacy multi-step workflow routes alongside a unified engineering workspace.

---

## 2. Navigation & Status Chrome

Implemented in [Navbar.tsx](file:///d:/repogenie/src/components/Navbar.tsx), the persistent top navigation bar exposes:

- **Workspace Routes:** Dashboard (`/`), Repositories (`/repos`), Workspace (`/workspace`), Architecture (`/architecture`), Evidence (`/evidence`), Grounded Q&A (`/qa`), Report Studio (`/reports`), and Settings (`/settings`).
- **Live System Telemetry:** Polls `GET /api/v1/health` every 15 seconds to display:
  - Ollama loop status (`Ollama: Online` / `Ollama: Offline`)
  - Active configured model badge (e.g., `qwen3.5:4b`)
  - Allocated runtime context window (e.g., `8192 ctx`)

---

## 3. Core Workspace Views

| Route | Component | Purpose |
|---|---|---|
| `/` & `/dashboard` | `DashboardPage.tsx` | Quick repository launcher (`owner/repo`), live health summary cards, quick explorer navigation, and historical analysis table backed by `GET /api/v1/history/analyses`. |
| `/workspace` | `WorkspacePage.tsx` | 8-stage pipeline tracker (`SNAPSHOT_VALIDATION` → `COMPLETED`), real codebase scope metrics, synthesized purpose, and direct links to deep explorers. |
| `/architecture` | `ArchitectureExplorerPage.tsx` | Structural topology tiers, discovered modules, boundaries, coupling points, interactive inspector, and Mermaid graph definition. |
| `/evidence` | `EvidenceExplorerPage.tsx` | Searchable line-level evidence index with dynamic category filtering (`ROUTE_FACT`, `MANIFEST_FACT`, `DETERMINISTIC_RISK`, etc.) and one-click citation copying. |
| `/qa` | `RepositoryQAPage.tsx` | Grounded Q&A assistant backed by `POST /api/v1/analysis/:analysisId/questions` and evidence snippets. |
| `/reports` | `ReportStudioPage.tsx` | Publication template selector (5 profiles), visual themes, section toggles, live structured/Markdown preview, and one-click exports (`PDF`, `DOCX`, `PPTX`, `MD`, `JSON`). |
| `/settings` | `SettingsPage.tsx` | Live Ollama connection details, privacy & redaction guardrails summary, and safe local cache purge (`DELETE /api/v1/history/cache`). |

---

## 4. Truthful Data Policy

All UI views display values strictly derived from analyzed snapshots, deterministic AST profiles, evidence stores, and canonical report builds. When an analysis has not yet completed or a metric is unavailable without code execution (such as runtime test coverage), the UI explicitly displays `—` or empty state prompts rather than synthetic placeholder values.
