/**
 * Centralized Cache Directory Resolution
 * Supports REPOGENIE_CACHE_DIR isolation for tests, benchmarks, and E2E harnesses.
 */

import { join, resolve } from 'path';

export function getCacheRoot(): string {
  const override = process.env.REPOGENIE_CACHE_DIR?.trim();
  if (override) {
    return resolve(override);
  }
  return join(process.cwd(), '.repogenie_cache');
}

export function getEvidenceCacheDir(customRoot?: string): string {
  return join(customRoot ? resolve(customRoot) : getCacheRoot(), 'evidence');
}

export function getJobsCacheDir(customRoot?: string): string {
  return join(customRoot ? resolve(customRoot) : getCacheRoot(), 'jobs');
}
