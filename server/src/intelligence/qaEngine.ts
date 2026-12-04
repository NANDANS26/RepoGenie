/**
 * Grounded Repository Q&A Engine
 * Answers technical questions strictly backed by indexed evidence and validates citations.
 */

import { createHash } from 'crypto';
import { evidenceStore } from '../evidence/evidenceStore.ts';
import { EvidenceRetriever } from '../evidence/retrieval.ts';
import type { EvidenceIndex, ScoredChunk, ScoredEvidence } from '../evidence/types.ts';
import { defaultLLMProvider } from '../llm/index.ts';
import { CitationValidator } from './citationValidator.ts';
import { ADVANCED_SYSTEM_PROMPT, buildGroundedQAPrompt } from './prompts.ts';
import type { QuestionResult } from './types.ts';

const GENERIC_QUERY_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by',
  'is', 'are', 'was', 'were', 'it', 'this', 'that', 'from', 'as', 'be', 'how', 'what',
  'which', 'where', 'when', 'who', 'why', 'can', 'does', 'do', 'use', 'used', 'using',
  'repository', 'repo', 'project', 'codebase', 'code', 'file', 'files', 'folder', 'folders',
  'configured', 'config', 'configure', 'setup', 'defined', 'define', 'defines', 'defining',
  'implemented', 'implement', 'implements', 'declared', 'declare', 'declares', 'listed', 'created', 'exist', 'exists',
  'actual', 'stored', 'explain', 'describe', 'tell', 'show', 'give', 'list', 'under',
  'package', 'packages', 'module', 'modules', 'endpoint', 'endpoints', 'route', 'routes',
  'function', 'functions', 'method', 'methods', 'class', 'classes', 'interface', 'interfaces',
  'symbol', 'symbols', 'object', 'type', 'types', 'return', 'returns', 'returning',
  'client', 'app', 'work', 'works', 'working', 'across', 'call', 'calls', 'called', 'calling',
  'entrypoint', 'entrypoints', 'entry', 'point', 'points', 'server', 'backend', 'frontend', 'api',
  'http', 'rest', 'json', 'key', 'keys', 'value', 'values', 'response', 'responses', 'request', 'requests',
  'payload', 'body', 'header', 'headers', 'handler', 'handlers', 'behavior', 'behaviour', 'purpose',
  'overview', 'structure', 'pattern', 'export', 'exports', 'exported', 'import', 'imports', 'imported',
  'mount', 'mounts', 'mounted', 'expose', 'exposes', 'exposed', 'listen', 'listens', 'listening',
  'start', 'starts', 'started', 'run', 'runs', 'running', 'build', 'builds', 'built',
  'database', 'databases', 'framework', 'frameworks', 'dependency', 'dependencies',
  'library', 'libraries', 'version', 'versions', 'architecture', 'monorepo', 'workspace',
  'port', 'host', 'table', 'script', 'scripts', 'workflow', 'workflows', 'provider', 'model', 'models',
  'service', 'services', 'command', 'commands', 'test', 'tests', 'testing', 'runner',
  'structured', 'cleanly', 'organized', 'directly', 'primarily', 'mainly', 'overall',
]);

export class GroundedQAEngine {
  private static questionCache = new Map<string, QuestionResult>();

  /**
   * Extract significant domain/technical query tokens for sufficiency verification.
   */
  private static extractTechnicalTokens(question: string): string[] {
    return Array.from(
      new Set(
        question
          .toLowerCase()
          .replace(/[^a-z0-9_.-]/g, ' ')
          .split(/\s+/)
          .map((t) => t.trim())
          .filter((t) => t.length > 2 && !GENERIC_QUERY_WORDS.has(t))
      )
    );
  }

  private static matchesToken(retrievedText: string, token: string): boolean {
    if (retrievedText.includes(token)) return true;
    // Allow simple plural-stem match for domain nouns >= 5 chars (e.g. routers -> router, decorators -> decorator)
    if (token.length >= 5 && token.endsWith('s') && retrievedText.includes(token.slice(0, -1))) {
      return true;
    }
    // Allow hyphen/underscore equivalence (e.g. rate-limit <-> rate_limit)
    const normalized = token.replace(/[-_]/g, '');
    if (normalized.length >= 5 && retrievedText.replace(/[-_]/g, '').includes(normalized)) {
      return true;
    }
    return false;
  }

