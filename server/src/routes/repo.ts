/**
 * Repository Ingestion and Deterministic Static Analysis Routes
 */

import { Router } from 'express';
import { StaticAnalyzer } from '../analysis/staticAnalyzer.ts';
import { GitHubClient } from '../github/githubClient.ts';
import { snapshotService } from '../github/snapshotService.ts';

export const repoRouter = Router();
const githubClient = new GitHubClient();

/**
 * GET /api/v1/repo/user/:username
 * Fetch user repositories with pagination (solves 100-repo limit).
 */
repoRouter.get('/user/:username', async (req, res, next) => {
  try {
    const { username } = req.params;
    if (!username) {
      res.status(400).json({ success: false, error: 'Username is required', code: 'INVALID_REQUEST' });
      return;
    }
    const repos = await githubClient.getUserRepositories(username);
    res.status(200).json({ success: true, count: repos.length, repositories: repos });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/repo/snapshot
 * Pin commit SHA and ingest repository tree with secret scanning.
 */
repoRouter.post('/snapshot', async (req, res, next) => {
  try {
    const { owner, repo, ref, forceRefresh } = req.body || {};
    if (!owner || !repo) {
      res.status(400).json({
        success: false,
        error: 'Missing required fields: owner and repo',
        code: 'INVALID_REQUEST',
      });
      return;
    }

    const snapshot = await snapshotService.createSnapshot(owner, repo, ref, { forceRefresh });
    res.status(200).json({ success: true, snapshot });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/repo/analyze
 * Ingest snapshot and perform full deterministic static analysis.
 */
repoRouter.post('/analyze', async (req, res, next) => {
  try {
    const { owner, repo, ref, forceRefresh } = req.body || {};
    if (!owner || !repo) {
      res.status(400).json({
        success: false,
        error: 'Missing required fields: owner and repo',
        code: 'INVALID_REQUEST',
      });
      return;
    }

    const snapshot = await snapshotService.createSnapshot(owner, repo, ref, { forceRefresh });
    const profile = StaticAnalyzer.analyze(snapshot);

    res.status(200).json({
      success: true,
      profile,
      snapshotMetadata: {
        commitSha: snapshot.commitSha,
        ingestedAt: snapshot.ingestedAt,
        selectedFilesCount: snapshot.statistics.selectedFilesCount,
        totalFilesDiscovered: snapshot.statistics.totalFiles,
        warnings: snapshot.warnings,
      },
    });
  } catch (err) {
    next(err);
  }
});
