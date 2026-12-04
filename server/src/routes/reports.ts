/**
 * Report Studio API Routes
 * POST /api/v1/reports/build
 * POST /api/v1/reports/export/:format (pdf, docx, pptx, json, md)
 * GET  /api/v1/reports/templates
 */

import { Router } from 'express';
import { evidenceStore } from '../evidence/evidenceStore.ts';
import { snapshotService } from '../github/snapshotService.ts';
import { jobManager } from '../intelligence/jobManager.ts';
import { CanonicalReportBuilder, DEFAULT_CUSTOMIZATION } from '../reports/canonicalReportBuilder.ts';
import { DocxReportGenerator } from '../reports/docxGenerator.ts';
import { PdfReportGenerator } from '../reports/pdfGenerator.ts';
import { PptxReportGenerator } from '../reports/pptxGenerator.ts';
import type { CanonicalReport, ReportCustomization, ReportProfile } from '../reports/types.ts';
import type { EvidenceIndex } from '../evidence/types.ts';
import type { RepositorySnapshot } from '../github/types.ts';

export const reportsRouter = Router();

/**
 * Helper to resolve CanonicalReport from analysisId or provided payload.
 */
async function resolveCanonicalReport(body: {
  analysisId?: string;
  report?: CanonicalReport;
  customization?: Partial<ReportCustomization>;
}): Promise<CanonicalReport> {
  if (body.report && body.report.metadata && body.report.metadata.repoFullName) {
    if (body.customization) {
      body.report.metadata.customization = {
        ...body.report.metadata.customization,
        ...body.customization,
      };
    }
    return body.report;
  }

  if (!body.analysisId) {
    throw new Error('Either a valid "report" object or "analysisId" must be provided.');
  }

  const job = jobManager.getJob(body.analysisId);
  if (!job) {
    throw new Error(`Analysis job with ID "${body.analysisId}" not found.`);
  }

  const [owner, repoWithSha] = job.repoFullName.split('/');
  const [repo] = (repoWithSha || '').split('@');

  // Load snapshot & evidence index
  const cachedIndex = evidenceStore.getIndex(job.snapshotId);
  const index: EvidenceIndex = cachedIndex || {
    metadata: {
      snapshotId: job.snapshotId,
      repoFullName: job.repoFullName,
      commitSha: job.commitSha,
      totalRecords: 0,
      totalChunks: 0,
      categoriesCount: {},
      indexedAt: new Date().toISOString(),
      extractionVersion: '1.0.0',
    },
    records: {},
    chunks: [],
  };

  let snapshot: RepositorySnapshot;
  try {
    snapshot = await snapshotService.createSnapshot(owner, repo || job.repoFullName, job.commitSha);
  } catch {
    // Robust fallback: reconstruct snapshot structure from existing cached evidence & job
    const evidenceList = Object.values(index.records);
    const files = Array.from(new Set([
      ...evidenceList.map((e) => e.filePath),
      ...index.chunks.map((c) => c.filePath),
    ]));
    const derivedLanguages: Record<string, number> = {};
    for (const chunk of index.chunks) {
      const lang = chunk.language || 'Unknown';
      derivedLanguages[lang] = (derivedLanguages[lang] || 0) + Math.max(1, chunk.endLine - chunk.startLine + 1);
    }
    if (Object.keys(derivedLanguages).length === 0) {
      for (const f of files) {
        const ext = f.split('.').pop()?.toLowerCase() || 'other';
        const label =
          ext === 'ts' || ext === 'tsx'
            ? 'TypeScript'
            : ext === 'js' || ext === 'jsx'
              ? 'JavaScript'
              : ext === 'py'
                ? 'Python'
                : ext === 'json'
                  ? 'JSON'
                  : ext === 'md'
                    ? 'Markdown'
                    : ext.toUpperCase();
        derivedLanguages[label] = (derivedLanguages[label] || 0) + 1;
      }
    }

    const reconstructedFiles = files.map((filePath) => {
      const fileChunks = index.chunks.filter((c) => c.filePath === filePath);
      const content = fileChunks.map((c) => c.content).join('\n');
      return {
        path: filePath,
        sha: job.commitSha,
        size: Buffer.byteLength(content, 'utf-8'),
        category: 'source' as const,
        content,
        isTruncated: false,
        redactionsCount: 0,
      };
    });

    snapshot = {
      identity: {
        owner,
        repo: repo || job.repoFullName,
        fullName: job.repoFullName,
        defaultBranch: 'main',
        resolvedRef: 'main',
        commitSha: job.commitSha,
        isPrivate: false,
        updatedAt: job.updatedAt,
      },
      commitSha: job.commitSha,
      ingestedAt: job.createdAt,
      tree: files.map((f) => ({ path: f, mode: '100644', type: 'blob' as const, sha: job.commitSha })),
      selectedFiles: reconstructedFiles,
      manifests: {},
      languages: derivedLanguages,
      warnings: ['Report constructed from local cached evidence because live GitHub refresh was unavailable.'],
      statistics: {
        totalDiscoveredItems: files.length,
        totalFiles: files.length,
        totalDirectories: 0,
        selectedFilesCount: reconstructedFiles.length,
        selectedBytesCount: reconstructedFiles.reduce((acc, f) => acc + f.size, 0),
        skippedFilesCount: 0,
        truncatedTree: false,
        durationMs: 0,
        isPartialScan: false,
      },
    };
  }

  return CanonicalReportBuilder.build({
    snapshot,
    index,
    intelligenceReport: job.result,
    customization: body.customization,
  });
}

