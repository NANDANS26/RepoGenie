/**
 * Canonical Evidence Engine Data Model
 * Shared across ingestion, deterministic analysis, LLM reasoning, and grounded Q&A.
 */

export type EvidenceCategory =
  | 'DIRECT_FACT'
  | 'SOURCE_CODE_OBSERVATION'
  | 'MANIFEST_FACT'
  | 'CONFIGURATION_FACT'
  | 'ROUTE_FACT'
  | 'DATABASE_FACT'
  | 'TESTING_FACT'
  | 'DEPLOYMENT_FACT'
  | 'DEPENDENCY_FACT'
  | 'DETERMINISTIC_RISK'
  | 'LLM_INFERENCE'
  | 'UNSUPPORTED_OR_UNKNOWN';

export type ExtractionMethod =
  | 'ast_parser'
  | 'manifest_parser'
  | 'regex_pattern'
  | 'line_metric'
  | 'classifier'
  | 'llm_reasoning'
  | 'file_system'
  | 'framework_ast'
  | 'pattern_match'
  | 'manifest_route';

export type SupportConfidence = 'verified' | 'high' | 'inferred' | 'unknown';

export interface EvidenceRecord {
  id: string; // Deterministic SHA-256 derived identifier
  repoFullName: string;
  snapshotId: string;
  commitSha: string;
  filePath: string;
  fileBlobSha: string;
  contentHash: string;
  startLine: number;
  endLine: number;
  category: EvidenceCategory;
  extractionMethod: ExtractionMethod;
  sourceSnippet: string;
  description: string;
  confidence: SupportConfidence;
  timestamp: string;
  extractionVersion: string;
  metadata?: Record<string, unknown>;
}

export interface SourceChunk {
  chunkId: string;
  filePath: string;
  commitSha: string;
  contentHash: string;
  startLine: number;
  endLine: number;
  symbolName?: string;
  symbolType?: 'function' | 'class' | 'interface' | 'route' | 'config' | 'module' | 'general';
  language: string;
  content: string;
  tokenEstimate: number;
  associatedEvidenceIds: string[];
}

export interface SearchQueryOptions {
  query: string;
  categories?: EvidenceCategory[];
  filePathPrefix?: string;
  symbolName?: string;
  limit?: number;
  minScore?: number;
}

export interface ScoredEvidence {
  evidence: EvidenceRecord;
  score: number;
  matchReasons: string[];
}

export interface ScoredChunk {
  chunk: SourceChunk;
  score: number;
  matchReasons: string[];
}

export interface EvidenceIndexMetadata {
  snapshotId: string;
  commitSha: string;
  repoFullName: string;
  totalRecords: number;
  totalChunks: number;
  categoriesCount: Record<string, number>;
  indexedAt: string;
  extractionVersion: string;
}

export interface EvidenceIndex {
  metadata: EvidenceIndexMetadata;
  records: Record<string, EvidenceRecord>;
  chunks: SourceChunk[];
}
