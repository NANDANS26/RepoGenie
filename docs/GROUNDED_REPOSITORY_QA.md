# Grounded Repository Q&A Architecture

**Document Version:** 1.1.0  
**Date:** November 18, 2026  
**Module:** `server/src/intelligence/qaEngine.ts`  
**Authority:** The TypeScript source files (`server/src/intelligence/qaEngine.ts` and `server/src/intelligence/citationValidator.ts`) are the authoritative definitions.

---

## 1. Overview & Operational Principles

The Grounded Repository Q&A engine allows developers, students, and teams to ask natural language technical questions about a specific repository commit.

### Core Principles:
1. **Evidence-Grounded Prompting:** Answers are generated from retrieved evidence records and source chunks provided directly in the prompt context.
2. **Honest Insufficiency:** If evidence is not found in the indexed files (based on configured BM25 heuristic score thresholds: evidence score < 3.0 and chunk score < 4.0), the engine immediately returns `confidence: "insufficient_evidence"` without querying the LLM.
3. **Validated Provenance:** Citations returned by the model are validated for index existence and commit SHA match before inclusion.
4. **Zero Code Execution:** Untrusted repository code is analyzed as text only; no shell, compilation, or execution occurs.

---

## 2. Request & Execution Flow

```
User Question: "Where is user login authentication handled?"
      │
      ▼
1. Validate snapshotId & load EvidenceIndex
      │
      ▼
2. BM25 Lexical Retrieval:
   - Search evidence records & source chunks
   - Target tokens: "user", "login", "authentication", "route"
      │
      ▼
3. Evidence Sufficiency Heuristic Check:
   - Does top evidence match have score >= 3.0 OR top chunk have score >= 4.0?
   - NO  ──► Return confidence: "insufficient_evidence" immediately.
   - YES ──► Proceed to step 4.
      │
      ▼
4. Compact Grounded Prompt:
   - Frame top 12 evidence records & top 5 source chunks
   - Enforce untrusted data delimiters and JSON output schema
      │
      ▼
5. Query Qwen via OllamaProvider:
   - Model generates technical answer and returns citedEvidenceIds
      │
      ▼
6. CitationValidator:
   - Verify every cited ID exists in index for this exact commit
   - Strip invalid or stale commit IDs
      │
      ▼
7. Return QuestionResult to Client:
   - Structured answer, confidence level, and verified EvidenceRecord[]
```

---

## 3. Citation Verification & Limitations

* **Implemented Validation:** The engine verifies that every cited ID is an actual index record for the current commit SHA and belongs to the repository.
* **Limitation:** The engine does not perform automated semantic entailment checking to mathematically verify that the text of the answer is logically entailed by the cited snippet. Users inspect the attached snippet in the UI to confirm the finding.

---

## 4. API Contract

### Request: `POST /api/v1/analysis/:analysisId/questions`
```json
{
  "question": "Where are the API routes defined?"
}
```

### Response:
```json
{
  "success": true,
  "result": {
    "questionId": "q_7a8b9c...",
    "analysisId": "an_0826f0...",
    "snapshotId": "NANDANS26/RepoGenie@c3224ee1...",
    "question": "Where are the API routes defined?",
    "answer": "API routes are registered in server/src/routes/api.ts using Express Router...",
    "confidence": "verified",
    "citedEvidence": [
      {
        "id": "ev_route_fact_1234567890abcdef",
        "filePath": "server/src/routes/api.ts",
        "startLine": 12,
        "endLine": 14,
        "category": "ROUTE_FACT",
        "description": "Verified HTTP route GET /status declared in server/src/routes/api.ts",
        "sourceSnippet": "router.get('/status', handleStatus);"
      }
    ]
  }
}
```
