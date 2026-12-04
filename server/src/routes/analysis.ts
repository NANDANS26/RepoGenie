/**
 * Repository Intelligence & Grounded Q&A Routes
 * POST /api/v1/analysis
 * GET  /api/v1/analysis/:analysisId
 * GET  /api/v1/analysis/:analysisId/result
 * GET  /api/v1/analysis/:analysisId/evidence
 * POST /api/v1/analysis/:analysisId/questions
 * GET  /api/v1/analysis/:analysisId/questions/:questionId
 */

import { Router } from 'express';
import { evidenceStore } from '../evidence/evidenceStore.ts';
import { jobManager } from '../intelligence/jobManager.ts';
import { IntelligenceOrchestrator } from '../intelligence/orchestrator.ts';
import { GroundedQAEngine } from '../intelligence/qaEngine.ts';

export const analysisRouter = Router();

/**
 * POST /api/v1/analysis
 * Start multi-stage repository analysis job.
 */
analysisRouter.post('/', async (req, res, next) => {
  try {
    const { owner, repo, ref, forceRefresh } = req.body || {};
    if (!owner || !repo) {
      res.status(400).json({
        success: false,
        error: 'Missing required parameters: owner and repo',
        code: 'INVALID_REQUEST',
      });
      return;
    }

    const { analysisId, report } = await IntelligenceOrchestrator.runAnalysis({
      owner,
      repo,
      ref,
      forceRefresh,
    });

    res.status(200).json({
      success: true,
      analysisId,
      status: report.status,
      report,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/analysis/:analysisId
 * Return current stage, progress percentage, and status for an analysis job.
 */
analysisRouter.get('/:analysisId', (req, res, next) => {
  try {
    const { analysisId } = req.params;
    const job = jobManager.getJob(analysisId);
    if (!job) {
      res.status(404).json({ success: false, error: 'Analysis job not found', code: 'JOB_NOT_FOUND' });
      return;
    }

    res.status(200).json({
      success: true,
      job: {
        analysisId: job.analysisId,
        snapshotId: job.snapshotId,
        status: job.status,
        currentStage: job.currentStage,
        percentComplete: job.percentComplete,
        error: job.error,
        updatedAt: job.updatedAt,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/analysis/:analysisId/result
 * Return the completed, citation-validated intelligence report.
 */
analysisRouter.get('/:analysisId/result', (req, res, next) => {
  try {
    const { analysisId } = req.params;
    const job = jobManager.getJob(analysisId);
    if (!job) {
      res.status(404).json({ success: false, error: 'Analysis job not found', code: 'JOB_NOT_FOUND' });
      return;
    }
    if (!job.result) {
      res.status(400).json({
        success: false,
        error: `Analysis job is currently ${job.status} at stage ${job.currentStage}.`,
        code: 'JOB_NOT_COMPLETE',
      });
      return;
    }

    res.status(200).json({
      success: true,
      report: job.result,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/analysis/:analysisId/evidence
 * Return verified evidence records from the snapshot index and cited evidence map.
 */
analysisRouter.get('/:analysisId/evidence', (req, res, next) => {
  try {
    const { analysisId } = req.params;
    const job = jobManager.getJob(analysisId);
    if (!job || !job.result) {
      res.status(404).json({ success: false, error: 'Analysis or evidence not found', code: 'JOB_NOT_FOUND' });
      return;
    }

    const index = evidenceStore.getIndex(job.snapshotId);
    const fullEvidence = index?.records && Object.keys(index.records).length > 0
      ? index.records
      : job.result.allCitedEvidence;

    res.status(200).json({
      success: true,
      evidence: fullEvidence,
      citedEvidence: job.result.allCitedEvidence,
      totalCount: Object.keys(fullEvidence).length,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/analysis/:analysisId/questions
 * Ask a grounded technical question about the analysed repository.
 */
analysisRouter.post('/:analysisId/questions', async (req, res, next) => {
  try {
    const { analysisId } = req.params;
    const { question } = req.body || {};

    if (!question || typeof question !== 'string' || question.trim().length === 0) {
      res.status(400).json({
        success: false,
        error: 'Question is required',
        code: 'INVALID_REQUEST',
      });
      return;
    }

    const job = jobManager.getJob(analysisId);
    if (!job) {
      res.status(404).json({ success: false, error: 'Analysis job not found', code: 'JOB_NOT_FOUND' });
      return;
    }

    const result = await GroundedQAEngine.answerQuestion({
      analysisId,
      snapshotId: job.snapshotId,
      repoFullName: job.repoFullName,
      commitSha: job.commitSha,
      question: question.trim(),
    });

    res.status(200).json({
      success: true,
      result,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/analysis/:analysisId/questions/:questionId
 * Retrieve previous grounded question result.
 */
analysisRouter.get('/:analysisId/questions/:questionId', (req, res, next) => {
  try {
    const { questionId } = req.params;
    const result = GroundedQAEngine.getQuestionResult(questionId);
    if (!result) {
      res.status(404).json({ success: false, error: 'Question result not found', code: 'QUESTION_NOT_FOUND' });
      return;
    }

    res.status(200).json({ success: true, result });
  } catch (err) {
    next(err);
  }
});
