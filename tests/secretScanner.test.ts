import { describe, expect, it } from 'vitest';
import { SecretScanner } from '../server/src/security/secretScanner.ts';

describe('SecretScanner', () => {
  describe('isSensitivePath', () => {
    it('detects .env files and variations', () => {
      expect(SecretScanner.isSensitivePath('.env')).toBe(true);
      expect(SecretScanner.isSensitivePath('.env.local')).toBe(true);
      expect(SecretScanner.isSensitivePath('.env.production')).toBe(true);
      expect(SecretScanner.isSensitivePath('config/.env')).toBe(true);
      expect(SecretScanner.isSensitivePath('src/nested/.env.test')).toBe(true);
    });

    it('detects private key and credential files', () => {
      expect(SecretScanner.isSensitivePath('id_rsa')).toBe(true);
      expect(SecretScanner.isSensitivePath('server.pem')).toBe(true);
      expect(SecretScanner.isSensitivePath('cert.p12')).toBe(true);
      expect(SecretScanner.isSensitivePath('credentials.json')).toBe(true);
      expect(SecretScanner.isSensitivePath('service-account.json')).toBe(true);
      expect(SecretScanner.isSensitivePath('terraform.tfvars')).toBe(true);
    });

    it('allows non-sensitive standard source files', () => {
      expect(SecretScanner.isSensitivePath('package.json')).toBe(false);
      expect(SecretScanner.isSensitivePath('src/App.tsx')).toBe(false);
      expect(SecretScanner.isSensitivePath('server/index.ts')).toBe(false);
      expect(SecretScanner.isSensitivePath('README.md')).toBe(false);
    });
  });

  describe('scanAndRedact', () => {
    it('detects and redacts GitHub personal access tokens', () => {
      const content = 'const token = "ghp_123456789012345678901234567890123456";';
      const result = SecretScanner.scanAndRedact(content);
      expect(result.hasSecret).toBe(true);
      expect(result.redactionsCount).toBeGreaterThan(0);
      expect(result.redactedContent).toContain('[REDACTED_SECRET:GitHub Personal Access Token]');
      expect(result.redactedContent).not.toContain('ghp_123456789012345678901234567890123456');
    });

    it('detects and redacts AWS access key IDs', () => {
      const content = 'aws_access_key_id = AKIAIOSFODNN7EXAMPLE';
      const result = SecretScanner.scanAndRedact(content);
      expect(result.hasSecret).toBe(true);
      expect(result.redactedContent).toContain('[REDACTED_SECRET:AWS Access Key ID]');
      expect(result.redactedContent).not.toContain('AKIAIOSFODNN7EXAMPLE');
    });

    it('detects and redacts private key blocks', () => {
      const content = `-----BEGIN RSA PRIVATE KEY-----
MIIEowIBAAKCAQEA0Y1+exampleFakeKeyBlock==
-----END RSA PRIVATE KEY-----`;
      const result = SecretScanner.scanAndRedact(content);
      expect(result.hasSecret).toBe(true);
      expect(result.redactedContent).toContain('[REDACTED_SECRET:Private Key Block]');
    });

    it('passes safe source content without modifications', () => {
      const safeContent = 'export function add(a: number, b: number) { return a + b; }';
      const result = SecretScanner.scanAndRedact(safeContent);
      expect(result.hasSecret).toBe(false);
      expect(result.redactionsCount).toBe(0);
      expect(result.redactedContent).toBe(safeContent);
    });
  });
});