/**
 * GET /api/v1/reports/templates
 * Returns available report profiles and themes.
 */
reportsRouter.get('/templates', (_req, res) => {
  const profiles: Array<{
    id: ReportProfile;
    name: string;
    description: string;
    targetAudience: string;
    sectionsIncluded: string[];
    defaultCustomization: Partial<ReportCustomization>;
  }> = [
    {
      id: 'executive',
      name: 'Executive Briefing',
      description: 'High-level architectural summary, risk posture, and primary technologies for leadership.',
      targetAudience: 'CTOs, Engineering Directors, Product Leaders',
      sectionsIncluded: ['Executive Summary', 'Quantitative Overview', 'Risk Posture', 'Key Recommendations'],
      defaultCustomization: {
        profile: 'executive',
        includeExecutiveSummary: true,
        includeTableOfContents: false,
        includeArchitectureDiagram: true,
        includeApiInventory: false,
        includeSecurityReview: true,
        includeMetricsCharts: true,
        includeEvidenceAppendix: false,
      },
    },
    {
      id: 'technical_deep_dive',
      name: 'Technical Deep-Dive',
      description: 'Comprehensive codebase exploration, structural patterns, and dependency analysis.',
      targetAudience: 'Senior Engineers, Tech Leads, Code Reviewers',
      sectionsIncluded: ['Overview', 'Architecture & Topology', 'API Surface', 'Dependencies', 'Quality & Practices'],
      defaultCustomization: {
        profile: 'technical_deep_dive',
        includeExecutiveSummary: true,
        includeTableOfContents: true,
        includeArchitectureDiagram: true,
        includeApiInventory: true,
        includeSecurityReview: false,
        includeMetricsCharts: true,
        includeEvidenceAppendix: true,
      },
    },
    {
      id: 'architecture_review',
      name: 'Architecture Review',
      description: 'Structural component mapping, module boundaries, coupling points, and data flow.',
      targetAudience: 'Software Architects, Solutions Engineers',
      sectionsIncluded: ['Architectural Topology', 'Module Boundaries', 'Coupling Analysis', 'Component Graph'],
      defaultCustomization: {
        profile: 'architecture_review',
        includeExecutiveSummary: true,
        includeTableOfContents: true,
        includeArchitectureDiagram: true,
        includeApiInventory: true,
        includeSecurityReview: false,
        includeMetricsCharts: true,
        includeEvidenceAppendix: true,
      },
    },
    {
      id: 'security_reliability',
      name: 'Security & Reliability Audit',
      description: 'Deep audit of potential vulnerabilities, hardcoded patterns, and technical debt.',
      targetAudience: 'Security Engineers, SecOps, Compliance Officers',
      sectionsIncluded: ['Security Risk Posture', 'Audit Findings', 'Remediation Steps', 'Evidence Proofs'],
      defaultCustomization: {
        profile: 'security_reliability',
        includeExecutiveSummary: true,
        includeTableOfContents: true,
        includeArchitectureDiagram: false,
        includeApiInventory: true,
        includeSecurityReview: true,
        includeMetricsCharts: true,
        includeEvidenceAppendix: true,
      },
    },
    {
      id: 'complete_dossier',
      name: 'Complete Architectural Dossier',
      description: 'The authoritative, exhaustive intelligence dossier including every verified section and metric.',
      targetAudience: 'Engineering Teams, Due Diligence, M&A Auditors',
      sectionsIncluded: ['Executive Summary', 'Metrics', 'Architecture', 'API Surface', 'Security', 'Evidence Appendix'],
      defaultCustomization: {
        profile: 'complete_dossier',
        includeExecutiveSummary: true,
        includeTableOfContents: true,
        includeArchitectureDiagram: true,
        includeApiInventory: true,
        includeSecurityReview: true,
        includeMetricsCharts: true,
        includeEvidenceAppendix: true,
      },
    },
  ];

  const themes = [
    { id: 'slate', name: 'Slate Modern (Dark/Light)', primaryColor: '#1e293b', accentColor: '#3b82f6' },
    { id: 'navy', name: 'Executive Navy', primaryColor: '#0f172a', accentColor: '#2563eb' },
    { id: 'dark', name: 'Midnight Cyber', primaryColor: '#020617', accentColor: '#38bdf8' },
    { id: 'minimal', name: 'Clean Monochrome', primaryColor: '#18181b', accentColor: '#71717a' },
  ];

  res.status(200).json({
    success: true,
    profiles,
    themes,
    defaultCustomization: DEFAULT_CUSTOMIZATION,
  });
});

