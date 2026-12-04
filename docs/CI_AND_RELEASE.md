# CI & Release Engineering

**Workflow Definition:** [.github/workflows/ci.yml](file:///d:/repogenie/.github/workflows/ci.yml)

---

## 1. Continuous Integration Pipeline

Every push and pull request targeting `main` or `feat/repo-intelligence-foundation` executes the `verify` job on `ubuntu-latest` with Node.js 20:

1. `npm ci` — deterministic lockfile installation.
2. `npm run lint` — ESLint 9 + `typescript-eslint` verification across `src/`, `server/`, `tests/`, and `functions/` (zero-error and zero-warning gate).
3. `npm test` — full Vitest suite (10 test files, 49 tests) verifying secret scanning, GitHub ingestion, static analysis, evidence extraction, citation audit, Ollama provider behavior, orchestrator pipeline, QA grounding, and PDF/DOCX/PPTX generators.
4. `npm run build` — `tsc -b` strict TypeScript compilation across frontend + server tsconfigs followed by `vite build`.

---

## 2. Local Pre-Release Checklist

Before tagging or merging any release branch:

```powershell
npm run lint
npm test
npm run build
```

Verify that:
- All 10 test files / 49 tests pass without skipped assertions.
- `.env` and `.repogenie_cache/` remain untracked in `git status`.
- Production server responds with HTTP 200 on `/` and `GET /api/v1/health`.
