/**
 * Report Studio API Client
 */

import { apiRequest } from './apiClient';

export interface ReportCustomization {
  title: string;
  subtitle: string;
  author?: string;
  organization?: string;
  profile: 'executive' | 'technical_deep_dive' | 'architecture_review' | 'security_reliability' | 'complete_dossier';
  theme: 'slate' | 'navy' | 'dark' | 'minimal';
  accentColor: string;
  includeExecutiveSummary: boolean;
  includeTableOfContents: boolean;
  includeArchitectureDiagram: boolean;
  includeApiInventory: boolean;
  includeSecurityReview: boolean;
  includeMetricsCharts: boolean;
  includeEvidenceAppendix: boolean;
  customSections?: Array<{ id: string; title: string; content: string }>;
}

export interface ReportProfileInfo {
  id: string;
  name: string;
  description: string;
  targetAudience: string;
  sectionsIncluded: string[];
  defaultCustomization: Partial<ReportCustomization>;
}

export interface ReportTemplatesResponse {
  success: boolean;
  profiles: ReportProfileInfo[];
  themes: Array<{ id: string; name: string; primaryColor: string; accentColor: string }>;
  defaultCustomization: ReportCustomization;
}

export async function getReportTemplates(): Promise<ReportTemplatesResponse> {
  return await apiRequest<ReportTemplatesResponse>('/api/v1/reports/templates');
}

export async function buildCanonicalReport(params: {
  analysisId?: string;
  report?: Record<string, unknown>;
  customization?: Partial<ReportCustomization>;
}): Promise<{ success: boolean; report: Record<string, unknown> }> {
  return await apiRequest<{ success: boolean; report: Record<string, unknown> }>('/api/v1/reports/build', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function downloadReportExport(
  format: 'pdf' | 'docx' | 'pptx' | 'json' | 'md',
  params: {
    analysisId?: string;
    report?: Record<string, unknown>;
    customization?: Partial<ReportCustomization>;
  }
): Promise<void> {
  const res = await fetch(`/api/v1/reports/export/${format}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(params),
  });

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.error || `Export failed with status ${res.status}`);
  }

  const blob = await res.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;

  // Extract filename from header or default
  const disposition = res.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="?([^"]+)"?/);
  const filename = match ? match[1] : `repogenie-report.${format}`;

  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.URL.revokeObjectURL(url);
}
