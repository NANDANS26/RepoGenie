# Export Pipeline

**Generators:**
- PDF: [pdfGenerator.ts](file:///d:/repogenie/server/src/reports/pdfGenerator.ts) (`jspdf`)
- Word (DOCX): [docxGenerator.ts](file:///d:/repogenie/server/src/reports/docxGenerator.ts) (`docx`)
- PowerPoint (PPTX): [pptxGenerator.ts](file:///d:/repogenie/server/src/reports/pptxGenerator.ts) (`pptxgenjs`)
- Route Controller: [reports.ts](file:///d:/repogenie/server/src/routes/reports.ts)

---

## 1. End-to-End Export Flow

1. Client calls `POST /api/v1/reports/export/:format` (`pdf`, `docx`, `pptx`, `md`, or `json`) with `{ analysisId, customization }` (or a pre-built `CanonicalReport`).
2. `resolveCanonicalReport()` resolves the job, cached evidence index, and snapshot, building a canonical `CanonicalReport`.
3. Format-specific generator transforms the `CanonicalReport` into an in-memory `Buffer` (or UTF-8 Markdown/JSON string).
4. Express streams the binary directly with `Content-Type` and `Content-Disposition: attachment; filename="RepoGenie_<repo>_<profile>.<ext>"`. No temporary export files are left on server disk.

---

## 2. Generator Capabilities

### PDF (`PdfReportGenerator`)
- A4 portrait document with cover block, metadata card, section headings with accent dividers, multi-line wrapped paragraphs, vector architecture boxes, horizontal vector bar charts, color-coded severity findings, evidence appendix snippets, and running `"Page X of Y"` headers/footers.

### DOCX (`DocxReportGenerator`)
- Microsoft Word OOXML binary (`PK` zip archive) built via `docx` `Packer.toBuffer()`, featuring styled headings, shaded metadata and metric tables, bullet lists, color-coded severity cells, Courier New code snippet blocks, and page numbering fields.

### PPTX (`PptxReportGenerator`)
- 16:9 widescreen dark-theme presentation (`LAYOUT_16x9`) generated via `pptxgenjs` (`outputType: 'nodebuffer'`), containing Cover Slide, Executive Summary & Risk Posture, Codebase Scope with native PowerPoint Bar Chart (`pres.ChartType.bar`), Architecture Topology & Component Table, API Surface Table, Security Findings Table, and Evidence Appendix Slide.
