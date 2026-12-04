# RepoGenie Benchmark Suite

Isolated, reproducible validation benchmarks covering repository understanding, grounded Q&A, and adversarial repository security.

## Directory Layout

- `fixtures/`: Self-contained synthetic repository fixtures (`small-service`, `medium-fullstack`, `large-modular`, `monorepo-workspace`, `unfamiliar-layout`, `adversarial-malicious`).
- `ground-truth/`: Independently specified expected facts per repository fixture (`*.ground-truth.json`) and curated Q&A ground-truth datasets (`qa-evaluation-corpus.json`).
- `runner/`: Deterministic TypeScript runners using isolated `.repogenie_benchmark_cache/` storage so production `.repogenie_cache/` is never polluted.
- `results/`: Machine-readable JSON benchmark outputs.

## Running Benchmarks

```bash
# Workstream A: Repository Benchmark Suite
npx tsx benchmarks/runner/runRepoBenchmark.ts

# Workstream B: Grounded Q&A Evaluation (requires Ollama qwen3.5:4b for live pass)
npx tsx benchmarks/runner/runQAEvaluation.ts
```
