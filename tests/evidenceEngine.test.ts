import { describe, expect, it } from 'vitest';
import { SourceChunker } from '../server/src/evidence/chunker.ts';
import { EvidenceIdentity } from '../server/src/evidence/identity.ts';
import { EvidenceRetriever } from '../server/src/evidence/retrieval.ts';
import type { EvidenceIndex, EvidenceRecord } from '../server/src/evidence/types.ts';
import type { SelectedSourceFile } from '../server/src/github/types.ts';

describe('Evidence Engine & Retrieval', () => {
  describe('EvidenceIdentity', () => {
    it('generates deterministic evidence IDs from inputs without Math.random()', () => {
      const id1 = EvidenceIdentity.generateEvidenceId({
        repoFullName: 'NANDANS26/RepoGenie',
        commitSha: 'c3224ee111111111111111111111111111111111',
        filePath: 'src/App.tsx',
        startLine: 1,
        endLine: 25,
        category: 'DIRECT_FACT',
        contentHash: 'abc123hash',
      });

      const id2 = EvidenceIdentity.generateEvidenceId({
        repoFullName: 'NANDANS26/RepoGenie',
        commitSha: 'c3224ee111111111111111111111111111111111',
        filePath: 'src/App.tsx',
        startLine: 1,
        endLine: 25,
        category: 'DIRECT_FACT',
        contentHash: 'abc123hash',
      });

      expect(id1).toBe(id2);
      expect(id1.startsWith('ev_direct_fact_')).toBe(true);
    });

    it('changes ID deterministically when line numbers, commit, or content change', () => {
      const idA = EvidenceIdentity.generateEvidenceId({
        repoFullName: 'NANDANS26/RepoGenie',
        commitSha: 'c3224ee111111111111111111111111111111111',
        filePath: 'src/App.tsx',
        startLine: 1,
        endLine: 25,
        category: 'DIRECT_FACT',
        contentHash: 'hashA',
      });

      const idB = EvidenceIdentity.generateEvidenceId({
        repoFullName: 'NANDANS26/RepoGenie',
        commitSha: 'c3224ee111111111111111111111111111111111',
        filePath: 'src/App.tsx',
        startLine: 1,
        endLine: 50, // Line range changed
        category: 'DIRECT_FACT',
        contentHash: 'hashA',
      });

      expect(idA).not.toBe(idB);
    });

    it('enforces provenance and rejects mismatched repository or commit', () => {
      const mockRecord: EvidenceRecord = {
        id: 'ev_123',
        repoFullName: 'NANDANS26/RepoGenie',
        snapshotId: 'NANDANS26/RepoGenie@c3224ee',
        commitSha: 'c3224ee111111111111111111111111111111111',
        filePath: 'package.json',
        fileBlobSha: 'sha1',
        contentHash: 'hash',
        startLine: 10,
        endLine: 15,
        category: 'MANIFEST_FACT',
        extractionMethod: 'manifest_parser',
        sourceSnippet: 'express: "^4.21.0"',
        description: 'Express dependency',
        confidence: 'verified',
        timestamp: '2026-11-18T00:00:00Z',
        extractionVersion: '2.0.0',
      };

      // Valid provenance
      const valid = EvidenceIdentity.validateEvidenceProvenance(mockRecord, {
        repoFullName: 'NANDANS26/RepoGenie',
        commitSha: 'c3224ee111111111111111111111111111111111',
      });
      expect(valid.valid).toBe(true);

      // Mismatched commit
      const invalidCommit = EvidenceIdentity.validateEvidenceProvenance(mockRecord, {
        repoFullName: 'NANDANS26/RepoGenie',
        commitSha: 'differentCommitSha999999999999999999999',
      });
      expect(invalidCommit.valid).toBe(false);
      expect(invalidCommit.reason).toContain('Commit SHA drift');

      // Mismatched repo
      const invalidRepo = EvidenceIdentity.validateEvidenceProvenance(mockRecord, {
        repoFullName: 'OtherUser/OtherRepo',
        commitSha: 'c3224ee111111111111111111111111111111111',
      });
      expect(invalidRepo.valid).toBe(false);
      expect(invalidRepo.reason).toContain('Cross-repository evidence mismatch');
    });
  });

  describe('SourceChunker', () => {
    it('chunks files without line drift across Unix and Windows line endings', () => {
      const unixContent = 'import React from "react";\n\nexport function Component() {\n  return <div>Hello</div>;\n}';
      const winContent = 'import React from "react";\r\n\r\nexport function Component() {\r\n  return <div>Hello</div>;\r\n}';

      const fileUnix: SelectedSourceFile = {
        path: 'src/Component.tsx',
        sha: 'sha1',
        size: unixContent.length,
        category: 'source',
        content: unixContent,
        isTruncated: false,
        redactionsCount: 0,
      };

      const fileWin: SelectedSourceFile = {
        path: 'src/Component.tsx',
        sha: 'sha2',
        size: winContent.length,
        category: 'source',
        content: winContent,
        isTruncated: false,
        redactionsCount: 0,
      };

      const chunksUnix = SourceChunker.chunkFile(fileUnix, 'commit1');
      const chunksWin = SourceChunker.chunkFile(fileWin, 'commit1');

      expect(chunksUnix.length).toBe(1);
      expect(chunksWin.length).toBe(1);
      expect(chunksUnix[0].startLine).toBe(1);
      expect(chunksUnix[0].endLine).toBe(5);
      expect(chunksWin[0].startLine).toBe(1);
      expect(chunksWin[0].endLine).toBe(5);
    });
  });

  describe('EvidenceRetriever (BM25)', () => {
    it('ranks exact symbol and path matches higher than general term matches', () => {
      const mockIndex: EvidenceIndex = {
        metadata: {
          snapshotId: 'NANDANS26/RepoGenie@c3224ee',
          commitSha: 'c3224ee',
          repoFullName: 'NANDANS26/RepoGenie',
          totalRecords: 2,
          totalChunks: 2,
          categoriesCount: { MANIFEST_FACT: 1, ROUTE_FACT: 1 },
          indexedAt: '2026-11-18T00:00:00Z',
          extractionVersion: '2.0.0',
        },
        records: {
          ev_1: {
            id: 'ev_1',
            repoFullName: 'NANDANS26/RepoGenie',
            snapshotId: 'NANDANS26/RepoGenie@c3224ee',
            commitSha: 'c3224ee',
            filePath: 'server/routes/auth.ts',
            fileBlobSha: 'sha_auth',
            contentHash: 'hash1',
            startLine: 15,
            endLine: 20,
            category: 'ROUTE_FACT',
            extractionMethod: 'pattern_match',
            sourceSnippet: 'router.post("/login", authenticateUser)',
            description: 'User login authentication route',
            confidence: 'verified',
            timestamp: '2026-11-18T00:00:00Z',
            extractionVersion: '2.0.0',
          },
          ev_2: {
            id: 'ev_2',
            repoFullName: 'NANDANS26/RepoGenie',
            snapshotId: 'NANDANS26/RepoGenie@c3224ee',
            commitSha: 'c3224ee',
            filePath: 'README.md',
            fileBlobSha: 'sha_rm',
            contentHash: 'hash2',
            startLine: 5,
            endLine: 10,
            category: 'DIRECT_FACT',
            extractionMethod: 'classifier',
            sourceSnippet: 'Login and registration is supported.',
            description: 'Authentication mentioned in documentation',
            confidence: 'inferred',
            timestamp: '2026-11-18T00:00:00Z',
            extractionVersion: '2.0.0',
          },
        },
        chunks: [],
      };

      const results = EvidenceRetriever.searchEvidence(mockIndex, {
        query: 'where is the login authentication route defined?',
        symbolName: 'authenticateUser',
      });

      expect(results.length).toBeGreaterThan(0);
      expect(results[0].evidence.id).toBe('ev_1'); // Route fact with symbol match wins
      expect(results[0].score).toBeGreaterThan(results[1]?.score || 0);
    });
  });
});
