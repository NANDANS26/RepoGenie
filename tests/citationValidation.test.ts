import { describe, expect, it } from 'vitest';
import { CitationValidator } from '../server/src/intelligence/citationValidator.ts';
import type { EvidenceIndex } from '../server/src/evidence/types.ts';

describe('CitationValidator', () => {
  const commitSha = 'c3224ee111111111111111111111111111111111';
  const repoFullName = 'NANDANS26/RepoGenie';

  const mockIndex: EvidenceIndex = {
    metadata: {
      snapshotId: `${repoFullName}@${commitSha}`,
      commitSha,
      repoFullName,
      totalRecords: 2,
      totalChunks: 0,
      categoriesCount: { MANIFEST_FACT: 2 },
      indexedAt: '2026-11-18T00:00:00Z',
      extractionVersion: '2.0.0',
    },
    records: {
      ev_valid_1: {
        id: 'ev_valid_1',
        repoFullName,
        snapshotId: `${repoFullName}@${commitSha}`,
        commitSha,
        filePath: 'package.json',
        fileBlobSha: 'sha1',
        contentHash: 'hash1',
        startLine: 12,
        endLine: 12,
        category: 'MANIFEST_FACT',
        extractionMethod: 'manifest_parser',
        sourceSnippet: 'react: "^19.0.0"',
        description: 'React library declaration',
        confidence: 'verified',
        timestamp: '2026-11-18T00:00:00Z',
        extractionVersion: '2.0.0',
      },
      ev_stale_commit: {
        id: 'ev_stale_commit',
        repoFullName,
        snapshotId: `${repoFullName}@oldCommit`,
        commitSha: 'oldCommitSha00000000000000000000000000',
        filePath: 'package.json',
        fileBlobSha: 'sha2',
        contentHash: 'hash2',
        startLine: 15,
        endLine: 15,
        category: 'MANIFEST_FACT',
        extractionMethod: 'manifest_parser',
        sourceSnippet: 'vue: "^3.0.0"',
        description: 'Vue library from older commit',
        confidence: 'verified',
        timestamp: '2026-11-18T00:00:00Z',
        extractionVersion: '2.0.0',
      },
    },
    chunks: [],
  };

  it('accepts valid citations matching active snapshot and commit', () => {
    const result = CitationValidator.validateCitationList(['ev_valid_1'], mockIndex, {
      repoFullName,
      commitSha,
    });

    expect(result.validIds).toEqual(['ev_valid_1']);
    expect(result.rejectedIds.length).toBe(0);
    expect(result.resolved.length).toBe(1);
    expect(result.resolved[0].filePath).toBe('package.json');
  });

  it('rejects invented citations that do not exist in the index', () => {
    const result = CitationValidator.validateCitationList(['ev_hallucinated_999'], mockIndex, {
      repoFullName,
      commitSha,
    });

    expect(result.validIds.length).toBe(0);
    expect(result.rejectedIds).toContain('ev_hallucinated_999');
    expect(result.reasons[0]).toContain('does not exist in evidence index');
  });

  it('rejects citations from older or mismatched commit SHAs', () => {
    const result = CitationValidator.validateCitationList(['ev_stale_commit'], mockIndex, {
      repoFullName,
      commitSha,
    });

    expect(result.validIds.length).toBe(0);
    expect(result.rejectedIds).toContain('ev_stale_commit');
    expect(result.reasons[0]).toContain('Commit SHA drift');
  });

  it('performs complete report audit and strips invalid citations from claims', () => {
    const mockReport = {
      projectUnderstanding: { evidenceIds: ['ev_valid_1', 'ev_fake_id'] },
      architecture: { evidenceIds: ['ev_stale_commit'] },
      components: [],
      dataFlows: [],
      apiSurface: [],
      dataLayer: { evidenceIds: [] },
      dependencyAnalysis: { evidenceIds: ['ev_valid_1'] },
      engineeringPractices: { evidenceIds: [] },
      securityReview: [],
      maintainabilityDebt: [],
      improvementRoadmap: [],
    };

    const audit = CitationValidator.auditReportCitations(mockReport, mockIndex, {
      repoFullName,
      commitSha,
    });

    expect(audit.validCitationsCount).toBe(1);
    expect(audit.rejectedCitationsCount).toBe(2); // ev_fake_id and ev_stale_commit
    expect(mockReport.projectUnderstanding.evidenceIds).toEqual(['ev_valid_1']);
    expect(mockReport.architecture.evidenceIds).toEqual([]);
    expect(audit.rejectionReasons.length).toBeGreaterThan(0);
  });
});
