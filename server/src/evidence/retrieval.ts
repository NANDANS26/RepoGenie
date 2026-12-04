/**
 * Deterministic Lexical Retrieval Engine (BM25-Weighted Scoring)
 * Ranks evidence records and source chunks by symbol matching, path proximity, and term relevance.
 */

import type {
  EvidenceIndex,
  ScoredChunk,
  ScoredEvidence,
  SearchQueryOptions,
} from './types.ts';

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by',
  'is', 'are', 'was', 'were', 'it', 'this', 'that', 'from', 'as', 'be', 'how', 'what',
  'where', 'why', 'can', 'does', 'do',
]);

export class EvidenceRetriever {
  /**
   * Search an indexed repository snapshot for the most relevant evidence records.
   */
  static searchEvidence(
    index: EvidenceIndex,
    options: SearchQueryOptions
  ): ScoredEvidence[] {
    const queryTokens = this.tokenize(options.query);
    if (queryTokens.length === 0) {
      return [];
    }

    const records = Object.values(index.records);
    const scored: ScoredEvidence[] = [];

    // Filter by category or path prefix if requested
    const candidates = records.filter((rec) => {
      if (options.categories && options.categories.length > 0) {
        if (!options.categories.includes(rec.category)) return false;
      }
      if (options.filePathPrefix && !rec.filePath.startsWith(options.filePathPrefix)) {
        return false;
      }
      return true;
    });

    const docFreq = this.calculateDocumentFrequencies(
      candidates.map((c) => `${c.filePath} ${c.description} ${c.sourceSnippet}`)
    );

    for (const rec of candidates) {
      const matchReasons: string[] = [];
      let score = 0;

      const pathLower = rec.filePath.toLowerCase();
      const descLower = rec.description.toLowerCase();
      const snippetLower = rec.sourceSnippet.toLowerCase();

      // Check exact symbol query boost
      if (options.symbolName) {
        const symbolLower = options.symbolName.toLowerCase();
        if (snippetLower.includes(symbolLower) || descLower.includes(symbolLower)) {
          score += 25;
          matchReasons.push(`Exact symbol match: "${options.symbolName}"`);
        }
      }

      for (const token of queryTokens) {
        const idf = Math.log(1 + (candidates.length - (docFreq.get(token) || 0) + 0.5) / ((docFreq.get(token) || 0) + 0.5));

        // Path match (high weight)
        if (pathLower.includes(token)) {
          score += 8 * Math.max(idf, 0.5);
          matchReasons.push(`Path matches token "${token}"`);
        }

        // Description match (medium weight)
        const descMatches = this.countOccurrences(descLower, token);
        if (descMatches > 0) {
          score += (descMatches * 3) * Math.max(idf, 0.5);
          matchReasons.push(`Description matches "${token}" (x${descMatches})`);
        }

        // Snippet match (standard weight)
        const snippetMatches = this.countOccurrences(snippetLower, token);
        if (snippetMatches > 0) {
          score += (snippetMatches * 1.5) * Math.max(idf, 0.5);
          matchReasons.push(`Code snippet matches "${token}" (x${snippetMatches})`);
        }
      }

      // Bonus for verified evidence
      if (rec.confidence === 'verified') {
        score += 2;
      }

      if (score >= (options.minScore || 1.0)) {
        scored.push({
          evidence: rec,
          score: Math.round(score * 100) / 100,
          matchReasons: Array.from(new Set(matchReasons)),
        });
      }
    }

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, options.limit || 15);
  }

  /**
   * Search indexed source chunks to retrieve relevant context blocks for Qwen reasoning.
   */
  static searchChunks(
    index: EvidenceIndex,
    options: SearchQueryOptions
  ): ScoredChunk[] {
    const queryTokens = this.tokenize(options.query);
    if (queryTokens.length === 0) {
      return [];
    }

    const scored: ScoredChunk[] = [];
    const candidates = options.filePathPrefix
      ? index.chunks.filter((c) => c.filePath.startsWith(options.filePathPrefix!))
      : index.chunks;

    for (const chunk of candidates) {
      const matchReasons: string[] = [];
      let score = 0;

      const pathLower = chunk.filePath.toLowerCase();
      const contentLower = chunk.content.toLowerCase();
      const symbolLower = chunk.symbolName?.toLowerCase() || '';

      // Direct symbol match boost
      if (options.symbolName) {
        const targetSymbol = options.symbolName.toLowerCase();
        if (symbolLower === targetSymbol || contentLower.includes(targetSymbol)) {
          score += 30;
          matchReasons.push(`Symbol target match: "${options.symbolName}"`);
        }
      }

      for (const token of queryTokens) {
        if (symbolLower.includes(token)) {
          score += 12;
          matchReasons.push(`Symbol declared matches "${token}"`);
        }
        if (pathLower.includes(token)) {
          score += 6;
          matchReasons.push(`File path matches "${token}"`);
        }
        const occurrences = this.countOccurrences(contentLower, token);
        if (occurrences > 0) {
          score += Math.min(occurrences * 2, 10);
          matchReasons.push(`Content matches "${token}" (x${occurrences})`);
        }
      }

      if (score >= (options.minScore || 1.0)) {
        scored.push({
          chunk,
          score: Math.round(score * 100) / 100,
          matchReasons: Array.from(new Set(matchReasons)),
        });
      }
    }

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, options.limit || 8);
  }

  /**
   * Tokenize and normalize query text into clean search tokens.
   */
  private static tokenize(text: string): string[] {
    return text
      .toLowerCase()
      .replace(/[^a-z0-9_.-]/g, ' ')
      .split(/\s+/)
      .map((t) => t.trim())
      .filter((t) => t.length > 1 && !STOP_WORDS.has(t));
  }

  private static countOccurrences(text: string, term: string): number {
    let count = 0;
    let pos = 0;
    while ((pos = text.indexOf(term, pos)) !== -1) {
      count++;
      pos += term.length;
    }
    return count;
  }

  private static calculateDocumentFrequencies(docs: string[]): Map<string, number> {
    const df = new Map<string, number>();
    for (const doc of docs) {
      const tokens = new Set(this.tokenize(doc));
      for (const token of tokens) {
        df.set(token, (df.get(token) || 0) + 1);
      }
    }
    return df;
  }
}
