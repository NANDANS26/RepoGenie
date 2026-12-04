/**
 * Deterministic Evidence Identity & Verification Utilities
 * Guarantees reproducibility and prevents citation fabrication or cross-commit contamination.
 */

import { createHash } from 'crypto';
import type { EvidenceCategory, EvidenceRecord } from './types.ts';

export const EXTRACTION_VERSION = '2.0.0';

export class EvidenceIdentity {
  /**
   * Compute a deterministic SHA-256 evidence record identifier.
   */
  static generateEvidenceId(params: {
    repoFullName: string;
    commitSha: string;
    filePath: string;
    startLine: number;
    endLine: number;
    category: EvidenceCategory;
    contentHash: string;
    extractionVersion?: string;
  }): string {
    const version = params.extractionVersion || EXTRACTION_VERSION;
    const raw = [
      params.repoFullName.toLowerCase(),
      params.commitSha.toLowerCase(),
      params.filePath.replace(/\\/g, '/').toLowerCase(),
      params.startLine,
      params.endLine,
      params.category,
      params.contentHash,
      version,
    ].join('::');

    const hash = createHash('sha256').update(raw).digest('hex').slice(0, 16);
    return `ev_${params.category.toLowerCase()}_${hash}`;
  }

  /**
   * Compute a deterministic SHA-256 chunk identifier.
   */
  static generateChunkId(params: {
    commitSha: string;
    filePath: string;
    startLine: number;
    endLine: number;
    contentHash: string;
  }): string {
    const raw = [
      params.commitSha.toLowerCase(),
      params.filePath.replace(/\\/g, '/').toLowerCase(),
      params.startLine,
      params.endLine,
      params.contentHash,
    ].join('::');

    const hash = createHash('sha256').update(raw).digest('hex').slice(0, 16);
    return `chk_${hash}`;
  }

  /**
   * Compute content hash for a piece of code or text.
   */
  static hashContent(content: string): string {
    return createHash('sha256').update(content.trim()).digest('hex').slice(0, 12);
  }

  /**
   * Validate that an evidence record strictly matches the active repository snapshot context.
   */
  static validateEvidenceProvenance(
    evidence: EvidenceRecord,
    expectedContext: {
      repoFullName: string;
      commitSha: string;
    }
  ): { valid: boolean; reason?: string } {
    if (evidence.repoFullName.toLowerCase() !== expectedContext.repoFullName.toLowerCase()) {
      return {
        valid: false,
        reason: `Cross-repository evidence mismatch: evidence belongs to "${evidence.repoFullName}", not "${expectedContext.repoFullName}".`,
      };
    }

    if (evidence.commitSha.toLowerCase() !== expectedContext.commitSha.toLowerCase()) {
      return {
        valid: false,
        reason: `Commit SHA drift: evidence was extracted from commit "${evidence.commitSha.slice(0, 7)}", but active snapshot is "${expectedContext.commitSha.slice(0, 7)}".`,
      };
    }

    if (evidence.startLine > evidence.endLine) {
      return {
        valid: false,
        reason: `Invalid line range: start line ${evidence.startLine} is greater than end line ${evidence.endLine}.`,
      };
    }

    return { valid: true };
  }
}
