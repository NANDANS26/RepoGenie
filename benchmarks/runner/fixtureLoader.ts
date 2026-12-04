/**
 * Deterministic Local Fixture Snapshot Loader
 * Reads a benchmark or adversarial fixture directory on disk into a canonical RepositorySnapshot
 * using RepoGenie's actual FileClassifier and SecretScanner without external network calls.
 */

import { createHash } from 'crypto';
import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';
import { FileClassifier } from '../../server/src/github/classifier.ts';
import type { DiscoveredTreeItem, RepositorySnapshot, SelectedSourceFile } from '../../server/src/github/types.ts';
import { SecretScanner } from '../../server/src/security/secretScanner.ts';

function walkDir(dirPath: string, rootPath: string, items: DiscoveredTreeItem[], rawFiles: Map<string, Buffer>): void {
  const entries = readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === '.git' || entry.name === 'node_modules') {
      continue;
    }
    const fullPath = join(dirPath, entry.name);
    const relPath = relative(rootPath, fullPath).replace(/\\/g, '/');

    if (entry.isDirectory()) {
      const sha = createHash('sha1').update(`tree:${relPath}`).digest('hex');
      items.push({
        path: relPath,
        mode: '040000',
        type: 'tree',
        sha,
      });
      walkDir(fullPath, rootPath, items, rawFiles);
    } else if (entry.isFile()) {
      const buf = readFileSync(fullPath);
      const stat = statSync(fullPath);
      const sha = createHash('sha1').update(buf).digest('hex');
      items.push({
        path: relPath,
        mode: '100644',
        type: 'blob',
        sha,
        size: stat.size,
      });
      rawFiles.set(relPath, buf);
    }
  }
}

export function loadFixtureSnapshot(
  fixtureDir: string,
  fixtureName: string,
  options?: { maxSelectedFiles?: number; maxFileBytes?: number; owner?: string; repo?: string; commitSha?: string }
): RepositorySnapshot {
  const startTime = Date.now();
  const items: DiscoveredTreeItem[] = [];
  const rawFiles = new Map<string, Buffer>();
  const warnings: string[] = [];

  walkDir(fixtureDir, fixtureDir, items, rawFiles);

  const commitSha = options?.commitSha || createHash('sha1')
    .update(`fixture:${fixtureName}:${items.map((i) => `${i.path}:${i.sha}`).sort().join('|')}`)
    .digest('hex');

  const { selected } = FileClassifier.selectFilesForAnalysis(items, {
    maxSelectedFiles: options?.maxSelectedFiles ?? 60,
    maxFileBytes: options?.maxFileBytes ?? 262144,
  });

  const selectedFiles: SelectedSourceFile[] = [];
  const manifests: Record<string, string> = {};
  const languages: Record<string, number> = {};
  let selectedBytesCount = 0;

  const inferLang = (path: string): string => {
    const ext = path.split('.').pop()?.toLowerCase() || '';
    const map: Record<string, string> = {
      ts: 'TypeScript',
      tsx: 'TypeScript',
      mts: 'TypeScript',
      js: 'JavaScript',
      jsx: 'JavaScript',
      mjs: 'JavaScript',
      cjs: 'JavaScript',
      py: 'Python',
      java: 'Java',
      kt: 'Kotlin',
      go: 'Go',
      rs: 'Rust',
      c: 'C',
      cpp: 'C++',
      h: 'C/C++ Header',
      cs: 'C#',
      rb: 'Ruby',
      php: 'PHP',
      lua: 'Lua',
      sh: 'Shell',
      css: 'CSS',
      html: 'HTML',
      ipynb: 'Jupyter Notebook',
      sql: 'SQL',
      json: 'JSON',
      md: 'Markdown',
      yml: 'YAML',
      yaml: 'YAML',
    };
    return map[ext] || 'Other';
  };

  for (const item of items) {
    if (item.type === 'blob') {
      const lang = inferLang(item.path);
      if (lang !== 'Other') {
        languages[lang] = (languages[lang] || 0) + (item.size || 0);
      }
    }
  }

  for (const item of selected) {
    const buf = rawFiles.get(item.path);
    if (!buf) continue;

    const rawText = buf.toString('utf-8');
    const scanResult = SecretScanner.scanAndRedact(rawText);
    if (scanResult.hasSecret) {
      warnings.push(
        `Secret pattern detected and redacted in file "${item.path}" (${scanResult.detectedTypes.join(', ')})`
      );
    }

    const entry: SelectedSourceFile = {
      path: item.path,
      sha: item.sha,
      size: item.size || buf.byteLength,
      category: item.category || 'source',
      content: scanResult.redactedContent,
      isTruncated: false,
      redactionsCount: scanResult.redactionsCount,
    };

    selectedFiles.push(entry);
    selectedBytesCount += entry.size;

    if (item.category === 'manifest') {
      manifests[item.path] = scanResult.redactedContent;
    }
  }

  const totalFiles = items.filter((i) => i.type === 'blob').length;
  const totalDirectories = items.filter((i) => i.type === 'tree').length;

  const owner = options?.owner || 'repogenie-bench';
  const repo = options?.repo || fixtureName;

  return {
    identity: {
      owner,
      repo,
      fullName: `${owner}/${repo}`,
      defaultBranch: 'main',
      resolvedRef: options?.commitSha || 'main',
      commitSha,
      isPrivate: false,
      description: options?.owner ? `Real-world benchmark repository: ${owner}/${repo}` : `Synthetic benchmark fixture: ${fixtureName}`,
      updatedAt: '2026-12-04T00:00:00Z',
    },
    commitSha,
    ingestedAt: new Date().toISOString(),
    tree: items,
    selectedFiles,
    manifests,
    languages,
    statistics: {
      totalDiscoveredItems: items.length,
      totalFiles,
      totalDirectories,
      selectedFilesCount: selectedFiles.length,
      selectedBytesCount,
      skippedFilesCount: totalFiles - selectedFiles.length,
      truncatedTree: false,
      durationMs: Date.now() - startTime,
      isPartialScan: selectedFiles.length < totalFiles,
    },
    warnings,
  };
}
