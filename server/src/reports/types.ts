/**
 * Canonical Report Model & Document Automation Types
 * Single authoritative schema driving PDF, DOCX, and PPTX exports.
 */

import type { EvidenceCategory } from '../evidence/types.ts';

export type ReportProfile =
  | 'executive'
  | 'technical_deep_dive'
  | 'architecture_review'
  | 'security_reliability'
  | 'complete_dossier';

export type ReportTheme = 'slate' | 'navy' | 'dark' | 'minimal';

export interface ReportCustomization {
  title: string;
  subtitle: string;
  author?: string;
  organization?: string;
  profile: ReportProfile;
  theme: ReportTheme;
  accentColor: string;
  includeExecutiveSummary: boolean;
  includeTableOfContents: boolean;
  includeArchitectureDiagram: boolean;
  includeApiInventory: boolean;
  includeSecurityReview: boolean;
  includeMetricsCharts: boolean;
  includeEvidenceAppendix: boolean;
  customSections?: Array<{
    id: string;
    title: string;
    content: string;
  }>;
}

export interface MetricChartData {
  chartId: string;
  title: string;
  description: string;
  chartType: 'bar' | 'doughnut' | 'horizontal_bar';
  labels: string[];
  values: number[];
  unit: string;
  measurementMethod: string;
}

export interface ArchitectureDiagramNode {
  id: string;
  label: string;
  type: 'frontend' | 'backend' | 'api' | 'database' | 'external' | 'config';
  details?: string;
}

export interface ArchitectureDiagramEdge {
  from: string;
  to: string;
  label: string;
  observed: boolean; // true if observed in code, false if inferred
}

export interface ArchitectureDiagramData {
  title: string;
  nodes: ArchitectureDiagramNode[];
  edges: ArchitectureDiagramEdge[];
  mermaidDefinition: string;
}

export interface CanonicalReportSection {
  id: string;
  title: string;
  lead?: string;
  paragraphs: string[];
  bullets?: string[];
  table?: {
    headers: string[];
    rows: string[][];
  };
  evidenceCitations?: Array<{
    claimText: string;
    evidenceId: string;
    filePath: string;
    lineRange: string;
    snippet?: string;
  }>;
}

export interface CanonicalReport {
  metadata: {
    reportId: string;
    generatedAt: string;
    version: string;
    profile: ReportProfile;
    repoFullName: string;
    defaultBranch: string;
    commitSha: string;
    analysisId: string;
    modelUsed: string;
    customization: ReportCustomization;
  };
  executiveSummary: {
    overview: string;
    keyHighlights: string[];
    primaryTechnologies: string[];
    riskPosture: 'low' | 'moderate' | 'elevated' | 'critical';
    topRisks: string[];
    topRecommendations: string[];
  };
  projectOverview: {
    purpose: string;
    measuredFilesCount: number;
    totalDiscoveredFiles?: number;
    isPartialScan?: boolean;
    totalPhysicalLines: number;
    primaryLanguage: string;
    ecosystems: string[];
    license?: string;
  };
  architecture: {
    patternName: string;
    frontendArchitecture?: string;
    moduleBoundaries: string[];
    couplingPoints: string[];
    diagram: ArchitectureDiagramData;
  };
  apiSurface: {
    totalEndpoints: number;
    endpoints: Array<{
      method: string;
      route: string;
      handler?: string;
      filePath: string;
      line: number;
    }>;
  };
  dataLayer: {
    databaseUsed: boolean;
    ormLibrary?: string;
    schemasFound: string[];
    description: string;
  };
  dependencies: {
    totalCount: number;
    directCount: number;
    manifests: string[];
    keyDependencies: Array<{
      name: string;
      version: string;
      category: 'framework' | 'library' | 'tool' | 'dev';
    }>;
  };
  engineeringPractices: {
    testFrameworks: string[];
    hasTests: boolean;
    ciWorkflows: string[];
    hasContainerization: boolean;
    lintersAndFormatters: string[];
  };
  risksAndSecurity: {
    totalFindings: number;
    findings: Array<{
      id: string;
      title: string;
      severity: 'low' | 'medium' | 'high' | 'critical';
      category: string;
      description: string;
      evidenceId?: string;
      remediation: string;
    }>;
  };
  charts: MetricChartData[];
  customSections: CanonicalReportSection[];
  limitationsAndUnknowns: string[];
  evidenceAppendix: Array<{
    id: string;
    category: EvidenceCategory;
    filePath: string;
    lineRange: string;
    description: string;
    sourceSnippet: string;
    confidence: string;
  }>;
}
