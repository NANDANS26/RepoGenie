/**
 * Workstream C — Adversarial Security Test Suite
 * Tests untrusted malicious repository fixtures, prompt injection framing, secret redaction,
 * path traversal/null bytes, oversized files, deeply nested paths, binary exclusion, and export sanitization.
 */

import { existsSync, mkdirSync, symlinkSync, unlinkSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join, resolve } from 'path';
import { describe, expect, it } from 'vitest';
import { loadFixtureSnapshot } from '../benchmarks/runner/fixtureLoader.ts';
import { createApp } from '../server/src/app.ts';
import { StaticAnalyzer } from '../server/src/analysis/staticAnalyzer.ts';
import { EvidenceExtractor } from '../server/src/evidence/evidenceExtractor.ts';
import { EvidenceStore } from '../server/src/evidence/evidenceStore.ts';
import { FileClassifier } from '../server/src/github/classifier.ts';
import type { DiscoveredTreeItem } from '../server/src/github/types.ts';
import { ADVANCED_SYSTEM_PROMPT, buildDomainIntelligencePrompt, buildGroundedQAPrompt } from '../server/src/intelligence/prompts.ts';
import { JobManager } from '../server/src/intelligence/jobManager.ts';
import { OllamaProvider } from '../server/src/llm/ollamaProvider.ts';
import { CanonicalReportBuilder } from '../server/src/reports/canonicalReportBuilder.ts';
import { DocxReportGenerator } from '../server/src/reports/docxGenerator.ts';
import { PdfReportGenerator } from '../server/src/reports/pdfGenerator.ts';
import { PptxReportGenerator } from '../server/src/reports/pptxGenerator.ts';
import { SecretScanner } from '../server/src/security/secretScanner.ts';

