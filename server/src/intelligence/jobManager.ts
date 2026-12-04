/**
 * Analysis Job Manager
 * Tracks long-running repository analysis tasks, stage transitions, and execution progress.
 * Respects REPOGENIE_CACHE_DIR to keep test & benchmark artifacts isolated from production cache.
 */

import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'fs';
import { join } from 'path';
import { getJobsCacheDir } from '../config/cachePath.ts';
import type { AnalysisJob, JobStage, RepositoryIntelligenceReport } from './types.ts';

export class JobManager {
  private jobs = new Map<string, AnalysisJob>();
  private customRoot?: string;

  constructor(customRoot?: string) {
    this.customRoot = customRoot;
  }

  private getJobsDir(): string {
    const dir = getJobsCacheDir(this.customRoot);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
    return dir;
  }

  createJob(params: {
    analysisId: string;
    snapshotId: string;
    repoFullName: string;
    commitSha: string;
  }): AnalysisJob {
    const now = new Date().toISOString();
    const job: AnalysisJob = {
      analysisId: params.analysisId,
      snapshotId: params.snapshotId,
      repoFullName: params.repoFullName,
      commitSha: params.commitSha,
      status: 'queued',
      currentStage: 'SNAPSHOT_VALIDATION',
      percentComplete: 0,
      createdAt: now,
      updatedAt: now,
    };

    this.jobs.set(params.analysisId, job);
    this.persistJob(job);
    return job;
  }

  updateStage(analysisId: string, stage: JobStage, percent: number): void {
    const job = this.getJob(analysisId);
    if (!job) return;

    job.currentStage = stage;
    job.percentComplete = percent;
    job.status = stage === 'COMPLETED' ? 'completed' : stage === 'FAILED' ? 'failed' : 'running';
    job.updatedAt = new Date().toISOString();

    this.persistJob(job);
  }

  completeJob(analysisId: string, report: RepositoryIntelligenceReport): void {
    const job = this.getJob(analysisId);
    if (!job) return;

    job.status = report.status === 'PARTIAL' ? 'partial' : 'completed';
    job.currentStage = 'COMPLETED';
    job.percentComplete = 100;
    job.result = report;
    job.updatedAt = new Date().toISOString();

    this.persistJob(job);
  }

  failJob(analysisId: string, error: string): void {
    const job = this.getJob(analysisId);
    if (!job) return;

    job.status = 'failed';
    job.currentStage = 'FAILED';
    job.error = error;
    job.updatedAt = new Date().toISOString();

    this.persistJob(job);
  }

  getJob(analysisId: string): AnalysisJob | null {
    const filePath = join(this.getJobsDir(), `${analysisId.replace(/[^a-zA-Z0-9_.-]/g, '_')}.json`);
    if (this.jobs.has(analysisId)) {
      const memJob = this.jobs.get(analysisId)!;
      // Only return cached memory copy if it matches current cache dir or hasn't been invalidated externally
      if (existsSync(filePath)) {
        return memJob;
      }
    }

    if (existsSync(filePath)) {
      try {
        const content = readFileSync(filePath, 'utf-8');
        const parsed = JSON.parse(content) as AnalysisJob;
        this.jobs.set(analysisId, parsed);
        return parsed;
      } catch {
        return null;
      }
    }

    return null;
  }

  clearMemoryCache(): void {
    this.jobs.clear();
  }

  private persistJob(job: AnalysisJob): void {
    const filePath = join(this.getJobsDir(), `${job.analysisId.replace(/[^a-zA-Z0-9_.-]/g, '_')}.json`);
    const tempPath = `${filePath}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
    try {
      writeFileSync(tempPath, JSON.stringify(job, null, 2), 'utf-8');
      renameSync(tempPath, filePath);
    } catch (err) {
      try {
        if (existsSync(tempPath)) unlinkSync(tempPath);
      } catch {
        // Ignore cleanup failure
      }
      console.warn(`Failed to persist job ${job.analysisId}:`, err);
    }
  }
}

export const jobManager = new JobManager();
