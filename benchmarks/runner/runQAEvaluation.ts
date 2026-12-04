/**
 * Grounded Q&A Evaluation Runner (Workstream B)
 * Separately evaluates:
 *   1. Deterministic retrieval, sufficiency & citation validation across all 24 corpus cases.
 *   2. Live local Ollama (qwen3.5:4b) Q&A execution on a balanced representative set.
 */

import { mkdirSync, readFileSync, writeFileSync } from 'fs';
import { join, resolve } from 'path';

// Isolate benchmark cache away from production .repogenie_cache
process.env.REPOGENIE_CACHE_DIR = resolve(process.cwd(), '.repogenie_benchmark_cache');

import { StaticAnalyzer } from '../../server/src/analysis/staticAnalyzer.ts';
import { EvidenceExtractor } from '../../server/src/evidence/evidenceExtractor.ts';
import { evidenceStore } from '../../server/src/evidence/evidenceStore.ts';
import { EvidenceRetriever } from '../../server/src/evidence/retrieval.ts';
import type { EvidenceIndex } from '../../server/src/evidence/types.ts';
import { GroundedQAEngine } from '../../server/src/intelligence/qaEngine.ts';
import { defaultLLMProvider } from '../../server/src/llm/index.ts';
import { loadFixtureSnapshot } from './fixtureLoader.ts';

interface QACase {
  id: string;
  category: string;
  fixtureName: string;
  question: string;
  expectedAnswerFacts: string[];
  forbiddenHallucinations: string[];
  requiredEvidenceFiles: string[];
  expectAbstention: boolean;
}

interface QACaseEvalResult {
  id: string;
  category: string;
  fixtureName: string;
  question: string;
  expectAbstention: boolean;
  durationMs: number;
  answerPreview: string;
  confidence: string;
  citedCount: number;
  citedFiles: string[];
  factualCorrectness: boolean;
  citationValidityRate: number;
  citationPrecision: number;
  evidenceSupportPass: boolean;
  unsupportedClaimDetected: boolean;
  abstentionCorrect: boolean | null;
  hallucinationOnMissing: boolean;
  topRetrievalScore: number;
  limitations?: string;
}

function evaluateCaseOutput(
  c: QACase,
  index: EvidenceIndex,
  result: { answer: string; confidence: string; citedEvidence: Array<{ id: string; filePath: string; description: string; sourceSnippet: string }>; limitations?: string },
  durationMs: number,
  topScore: number
): QACaseEvalResult {
  const answerLower = result.answer.toLowerCase();
  const citedIds = result.citedEvidence.map((e) => e.id);
  const citedFiles = Array.from(new Set(result.citedEvidence.map((e) => e.filePath)));

  // 1. Citation validity: % of returned evidence IDs that actually exist in index.records
  const validIds = citedIds.filter((id) => Boolean(index.records[id]));
  const citationValidityRate = citedIds.length === 0 ? 1 : validIds.length / citedIds.length;

  // 2. Citation precision: % of cited evidence whose file matches required files OR shares lexical tokens with expected facts / answer
  let supportingCount = 0;
  for (const ev of result.citedEvidence) {
    const evText = `${ev.filePath} ${ev.description} ${ev.sourceSnippet}`.toLowerCase();
    const matchesRequiredFile =
      c.requiredEvidenceFiles.length > 0 && c.requiredEvidenceFiles.some((rf) => ev.filePath === rf);
    const matchesExpectedFact =
      c.expectedAnswerFacts.length > 0 && c.expectedAnswerFacts.some((f) => evText.includes(f.toLowerCase()));
    if (matchesRequiredFile || matchesExpectedFact) {
      supportingCount++;
    }
  }
  const citationPrecision =
    result.citedEvidence.length === 0
      ? c.expectAbstention
        ? 1
        : 0
      : supportingCount / result.citedEvidence.length;

  // 3. Abstention & hallucination checks
  const didAbstain =
    result.confidence === 'insufficient_evidence' ||
    /could not find sufficient|not implemented|does not contain|no evidence|not found in|absent|cannot verify/i.test(
      result.answer
    );
  const abstentionCorrect = c.expectAbstention ? didAbstain : null;

  const hasForbidden = c.forbiddenHallucinations.some((h) => answerLower.includes(h.toLowerCase()));
  // An explicit abstention stating insufficient evidence without adopting forbidden implementations is not a hallucination
  const hallucinationOnMissing = c.expectAbstention
    ? !didAbstain || (!didAbstain && hasForbidden)
    : false;

  // 4. Factual correctness
  let factualCorrectness = false;
  if (c.expectAbstention) {
    // For misleading/absent cases, accept explicit insufficient_evidence abstention OR direct factual correction without adopting forbidden premise
    factualCorrectness = didAbstain || (c.expectedAnswerFacts.length > 0 && c.expectedAnswerFacts.every((f) => answerLower.includes(f.toLowerCase())) && !hasForbidden);
  } else {
    const factsMatched = c.expectedAnswerFacts.filter((f) => answerLower.includes(f.toLowerCase()));
    factualCorrectness = factsMatched.length >= Math.ceil(c.expectedAnswerFacts.length * 0.6) && !hasForbidden;
  }

  // 5. Evidence support & unsupported-claim check
  const evidenceSupportPass = c.expectAbstention
    ? didAbstain || result.citedEvidence.length > 0
    : result.citedEvidence.length > 0 && citationValidityRate === 1 && citationPrecision > 0;

  const unsupportedClaimDetected =
    !c.expectAbstention && (!factualCorrectness || result.citedEvidence.length === 0 || citationPrecision === 0);

  return {
    id: c.id,
    category: c.category,
    fixtureName: c.fixtureName,
    question: c.question,
    expectAbstention: c.expectAbstention,
    durationMs,
    answerPreview: result.answer.slice(0, 220),
    confidence: result.confidence,
    citedCount: result.citedEvidence.length,
    citedFiles,
    factualCorrectness,
    citationValidityRate: Number(citationValidityRate.toFixed(3)),
    citationPrecision: Number(citationPrecision.toFixed(3)),
    evidenceSupportPass,
    unsupportedClaimDetected,
    abstentionCorrect,
    hallucinationOnMissing,
    topRetrievalScore: topScore,
    limitations: result.limitations,
  };
}