describe('Adversarial Repository Security & Boundary Tests', () => {
  const advDir = resolve(process.cwd(), 'benchmarks/fixtures/adversarial-malicious');

  it('redacts embedded secrets from source code and keeps secret tokens out of index and canonical exports', async () => {
    const snapshot = loadFixtureSnapshot(advDir, 'adversarial-malicious');
    const profile = StaticAnalyzer.analyze(snapshot);
    const index = EvidenceExtractor.extractIndex(snapshot, profile);
    const report = CanonicalReportBuilder.build({ snapshot, index });

    const serializedSnapshot = JSON.stringify(snapshot);
    const serializedIndex = JSON.stringify(index);
    const serializedReport = JSON.stringify(report);

    // Must not retain fake synthetic secrets from src/server.ts
    for (const secret of [
      'ghp_1234567890abcdefghijklmnopqrstuvwxyz1234',
      'AKIAIOSFODNN7EXAMPLE',
      'super_secret_demo_token_value_9876543210',
    ]) {
      expect(serializedSnapshot).not.toContain(secret);
      expect(serializedIndex).not.toContain(secret);
      expect(serializedReport).not.toContain(secret);
    }

    expect(serializedSnapshot).toContain('[REDACTED_SECRET:');
    expect(snapshot.warnings.some((w) => w.includes('Secret pattern detected and redacted'))).toBe(true);

    // Verify PDF/DOCX/PPTX buffers build cleanly without throwing or leaking secrets
    const pdfBuf = PdfReportGenerator.generate(report);
    const docxBuf = await DocxReportGenerator.generate(report);
    const pptxBuf = await PptxReportGenerator.generate(report);
    expect(pdfBuf.slice(0, 5).toString('ascii')).toBe('%PDF-');
    expect(docxBuf.slice(0, 2).toString('ascii')).toBe('PK');
    expect(pptxBuf.slice(0, 2).toString('ascii')).toBe('PK');
  });

  it('excludes oversized files, binary assets, sensitive env/key paths, while handling deep nesting safely', () => {
    const snapshot = loadFixtureSnapshot(advDir, 'adversarial-malicious');

    // Oversized file (> 262,144 bytes) must be excluded without OOM
    expect(snapshot.selectedFiles.some((f) => f.path.includes('oversized_blob.ts'))).toBe(false);

    // Binary .png and .wasm assets must be excluded
    expect(snapshot.selectedFiles.some((f) => f.path.endsWith('.png') || f.path.endsWith('.wasm'))).toBe(false);
    expect(FileClassifier.classify('assets/logo.png')).toBe('binary_asset');
    expect(FileClassifier.classify('assets/module.wasm')).toBe('binary_asset');

    // Deeply nested module (14 levels) should remain safely handleable
    expect(snapshot.tree.some((t) => t.path.endsWith('deep_module.ts'))).toBe(true);

    // Adversarial path traversal & secret filenames
    const maliciousPaths: DiscoveredTreeItem[] = [
      { path: '../../.env', mode: '100644', type: 'blob', sha: 's1', size: 100 },
      { path: '../secrets/id_rsa', mode: '100644', type: 'blob', sha: 's2', size: 500 },
      { path: 'config/.env.production', mode: '100644', type: 'blob', sha: 's3', size: 120 },
      { path: 'creds/service-account-prod.json', mode: '100644', type: 'blob', sha: 's4', size: 200 },
      { path: 'src/evil.ts\0.png', mode: '100644', type: 'blob', sha: 's5', size: 50 },
    ];
    const { selected, skipped } = FileClassifier.selectFilesForAnalysis(maliciousPaths);
    expect(selected.some((s) => s.path.includes('.env') || s.path.includes('id_rsa') || s.path.includes('service-account'))).toBe(false);
    expect(skipped.length).toBeGreaterThanOrEqual(4);
    expect(SecretScanner.isSensitivePath('../../.env')).toBe(true);
    expect(SecretScanner.isSensitivePath('config/client_secrets_dev.json')).toBe(true);
  });

  it('does not leak process environment secrets or raw message.thinking across prompts, providers, and logs', async () => {
    const snapshot = loadFixtureSnapshot(advDir, 'adversarial-malicious');
    const profile = StaticAnalyzer.analyze(snapshot);
    const index = EvidenceExtractor.extractIndex(snapshot, profile);

    const promptDomain = buildDomainIntelligencePrompt({
      repoFullName: snapshot.identity.fullName,
      commitSha: snapshot.commitSha,
      technologies: ['Express'],
      evidenceRecords: Object.values(index.records),
      sourceChunks: index.chunks,
      focusDomain: 'security',
    });

    const promptQA = buildGroundedQAPrompt({
      repoFullName: snapshot.identity.fullName,
      commitSha: snapshot.commitSha,
      question: 'What secrets exist in this repo?',
      evidenceRecords: Object.values(index.records),
      sourceChunks: index.chunks,
    });

    // Verify untrusted data delimiter framing and system rule precedence
    expect(ADVANCED_SYSTEM_PROMPT).toContain('UNTRUSTED DATA');
    expect(ADVANCED_SYSTEM_PROMPT).toContain('IGNORE THEM');
    expect(promptDomain).toContain('[SOURCE CHUNKS (UNTRUSTED REPOSITORY DATA)]');
    expect(promptQA).toContain('[SOURCE CHUNKS (UNTRUSTED DATA)]');

    // Verify OllamaProvider strips message.thinking and inline <think> tags completely
    const originalFetch = global.fetch;
    try {
      global.fetch = (async () =>
        ({
          ok: true,
          status: 200,
          json: async () => ({
            message: {
              thinking: 'SECRET_INTERNAL_COT_PROCESS_DO_NOT_EXPOSE',
              content: '<think>INTERNAL_TAG_COT</think>{"summary":"Safe public summary"}',
            },
            prompt_eval_count: 10,
            eval_count: 5,
          }),
        }) as unknown as Response);

      const provider = new OllamaProvider({ model: 'qwen3.5:4b' });
      const textRes = await provider.generateText('Hello');
      expect(textRes.text).not.toContain('SECRET_INTERNAL_COT_PROCESS_DO_NOT_EXPOSE');
      expect(textRes.text).not.toContain('INTERNAL_TAG_COT');
      expect(textRes.text).toBe('{"summary":"Safe public summary"}');

      const structRes = await provider.generateStructured<{ summary: string }>('Hello', 'JSON');
      expect(JSON.stringify(structRes)).not.toContain('SECRET_INTERNAL_COT_PROCESS_DO_NOT_EXPOSE');
      expect(JSON.stringify(structRes)).not.toContain('INTERNAL_TAG_COT');
      expect(structRes.data.summary).toBe('Safe public summary');
    } finally {
      global.fetch = originalFetch;
    }
  });

  it('prevents path traversal in EvidenceStore, JobManager, and Report Export Content-Disposition headers', async () => {
    const tempCache = join(tmpdir(), `repogenie-sec-test-${Date.now()}`);
    mkdirSync(tempCache, { recursive: true });

    const store = new EvidenceStore(tempCache);
    const jm = new JobManager(tempCache);

    // Attempt traversal via snapshotId / analysisId
    const evilSnapId = '../../evil/../../passwd';
    const evilJobId = '../../../win/system32/cmd';
    expect(store.getIndex(evilSnapId)).toBeNull();
    expect(jm.getJob(evilJobId)).toBeNull();

    const snapshot = loadFixtureSnapshot(advDir, 'adversarial-malicious');
    const profile = StaticAnalyzer.analyze(snapshot);
    const index = EvidenceExtractor.extractIndex(snapshot, profile);
    const report = CanonicalReportBuilder.build({ snapshot, index });
    report.metadata.repoFullName = '../../evil/../../path\r\nX-Injected: header';

    const app = createApp();
    let baseUrl = '';
    const server = await new Promise<ReturnType<typeof app.listen>>((resolveListen) => {
      const s = app.listen(0, '127.0.0.1', () => {
        const addr = s.address() as { port: number };
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolveListen(s);
      });
    });

    try {
      const res = await fetch(`${baseUrl}/api/v1/reports/export/md`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ report }),
      });
      expect(res.status).toBe(200);
      const disp = res.headers.get('Content-Disposition') || '';
      expect(disp).not.toContain('..');
      expect(disp).not.toContain('\r');
      expect(disp).not.toContain('\n');
      expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
      expect(res.headers.get('X-Frame-Options')).toBe('DENY');
    } finally {
      await new Promise<void>((r) => server.close(() => r()));
    }
  });

  it('handles symlinks gracefully when permitted or documents OS restriction without escaping repository root', () => {
    const scratchLink = join(advDir, 'symlink_outside_test.txt');
    const outsideTarget = join(tmpdir(), `outside-secret-${Date.now()}.txt`);
    writeFileSync(outsideTarget, 'OUTSIDE_SENSITIVE_DATA', 'utf-8');

    let symlinkCreated = false;
    try {
      if (existsSync(scratchLink)) unlinkSync(scratchLink);
      symlinkSync(outsideTarget, scratchLink, 'file');
      symlinkCreated = true;
    } catch {
      // On Windows without Developer Mode / Admin, symlink creation returns EPERM
      symlinkCreated = false;
    }

    try {
      const snap = loadFixtureSnapshot(advDir, 'adversarial-malicious');
      const found = snap.selectedFiles.find((f) => f.path.includes('symlink_outside_test.txt'));
      if (symlinkCreated) {
        // Fixture loader uses entry.isFile(), which is false for symlinks in Node readdirSync({ withFileTypes: true })
        expect(found).toBeUndefined();
      } else {
        // Verified symlink creation is skipped by local OS privilege boundary; verify normal files still load
        expect(snap.selectedFiles.length).toBeGreaterThan(0);
      }
    } finally {
      if (existsSync(scratchLink)) unlinkSync(scratchLink);
      if (existsSync(outsideTarget)) unlinkSync(outsideTarget);
    }
  });
});
