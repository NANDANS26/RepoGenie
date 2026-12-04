import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FileClassifier } from '../server/src/github/classifier.ts';
import { GitHubClient } from '../server/src/github/githubClient.ts';
import { SnapshotService } from '../server/src/github/snapshotService.ts';
import type { DiscoveredTreeItem } from '../server/src/github/types.ts';

describe('GitHub Ingestion & Classifier', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  describe('FileClassifier', () => {
    it('classifies manifests, configs, source, tests, and binaries correctly', () => {
      expect(FileClassifier.classify('package.json')).toBe('manifest');
      expect(FileClassifier.classify('requirements.txt')).toBe('manifest');
      expect(FileClassifier.classify('go.mod')).toBe('manifest');
      expect(FileClassifier.classify('Cargo.toml')).toBe('manifest');

      expect(FileClassifier.classify('vite.config.ts')).toBe('config');
      expect(FileClassifier.classify('tsconfig.json')).toBe('config');
      expect(FileClassifier.classify('Dockerfile')).toBe('config');

      expect(FileClassifier.classify('.github/workflows/ci.yml')).toBe('ci_cd');
      expect(FileClassifier.classify('src/routes/api.ts')).toBe('route');
      expect(FileClassifier.classify('src/models/user.ts')).toBe('model');
      expect(FileClassifier.classify('tests/app.test.ts')).toBe('test');
      expect(FileClassifier.classify('src/main.tsx')).toBe('source');

      expect(FileClassifier.classify('public/logo.png')).toBe('binary_asset');
      expect(FileClassifier.classify('node_modules/express/index.js')).toBe('vendor_generated');
      expect(FileClassifier.classify('dist/bundle.js')).toBe('vendor_generated');
      expect(FileClassifier.classify('.env')).toBe('sensitive_secret');
    });

    it('prioritizes manifests and routes while excluding binaries and vendor files', () => {
      const items: DiscoveredTreeItem[] = [
        { path: 'node_modules/package.json', mode: '100644', type: 'blob', sha: 'sha1' },
        { path: 'assets/hero.png', mode: '100644', type: 'blob', sha: 'sha2' },
        { path: '.env', mode: '100644', type: 'blob', sha: 'sha3' },
        { path: 'package.json', mode: '100644', type: 'blob', sha: 'sha4', size: 1200 },
        { path: 'src/routes/user.ts', mode: '100644', type: 'blob', sha: 'sha5', size: 2400 },
        { path: 'src/main.ts', mode: '100644', type: 'blob', sha: 'sha6', size: 1800 },
      ];

      const { selected, skipped } = FileClassifier.selectFilesForAnalysis(items, {
        maxSelectedFiles: 10,
      });

      const selectedPaths = selected.map((s) => s.path);
      expect(selectedPaths).toContain('package.json');
      expect(selectedPaths).toContain('src/routes/user.ts');
      expect(selectedPaths).toContain('src/main.ts');

      const skippedPaths = skipped.map((s) => s.path);
      expect(skippedPaths).toContain('node_modules/package.json');
      expect(skippedPaths).toContain('assets/hero.png');
      expect(skippedPaths).toContain('.env');
    });
  });

  describe('GitHubClient', () => {
    it('resolves repository identity and pins exact commit SHA', async () => {
      global.fetch = vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: async () => ({
            name: 'RepoGenie',
            full_name: 'NANDANS26/RepoGenie',
            default_branch: 'main',
            private: false,
            description: 'AI intelligence platform',
          }),
        } as unknown as Response)
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: async () => ({
            sha: '47aa1bbbd4e49f12a08da64de2f050d9a95f02c5',
          }),
        } as unknown as Response);

      const client = new GitHubClient();
      const identity = await client.resolveRepository('NANDANS26', 'RepoGenie');

      expect(identity.fullName).toBe('NANDANS26/RepoGenie');
      expect(identity.defaultBranch).toBe('main');
      expect(identity.commitSha).toBe('47aa1bbbd4e49f12a08da64de2f050d9a95f02c5');
    });

    it('handles 404 repository not found with REPOSITORY_NOT_FOUND code', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
        statusText: 'Not Found',
        text: async () => 'Not Found',
      } as unknown as Response);

      const client = new GitHubClient({ maxRetries: 1 });
      await expect(client.resolveRepository('unknown', 'nonexistent')).rejects.toThrow(
        /GitHub resource not found/
      );
    });
  });

  describe('SnapshotService', () => {
    it('creates immutable snapshot and caches by owner/repo@commitSha', async () => {
      const mockClient = {
        resolveRepository: vi.fn().mockResolvedValue({
          owner: 'testowner',
          repo: 'testrepo',
          fullName: 'testowner/testrepo',
          defaultBranch: 'main',
          resolvedRef: 'main',
          commitSha: 'c3224ee111111111111111111111111111111111',
          isPrivate: false,
        }),
        getRecursiveTree: vi.fn().mockResolvedValue({
          items: [
            { path: 'package.json', type: 'blob', mode: '100644', sha: 'sha_pkg', size: 200 },
            { path: 'src/index.ts', type: 'blob', mode: '100644', sha: 'sha_src', size: 300 },
          ],
          truncated: false,
        }),
        fetchSelectedBlobs: vi.fn().mockResolvedValue(
          new Map([
            ['package.json', JSON.stringify({ name: 'testrepo', dependencies: { react: '^19.0.0' } })],
            ['src/index.ts', 'console.log("hello world");'],
          ])
        ),
        getLanguages: vi.fn().mockResolvedValue({ TypeScript: 1200 }),
      } as unknown as GitHubClient;

      const service = new SnapshotService(mockClient);
      const snapshot1 = await service.createSnapshot('testowner', 'testrepo');

      expect(snapshot1.commitSha).toBe('c3224ee111111111111111111111111111111111');
      expect(snapshot1.selectedFiles.length).toBe(2);
      expect(snapshot1.manifests['package.json']).toBeDefined();

      // Second call should return cached snapshot without refetching
      const snapshot2 = await service.createSnapshot('testowner', 'testrepo');
      expect(snapshot2).toBe(snapshot1);
      expect((mockClient.resolveRepository as ReturnType<typeof vi.fn>).mock.calls.length).toBe(2);
      expect((mockClient.getRecursiveTree as ReturnType<typeof vi.fn>).mock.calls.length).toBe(1);
    });
  });
});
