/**
 * Deterministic Evidence & Citation Validation Layer
 * Rejects invented citation IDs, cross-repository leakage, and stale commit references.
 */

import { EvidenceIdentity } from '../evidence/identity.ts';
import type { EvidenceIndex, EvidenceRecord } from '../evidence/types.ts';

export interface CitationValidationSummary {
  totalClaimsChecked: number;
  totalCitationsChecked: number;
  validCitationsCount: number;
  rejectedCitationsCount: number;
  rejectionReasons: string[];
  resolvedEvidence: Record<string, EvidenceRecord>;
}

export class CitationValidator {
  /**
   * Validate a list of citation IDs against the authoritative EvidenceIndex for a commit.
   */
  static validateCitationList(
    citationIds: string[],
    index: EvidenceIndex,
    expectedContext: {
      repoFullName: string;
      commitSha: string;
    }
  ): {
    validIds: string[];
    rejectedIds: string[];
    reasons: string[];
    resolved: EvidenceRecord[];
  } {
    const validIds: string[] = [];
    const rejectedIds: string[] = [];
    const reasons: string[] = [];
    const resolved: EvidenceRecord[] = [];

    for (const rawId of citationIds) {
      const id = rawId.trim();
      if (!id) continue;

      const record = index.records[id];
      if (!record) {
        rejectedIds.push(id);
        reasons.push(`Citation "${id}" does not exist in evidence index for commit ${expectedContext.commitSha.slice(0, 7)}.`);
        continue;
      }

      // Check provenance
      const provenance = EvidenceIdentity.validateEvidenceProvenance(record, expectedContext);
      if (!provenance.valid) {
        rejectedIds.push(id);
        reasons.push(`Citation "${id}" failed provenance check: ${provenance.reason}`);
        continue;
      }

      validIds.push(id);
      resolved.push(record);
    }

    return {
      validIds,
      rejectedIds,
      reasons,
      resolved,
    };
  }

  /**
   * Deeply validate all citations across a generated intelligence report.
   */
  static auditReportCitations(
    report: {
      projectUnderstanding: { evidenceIds: string[] };
      architecture: { evidenceIds: string[] };
      components: Array<{ evidenceIds: string[]; name?: string }>;
      dataFlows: Array<{ evidenceIds: string[]; flowName?: string }>;
      apiSurface: Array<{ evidenceIds: string[]; method?: string; route?: string }>;
      dataLayer: { evidenceIds: string[] };
      dependencyAnalysis: { evidenceIds: string[] };
      engineeringPractices: { evidenceIds: string[] };
      securityReview: Array<{ evidenceIds: string[]; title?: string }>;
      maintainabilityDebt: Array<{ evidenceIds: string[] }>;
      improvementRoadmap: Array<{ evidenceIds: string[] }>;
    },
    index: EvidenceIndex,
    expectedContext: {
      repoFullName: string;
      commitSha: string;
    }
  ): CitationValidationSummary {
    const allCitations = new Set<string>();
    const rejectionReasons: string[] = [];
    const resolvedEvidence: Record<string, EvidenceRecord> = {};

    let totalClaims = 0;

    const auditList = (evidenceIds: string[], claimName: string) => {
      totalClaims++;
      for (const id of evidenceIds) {
        allCitations.add(id);
      }
      const val = this.validateCitationList(evidenceIds, index, expectedContext);
      for (const r of val.resolved) {
        resolvedEvidence[r.id] = r;
      }
      for (const reason of val.reasons) {
        rejectionReasons.push(`[${claimName}] ${reason}`);
      }
      // Mutate to retain only valid IDs
      evidenceIds.length = 0;
      evidenceIds.push(...val.validIds);
    };

    auditList(report.projectUnderstanding.evidenceIds, 'Project Understanding');
    auditList(report.architecture.evidenceIds, 'Architecture');
    report.components.forEach((c, i) => auditList(c.evidenceIds, `Component ${i + 1} (${c.name || 'unnamed'})`));
    report.dataFlows.forEach((d, i) => auditList(d.evidenceIds, `Data Flow ${i + 1} (${d.flowName || 'unnamed'})`));
    report.apiSurface.forEach((a, i) => auditList(a.evidenceIds, `API ${i + 1}: ${a.method || ''} ${a.route || ''}`));
    auditList(report.dataLayer.evidenceIds, 'Data Layer');
    auditList(report.dependencyAnalysis.evidenceIds, 'Dependencies');
    auditList(report.engineeringPractices.evidenceIds, 'Engineering Practices');
    report.securityReview.forEach((s, i) => auditList(s.evidenceIds, `Security Finding ${i + 1} (${s.title || 'unnamed'})`));
    report.maintainabilityDebt.forEach((m, i) => auditList(m.evidenceIds, `Maintainability Item ${i + 1}`));
    report.improvementRoadmap.forEach((r, i) => auditList(r.evidenceIds, `Recommendation ${i + 1}`));

    const totalCitations = allCitations.size;
    const validCount = Object.keys(resolvedEvidence).length;
    const rejectedCount = Math.max(0, totalCitations - validCount);

    return {
      totalClaimsChecked: totalClaims,
      totalCitationsChecked: totalCitations,
      validCitationsCount: validCount,
      rejectedCitationsCount: rejectedCount,
      rejectionReasons,
      resolvedEvidence,
    };
  }
}
