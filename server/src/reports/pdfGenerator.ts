/**
 * Canonical PDF Report Generator
 * Renders a CanonicalReport object into a publication-grade PDF using jsPDF.
 */

import { jsPDF } from 'jspdf';
import type { CanonicalReport } from './types.ts';

export class PdfReportGenerator {
  /**
   * Generate PDF binary buffer from a CanonicalReport.
   */
  static generate(report: CanonicalReport): Buffer {
    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const margin = 20;
    const contentWidth = pageWidth - margin * 2;
    let y = margin;

    const checkPageBreak = (neededHeight: number) => {
      if (y + neededHeight > pageHeight - 25) {
        pdf.addPage();
        y = margin + 10;
      }
    };

    const addSectionHeading = (title: string) => {
      checkPageBreak(25);
      y += 6;
      pdf.setFontSize(16);
      pdf.setFont('helvetica', 'bold');
      pdf.setTextColor(30, 41, 59); // slate-800
      pdf.text(title, margin, y);
      y += 2;
      // Draw accent underline
      pdf.setDrawColor(59, 130, 246); // blue-500
      pdf.setLineWidth(0.8);
      pdf.line(margin, y, margin + 40, y);
      y += 8;
      pdf.setFontSize(10);
      pdf.setFont('helvetica', 'normal');
      pdf.setTextColor(51, 65, 85);
    };

    const addParagraph = (text: string) => {
      pdf.setFontSize(10);
      pdf.setFont('helvetica', 'normal');
      pdf.setTextColor(51, 65, 85);
      const lines = pdf.splitTextToSize(text, contentWidth);
      checkPageBreak(lines.length * 5 + 4);
      pdf.text(lines, margin, y);
      y += lines.length * 5 + 3;
    };

    const addBullet = (label: string, text: string) => {
      pdf.setFontSize(10);
      const fullText = `• ${label ? label + ': ' : ''}${text}`;
      const lines = pdf.splitTextToSize(fullText, contentWidth - 4);
      checkPageBreak(lines.length * 5 + 3);
      pdf.text(lines, margin + 4, y);
      y += lines.length * 5 + 2;
    };

    // ==========================================
    // 1. COVER PAGE
    // ==========================================
    // Top banner accent
    pdf.setFillColor(30, 41, 59); // dark slate
    pdf.rect(0, 0, pageWidth, 45, 'F');
    pdf.setFillColor(59, 130, 246); // blue accent strip
    pdf.rect(0, 45, pageWidth, 3, 'F');

    // Super-title
    pdf.setFontSize(11);
    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(147, 197, 253);
    pdf.text('REPOGENIE CODEBASE AUDIT & TECHNICAL DOSSIER', margin, 25);

    // Title & Subtitle
    pdf.setFontSize(22);
    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(30, 41, 59);
    y = 75;
    const titleLines = pdf.splitTextToSize(report.metadata.customization.title, contentWidth);
    pdf.text(titleLines, margin, y);
    y += titleLines.length * 9 + 4;

    pdf.setFontSize(12);
    pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(100, 116, 139);
    const subLines = pdf.splitTextToSize(report.metadata.customization.subtitle, contentWidth);
    pdf.text(subLines, margin, y);
    y += subLines.length * 6 + 15;

    // Metadata Card
    pdf.setFillColor(248, 250, 252); // slate-50
    pdf.setDrawColor(226, 232, 240); // slate-200
    pdf.setLineWidth(0.5);
    pdf.roundedRect(margin, y, contentWidth, 75, 3, 3, 'FD');

    let metaY = y + 10;
    const printMetaRow = (k: string, v: string) => {
      pdf.setFontSize(9);
      pdf.setFont('helvetica', 'bold');
      pdf.setTextColor(71, 85, 105);
      pdf.text(k.toUpperCase(), margin + 8, metaY);
      pdf.setFont('helvetica', 'normal');
      pdf.setTextColor(15, 23, 42);
      pdf.text(v, margin + 55, metaY);
      metaY += 10;
    };

    printMetaRow('Target Repository', report.metadata.repoFullName);
    printMetaRow('Branch & Commit', `${report.metadata.defaultBranch} (${report.metadata.commitSha.slice(0, 10)})`);
    printMetaRow('Analysis ID', report.metadata.analysisId);
    printMetaRow('Audit Date', new Date(report.metadata.generatedAt).toLocaleDateString());
    printMetaRow('Audit Engine', `RepoGenie v${report.metadata.version} via ${report.metadata.modelUsed}`);
    printMetaRow('Evidence Coverage', `${report.evidenceAppendix.length} canonical records validated`);

    // Bottom banner
    pdf.setFontSize(9);
    pdf.setTextColor(148, 163, 184);
    pdf.text('This document contains deterministic evidence extracted directly from repository source code.', margin, pageHeight - 20);

    // ==========================================
    // 2. EXECUTIVE SUMMARY
    // ==========================================
    pdf.addPage();
    y = margin + 10;

    addSectionHeading('1. Executive Summary & Assessment');
    addParagraph(report.executiveSummary.overview);

    addParagraph('Key System Highlights:');
    for (const h of report.executiveSummary.keyHighlights) {
      addBullet('', h);
    }

    y += 4;
    addParagraph(`Overall Risk Posture: ${report.executiveSummary.riskPosture.toUpperCase()}`);
    if (report.executiveSummary.topRisks.length > 0) {
      addParagraph('Key Identified Technical Risks:');
      for (const r of report.executiveSummary.topRisks) {
        addBullet('Risk', r);
      }
    }

    // ==========================================
    // 3. SYSTEM ARCHITECTURE & COMPONENTS
    // ==========================================
    addSectionHeading('2. Architecture & Module Structure');
    addParagraph(`Architectural Pattern: ${report.architecture.patternName}`);
    if (report.architecture.frontendArchitecture) {
      addParagraph(`Frontend Architecture: ${report.architecture.frontendArchitecture}`);
    }
    addParagraph(`Key Module Boundaries: ${report.architecture.moduleBoundaries.join(', ')}`);
    addParagraph(`System Coupling Points: ${report.architecture.couplingPoints.join(', ')}`);

    // Render Architecture Box Map
    checkPageBreak(40);
    pdf.setFillColor(241, 245, 249);
    pdf.roundedRect(margin, y, contentWidth, 32, 2, 2, 'F');
    pdf.setFontSize(9);
    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(30, 41, 59);
    pdf.text('EXTRACTED ARCHITECTURE RELATIONSHIPS', margin + 6, y + 8);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    let diaY = y + 16;
    for (const edge of report.architecture.diagram.edges.slice(0, 3)) {
      pdf.text(`• [${edge.from}] ──(${edge.label})──> [${edge.to}]`, margin + 6, diaY);
      diaY += 6;
    }
    y += 38;

    // ==========================================
    // 4. API & INTEGRATION SURFACE
    // ==========================================
    if (report.apiSurface.totalEndpoints > 0) {
      addSectionHeading('3. API Surface & Route Definitions');
      addParagraph(`Total discovered endpoints: ${report.apiSurface.totalEndpoints}`);

      // Table Header
      checkPageBreak(15);
      pdf.setFillColor(226, 232, 240);
      pdf.rect(margin, y, contentWidth, 7, 'F');
      pdf.setFontSize(8);
      pdf.setFont('helvetica', 'bold');
      pdf.setTextColor(30, 41, 59);
      pdf.text('METHOD', margin + 4, y + 5);
      pdf.text('ROUTE PATH', margin + 28, y + 5);
      pdf.text('SOURCE CITATION', margin + 115, y + 5);
      y += 8;

      // Rows
      pdf.setFont('helvetica', 'normal');
      for (const ep of report.apiSurface.endpoints.slice(0, 15)) {
        checkPageBreak(7);
        pdf.setFontSize(8);
        pdf.setTextColor(15, 23, 42);
        pdf.text(ep.method, margin + 4, y + 4);
        pdf.text(ep.route.slice(0, 50), margin + 28, y + 4);
        pdf.setTextColor(100, 116, 139);
        pdf.text(`${ep.filePath}:${ep.line}`, margin + 115, y + 4);
        y += 6;
      }
      y += 6;
    }

    // ==========================================
    // 5. DETERMINISTIC CHARTS (VECTOR DRAWINGS)
    // ==========================================
    if (report.charts.length > 0) {
      addSectionHeading('4. Deterministic Codebase Metrics');

      for (const chart of report.charts.slice(0, 2)) {
        checkPageBreak(45);
        pdf.setFontSize(11);
        pdf.setFont('helvetica', 'bold');
        pdf.setTextColor(30, 41, 59);
        pdf.text(chart.title, margin, y);
        y += 5;
        pdf.setFontSize(8);
        pdf.setFont('helvetica', 'normal');
        pdf.setTextColor(100, 116, 139);
        pdf.text(`${chart.description} (Source: ${chart.measurementMethod})`, margin, y);
        y += 7;

        // Draw horizontal bars
        const maxVal = Math.max(...chart.values, 1);
        const maxBarWidth = contentWidth - 65;

        for (let i = 0; i < Math.min(chart.labels.length, 5); i++) {
          checkPageBreak(7);
          const label = chart.labels[i].slice(0, 18);
          const val = chart.values[i];
          const barW = Math.max(2, (val / maxVal) * maxBarWidth);

          pdf.setFontSize(8);
          pdf.setTextColor(51, 65, 85);
          pdf.text(label, margin, y + 4);

          // Bar
          pdf.setFillColor(59, 130, 246);
          pdf.rect(margin + 40, y, barW, 4.5, 'F');

          // Val label
          pdf.setTextColor(100, 116, 139);
          pdf.text(`${val} ${chart.unit}`, margin + 42 + barW, y + 3.8);
          y += 6.5;
        }
        y += 8;
      }
    }

    // ==========================================
    // 6. RISKS & SECURITY FINDINGS
    // ==========================================
    if (report.risksAndSecurity.totalFindings > 0) {
      addSectionHeading('5. Engineering Risks & Security Observations');
      for (const rf of report.risksAndSecurity.findings.slice(0, 8)) {
        checkPageBreak(20);
        pdf.setFontSize(10);
        pdf.setFont('helvetica', 'bold');
        const isHigh = rf.severity === 'high' || rf.severity === 'critical';
        pdf.setTextColor(isHigh ? 220 : 71, isHigh ? 38 : 85, isHigh ? 38 : 105);
        pdf.text(`[${rf.severity.toUpperCase()}] ${rf.title}`, margin, y);
        y += 5;
        pdf.setFontSize(9);
        pdf.setFont('helvetica', 'normal');
        pdf.setTextColor(51, 65, 85);
        const descLines = pdf.splitTextToSize(rf.description, contentWidth);
        pdf.text(descLines, margin, y);
        y += descLines.length * 4.5 + 4;
      }
    }

    // ==========================================
    // 7. EVIDENCE APPENDIX
    // ==========================================
    if (report.evidenceAppendix.length > 0) {
      addSectionHeading('6. Evidence Appendix & Line Citations');
      addParagraph('Every item below represents a verified, content-hashed fact anchored to an exact line range in the commit tree:');

      for (const ev of report.evidenceAppendix.slice(0, 12)) {
        checkPageBreak(18);
        pdf.setFontSize(8);
        pdf.setFont('helvetica', 'bold');
        pdf.setTextColor(30, 41, 59);
        pdf.text(`${ev.id} • ${ev.category} (${ev.filePath} ${ev.lineRange})`, margin, y);
        y += 4;
        pdf.setFont('helvetica', 'normal');
        pdf.setTextColor(71, 85, 105);
        const desc = pdf.splitTextToSize(ev.description, contentWidth);
        pdf.text(desc, margin, y);
        y += desc.length * 3.8 + 2;

        if (ev.sourceSnippet) {
          pdf.setFont('courier', 'normal');
          pdf.setFontSize(7.5);
          pdf.setTextColor(30, 41, 59);
          const snip = ev.sourceSnippet.split('\n')[0].slice(0, 80);
          pdf.text(`> ${snip}`, margin + 3, y);
          pdf.setFont('helvetica', 'normal');
          y += 5;
        }
        y += 2;
      }
    }

    // ==========================================
    // 8. ADD RUNNING HEADERS & FOOTERS ("PAGE X OF Y")
    // ==========================================
    const totalPages = pdf.internal.pages.length - 1; // 1-indexed in jsPDF internal array
    for (let i = 1; i <= totalPages; i++) {
      pdf.setPage(i);

      if (i > 1) {
        // Header
        pdf.setFontSize(8);
        pdf.setFont('helvetica', 'normal');
        pdf.setTextColor(148, 163, 184);
        pdf.text(report.metadata.repoFullName, margin, 10);
        pdf.text(`Commit: ${report.metadata.commitSha.slice(0, 7)}`, pageWidth - margin, 10, { align: 'right' });
        pdf.setDrawColor(226, 232, 240);
        pdf.setLineWidth(0.3);
        pdf.line(margin, 12, pageWidth - margin, 12);
      }

      // Footer
      pdf.setFontSize(8);
      pdf.setFont('helvetica', 'normal');
      pdf.setTextColor(148, 163, 184);
      pdf.text(`RepoGenie Technical Intelligence Dossier • Generated ${new Date(report.metadata.generatedAt).toLocaleDateString()}`, margin, pageHeight - 10);
      pdf.text(`Page ${i} of ${totalPages}`, pageWidth - margin, pageHeight - 10, { align: 'right' });
      pdf.setDrawColor(226, 232, 240);
      pdf.setLineWidth(0.3);
      pdf.line(margin, pageHeight - 13, pageWidth - margin, pageHeight - 13);
    }

    const arrayBuffer = pdf.output('arraybuffer');
    return Buffer.from(arrayBuffer);
  }
}
