/**
 * Evidence Engine API Routes
 * POST /api/v1/evidence/index
 * GET  /api/v1/evidence/:snapshotId
 * POST /api/v1/evidence/search
 * GET  /api/v1/evidence/:snapshotId/:evidenceId
 */

import { Router } from 'express';
import { StaticAnalyzer } from '../analysis/staticAnalyzer.ts';
import { EvidenceExtractor } from '../evidence/evidenceExtractor.ts';
import { evidenceStore } from '../evidence/evidenceStore.ts';
import { EvidenceRetriever } from '../evidence/retrieval.ts';
import { snapshotService } from '../github/snapshotService.ts';

export const evidenceRouter = Router();

/**
 * POST /api/v1/evidence/index
 * Ingests repository if needed, runs static analysis, and builds the evidence index.
 */
evidenceRouter.post('/index', async (req, res, next) => {
  try {
    const { owner, repo, ref, forceRefresh } = req.body || {};
    if (!owner || !repo) {
      res.status(400).json({ success: false, error: 'Missing owner or repo', code: 'INVALID_REQUEST' });
      return;
    }

    const snapshot = await snapshotService.createSnapshot(owner, repo, ref, { forceRefresh });
    const snapshotId = `${snapshot.identity.fullName}@${snapshot.commitSha}`;

    // Check store cache unless forced
    if (!forceRefresh && evidenceStore.hasIndex(snapshotId)) {
      const existing = evidenceStore.getIndex(snapshotId)!;
      res.status(200).json({ success: true, cached: true, metadata: existing.metadata });
      return;
    }

    const profile = StaticAnalyzer.analyze(snapshot);
    const index = EvidenceExtractor.extractIndex(snapshot, profile);
    evidenceStore.saveIndex(index);

    res.status(200).json({
      success: true,
      cached: false,
      metadata: index.metadata,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/evidence/:snapshotId
 * Return index metadata and category counts for a snapshotId.
 */
evidenceRouter.get('/:snapshotId', (req, res, next) => {
  try {
    const { snapshotId } = req.params;
    const index = evidenceStore.getIndex(snapshotId);
    if (!index) {
      res.status(404).json({ success: false, error: 'Evidence index not found', code: 'INDEX_NOT_FOUND' });
      return;
    }

    res.status(200).json({
      success: true,
      metadata: index.metadata,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/evidence/search
 * Search evidence and source chunks using lexical BM25 ranking.
 */
evidenceRouter.post('/search', (req, res, next) => {
  try {
    const { snapshotId, query, categories, filePathPrefix, symbolName, limit } = req.body || {};
    if (!snapshotId || !query) {
      res.status(400).json({
        success: false,
        error: 'Missing required parameters: snapshotId and query',
        code: 'INVALID_REQUEST',
      });
      return;
    }

    const index = evidenceStore.getIndex(snapshotId);
    if (!index) {
      res.status(404).json({
        success: false,
        error: `Evidence index for "${snapshotId}" not found. Index the repository first.`,
        code: 'INDEX_NOT_FOUND',
      });
      return;
    }

    const scoredEvidence = EvidenceRetriever.searchEvidence(index, {
      query,
      categories,
      filePathPrefix,
      symbolName,
      limit: limit || 15,
    });

    const scoredChunks = EvidenceRetriever.searchChunks(index, {
      query,
      filePathPrefix,
      symbolName,
      limit: 6,
    });

    res.status(200).json({
      success: true,
      totalEvidenceMatches: scoredEvidence.length,
      totalChunkMatches: scoredChunks.length,
      evidence: scoredEvidence,
      chunks: scoredChunks,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/evidence/:snapshotId/:evidenceId
 * Retrieve a specific evidence record by ID.
 */
evidenceRouter.get('/:snapshotId/:evidenceId', (req, res, next) => {
  try {
    const { snapshotId, evidenceId } = req.params;
    const index = evidenceStore.getIndex(snapshotId);
    if (!index) {
      res.status(404).json({ success: false, error: 'Evidence index not found', code: 'INDEX_NOT_FOUND' });
      return;
    }

    const record = index.records[evidenceId];
    if (!record) {
      res.status(404).json({ success: false, error: `Evidence record "${evidenceId}" not found`, code: 'EVIDENCE_NOT_FOUND' });
      return;
    }

    res.status(200).json({ success: true, evidence: record });
  } catch (err) {
    next(err);
  }
});