/**
 * POST /api/v1/reports/build
 * Builds a CanonicalReport for the given analysisId and customization options.
 */
reportsRouter.post('/build', async (req, res, _next) => {
  try {
    const report = await resolveCanonicalReport(req.body || {});
    res.status(200).json({
      success: true,
      report,
    });
  } catch (err: unknown) {
    const error = err instanceof Error ? err.message : String(err);
    res.status(400).json({
      success: false,
      error,
    });
  }
});

/**
 * POST /api/v1/reports/export/:format
 * Generates and downloads PDF, DOCX, PPTX, JSON or Markdown representations.
 */
reportsRouter.post('/export/:format', async (req, res, _next) => {
  try {
    const format = (req.params.format || '').toLowerCase();
    const report = await resolveCanonicalReport(req.body || {});

    const safeRepo = report.metadata.repoFullName.replace(/[^a-zA-Z0-9_-]/g, '_');
    const profile = report.metadata.profile;
    const baseFilename = `RepoGenie_${safeRepo}_${profile}`;

    switch (format) {
      case 'pdf': {
        const buffer = PdfReportGenerator.generate(report);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${baseFilename}.pdf"`);
        res.setHeader('Content-Length', buffer.length);
        res.end(buffer);
        break;
      }

      case 'docx': {
        const buffer = await DocxReportGenerator.generate(report);
        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        );
        res.setHeader('Content-Disposition', `attachment; filename="${baseFilename}.docx"`);
        res.setHeader('Content-Length', buffer.length);
        res.end(buffer);
        break;
      }

      case 'pptx': {
        const buffer = await PptxReportGenerator.generate(report);
        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.presentationml.presentation'
        );
        res.setHeader('Content-Disposition', `attachment; filename="${baseFilename}.pptx"`);
        res.setHeader('Content-Length', buffer.length);
        res.end(buffer);
        break;
      }

      case 'json': {
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Content-Disposition', `attachment; filename="${baseFilename}.json"`);
        res.send(JSON.stringify(report, null, 2));
        break;
      }

      case 'md':
      case 'markdown': {
        // Construct clean Markdown representation
        let md = `# ${report.metadata.customization.title}\n\n`;
        md += `> ${report.metadata.customization.subtitle}\n\n`;
        md += `- **Repository:** ${report.metadata.repoFullName}\n`;
        md += `- **Branch:** ${report.metadata.defaultBranch}\n`;
        md += `- **Commit:** ${report.metadata.commitSha}\n`;
        md += `- **Generated:** ${report.metadata.generatedAt}\n`;
        md += `- **Model:** ${report.metadata.modelUsed}\n\n`;

        if (report.metadata.customization.includeExecutiveSummary) {
          md += `## 1. Executive Summary\n\n${report.executiveSummary.overview}\n\n`;
          md += `### Key Highlights\n`;
          for (const h of report.executiveSummary.keyHighlights) {
            md += `- ${h}\n`;
          }
          md += `\n**Risk Posture:** ${report.executiveSummary.riskPosture.toUpperCase()}\n\n`;
        }

        md += `## 2. Project Overview\n\n${report.projectOverview.purpose}\n\n`;
        md += `- **Primary Language:** ${report.projectOverview.primaryLanguage}\n`;
        md += `- **Analyzed Files:** ${report.projectOverview.measuredFilesCount}\n`;
        md += `- **Physical Lines of Code:** ${report.projectOverview.totalPhysicalLines.toLocaleString()}\n\n`;

        if (report.metadata.customization.includeArchitectureDiagram) {
          md += `## 3. Architecture Topology\n\n`;
          md += `**Pattern:** ${report.architecture.patternName}\n\n`;
          md += `\`\`\`mermaid\n${report.architecture.diagram.mermaidDefinition}\n\`\`\`\n\n`;
        }

        if (report.metadata.customization.includeApiInventory && report.apiSurface.endpoints.length > 0) {
          md += `## 4. API Surface\n\n| Method | Route | File & Line |\n|---|---|---|\n`;
          for (const ep of report.apiSurface.endpoints) {
            md += `| \`${ep.method}\` | \`${ep.route}\` | \`${ep.filePath}:${ep.line}\` |\n`;
          }
          md += '\n';
        }

        if (report.metadata.customization.includeSecurityReview && report.risksAndSecurity.findings.length > 0) {
          md += `## 5. Security & Reliability Findings\n\n`;
          for (const f of report.risksAndSecurity.findings) {
            md += `### [${f.severity.toUpperCase()}] ${f.title}\n${f.description}\n\n**Remediation:** ${f.remediation}\n\n`;
          }
        }

        if (report.metadata.customization.includeEvidenceAppendix && report.evidenceAppendix.length > 0) {
          md += `## 6. Traceable Evidence Appendix\n\n| ID | Category | File | Description |\n|---|---|---|---|\n`;
          for (const ev of report.evidenceAppendix) {
            md += `| \`${ev.id}\` | ${ev.category} | \`${ev.filePath} [L${ev.lineRange}]\` | ${ev.description.replace(/\|/g, '\\|')} |\n`;
          }
        }

        res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${baseFilename}.md"`);
        res.send(md);
        break;
      }

      default:
        res.status(400).json({
          success: false,
          error: `Unsupported export format: "${format}". Supported formats: pdf, docx, pptx, json, md.`,
        });
    }
  } catch (err: unknown) {
    const error = err instanceof Error ? err.message : String(err);
    res.status(500).json({
      success: false,
      error,
    });
  }
});
