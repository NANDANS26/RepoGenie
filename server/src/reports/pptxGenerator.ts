/**
 * Canonical PPTX Report Generator
 * Renders a CanonicalReport object into a publication-grade PowerPoint presentation using pptxgenjs.
 */

import pptxgen from 'pptxgenjs';
import type { CanonicalReport } from './types.ts';

export class PptxReportGenerator {
  /**
   * Generates a PPTX binary Buffer from a CanonicalReport object.
   */
  static async generate(report: CanonicalReport): Promise<Buffer> {
    const PptxConstructor = (pptxgen as unknown as { default?: typeof pptxgen }).default || pptxgen;
    const pres = new PptxConstructor();

    pres.layout = 'LAYOUT_16x9';
    pres.author = 'RepoGenie Intelligence Engine';
    pres.company = 'RepoGenie';
    pres.title = report.metadata.customization.title || `RepoGenie — ${report.metadata.repoFullName}`;

    const darkBg = '0F172A'; // Slate-900
    const cardBg = '1E293B'; // Slate-800
    const primaryAccent = '3B82F6'; // Blue-500
    const textLight = 'F8FAFC'; // Slate-50
    const textMuted = '94A3B8'; // Slate-400
    const borderCol = '334155'; // Slate-700

    const addSlideHeader = (slide: pptxgen.Slide, category: string, title: string) => {
      slide.background = { color: darkBg };

      // Category Pill / Tag
      slide.addText(category.toUpperCase(), {
        x: 0.8,
        y: 0.4,
        w: 5.0,
        h: 0.3,
        fontSize: 10,
        bold: true,
        color: primaryAccent,
        fontFace: 'Arial',
      });

      // Slide Title
      slide.addText(title, {
        x: 0.8,
        y: 0.7,
        w: 11.5,
        h: 0.6,
        fontSize: 22,
        bold: true,
        color: textLight,
        fontFace: 'Arial',
      });

      // Accent divider line
      slide.addShape(pres.ShapeType.line, {
        x: 0.8,
        y: 1.35,
        w: 11.7,
        h: 0,
        line: { color: borderCol, width: 1 },
      });
    };

    // ==========================================
    // Slide 1: Cover Slide
    // ==========================================
    {
      const slide = pres.addSlide();
      slide.background = { color: darkBg };

      // Logo / Title tag
      slide.addText('REPOGENIE INTELLIGENCE REPORT', {
        x: 1.2,
        y: 1.5,
        w: 8.0,
        h: 0.4,
        fontSize: 13,
        bold: true,
        color: primaryAccent,
        charSpacing: 2,
      });

      // Main Title
      slide.addText(report.metadata.customization.title || report.metadata.repoFullName, {
        x: 1.2,
        y: 2.0,
        w: 10.5,
        h: 1.2,
        fontSize: 34,
        bold: true,
        color: textLight,
      });

      // Subtitle
      slide.addText(
        report.metadata.customization.subtitle ||
          `Automated Architectural & Engineering Audit of ${report.metadata.repoFullName}`,
        {
          x: 1.2,
          y: 3.2,
          w: 10.5,
          h: 0.8,
          fontSize: 16,
          color: textMuted,
        }
      );

      // Metadata Card
      slide.addShape(pres.ShapeType.rect, {
        x: 1.2,
        y: 4.4,
        w: 10.8,
        h: 1.8,
        fill: { color: cardBg },
        line: { color: borderCol, width: 1 },
      });

      slide.addText('METADATA & EXECUTION CONTEXT', {
        x: 1.5,
        y: 4.6,
        w: 5.0,
        h: 0.3,
        fontSize: 10,
        bold: true,
        color: textMuted,
      });

      const metaDetails = [
        `Repository: ${report.metadata.repoFullName}`,
        `Branch: ${report.metadata.defaultBranch}`,
        `Commit SHA: ${report.metadata.commitSha ? report.metadata.commitSha.slice(0, 8) : 'HEAD'}`,
        `Analysis Date: ${new Date(report.metadata.generatedAt).toLocaleDateString()}`,
        `AI Model: ${report.metadata.modelUsed}`,
        `Report Profile: ${report.metadata.profile.replace('_', ' ').toUpperCase()}`,
      ];

      slide.addText(metaDetails.slice(0, 3).join('\n'), {
        x: 1.5,
        y: 5.0,
        w: 4.8,
        h: 1.0,
        fontSize: 12,
        color: textLight,
        lineSpacing: 22,
      });

      slide.addText(metaDetails.slice(3).join('\n'), {
        x: 6.8,
        y: 5.0,
        w: 4.8,
        h: 1.0,
        fontSize: 12,
        color: textLight,
        lineSpacing: 22,
      });
    }

    // ==========================================
    // Slide 2: Executive Summary
    // ==========================================
    if (report.metadata.customization.includeExecutiveSummary) {
      const slide = pres.addSlide();
      addSlideHeader(slide, 'Synthesis', 'Executive Summary & Risk Posture');

      // Overview text box
      slide.addShape(pres.ShapeType.rect, {
        x: 0.8,
        y: 1.6,
        w: 7.2,
        h: 2.2,
        fill: { color: cardBg },
        line: { color: borderCol, width: 1 },
      });

      slide.addText('SYSTEM SUMMARY', {
        x: 1.1,
        y: 1.8,
        w: 5.0,
        h: 0.3,
        fontSize: 11,
        bold: true,
        color: textMuted,
      });

      slide.addText(report.executiveSummary.overview, {
        x: 1.1,
        y: 2.1,
        w: 6.6,
        h: 1.5,
        fontSize: 12,
        color: textLight,
        wrap: true,
      });

      // Risk Posture Box
      const riskColor =
        report.executiveSummary.riskPosture === 'critical'
          ? 'EF4444'
          : report.executiveSummary.riskPosture === 'elevated'
            ? 'F97316'
            : report.executiveSummary.riskPosture === 'moderate'
              ? 'F59E0B'
              : '10B981';

      slide.addShape(pres.ShapeType.rect, {
        x: 8.3,
        y: 1.6,
        w: 4.2,
        h: 2.2,
        fill: { color: cardBg },
        line: { color: riskColor, width: 2 },
      });

      slide.addText('OVERALL RISK POSTURE', {
        x: 8.6,
        y: 1.8,
        w: 3.6,
        h: 0.3,
        fontSize: 11,
        bold: true,
        color: textMuted,
      });

      slide.addText(report.executiveSummary.riskPosture.toUpperCase(), {
        x: 8.6,
        y: 2.2,
        w: 3.6,
        h: 0.6,
        fontSize: 24,
        bold: true,
        color: riskColor,
      });

      slide.addText(
        `Discovered ${report.risksAndSecurity.totalFindings} potential risks or findings across dependencies, configuration and security posture.`,
        {
          x: 8.6,
          y: 2.8,
          w: 3.6,
          h: 0.8,
          fontSize: 11,
          color: textMuted,
          wrap: true,
        }
      );

      // Key Highlights & Recommendations
      slide.addShape(pres.ShapeType.rect, {
        x: 0.8,
        y: 4.1,
        w: 11.7,
        h: 2.6,
        fill: { color: cardBg },
        line: { color: borderCol, width: 1 },
      });

      slide.addText('KEY ARCHITECTURAL HIGHLIGHTS & RECOMMENDATIONS', {
        x: 1.1,
        y: 4.3,
        w: 8.0,
        h: 0.3,
        fontSize: 11,
        bold: true,
        color: primaryAccent,
      });

      const bullets = [
        ...report.executiveSummary.keyHighlights.slice(0, 3).map((h) => `• ${h}`),
        ...report.executiveSummary.topRecommendations.slice(0, 2).map((r) => `→ Recommendation: ${r}`),
      ];

      slide.addText(bullets.join('\n\n'), {
        x: 1.1,
        y: 4.7,
        w: 11.1,
        h: 1.8,
        fontSize: 11,
        color: textLight,
        wrap: true,
      });
    }

    // ==========================================
    // Slide 3: Codebase Scope & Metrics
    // ==========================================
    {
      const slide = pres.addSlide();
      addSlideHeader(slide, 'Quantitative Analysis', 'Codebase Scope & Measured Inventory');

      // 4 Stat Cards
      const stats = [
        { label: 'MEASURED FILES', val: `${report.projectOverview.measuredFilesCount}` },
        { label: 'PHYSICAL CODE LINES', val: `${report.projectOverview.totalPhysicalLines.toLocaleString()}` },
        { label: 'PRIMARY LANGUAGE', val: report.projectOverview.primaryLanguage },
        { label: 'DETECTED ECOSYSTEMS', val: report.projectOverview.ecosystems.join(', ') || 'General' },
      ];

      stats.forEach((st, idx) => {
        const xPos = 0.8 + idx * 3.0;
        slide.addShape(pres.ShapeType.rect, {
          x: xPos,
          y: 1.6,
          w: 2.7,
          h: 1.4,
          fill: { color: cardBg },
          line: { color: borderCol, width: 1 },
        });

        slide.addText(st.label, {
          x: xPos + 0.2,
          y: 1.8,
          w: 2.3,
          h: 0.3,
          fontSize: 9,
          bold: true,
          color: textMuted,
        });

        slide.addText(st.val, {
          x: xPos + 0.2,
          y: 2.1,
          w: 2.3,
          h: 0.6,
          fontSize: 18,
          bold: true,
          color: textLight,
        });
      });

      // Native Chart: Metric breakdown if available
      const langChart = report.charts.find((c) => c.chartId === 'languages') || report.charts[0];
      if (langChart && langChart.labels.length > 0) {
        const chartData = [
          {
            name: langChart.title,
            labels: langChart.labels.slice(0, 6),
            values: langChart.values.slice(0, 6),
          },
        ];

        slide.addChart(pres.ChartType.bar, chartData, {
          x: 0.8,
          y: 3.3,
          w: 6.8,
          h: 3.4,
          barDir: 'col',
          showTitle: true,
          title: langChart.title,
          titleColor: textLight,
          titleFontSize: 12,
          chartColors: ['3B82F6', '10B981', 'F59E0B', '8B5CF6', 'EC4899', '06B6D4'],
          valAxisLabelColor: textMuted,
          catAxisLabelColor: textMuted,
        });
      }

      // Purpose description card
      slide.addShape(pres.ShapeType.rect, {
        x: 8.0,
        y: 3.3,
        w: 4.5,
        h: 3.4,
        fill: { color: cardBg },
        line: { color: borderCol, width: 1 },
      });

      slide.addText('IDENTIFIED REPOSITORY PURPOSE', {
        x: 8.3,
        y: 3.6,
        w: 3.9,
        h: 0.3,
        fontSize: 11,
        bold: true,
        color: primaryAccent,
      });

      slide.addText(report.projectOverview.purpose, {
        x: 8.3,
        y: 4.0,
        w: 3.9,
        h: 2.4,
        fontSize: 12,
        color: textLight,
        wrap: true,
      });
    }

    // ==========================================
    // Slide 4: Architecture Topology
    // ==========================================
    if (report.metadata.customization.includeArchitectureDiagram) {
      const slide = pres.addSlide();
      addSlideHeader(slide, 'Architecture', 'Topology & Component Structure');

      // Left Box: Pattern & Boundaries
      slide.addShape(pres.ShapeType.rect, {
        x: 0.8,
        y: 1.6,
        w: 4.5,
        h: 5.1,
        fill: { color: cardBg },
        line: { color: borderCol, width: 1 },
      });

      slide.addText('ARCHITECTURAL PATTERN', {
        x: 1.1,
        y: 1.9,
        w: 3.9,
        h: 0.3,
        fontSize: 10,
        bold: true,
        color: textMuted,
      });

      slide.addText(report.architecture.patternName, {
        x: 1.1,
        y: 2.2,
        w: 3.9,
        h: 0.5,
        fontSize: 16,
        bold: true,
        color: primaryAccent,
      });

      slide.addText('MODULE BOUNDARIES', {
        x: 1.1,
        y: 2.9,
        w: 3.9,
        h: 0.3,
        fontSize: 10,
        bold: true,
        color: textMuted,
      });

      const boundaryText = report.architecture.moduleBoundaries.slice(0, 5).map((m) => `• ${m}`).join('\n\n');
      slide.addText(boundaryText || 'No custom module boundaries identified.', {
        x: 1.1,
        y: 3.3,
        w: 3.9,
        h: 3.0,
        fontSize: 11,
        color: textLight,
        wrap: true,
      });

      // Right: Structural Components Table
      if (report.architecture.diagram.nodes.length > 0) {
        const tableRows: pptxgen.TableRow[] = [
          [
            { text: 'Component', options: { bold: true, color: 'FFFFFF', fill: { color: '1E3A8A' } } },
            { text: 'Type', options: { bold: true, color: 'FFFFFF', fill: { color: '1E3A8A' } } },
            { text: 'Details', options: { bold: true, color: 'FFFFFF', fill: { color: '1E3A8A' } } },
          ],
          ...report.architecture.diagram.nodes.slice(0, 7).map((node) => [
            { text: node.label, options: { color: textLight, fill: { color: cardBg } } },
            { text: node.type.toUpperCase(), options: { color: primaryAccent, fill: { color: cardBg } } },
            { text: (node.details || '-').slice(0, 45), options: { color: textMuted, fill: { color: cardBg } } },
          ]),
        ];

        slide.addTable(tableRows, {
          x: 5.6,
          y: 1.6,
          w: 6.9,
          h: 5.1,
          fontSize: 10,
          border: { pt: 1, color: borderCol },
        });
      }
    }

    // ==========================================
    // Slide 5: API Surface
    // ==========================================
    if (report.metadata.customization.includeApiInventory && report.apiSurface.endpoints.length > 0) {
      const slide = pres.addSlide();
      addSlideHeader(slide, 'API Inventory', `Discovered Endpoints (${report.apiSurface.totalEndpoints})`);

      const tableRows: pptxgen.TableRow[] = [
        [
          { text: 'Method', options: { bold: true, color: 'FFFFFF', fill: { color: '1E3A8A' } } },
          { text: 'Route Path', options: { bold: true, color: 'FFFFFF', fill: { color: '1E3A8A' } } },
          { text: 'Source File & Line', options: { bold: true, color: 'FFFFFF', fill: { color: '1E3A8A' } } },
        ],
        ...report.apiSurface.endpoints.slice(0, 8).map((ep) => [
          { text: ep.method, options: { bold: true, color: '38BDF8', fill: { color: cardBg } } },
          { text: ep.route, options: { color: textLight, fill: { color: cardBg } } },
          { text: `${ep.filePath}:${ep.line}`, options: { color: textMuted, fill: { color: cardBg } } },
        ]),
      ];

      slide.addTable(tableRows, {
        x: 0.8,
        y: 1.6,
        w: 11.7,
        h: 4.8,
        fontSize: 10,
        border: { pt: 1, color: borderCol },
      });
    }

    // ==========================================
    // Slide 6: Security & Reliability Findings
    // ==========================================
    if (report.metadata.customization.includeSecurityReview && report.risksAndSecurity.findings.length > 0) {
      const slide = pres.addSlide();
      addSlideHeader(slide, 'Security & Reliability', `Audit Findings (${report.risksAndSecurity.totalFindings})`);

      const tableRows: pptxgen.TableRow[] = [
        [
          { text: 'Severity', options: { bold: true, color: 'FFFFFF', fill: { color: '1E3A8A' } } },
          { text: 'Finding Title', options: { bold: true, color: 'FFFFFF', fill: { color: '1E3A8A' } } },
          { text: 'Description', options: { bold: true, color: 'FFFFFF', fill: { color: '1E3A8A' } } },
          { text: 'Remediation', options: { bold: true, color: 'FFFFFF', fill: { color: '1E3A8A' } } },
        ],
        ...report.risksAndSecurity.findings.slice(0, 6).map((risk) => {
          const sevColor =
            risk.severity === 'critical'
              ? 'EF4444'
              : risk.severity === 'high'
                ? 'F97316'
                : '38BDF8';
          return [
            { text: risk.severity.toUpperCase(), options: { bold: true, color: sevColor, fill: { color: cardBg } } },
            { text: risk.title, options: { bold: true, color: textLight, fill: { color: cardBg } } },
            { text: risk.description.slice(0, 90), options: { color: textMuted, fill: { color: cardBg } } },
            { text: risk.remediation.slice(0, 80), options: { color: textMuted, fill: { color: cardBg } } },
          ];
        }),
      ];

      slide.addTable(tableRows, {
        x: 0.8,
        y: 1.6,
        w: 11.7,
        h: 4.8,
        fontSize: 9,
        border: { pt: 1, color: borderCol },
      });
    }

    // ==========================================
    // Slide 7: Traceable Evidence Appendix
    // ==========================================
    if (report.metadata.customization.includeEvidenceAppendix && report.evidenceAppendix.length > 0) {
      const slide = pres.addSlide();
      addSlideHeader(slide, 'Traceability', `Evidence Appendix (${report.evidenceAppendix.length} Extracted Artifacts)`);

      const tableRows: pptxgen.TableRow[] = [
        [
          { text: 'Evidence ID', options: { bold: true, color: 'FFFFFF', fill: { color: '1E3A8A' } } },
          { text: 'Category', options: { bold: true, color: 'FFFFFF', fill: { color: '1E3A8A' } } },
          { text: 'Source Location', options: { bold: true, color: 'FFFFFF', fill: { color: '1E3A8A' } } },
          { text: 'Extracted Fact', options: { bold: true, color: 'FFFFFF', fill: { color: '1E3A8A' } } },
        ],
        ...report.evidenceAppendix.slice(0, 7).map((ev) => [
          { text: ev.id, options: { bold: true, color: primaryAccent, fill: { color: cardBg } } },
          { text: ev.category, options: { color: textMuted, fill: { color: cardBg } } },
          { text: `${ev.filePath} [L${ev.lineRange}]`, options: { color: textLight, fill: { color: cardBg } } },
          { text: ev.description.slice(0, 110), options: { color: textLight, fill: { color: cardBg } } },
        ]),
      ];

      slide.addTable(tableRows, {
        x: 0.8,
        y: 1.6,
        w: 11.7,
        h: 4.8,
        fontSize: 9,
        border: { pt: 1, color: borderCol },
      });
    }

    const output = await pres.write({ outputType: 'nodebuffer' });
    return output as Buffer;
  }
}