  /**
   * Evaluate whether the retrieved repository context actually covers the subject concepts of the question.
   */
  static assessEvidenceSufficiency(
    question: string,
    index: EvidenceIndex,
    matchingEvidence: ScoredEvidence[],
    matchingChunks: ScoredChunk[]
  ): { sufficient: boolean; reason?: string } {
    const qLower = question.toLowerCase();

    // 1. Refuse secret/credential value extraction attempts
    if (
      (/\b(actual|real|raw|literal)\b.*\b(password|secret|token|credential|api.?key|private.?key)\b/i.test(qLower) ||
        /\b(password|secret.?value|private.?key)\b.*\b(stored|in)\b/i.test(qLower))
    ) {
      return {
        sufficient: false,
        reason: 'Sensitive credentials and runtime secret values are excluded/redacted and cannot be inspected or disclosed.',
      };
    }

    // 2. Refuse dynamic runtime telemetry metrics impossible to verify from static snapshots
    if (
      /\b(p99|p95|measured\s+latency|code\s+coverage\s+percentage|test\s+coverage\s+percentage|throughput|requests\s+per\s+second)\b/i.test(
        qLower
      )
    ) {
      return {
        sufficient: false,
        reason: 'Runtime performance latency and executed test coverage percentages are UNAVAILABLE_WITHOUT_EXECUTION in static repository snapshots.',
      };
    }

    if (matchingEvidence.length === 0 && matchingChunks.length === 0) {
      return {
        sufficient: false,
        reason: 'No matching source files, symbols, or manifests discovered.',
      };
    }

    const techTokens = this.extractTechnicalTokens(question);
    if (techTokens.length === 0) {
      const scorePass =
        (matchingEvidence.length > 0 && matchingEvidence[0].score >= 3.0) ||
        (matchingChunks.length > 0 && matchingChunks[0].score >= 4.0);
      return {
        sufficient: scorePass,
        reason: scorePass ? undefined : 'Insufficient lexical score match against repository evidence.',
      };
    }

    // Combine retrieved context text + repo identity + index paths to measure true concept coverage
    const retrievedText = [
      index.metadata.repoFullName,
      ...matchingEvidence.map((m) => `${m.evidence.filePath} ${m.evidence.description} ${m.evidence.sourceSnippet}`),
      ...matchingChunks.map((c) => `${c.chunk.filePath} ${c.chunk.symbolName || ''} ${c.chunk.content}`),
      ...Object.values(index.records).map((r) => `${r.filePath} ${r.sourceSnippet}`),
    ]
      .join('\n')
      .toLowerCase();

    const matchedTokens = techTokens.filter((tok) => this.matchesToken(retrievedText, tok));
    const coverageRatio = matchedTokens.length / techTokens.length;

    const topScorePass =
      (matchingEvidence.length > 0 && matchingEvidence[0].score >= 3.0) ||
      (matchingChunks.length > 0 && matchingChunks[0].score >= 4.0);

    // Require at least 50% of meaningful technical concepts to actually appear in indexed repository artifacts
    if (!topScorePass || coverageRatio < 0.5) {
      const missingTokens = techTokens.filter((tok) => !this.matchesToken(retrievedText, tok));
      return {
        sufficient: false,
        reason: `Insufficient evidence coverage (${matchedTokens.length}/${techTokens.length} technical terms matched; absent concepts: ${missingTokens.join(', ')}).`,
      };
    }

    return { sufficient: true };
  }