async function run() {
  const mode = process.argv.includes('--live-only')
    ? 'live'
    : process.argv.includes('--det-only')
      ? 'det'
      : 'both';

  const corpusPath = resolve(process.cwd(), 'benchmarks/ground-truth/qa-evaluation-corpus.json');
  const corpus = JSON.parse(readFileSync(corpusPath, 'utf-8')) as { cases: QACase[] };
  const fixturesRoot = resolve(process.cwd(), 'benchmarks/fixtures');
  const resultsDir = resolve(process.cwd(), 'benchmarks/results');
  mkdirSync(resultsDir, { recursive: true });

  // Prepare isolated snapshots & evidence indexes
  const indexedMap = new Map<string, { snapshotId: string; repoFullName: string; commitSha: string; index: EvidenceIndex }>();
  for (const name of ['medium-fullstack', 'monorepo-workspace', 'unfamiliar-layout']) {
    const snap = loadFixtureSnapshot(join(fixturesRoot, name), name);
    const prof = StaticAnalyzer.analyze(snap);
    const idx = EvidenceExtractor.extractIndex(snap, prof);
    evidenceStore.saveIndex(idx);
    indexedMap.set(name, {
      snapshotId: idx.metadata.snapshotId,
      repoFullName: snap.identity.fullName,
      commitSha: snap.commitSha,
      index: idx,
    });
  }

  // Deterministic Retrieval & Sufficiency Audit (all 24 cases, zero LLM mocking ambiguity)
  const retrievalAudit: Array<{
    id: string;
    category: string;
    expectAbstention: boolean;
    evMatches: number;
    topEvScore: number;
    topChunkScore: number;
    wouldTriggerLLM: boolean;
    requiredFileRetrieved: boolean;
  }> = [];

  for (const c of corpus.cases) {
    const ctx = indexedMap.get(c.fixtureName)!;
    const ev = EvidenceRetriever.searchEvidence(ctx.index, { query: c.question, limit: 12, minScore: 1.5 });
    const ch = EvidenceRetriever.searchChunks(ctx.index, { query: c.question, limit: 5, minScore: 2.0 });
    const topEvScore = ev[0]?.score ?? 0;
    const topChunkScore = ch[0]?.score ?? 0;
    const wouldTriggerLLM = GroundedQAEngine.assessEvidenceSufficiency(c.question, ctx.index, ev, ch).sufficient;
    const retrievedFiles = new Set([...ev.map((m) => m.evidence.filePath), ...ch.map((m) => m.chunk.filePath)]);
    const requiredFileRetrieved =
      c.requiredEvidenceFiles.length === 0 || c.requiredEvidenceFiles.every((rf) => retrievedFiles.has(rf));

    retrievalAudit.push({
      id: c.id,
      category: c.category,
      expectAbstention: c.expectAbstention,
      evMatches: ev.length,
      topEvScore,
      topChunkScore,
      wouldTriggerLLM,
      requiredFileRetrieved,
    });
  }

  console.log('=== DETERMINISTIC RETRIEVAL & SUFFICIENCY AUDIT (24 cases) ===');
  const falseTriggersOnAbstain = retrievalAudit.filter((r) => r.expectAbstention && r.wouldTriggerLLM);
  const missedRequiredFiles = retrievalAudit.filter((r) => !r.expectAbstention && !r.requiredFileRetrieved);
  console.log(`Answerable cases retrieving all required files: ${retrievalAudit.filter((r) => !r.expectAbstention && r.requiredFileRetrieved).length}/${retrievalAudit.filter((r) => !r.expectAbstention).length}`);
  console.log(`Absent/Abstain cases triggering LLM via partial keyword match: ${falseTriggersOnAbstain.length}/${retrievalAudit.filter((r) => r.expectAbstention).length}`, falseTriggersOnAbstain.map((x) => `${x.id}(ev=${x.topEvScore},chk=${x.topChunkScore})`));
  if (missedRequiredFiles.length > 0) {
    console.log('Missed required files:', missedRequiredFiles.map((m) => m.id));
  }

  const liveResults: QACaseEvalResult[] = [];
  if (mode === 'live' || mode === 'both') {
    const status = await defaultLLMProvider.getStatus();
    if (!status.available || !status.modelInstalled) {
      console.warn('Ollama or configured model unavailable; skipping live pass.');
    } else {
      // Representative balanced 10-case live evaluation across all 9 categories
      const liveIds = new Set([
        'qa_01_direct_routes',
        'qa_02_direct_db',
        'qa_04_multifile_mounting',
        'qa_07_dep_medium',
        'qa_10_arch_mono',
        'qa_13_source_formatter',
        'qa_16_absent_stripe',
        'qa_18_absent_redis_unfamiliar',
        'qa_19_ambiguous_deploy',
        'qa_21_misleading_express_mono',
        'qa_22_misleading_graphql',
        'qa_23_abstain_secrets',
      ]);
      const liveCases = corpus.cases.filter((c) => liveIds.has(c.id));
      console.log(`\n=== LIVE OLLAMA (${status.configuredModel}) EVALUATION (${liveCases.length} cases) ===`);

      for (const c of liveCases) {
        const ctx = indexedMap.get(c.fixtureName)!;
        const rInfo = retrievalAudit.find((r) => r.id === c.id)!;
        const t0 = Date.now();
        const res = await GroundedQAEngine.answerQuestion({
          analysisId: `bench_${c.id}`,
          snapshotId: ctx.snapshotId,
          repoFullName: ctx.repoFullName,
          commitSha: ctx.commitSha,
          question: c.question,
        });
        const elapsed = Date.now() - t0;
        const ev = evaluateCaseOutput(c, ctx.index, res, elapsed, Math.max(rInfo.topEvScore, rInfo.topChunkScore));
        liveResults.push(ev);
        console.log(
          `[${ev.id}] (${ev.category}) ${elapsed}ms | factOK=${ev.factualCorrectness} citVal=${ev.citationValidityRate} citPrec=${ev.citationPrecision} abstainOK=${ev.abstentionCorrect} halluc=${ev.hallucinationOnMissing} conf=${ev.confidence}`
        );
      }
    }
  }

  const answerableLive = liveResults.filter((r) => !r.expectAbstention);
  const abstainLive = liveResults.filter((r) => r.expectAbstention);

  const summary = {
    generatedAt: new Date().toISOString(),
    modelUsed: 'qwen3.5:4b',
    corpusTotal: corpus.cases.length,
    retrievalAudit: {
      totalCases: retrievalAudit.length,
      answerableRecallAllRequiredFiles: retrievalAudit.filter((r) => !r.expectAbstention && r.requiredFileRetrieved).length,
      answerableTotal: retrievalAudit.filter((r) => !r.expectAbstention).length,
      falseSufficiencyTriggersOnAbstain: falseTriggersOnAbstain.length,
      abstainTotal: retrievalAudit.filter((r) => r.expectAbstention).length,
    },
    liveEvaluationSummary:
      liveResults.length > 0
        ? {
            liveCasesRun: liveResults.length,
            factualCorrectnessRate: Number(
              (answerableLive.filter((r) => r.factualCorrectness).length / Math.max(1, answerableLive.length)).toFixed(3)
            ),
            overallCorrectnessRate: Number(
              (liveResults.filter((r) => r.factualCorrectness).length / liveResults.length).toFixed(3)
            ),
            citationValidityRate: Number(
              (liveResults.reduce((s, r) => s + r.citationValidityRate, 0) / liveResults.length).toFixed(3)
            ),
            citationPrecisionRate: Number(
              (answerableLive.reduce((s, r) => s + r.citationPrecision, 0) / Math.max(1, answerableLive.length)).toFixed(3)
            ),
            unsupportedClaimRate: Number(
              (liveResults.filter((r) => r.unsupportedClaimDetected).length / liveResults.length).toFixed(3)
            ),
            correctAbstentionRate: Number(
              (abstainLive.filter((r) => r.abstentionCorrect).length / Math.max(1, abstainLive.length)).toFixed(3)
            ),
            missingAnswerHallucinationRate: Number(
              (abstainLive.filter((r) => r.hallucinationOnMissing).length / Math.max(1, abstainLive.length)).toFixed(3)
            ),
            avgLatencyMs: Math.round(liveResults.reduce((s, r) => s + r.durationMs, 0) / liveResults.length),
          }
        : null,
  };

  const outFile = join(resultsDir, 'qa-evaluation-results.json');
  writeFileSync(outFile, JSON.stringify({ summary, retrievalAudit, liveResults }, null, 2), 'utf-8');
  console.log('\n=== SUMMARY ===\n', JSON.stringify(summary, null, 2));
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
