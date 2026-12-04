/**
 * Backend GitHub REST API Client
 * Features commit SHA pinning, recursive tree ingestion, rate limit backoff, and pagination.
 */

import { config } from '../config/env.ts';
import type { DiscoveredTreeItem, RepositoryIdentity } from './types.ts';

const GITHUB_API_BASE = 'https://api.github.com';

export interface GitHubClientOptions {
  token?: string;
  maxRetries?: number;
  initialBackoffMs?: number;
}

interface GitHubApiError extends Error {
  code?: string;
  status?: number;
  resetTime?: string;
}

export class GitHubClient {
  private token?: string;
  private maxRetries: number;
  private initialBackoffMs: number;

  constructor(options: GitHubClientOptions = {}) {
    this.token = options.token || config.github.token;
    this.maxRetries = options.maxRetries ?? 3;
    this.initialBackoffMs = options.initialBackoffMs ?? 1000;
  }

  private getHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github.v3+json',
      'User-Agent': 'RepoGenie-Intelligence-Engine/1.0',
    };
    if (this.token) {
      headers.Authorization = `Bearer ${this.token}`;
    }
    return headers;
  }

  /**
   * Internal fetch with rate-limit and transient error backoff retry.
   */
  async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const url = endpoint.startsWith('http') ? endpoint : `${GITHUB_API_BASE}${endpoint}`;
    let attempt = 0;

    while (attempt < this.maxRetries) {
      attempt++;
      try {
        const response = await fetch(url, {
          ...options,
          headers: {
            ...this.getHeaders(),
            ...(options.headers as Record<string, string>),
          },
        });

        // Handle Rate Limiting
        if (response.status === 403 || response.status === 429) {
          const rateLimitRemaining = response.headers.get('x-ratelimit-remaining');
          const resetTime = response.headers.get('x-ratelimit-reset');
          const retryAfter = response.headers.get('retry-after');

          let waitMs = this.initialBackoffMs * Math.pow(2, attempt);
          if (retryAfter) {
            waitMs = parseInt(retryAfter, 10) * 1000;
          } else if (rateLimitRemaining === '0' && resetTime) {
            waitMs = Math.max(0, parseInt(resetTime, 10) * 1000 - Date.now()) + 1000;
          }

          if (attempt >= this.maxRetries || waitMs > 30000) {
            const err: GitHubApiError = new Error(
              `GitHub API rate limit exceeded. Remaining: ${rateLimitRemaining || 0}. Consider configuring a GITHUB_TOKEN in your backend environment.`
            );
            err.code = 'GITHUB_RATE_LIMITED';
            err.resetTime = resetTime || undefined;
            throw err;
          }

          await new Promise((resolve) => setTimeout(resolve, waitMs));
          continue;
        }

        // Handle Not Found
        if (response.status === 404) {
          const err: GitHubApiError = new Error(`GitHub resource not found at ${endpoint}`);
          err.code = 'REPOSITORY_NOT_FOUND';
          throw err;
        }

        // Handle Server Errors (5xx)
        if (response.status >= 500 && attempt < this.maxRetries) {
          await new Promise((resolve) =>
            setTimeout(resolve, this.initialBackoffMs * Math.pow(2, attempt))
          );
          continue;
        }

        if (!response.ok) {
          const errorBody = await response.text();
          const err: GitHubApiError = new Error(`GitHub API request failed (HTTP ${response.status}): ${errorBody}`);
          err.code = 'GITHUB_API_ERROR';
          err.status = response.status;
          throw err;
        }

        return (await response.json()) as T;
      } catch (err: unknown) {
        const ghErr = err as GitHubApiError;
        if (ghErr?.code === 'REPOSITORY_NOT_FOUND' || ghErr?.code === 'GITHUB_RATE_LIMITED') {
          throw err;
        }
        if (attempt >= this.maxRetries) {
          throw err;
        }
        await new Promise((resolve) =>
          setTimeout(resolve, this.initialBackoffMs * Math.pow(2, attempt))
        );
      }
    }

    throw new Error(`GitHub request failed after ${this.maxRetries} attempts: ${endpoint}`);
  }

  /**
   * Fetch all repositories for a user with pagination (resolves 100-repo limit).
   */
  async getUserRepositories(username: string, maxRepos = 300): Promise<Record<string, unknown>[]> {
    const repos: Record<string, unknown>[] = [];
    let page = 1;
    const perPage = 100;

    while (repos.length < maxRepos) {
      const pageRepos = await this.request<Record<string, unknown>[]>(
        `/users/${encodeURIComponent(username)}/repos?sort=updated&per_page=${perPage}&page=${page}`
      );
      if (!pageRepos || pageRepos.length === 0) {
        break;
      }
      repos.push(...pageRepos);
      if (pageRepos.length < perPage) {
        break;
      }
      page++;
    }

    return repos;
  }

  /**
   * Resolve repository metadata and pin to exact commit SHA.
   */
  async resolveRepository(owner: string, repo: string, ref?: string): Promise<RepositoryIdentity> {
    // 1. Fetch repo metadata
    const repoData = await this.request<{
      owner?: { login?: string };
      name?: string;
      full_name?: string;
      default_branch?: string;
      private?: boolean;
      size?: number;
      description?: string | null;
      license?: { spdx_id?: string; name?: string } | null;
      updated_at?: string;
    }>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`
    );

    const defaultBranch = repoData.default_branch || 'main';
    const resolvedRef = ref || defaultBranch;

    // 2. Resolve ref to commit SHA
    const commitData = await this.request<{ sha: string }>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits/${encodeURIComponent(resolvedRef)}`
    );

    const commitSha = commitData.sha;
    if (!commitSha || commitSha.length < 7) {
      throw new Error(`Could not resolve commit SHA for ${owner}/${repo} at ref "${resolvedRef}"`);
    }

    return {
      owner: repoData.owner?.login || owner,
      repo: repoData.name || repo,
      fullName: repoData.full_name || `${owner}/${repo}`,
      defaultBranch,
      resolvedRef,
      commitSha,
      isPrivate: repoData.private || false,
      description: repoData.description || undefined,
      license: repoData.license?.spdx_id || repoData.license?.name || undefined,
      updatedAt: repoData.updated_at || new Date().toISOString(),
    };
  }

  /**
   * Retrieve complete recursive Git tree for pinned commit SHA.
   */
  async getRecursiveTree(
    owner: string,
    repo: string,
    commitSha: string
  ): Promise<{ items: DiscoveredTreeItem[]; truncated: boolean }> {
    const data = await this.request<{
      sha: string;
      tree: Array<{
        path: string;
        mode: string;
        type: 'blob' | 'tree' | 'commit';
        sha: string;
        size?: number;
      }>;
      truncated: boolean;
    }>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(commitSha)}?recursive=1`
    );

    const items: DiscoveredTreeItem[] = (data.tree || []).map((t) => ({
      path: t.path,
      mode: t.mode,
      type: t.type,
      sha: t.sha,
      size: t.size,
    }));

    return { items, truncated: !!data.truncated };
  }

  /**
   * Fetch Git blob content and decode from base64 safely.
   */
  async getBlobContent(owner: string, repo: string, blobSha: string): Promise<string> {
    const data = await this.request<{
      sha: string;
      size: number;
      content: string;
      encoding: string;
    }>(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/blobs/${encodeURIComponent(blobSha)}`
    );

    if (data.encoding === 'base64') {
      return Buffer.from(data.content, 'base64').toString('utf-8');
    }
    return data.content || '';
  }

  /**
   * Fetch language breakdown statistics.
   */
  async getLanguages(owner: string, repo: string): Promise<Record<string, number>> {
    try {
      return await this.request<Record<string, number>>(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/languages`
      );
    } catch {
      return {};
    }
  }

  /**
   * Batch download selected files with bounded concurrency.
   */
  async fetchSelectedBlobs(
    owner: string,
    repo: string,
    items: DiscoveredTreeItem[],
    concurrency = 5
  ): Promise<Map<string, string>> {
    const results = new Map<string, string>();
    const queue = [...items];

    const worker = async () => {
      while (queue.length > 0) {
        const item = queue.shift();
        if (!item) break;
        try {
          const content = await this.getBlobContent(owner, repo, item.sha);
          results.set(item.path, content);
        } catch (err: unknown) {
          // If a blob fails to fetch, log and continue without crashing the entire scan
          console.warn(`Failed to fetch blob for ${item.path}:`, err);
        }
      }
    };

    const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
    await Promise.all(workers);

    return results;
  }
}