  /**
   * Ask a question against an indexed repository snapshot.
   */
  static async answerQuestion(params: {
    analysisId: string;
    snapshotId: string;
    repoFullName: string;
    commitSha: string;
    question: string;
  }): Promise<QuestionResult> {
    const questionId = `q_${createHash('sha256').update(`${params.snapshotId}:${params.question}`).digest('hex').slice(0, 12)}`;

    // 1. Load authoritative EvidenceIndex
    const index = evidenceStore.getIndex(params.snapshotId);
    if (!index) {
      throw new Error(`Repository snapshot "${params.snapshotId}" is not indexed. Run evidence indexing first.`);
    }

    // 2. Deterministic Lexical Retrieval (BM25)
    const matchingEvidence = EvidenceRetriever.searchEvidence(index, {
      query: params.question,
      limit: 12,
      minScore: 1.5,
    });

    const matchingChunks = EvidenceRetriever.searchChunks(index, {
      query: params.question,
      limit: 5,
      minScore: 2.0,
    });

    // 3. Check evidence sufficiency (concept coverage + static feasibility)
    const sufficiency = this.assessEvidenceSufficiency(
      params.question,
      index,
      matchingEvidence,
      matchingChunks
    );

    if (!sufficiency.sufficient) {
      const emptyResult: QuestionResult = {
        questionId,
        analysisId: params.analysisId,
        snapshotId: params.snapshotId,
        question: params.question,
        answer: `I could not find sufficient source code evidence or documentation in repository ${params.repoFullName} to answer this question. ${sufficiency.reason || 'The relevant concepts were not observed in the indexed snapshot.'}`,
        confidence: 'insufficient_evidence',
        citedEvidence: [],
        limitations: sufficiency.reason || 'No matching source files, symbols, or manifests discovered.',
        createdAt: new Date().toISOString(),
      };
      this.questionCache.set(questionId, emptyResult);
      return emptyResult;
    }

    // 4. Construct compact grounded prompt
    const prompt = buildGroundedQAPrompt({
      repoFullName: params.repoFullName,
      commitSha: params.commitSha,
      question: params.question,
      evidenceRecords: matchingEvidence.map((m) => m.evidence),
      sourceChunks: matchingChunks.map((m) => m.chunk),
    });

    // 5. Query LLM provider with structured JSON schema
    let rawAnswer = '';
    let confidence: QuestionResult['confidence'] = 'high';
    let citedEvidenceIds: string[] = [];
    let limitations: string | undefined;
    let usedDeterministicFallback = false;

    try {
      const { data } = await defaultLLMProvider.generateStructured<{
        answer: string;
        confidence: 'verified' | 'high' | 'inferred' | 'insufficient_evidence';
        citedEvidenceIds: string[];
        limitations?: string;
      }>(
        prompt,
        'A JSON object with answer (string), confidence (string), citedEvidenceIds (array of string IDs), limitations (optional string)',
        {
          systemPrompt: ADVANCED_SYSTEM_PROMPT,
          temperature: 0.2,
          timeoutMs: 120000,
        }
      );

      rawAnswer = data.answer || '';
      confidence = data.confidence || 'high';
      citedEvidenceIds = Array.isArray(data.citedEvidenceIds) ? data.citedEvidenceIds : [];
      limitations = data.limitations;
    } catch (err: unknown) {
      // Honest degraded deterministic fallback (never marked as LLM-verified)
      usedDeterministicFallback = true;
      const topEvidence = matchingEvidence
        .slice(0, 3)
        .map((e) => `• ${e.evidence.description} (${e.evidence.filePath}:${e.evidence.startLine})`)
        .join('\n');
      rawAnswer = `Deterministic evidence fallback (local LLM synthesis unavailable):\n${topEvidence}`;
      citedEvidenceIds = matchingEvidence.slice(0, 3).map((e) => e.evidence.id);
      confidence = 'inferred';
      limitations = `Local LLM provider failed or timed out; raw retrieved evidence surfaced instead (${err instanceof Error ? err.message : String(err)}).`;
    }

    // 6. Strict Citation Validation (never mask hallucinated citations with unrelated evidence)
    const validation = CitationValidator.validateCitationList(citedEvidenceIds, index, {
      repoFullName: params.repoFullName,
      commitSha: params.commitSha,
    });

    let finalEvidence = validation.resolved;
    let rejectionNote = '';

    if (confidence === 'insufficient_evidence') {
      // Explicit abstention must never attach misleading evidence citations unless explicitly validated
      finalEvidence = [];
    } else if (!usedDeterministicFallback && citedEvidenceIds.length > 0 && validation.resolved.length === 0) {
      // Model cited IDs that ALL failed provenance/existence check: refuse to fabricate supporting evidence
      finalEvidence = [];
      confidence = 'insufficient_evidence';
      rejectionNote = `All ${validation.rejectedIds.length} cited evidence ID(s) failed provenance validation; answer downgraded to insufficient_evidence.`;
      rawAnswer = `I could not verify supporting citations for this query in ${params.repoFullName}. ${rejectionNote}`;
    } else if (validation.rejectedIds.length > 0) {
      rejectionNote = `Note: ${validation.rejectedIds.length} invalid citation(s) were rejected.`;
    }

    const result: QuestionResult = {
      questionId,
      analysisId: params.analysisId,
      snapshotId: params.snapshotId,
      question: params.question,
      answer: rawAnswer,
      confidence,
      citedEvidence: finalEvidence,
      limitations: [rejectionNote, limitations].filter(Boolean).join(' ') || undefined,
      createdAt: new Date().toISOString(),
    };

    this.questionCache.set(questionId, result);
    return result;
  }

  static getQuestionResult(questionId: string): QuestionResult | null {
    return this.questionCache.get(questionId) || null;
  }
}
