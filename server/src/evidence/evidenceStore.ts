/**
 * Persistent Local Evidence Store
 * Atomic JSON disk persistence keyed by snapshotId (repoFullName@commitSha).
 * Respects REPOGENIE_CACHE_DIR to keep test & benchmark artifacts isolated from production cache.
 */

import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'fs';
import { join } from 'path';
import { getEvidenceCacheDir } from '../config/cachePath.ts';
import type { EvidenceIndex } from './types.ts';

export class EvidenceStore {
  private customRoot?: string;

  constructor(customRoot?: string) {
    this.customRoot = customRoot;
  }

  private getCacheDir(): string {
    const dir = getEvidenceCacheDir(this.customRoot);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
    return dir;
  }

  private getFilePath(snapshotId: string): string {
    const safeName = snapshotId.replace(/[^a-zA-Z0-9_.-]/g, '_');
    return join(this.getCacheDir(), `${safeName}.json`);
  }

  /**
   * Save an EvidenceIndex atomically to disk.
   */
  saveIndex(index: EvidenceIndex): void {
    const filePath = this.getFilePath(index.metadata.snapshotId);
    const tempPath = `${filePath}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
    const serialized = JSON.stringify(index, null, 2);

    try {
      writeFileSync(tempPath, serialized, 'utf-8');
      renameSync(tempPath, filePath);
    } catch (err) {
      try {
        if (existsSync(tempPath)) unlinkSync(tempPath);
      } catch {
        // Ignore cleanup failure
      }
      console.warn(`Failed to persist evidence index to ${filePath}:`, err);
    }
  }

  /**
   * Retrieve an EvidenceIndex from disk cache if present.
   */
  getIndex(snapshotId: string): EvidenceIndex | null {
    const filePath = this.getFilePath(snapshotId);
    if (!existsSync(filePath)) {
      return null;
    }

    try {
      const content = readFileSync(filePath, 'utf-8');
      return JSON.parse(content) as EvidenceIndex;
    } catch (err) {
      console.warn(`Failed to read evidence index from ${filePath}:`, err);
      return null;
    }
  }

  /**
   * Check if an index exists for a snapshotId.
   */
  hasIndex(snapshotId: string): boolean {
    return existsSync(this.getFilePath(snapshotId));
  }
}

export const evidenceStore = new EvidenceStore();
