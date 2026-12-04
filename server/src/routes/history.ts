/**
 * History & Snapshot Management Routes
 * GET    /api/v1/history/analyses
 * GET    /api/v1/history/snapshots
 * DELETE /api/v1/history/cache
 */

import { existsSync, readdirSync, readFileSync, unlinkSync } from 'fs';
import { join } from 'path';
import { Router } from 'express';
import { getEvidenceCacheDir, getJobsCacheDir } from '../config/cachePath.ts';
import { jobManager } from '../intelligence/jobManager.ts';

export const historyRouter = Router();

interface AnalysisItem {
  analysisId: string;
  snapshotId: string;
  repoFullName: string;
  commitSha: string;
  status: string;
  currentStage: string;
  percentComplete: number;
  createdAt: string;
  updatedAt: string;
  hasResult: boolean;
}

interface SnapshotItem {
  snapshotId: string;
  repoFullName: string;
  commitSha: string;
  totalRecords: number;
  extractedAt: string;
  categoryCounts?: Record<string, number>;
}

/**
 * GET /api/v1/history/analyses
 * Returns all historical analysis jobs stored locally.
 */
historyRouter.get('/analyses', (_req, res) => {
  try {
    const jobsDir = getJobsCacheDir();
    if (!existsSync(jobsDir)) {
      res.status(200).json({ success: true, count: 0, analyses: [] });
      return;
    }

    const files = readdirSync(jobsDir).filter((f) => f.endsWith('.json'));
    const analyses: AnalysisItem[] = [];

    for (const file of files) {
      try {
        const content = readFileSync(join(jobsDir, file), 'utf-8');
        const parsed = JSON.parse(content);
        analyses.push({
          analysisId: parsed.analysisId,
          snapshotId: parsed.snapshotId,
          repoFullName: parsed.repoFullName,
          commitSha: parsed.commitSha,
          status: parsed.status,
          currentStage: parsed.currentStage,
          percentComplete: parsed.percentComplete,
          createdAt: parsed.createdAt,
          updatedAt: parsed.updatedAt,
          hasResult: !!parsed.result,
        });
      } catch {
        // Ignore unparseable job files
      }
    }

    // Sort newest first
    analyses.sort((a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime());

    res.status(200).json({
      success: true,
      count: analyses.length,
      analyses,
    });
  } catch (err: unknown) {
    const error = err instanceof Error ? err.message : String(err);
    res.status(500).json({
      success: false,
      error,
    });
  }
});

/**
 * GET /api/v1/history/snapshots
 * Returns all local repository snapshots/evidence indexes stored in cache.
 */
historyRouter.get('/snapshots', (_req, res) => {
  try {
    const evidenceDir = getEvidenceCacheDir();
    if (!existsSync(evidenceDir)) {
      res.status(200).json({ success: true, count: 0, snapshots: [] });
      return;
    }

    const files = readdirSync(evidenceDir).filter((f) => f.endsWith('.json'));
    const snapshots: SnapshotItem[] = [];

    for (const file of files) {
      try {
        const content = readFileSync(join(evidenceDir, file), 'utf-8');
        const parsed = JSON.parse(content);
        if (parsed.metadata) {
          snapshots.push({
            snapshotId: parsed.metadata.snapshotId,
            repoFullName: parsed.metadata.repoFullName,
            commitSha: parsed.metadata.commitSha,
            totalRecords: parsed.metadata.totalRecords,
            extractedAt: parsed.metadata.extractedAt || parsed.metadata.indexedAt || new Date().toISOString(),
            categoryCounts: parsed.metadata.categoryCounts || parsed.metadata.categoriesCount,
          });
        }
      } catch {
        // Ignore malformed files
      }
    }

    snapshots.sort((a, b) => new Date(b.extractedAt).getTime() - new Date(a.extractedAt).getTime());

    res.status(200).json({
      success: true,
      count: snapshots.length,
      snapshots,
    });
  } catch (err: unknown) {
    const error = err instanceof Error ? err.message : String(err);
    res.status(500).json({
      success: false,
      error,
    });
  }
});

/**
 * DELETE /api/v1/history/cache
 * Safely purge local cache directories without deleting non-cache data.
 */
historyRouter.delete('/cache', (_req, res) => {
  try {
    let deletedCount = 0;

    const purgeDir = (dir: string) => {
      if (existsSync(dir)) {
        const files = readdirSync(dir);
        for (const file of files) {
          if (file.endsWith('.json') || file.endsWith('.tmp')) {
            const fullPath = join(dir, file);
            unlinkSync(fullPath);
            deletedCount++;
          }
        }
      }
    };

    purgeDir(getJobsCacheDir());
    purgeDir(getEvidenceCacheDir());
    jobManager.clearMemoryCache();

    res.status(200).json({
      success: true,
      message: `Successfully purged ${deletedCount} cache artifacts from local disk.`,
      deletedCount,
    });
  } catch (err: unknown) {
    const error = err instanceof Error ? err.message : String(err);
    res.status(500).json({
      success: false,
      error,
    });
  }
});
