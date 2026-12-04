# RepoGenie — Report Studio

**Component:** [ReportStudioPage.tsx](file:///d:/repogenie/src/pages/ReportStudioPage.tsx)  
**Client Service:** [reportApi.ts](file:///d:/repogenie/src/services/reportApi.ts)  
**Backend Routes:** [reports.ts](file:///d:/repogenie/server/src/routes/reports.ts)  

---

## 1. Purpose

Report Studio enables engineers, architects, security reviewers, and technical leaders to compose tailored technical dossiers from verified repository analyses and export them cleanly to PDF, DOCX, PPTX, Markdown, and JSON.

---

## 2. Report Profiles (`GET /api/v1/reports/templates`)

Report Studio ships with five structured templates that preset section visibility:

1. **`executive` (Executive Briefing):** Executive summary, quantitative scope, risk posture, and top recommendations.
2. **`technical_deep_dive` (Technical Deep-Dive):** Project overview, architecture, API surface, dependencies, practices, and evidence appendix.
3. **`architecture_review` (Architecture Review):** Architectural pattern, structural tiers, module boundaries, coupling points, and API inventory.
4. **`security_reliability` (Security & Reliability Audit):** Security risk posture, deterministic static findings, remediation steps, and supporting proofs.
5. **`complete_dossier` (Complete Architectural Dossier):** Exhaustive dossier including all sections, charts, and evidence appendix.

---

## 3. Themes & Customization

Four visual themes (`slate`, `navy`, `dark`, `minimal`), custom document titles, and per-section inclusion toggles (`includeExecutiveSummary`, `includeArchitectureDiagram`, `includeApiInventory`, `includeSecurityReview`, `includeMetricsCharts`, `includeEvidenceAppendix`) update the underlying `CanonicalReport` preview via `POST /api/v1/reports/build`.

---

## 4. Multi-Format Publication Export

Clicking any exporter triggers `POST /api/v1/reports/export/:format` and downloads a commit-tagged binary or text artifact (`RepoGenie_<repo>_<profile>.<ext>`):

- **PDF** (`.pdf`) via `PdfReportGenerator`
- **Word Document** (`.docx`) via `DocxReportGenerator`
- **PowerPoint Deck** (`.pptx`) via `PptxReportGenerator`
- **Markdown** (`.md`)
- **Raw Canonical JSON** (`.json`)
