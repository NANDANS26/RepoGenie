/**
 * Repository Ingestion and Snapshot Orchestrator
 * Coordinates commit SHA pinning, recursive tree fetching, secret redaction, and snapshot caching.
 */

import { config } from '../config/env.ts';
import { SecretScanner } from '../security/secretScanner.ts';
import { FileClassifier } from './classifier.ts';
import { GitHubClient } from './githubClient.ts';
import type {
  RepositorySnapshot,
  SelectedSourceFile,
} from './types.ts';

export class SnapshotService {
  private client: GitHubClient;
  private cache = new Map<string, { snapshot: RepositorySnapshot; cachedAt: number }>();
  private cacheTtlMs: number;

  constructor(client?: GitHubClient, cacheTtlMs?: number) {
    this.client = client || new GitHubClient();
    this.cacheTtlMs = cacheTtlMs || config.ingestion.cacheTtlMs;
  }

  /**
   * Ingest a repository at a specific branch/ref and produce an immutable snapshot.
   */
  async createSnapshot(
    owner: string,
    repo: string,
    ref?: string,
    options: { forceRefresh?: boolean } = {}
  ): Promise<RepositorySnapshot> {
    const startTime = Date.now();
    const warnings: string[] = [];

    // 1. Resolve repository identity and exact commit SHA
    const identity = await this.client.resolveRepository(owner, repo, ref);
    const cacheKey = `${identity.fullName}@${identity.commitSha}`;

    // 2. Check snapshot cache
    if (!options.forceRefresh && this.cache.has(cacheKey)) {
      const entry = this.cache.get(cacheKey)!;
      if (Date.now() - entry.cachedAt < this.cacheTtlMs) {
        return entry.snapshot;
      }
    }

    // 3. Fetch recursive tree
    const { items, truncated } = await this.client.getRecursiveTree(
      owner,
      repo,
      identity.commitSha
    );

    if (truncated) {
      warnings.push(
        'Repository file tree was truncated by GitHub API (>100,000 entries). Ingestion covers top-level and discovered entries.'
      );
    }

    // 4. Classify and select files for deep analysis
    const { selected } = FileClassifier.selectFilesForAnalysis(items, {
      maxSelectedFiles: config.ingestion.maxSelectedFiles,
      maxFileBytes: config.ingestion.maxFileBytes,
    });

    // 5. Fetch selected file contents with bounded concurrency
    const blobContents = await this.client.fetchSelectedBlobs(
      owner,
      repo,
      selected,
      config.ingestion.concurrencyLimit
    );

    // 6. Scan, redact secrets, and build SelectedSourceFile collection
    const selectedFiles: SelectedSourceFile[] = [];
    const manifests: Record<string, string> = {};
    let selectedBytesCount = 0;

    for (const item of selected) {
      const rawContent = blobContents.get(item.path);
      if (rawContent === undefined) {
        continue;
      }

      // Secret protection and redaction
      const scanResult = SecretScanner.scanAndRedact(rawContent);
      if (scanResult.hasSecret) {
        warnings.push(
          `Secret pattern detected and redacted in file "${item.path}" (${scanResult.detectedTypes.join(', ')})`
        );
      }

      const fileEntry: SelectedSourceFile = {
        path: item.path,
        sha: item.sha,
        size: item.size || Buffer.byteLength(rawContent, 'utf-8'),
        category: item.category || 'source',
        content: scanResult.redactedContent,
        isTruncated: false,
        redactionsCount: scanResult.redactionsCount,
      };

      selectedFiles.push(fileEntry);
      selectedBytesCount += fileEntry.size;

      if (item.category === 'manifest') {
        manifests[item.path] = scanResult.redactedContent;
      }
    }

    // 7. Fetch language breakdown
    const languages = await this.client.getLanguages(owner, repo);

    // 8. Build IngestionStatistics
    const totalFiles = items.filter((i) => i.type === 'blob').length;
    const totalDirectories = items.filter((i) => i.type === 'tree').length;

    const snapshot: RepositorySnapshot = {
      identity,
      commitSha: identity.commitSha,
      ingestedAt: new Date().toISOString(),
      tree: items,
      selectedFiles,
      manifests,
      languages,
      warnings,
      statistics: {
        totalDiscoveredItems: items.length,
        totalFiles,
        totalDirectories,
        selectedFilesCount: selectedFiles.length,
        selectedBytesCount,
        skippedFilesCount: totalFiles - selectedFiles.length,
        truncatedTree: truncated,
        durationMs: Date.now() - startTime,
        isPartialScan: truncated || selectedFiles.length < totalFiles,
      },
    };

    // Cache immutable snapshot
    this.cache.set(cacheKey, { snapshot, cachedAt: Date.now() });

    return snapshot;
  }
}

export const snapshotService = new SnapshotService();
