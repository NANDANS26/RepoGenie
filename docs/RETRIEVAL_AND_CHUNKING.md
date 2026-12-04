# Source Chunking and Lexical Retrieval Architecture

**Document Version:** 1.1.0  
**Date:** November 18, 2026  
**Module:** `server/src/evidence/chunker.ts` & `server/src/evidence/retrieval.ts`  
**Authority:** The TypeScript source files (`server/src/evidence/chunker.ts` and `server/src/evidence/retrieval.ts`) are the authoritative definitions.

---

## 1. Source Chunking (`SourceChunker`)

### Objectives:
* Break repository source files into semantically coherent blocks without splitting small functions.
* Preserve exact line numbers (`startLine`, `endLine`) without drift across Windows (`\r\n`) and Unix (`\n`) line endings.
* Stay strictly within the **8192-token context budget** of the local Qwen model.

### Chunking Parameters:
* **Target Line Budget:** ~80 lines per chunk.
* **Overlap:** 12 lines of overlap between adjacent chunks to prevent cutting context at boundaries.
* **Character Limit:** Max 3,200 characters (~800 tokens) per chunk.
* **Semantic Boundary Alignment:** Uses declaration scanners to align chunk cutoffs with `class`, `function`, `def`, `router`, and `export` statements when within 15 lines of the target boundary.

```typescript
export interface SourceChunk {
  chunkId: string;                // Deterministic SHA-256 ID: chk_<16-char-hash>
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

## 2. Deterministic Lexical Retrieval (`EvidenceRetriever`)

RepoGenie implements an offline, deterministic BM25-weighted ranking engine. It operates completely in-process without requiring external vector databases or remote embedding services. It targets exact code symbols, file paths, and manifest terms directly.

### Scoring Formula & Boosts:
1. **Symbol Target Boost (+25 to +30 pts):** Exact match for searched function names, route names, or exported identifiers.
2. **File Path Match (+8 pts * IDF):** Proximity between query terms and file paths (e.g. `routes/auth.ts` when querying "auth route").
3. **Description Match (+3 pts * IDF):** Matches inside human-readable finding descriptions.
4. **Code Snippet Match (+1.5 pts * IDF):** Text occurrences in source code excerpts.
5. **Verified Confidence Bonus (+2 pts):** Boosts deterministic facts over inferred claims.

### Query Tokenization:
* Strips punctuation, normalizes case, removes common stop words (`a`, `the`, `in`, `to`, `is`, `where`, `how`).
* Computes Inverse Document Frequency (IDF) dynamically across candidate records:
  $$\text{IDF} = \ln\left(1 + \frac{N - n + 0.5}{n + 0.5}\right)$$

---

## 3. Evidence Sufficiency Gating (Heuristic Threshold)

In `server/src/intelligence/qaEngine.ts`, before issuing any prompt to the LLM, the retrieval results are evaluated against configured heuristic thresholds:

```typescript
const hasSufficientEvidence =
  (matchingEvidence.length > 0 && matchingEvidence[0].score >= 3.0) ||
  (matchingChunks.length > 0 && matchingChunks[0].score >= 4.0);
```

- **Nature of Threshold:** This `3.0` (for evidence records) and `4.0` (for raw chunks) cutoff is an empirically configured heuristic designed to filter out noisy keyword-only coincidences (e.g., query tokens matching generic terms across unrelated files).
- **Behavior:** If the top-scoring evidence fails to reach this heuristic threshold, the engine immediately returns `confidence: "insufficient_evidence"` and halts processing. It does not query the LLM, preventing hallucinated answers when no relevant code exists in the indexed snapshot.
- **Evaluation Status:** This threshold is a rule-based heuristic and has not been calibrated against an external labeled evaluation dataset.
