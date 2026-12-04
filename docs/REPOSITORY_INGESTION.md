# RepoGenie Repository Ingestion Engine Architecture

**Document Version:** 1.0.0  
**Date:** November 18, 2026  
**Module:** `server/src/github/`  

---

## 1. Overview & Objectives

The RepoGenie Ingestion Engine transitions the application from superficial metadata inspection to deep, deterministic codebase indexing. It retrieves complete directory structures, resolves immutable commit SHAs, classifies repository files, excludes binary and vendor artifacts, redacts sensitive credentials, and produces a structured, reproducible snapshot for downstream static analysis and LLM reasoning.

---

## 2. Ingestion Pipeline Workflow

```
[User / Client]
       │
       ▼  POST /api/v1/repo/snapshot { owner, repo, ref }
┌──────────────────────────────────────────────────────────┐
│  SnapshotService (server/src/github/snapshotService.ts)  │
└──────┬───────────────────────────────────────────────────┘
       │
       ├─► 1. Commit SHA Pinning
       │      Calls GitHub API: /repos/{owner}/{repo}/commits/{ref}
       │      Resolves ref/branch to exact 40-character commit hash.
       │      Prevents race conditions if new commits are pushed.
       │
       ├─► 2. Recursive Git Tree Traversal
       │      Calls GitHub API: /repos/{owner}/{repo}/git/trees/{sha}?recursive=1
       │      Discovers nested files and folders across the whole repository.
       │      Detects if response is truncated (>100,000 objects).
       │
       ├─► 3. File Classification & Policy Filtering
       │      Classifier ranks files by deterministic priority:
       │      Manifests > Configs > CI/CD > Routes > Models > Core Source > Tests.
       │      Excludes vendor dirs (node_modules, vendor, dist, build, .git).
       │      Excludes binary formats (.png, .zip, .exe, .wasm, etc.).
       │      Excludes secret files (.env, *.pem, id_rsa, credentials.json).
       │
       ├─► 4. Bounded Concurrency Blob Retrieval
       │      Downloads selected blobs via /git/blobs/{sha}.
       │      Worker pool limits concurrency to 5 parallel requests.
       │      Decodes base64 safely into UTF-8 text strings.
       │
       ├─► 5. Secret Detection & In-Memory Redaction
       │      SecretScanner checks for tokens, API keys, and private key blocks.
       │      Replaces credentials with [REDACTED_SECRET:<type>].
       │      Maintains redaction counts and audit warnings.
       │
       └─► 6. Snapshot Cache & Output
              Caches snapshot in memory keyed by: `${owner}/${repo}@${commitSha}`.
              Returns canonical RepositorySnapshot object.
```

---

## 3. Core Components

### 3.1 GitHubClient (`server/src/github/githubClient.ts`)
* **Authentication:** Uses server-side `GITHUB_TOKEN` from environment when configured; works unauthenticated for public repositories.
* **Rate-Limit Resilience:** Tracks `x-ratelimit-remaining`, `x-ratelimit-reset`, and `retry-after` headers with bounded exponential backoff.
* **Pagination:** Traverses user repositories across pages (`per_page=100`), resolving the previous 100-repository limitation.

### 3.2 FileClassifier (`server/src/github/classifier.ts`)
* **Categories:** `manifest`, `config`, `source`, `route`, `model`, `test`, `documentation`, `ci_cd`, `binary_asset`, `vendor_generated`, `sensitive_secret`.
* **Selection Quotas:** Configurable limits via `REPO_MAX_SELECTED_FILES` (default 60) and `REPO_MAX_FILE_BYTES` (default 256 KB) ensure memory safety.

### 3.3 SecretScanner (`server/src/security/secretScanner.ts`)
* **Path Exclusions:** `.env*`, `*.pem`, `*.key`, `id_rsa*`, `service-account*.json`.
* **Regex Token Signatures:** GitHub tokens (`ghp_`), OpenAI (`sk-`), Google API keys (`AIza`), AWS keys (`AKIA`), and RSA/EC private key headers.

---

## 4. Canonical Snapshot Schema (`RepositorySnapshot`)

```typescript
interface RepositorySnapshot {
  identity: {
    owner: string;
    repo: string;
    fullName: string;
    defaultBranch: string;
    resolvedRef: string;
    commitSha: string;
    isPrivate: boolean;
    description?: string;
    license?: string;
  };
  commitSha: string;
  ingestedAt: string;
  tree: DiscoveredTreeItem[];
  selectedFiles: SelectedSourceFile[];
  manifests: Record<string, string>;
  languages: Record<string, number>;
  statistics: IngestionStatistics;
  warnings: string[];
}
```

---

## 5. Security & Isolation Guarantees

* **Untrusted Input:** Repository files are treated as data, never executed as code or build scripts.
* **No Client Token Leakage:** GitHub tokens and Ollama URLs are strictly maintained on the server backend.
* **Prompt Injection Defense:** Source text passed to the LLM is fenced within untrusted data delimiters accompanied by system anti-injection instructions.
