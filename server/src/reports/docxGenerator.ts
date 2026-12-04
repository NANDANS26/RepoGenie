/**
 * Canonical DOCX Report Generator
 * Renders a CanonicalReport object into a publication-grade Word document using docx.
 */

import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  WidthType,
  HeadingLevel,
  AlignmentType,
  BorderStyle,
  Header,
  Footer,
  PageNumber,
} from 'docx';
import type { CanonicalReport } from './types.ts';

export class DocxReportGenerator {
  /**
   * Generates a DOCX binary Buffer from a CanonicalReport object.
   */
  static async generate(report: CanonicalReport): Promise<Buffer> {
    const primaryColor = '1E3A8A'; // Dark blue / navy
    const accentColor = '2563EB'; // Vibrant blue
    const subtleBg = 'F1F5F9'; // Slate-100
    const borderColor = 'CBD5E1'; // Slate-300

    const cellBorder = {
      top: { style: BorderStyle.SINGLE, size: 1, color: borderColor },
      bottom: { style: BorderStyle.SINGLE, size: 1, color: borderColor },
      left: { style: BorderStyle.SINGLE, size: 1, color: borderColor },
      right: { style: BorderStyle.SINGLE, size: 1, color: borderColor },
    };

    const docChildren: (Paragraph | Table)[] = [];

    // Title / Cover Block
    docChildren.push(
      new Paragraph({
        text: report.metadata.customization.title || 'Repository Intelligence Dossier',
        heading: HeadingLevel.TITLE,
        alignment: AlignmentType.LEFT,
        spacing: { before: 200, after: 120 },
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: report.metadata.customization.subtitle || `Comprehensive technical analysis of ${report.metadata.repoFullName}`,
            size: 24,
            color: '475569',
            italics: true,
          }),
        ],
        spacing: { after: 240 },
      })
    );

    // Metadata Summary Card (Table)
    docChildren.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              new TableCell({
                borders: cellBorder,
                shading: { fill: subtleBg },
                children: [
                  new Paragraph({
                    children: [
                      new TextRun({ text: 'Repository: ', bold: true }),
                      new TextRun({ text: report.metadata.repoFullName }),
                    ],
                  }),
                  new Paragraph({
                    children: [
                      new TextRun({ text: 'Branch: ', bold: true }),
                      new TextRun({ text: report.metadata.defaultBranch }),
                    ],
                  }),
                ],
              }),
              new TableCell({
                borders: cellBorder,
                shading: { fill: subtleBg },
                children: [
                  new Paragraph({
                    children: [
                      new TextRun({ text: 'Analysis Date: ', bold: true }),
                      new TextRun({ text: new Date(report.metadata.generatedAt).toLocaleDateString() }),
                    ],
                  }),
                  new Paragraph({
                    children: [
                      new TextRun({ text: 'AI Model: ', bold: true }),
                      new TextRun({ text: report.metadata.modelUsed }),
                    ],
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
      new Paragraph({ spacing: { after: 300 } })
    );

    // Section 1: Executive Summary
    if (report.metadata.customization.includeExecutiveSummary) {
      docChildren.push(
        new Paragraph({
          text: '1. Executive Summary',
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 240, after: 120 },
        }),
        new Paragraph({
          children: [
            new TextRun({
              text: report.executiveSummary.overview,
              size: 22,
            }),
          ],
          spacing: { after: 160 },
        })
      );

      // Highlights
      if (report.executiveSummary.keyHighlights.length > 0) {
        docChildren.push(
          new Paragraph({
            text: 'Key Architectural Highlights:',
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 120, after: 80 },
          })
        );
        for (const highlight of report.executiveSummary.keyHighlights) {
          docChildren.push(
            new Paragraph({
              text: highlight,
              bullet: { level: 0 },
              spacing: { after: 60 },
            })
          );
        }
      }

      // Risk Posture
      docChildren.push(
        new Paragraph({
          children: [
            new TextRun({ text: 'Risk Posture: ', bold: true, color: primaryColor }),
            new TextRun({
              text: report.executiveSummary.riskPosture.toUpperCase(),
              bold: true,
              color: report.executiveSummary.riskPosture === 'critical' ? 'DC2626' : 'D97706',
            }),
          ],
          spacing: { before: 120, after: 120 },
        })
      );
    }

    // Section 2: Project Overview & Codebase Metrics
    docChildren.push(
      new Paragraph({
        text: '2. Project Overview & Quantitative Metrics',
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 240, after: 120 },
      }),
      new Paragraph({
        children: [
          new TextRun({ text: report.projectOverview.purpose }),
        ],
        spacing: { after: 140 },
      }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              new TableCell({
                borders: cellBorder,
                shading: { fill: primaryColor },
                children: [new Paragraph({ children: [new TextRun({ text: 'Metric', bold: true, color: 'FFFFFF' })] })],
              }),
              new TableCell({
                borders: cellBorder,
                shading: { fill: primaryColor },
                children: [new Paragraph({ children: [new TextRun({ text: 'Measured Value', bold: true, color: 'FFFFFF' })] })],
              }),
            ],
          }),
          new TableRow({
            children: [
              new TableCell({ borders: cellBorder, children: [new Paragraph({ text: 'Total Analyzed Files' })] }),
              new TableCell({ borders: cellBorder, children: [new Paragraph({ text: `${report.projectOverview.measuredFilesCount}` })] }),
            ],
          }),
          new TableRow({
            children: [
              new TableCell({ borders: cellBorder, children: [new Paragraph({ text: 'Physical Source Lines' })] }),
              new TableCell({ borders: cellBorder, children: [new Paragraph({ text: `${report.projectOverview.totalPhysicalLines.toLocaleString()}` })] }),
            ],
          }),
          new TableRow({
            children: [
              new TableCell({ borders: cellBorder, children: [new Paragraph({ text: 'Primary Language' })] }),
              new TableCell({ borders: cellBorder, children: [new Paragraph({ text: report.projectOverview.primaryLanguage })] }),
            ],
          }),
          new TableRow({
            children: [
              new TableCell({ borders: cellBorder, children: [new Paragraph({ text: 'Detected Ecosystems' })] }),
              new TableCell({ borders: cellBorder, children: [new Paragraph({ text: report.projectOverview.ecosystems.join(', ') || 'Standard' })] }),
            ],
          }),
        ],
      }),
      new Paragraph({ spacing: { after: 200 } })
    );

    // Section 3: Architecture & Module Boundaries
    if (report.metadata.customization.includeArchitectureDiagram) {
      docChildren.push(
        new Paragraph({
          text: '3. Architectural Topology & Structural Boundaries',
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 240, after: 120 },
        }),
        new Paragraph({
          children: [
            new TextRun({ text: 'Pattern: ', bold: true }),
            new TextRun({ text: report.architecture.patternName }),
          ],
          spacing: { after: 80 },
        })
      );

      if (report.architecture.moduleBoundaries.length > 0) {
        docChildren.push(
          new Paragraph({
            text: 'Observed Module Boundaries:',
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 100, after: 60 },
          })
        );
        for (const boundary of report.architecture.moduleBoundaries) {
          docChildren.push(
            new Paragraph({
              text: boundary,
              bullet: { level: 0 },
              spacing: { after: 40 },
            })
          );
        }
      }

      // Architecture Nodes Table
      if (report.architecture.diagram.nodes.length > 0) {
        docChildren.push(
          new Paragraph({
            text: 'Discovered Structural Components:',
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 120, after: 80 },
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: [
                  new TableCell({
                    borders: cellBorder,
                    shading: { fill: primaryColor },
                    children: [new Paragraph({ children: [new TextRun({ text: 'Component / Tier', bold: true, color: 'FFFFFF' })] })],
                  }),
                  new TableCell({
                    borders: cellBorder,
                    shading: { fill: primaryColor },
                    children: [new Paragraph({ children: [new TextRun({ text: 'Type', bold: true, color: 'FFFFFF' })] })],
                  }),
                  new TableCell({
                    borders: cellBorder,
                    shading: { fill: primaryColor },
                    children: [new Paragraph({ children: [new TextRun({ text: 'Details', bold: true, color: 'FFFFFF' })] })],
                  }),
                ],
              }),
              ...report.architecture.diagram.nodes.map(
                (node) =>
                  new TableRow({
                    children: [
                      new TableCell({ borders: cellBorder, children: [new Paragraph({ children: [new TextRun({ text: node.label, bold: true })] })] }),
                      new TableCell({ borders: cellBorder, children: [new Paragraph({ text: node.type.toUpperCase() })] }),
                      new TableCell({ borders: cellBorder, children: [new Paragraph({ text: node.details || '-' })] }),
                    ],
                  })
              ),
            ],
          }),
          new Paragraph({ spacing: { after: 200 } })
        );
      }
    }

    // Section 4: API Inventory
    if (report.metadata.customization.includeApiInventory && report.apiSurface.endpoints.length > 0) {
      docChildren.push(
        new Paragraph({
          text: `4. Discovered API Surface (${report.apiSurface.totalEndpoints} Endpoints)`,
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 240, after: 120 },
        }),
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  borders: cellBorder,
                  shading: { fill: primaryColor },
                  children: [new Paragraph({ children: [new TextRun({ text: 'Method', bold: true, color: 'FFFFFF' })] })],
                }),
                new TableCell({
                  borders: cellBorder,
                  shading: { fill: primaryColor },
                  children: [new Paragraph({ children: [new TextRun({ text: 'Route', bold: true, color: 'FFFFFF' })] })],
                }),
                new TableCell({
                  borders: cellBorder,
                  shading: { fill: primaryColor },
                  children: [new Paragraph({ children: [new TextRun({ text: 'Location', bold: true, color: 'FFFFFF' })] })],
                }),
              ],
            }),
            ...report.apiSurface.endpoints.slice(0, 30).map(
              (ep) =>
                new TableRow({
                  children: [
                    new TableCell({ borders: cellBorder, children: [new Paragraph({ children: [new TextRun({ text: ep.method, bold: true })] })] }),
                    new TableCell({ borders: cellBorder, children: [new Paragraph({ text: ep.route })] }),
                    new TableCell({ borders: cellBorder, children: [new Paragraph({ text: `${ep.filePath}:${ep.line}` })] }),
                  ],
                })
            ),
          ],
        }),
        new Paragraph({ spacing: { after: 200 } })
      );
    }

    // Section 5: Security Findings & Technical Debt
    if (report.metadata.customization.includeSecurityReview && report.risksAndSecurity.findings.length > 0) {
      docChildren.push(
        new Paragraph({
          text: `5. Security & Reliability Findings (${report.risksAndSecurity.totalFindings} Discovered)`,
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 240, after: 120 },
        }),
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  borders: cellBorder,
                  shading: { fill: primaryColor },
                  children: [new Paragraph({ children: [new TextRun({ text: 'Severity', bold: true, color: 'FFFFFF' })] })],
                }),
                new TableCell({
                  borders: cellBorder,
                  shading: { fill: primaryColor },
                  children: [new Paragraph({ children: [new TextRun({ text: 'Finding', bold: true, color: 'FFFFFF' })] })],
                }),
                new TableCell({
                  borders: cellBorder,
                  shading: { fill: primaryColor },
                  children: [new Paragraph({ children: [new TextRun({ text: 'Remediation', bold: true, color: 'FFFFFF' })] })],
                }),
              ],
            }),
            ...report.risksAndSecurity.findings.map(
              (risk) =>
                new TableRow({
                  children: [
                    new TableCell({
                      borders: cellBorder,
                      children: [
                        new Paragraph({
                          children: [
                            new TextRun({
                              text: risk.severity.toUpperCase(),
                              bold: true,
                              color: risk.severity === 'critical' ? 'DC2626' : risk.severity === 'high' ? 'EA580C' : '475569',
                            }),
                          ],
                        }),
                      ],
                    }),
                    new TableCell({
                      borders: cellBorder,
                      children: [
                        new Paragraph({ children: [new TextRun({ text: risk.title, bold: true })] }),
                        new Paragraph({ children: [new TextRun({ text: risk.description, size: 18, color: '475569' })] }),
                      ],
                    }),
                    new TableCell({
                      borders: cellBorder,
                      children: [new Paragraph({ children: [new TextRun({ text: risk.remediation, size: 18 })] })],
                    }),
                  ],
                })
            ),
          ],
        }),
        new Paragraph({ spacing: { after: 200 } })
      );
    }

    // Section 6: Quantitative Evidence & Charts
    if (report.metadata.customization.includeMetricsCharts && report.charts.length > 0) {
      docChildren.push(
        new Paragraph({
          text: '6. Codebase Metric Breakdown',
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 240, after: 120 },
        })
      );

      for (const chart of report.charts) {
        docChildren.push(
          new Paragraph({
            text: chart.title,
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 140, after: 60 },
          }),
          new Paragraph({
            children: [new TextRun({ text: chart.description, italics: true, color: '64748B', size: 18 })],
            spacing: { after: 80 },
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: [
                  new TableCell({
                    borders: cellBorder,
                    shading: { fill: accentColor },
                    children: [new Paragraph({ children: [new TextRun({ text: 'Category / Key', bold: true, color: 'FFFFFF' })] })],
                  }),
                  new TableCell({
                    borders: cellBorder,
                    shading: { fill: accentColor },
                    children: [new Paragraph({ children: [new TextRun({ text: `Value (${chart.unit})`, bold: true, color: 'FFFFFF' })] })],
                  }),
                ],
              }),
              ...chart.labels.map(
                (label, idx) =>
                  new TableRow({
                    children: [
                      new TableCell({ borders: cellBorder, children: [new Paragraph({ text: label })] }),
                      new TableCell({ borders: cellBorder, children: [new Paragraph({ text: `${chart.values[idx]}` })] }),
                    ],
                  })
              ),
            ],
          }),
          new Paragraph({ spacing: { after: 140 } })
        );
      }
    }

    // Section 7: Custom Sections
    if (report.customSections && report.customSections.length > 0) {
      for (const section of report.customSections) {
        docChildren.push(
          new Paragraph({
            text: section.title,
            heading: HeadingLevel.HEADING_1,
            spacing: { before: 240, after: 120 },
          })
        );
        for (const p of section.paragraphs) {
          docChildren.push(
            new Paragraph({
              children: [new TextRun({ text: p })],
              spacing: { after: 100 },
            })
          );
        }
      }
    }

    // Section 8: Evidence Appendix
    if (report.metadata.customization.includeEvidenceAppendix && report.evidenceAppendix.length > 0) {
      docChildren.push(
        new Paragraph({
          text: `7. Traceable Evidence Appendix (${report.evidenceAppendix.length} Extracted Artifacts)`,
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 240, after: 120 },
        }),
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  borders: cellBorder,
                  shading: { fill: primaryColor },
                  children: [new Paragraph({ children: [new TextRun({ text: 'ID / Cat', bold: true, color: 'FFFFFF' })] })],
                }),
                new TableCell({
                  borders: cellBorder,
                  shading: { fill: primaryColor },
                  children: [new Paragraph({ children: [new TextRun({ text: 'Source Location', bold: true, color: 'FFFFFF' })] })],
                }),
                new TableCell({
                  borders: cellBorder,
                  shading: { fill: primaryColor },
                  children: [new Paragraph({ children: [new TextRun({ text: 'Extracted Fact / Snippet', bold: true, color: 'FFFFFF' })] })],
                }),
              ],
            }),
            ...report.evidenceAppendix.slice(0, 40).map(
              (ev) =>
                new TableRow({
                  children: [
                    new TableCell({
                      borders: cellBorder,
                      children: [
                        new Paragraph({ children: [new TextRun({ text: ev.id, bold: true, size: 16 })] }),
                        new Paragraph({ children: [new TextRun({ text: ev.category, color: '64748B', size: 16 })] }),
                      ],
                    }),
                    new TableCell({
                      borders: cellBorder,
                      children: [
                        new Paragraph({
                          children: [new TextRun({ text: `${ev.filePath} [L${ev.lineRange}]`, size: 16 })],
                        }),
                      ],
                    }),
                    new TableCell({
                      borders: cellBorder,
                      children: [
                        new Paragraph({ children: [new TextRun({ text: ev.description, size: 16 })] }),
                        ...(ev.sourceSnippet
                          ? [
                              new Paragraph({
                                children: [
                                  new TextRun({
                                    text: ev.sourceSnippet.slice(0, 200),
                                    font: 'Courier New',
                                    size: 14,
                                    color: '334155',
                                  }),
                                ],
                              }),
                            ]
                          : []),
                      ],
                    }),
                  ],
                })
            ),
          ],
        })
      );
    }

    const doc = new Document({
      sections: [
        {
          headers: {
            default: new Header({
              children: [
                new Paragraph({
                  children: [
                    new TextRun({
                      text: `RepoGenie Dossier — ${report.metadata.repoFullName}`,
                      size: 16,
                      color: '94A3B8',
                    }),
                  ],
                  alignment: AlignmentType.RIGHT,
                }),
              ],
            }),
          },
          footers: {
            default: new Footer({
              children: [
                new Paragraph({
                  children: [
                    new TextRun({ text: 'Page ', size: 16, color: '94A3B8' }),
                    new TextRun({ children: [PageNumber.CURRENT], size: 16, color: '94A3B8' }),
                    new TextRun({ text: ' of ', size: 16, color: '94A3B8' }),
                    new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 16, color: '94A3B8' }),
                  ],
                  alignment: AlignmentType.CENTER,
                }),
              ],
            }),
          },
          children: docChildren,
        },
      ],
    });

    return await Packer.toBuffer(doc);
  }
}
