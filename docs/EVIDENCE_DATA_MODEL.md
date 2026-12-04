# RepoGenie Canonical Evidence Data Model

**Document Version:** 1.1.0  
**Date:** November 18, 2026  
**Module:** `server/src/evidence/types.ts` & `server/src/evidence/identity.ts`  
**Authority:** The TypeScript source files (`server/src/evidence/types.ts` and `server/src/evidence/identity.ts`) are the authoritative definitions.

---

## 1. Schema Definitions

### 1.1 Evidence Categories (`EvidenceCategory`)
Defined in `server/src/evidence/types.ts`:

```typescript
export type EvidenceCategory =
  | 'DIRECT_FACT'              // Directly observed framework match or entry point
  | 'SOURCE_CODE_OBSERVATION'  // Specific line-level code observation
  | 'MANIFEST_FACT'            // Explicit dependency/version from manifest
  | 'CONFIGURATION_FACT'       // Configuration file property or flag
  | 'ROUTE_FACT'               // HTTP method and route registration
  | 'DATABASE_FACT'            // Database client, ORM, or schema definition
  | 'TESTING_FACT'             // Test framework or script configuration
  | 'DEPLOYMENT_FACT'          // CI/CD workflow, Dockerfile, or hosting config
  | 'DEPENDENCY_FACT'          // Verified dependency relationship
  | 'DETERMINISTIC_RISK'       // Concrete static risk indicator (e.g. secret, missing lockfile)
  | 'LLM_INFERENCE'            // Supported AI deduction citing facts
  | 'UNSUPPORTED_OR_UNKNOWN';  // Explicit unavailable measurement or unindexed scope
```

### 1.2 Extraction Method (`ExtractionMethod`)
Defined in `server/src/evidence/types.ts`:

```typescript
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
```

### 1.3 Confidence Levels (`SupportConfidence`)
Defined in `server/src/evidence/types.ts`:

```typescript
export type SupportConfidence = 'verified' | 'high' | 'inferred' | 'unknown';
```

### 1.4 Evidence Record (`EvidenceRecord`)
Defined in `server/src/evidence/types.ts`:

```typescript
export interface EvidenceRecord {
  id: string;                     // Deterministic SHA-256 identifier: ev_<category>_<hash>
  repoFullName: string;           // e.g. "NANDANS26/RepoGenie"
  snapshotId: string;             // Snapshot key, e.g. "NANDANS26/RepoGenie@c3224ee1..."
  commitSha: string;              // Pinned 40-character commit hash
  filePath: string;               // Normalized path, e.g. "server/src/routes/api.ts"
  fileBlobSha: string;            // Git blob SHA
  contentHash: string;            // 12-char SHA-256 hash of sourceSnippet
  startLine: number;              // 1-indexed start line
  endLine: number;                // 1-indexed end line
  category: EvidenceCategory;     // Exact category from EvidenceCategory union
  extractionMethod: ExtractionMethod; // Method used to extract this fact
  sourceSnippet: string;          // Verifiable excerpt of source code
  description: string;            // Human-readable summary
  confidence: SupportConfidence;  // Confidence level
  timestamp: string;              // ISO-8601 creation timestamp
  extractionVersion: string;      // Extraction version, e.g. "2.0.0"
  metadata?: Record<string, unknown>;
}
```

### 1.5 Source Chunk (`SourceChunk`)
Defined in `server/src/evidence/types.ts`:

```typescript
export interface SourceChunk {
  chunkId: string;                // Deterministic SHA-256 identifier: chk_<hash>
  filePath: string;               // Normalized file path
  commitSha: string;              // Pinned 40-character commit hash
  contentHash: string;            // 12-char SHA-256 hash of slice content
  startLine: number;              // 1-indexed start line
  endLine: number;                // 1-indexed end line
  symbolName?: string;            // Predominant symbol name in chunk
  symbolType?: 'function' | 'class' | 'interface' | 'route' | 'config' | 'module' | 'general';
  language: string;               // Inferred language
  content: string;                // Chunk content slice
  tokenEstimate: number;          // Estimated token count (Math.ceil(chars / 4))
  associatedEvidenceIds: string[];// Associated evidence IDs
}
```

---

## 2. Deterministic Identifier Derivation (`EvidenceIdentity`)

All identifiers in `server/src/evidence/identity.ts` are 100% deterministic, cryptographic derivations. Neither `Math.random()` nor timestamps are used in ID generation.

### 2.1 Evidence Record ID Derivation
```typescript
const version = params.extractionVersion || EXTRACTION_VERSION; // "2.0.0"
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
const id = `ev_${params.category.toLowerCase()}_${hash}`;
```
- **Prefix:** `ev_`
- **Category:** Lowercased category string (e.g. `direct_fact`, `route_fact`)
- **Hash:** First 16 hexadecimal characters of SHA-256 digest of joined components.

### 2.2 Source Chunk ID Derivation
```typescript
const raw = [
  params.commitSha.toLowerCase(),
  params.filePath.replace(/\\/g, '/').toLowerCase(),
  params.startLine,
  params.endLine,
  params.contentHash,
].join('::');

const hash = createHash('sha256').update(raw).digest('hex').slice(0, 16);
const chunkId = `chk_${hash}`;
```
- **Prefix:** `chk_`
- **Hash:** First 16 hexadecimal characters of SHA-256 digest of joined components.

### 2.3 Content Hash Derivation
```typescript
static hashContent(content: string): string {
  return createHash('sha256').update(content.trim()).digest('hex').slice(0, 12);
}
```
- First 12 hexadecimal characters of SHA-256 digest of trimmed content.

---

## 3. Provenance and Isolation Invariants

Defined in `EvidenceIdentity.validateEvidenceProvenance`:

1. **Repository Isolation:** `evidence.repoFullName.toLowerCase() === expectedContext.repoFullName.toLowerCase()`.
2. **Commit SHA Pinning:** `evidence.commitSha.toLowerCase() === expectedContext.commitSha.toLowerCase()`. Any attempt to cite evidence from an older commit or another branch fails immediately.
3. **Line Range Sanity:** `evidence.startLine <= evidence.endLine`.
