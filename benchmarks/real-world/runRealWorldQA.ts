/**
 * Milestone 5 Phases 4 & 6 — Real-World Grounded Q&A & Claim-Level Citation Support Evaluator
 * Executes deterministic retrieval/sufficiency across all 96 corpus questions, runs live Ollama (qwen3.5:4b)
 * across the 48-question stratified live sample covering all 12 real-world repos, and performs
 * atomic claim-level citation support auditing against actual cited source passages.
 */

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join, resolve } from 'path';
import { StaticAnalyzer } from '../../server/src/analysis/staticAnalyzer.ts';
import { EvidenceExtractor } from '../../server/src/evidence/evidenceExtractor.ts';
import { EvidenceStore } from '../../server/src/evidence/evidenceStore.ts';
import { EvidenceRetriever } from '../../server/src/evidence/retrieval.ts';
import type { EvidenceIndex, EvidenceRecord } from '../../server/src/evidence/types.ts';
import { CitationValidator } from '../../server/src/intelligence/citationValidator.ts';
import { GroundedQAEngine } from '../../server/src/intelligence/qaEngine.ts';
import { defaultLLMProvider } from '../../server/src/llm/index.ts';
import { loadFixtureSnapshot } from '../runner/fixtureLoader.ts';

interface ManifestRepo {
  id: string;
  repoFullName: string;
  commitSha: string;
}

interface RealWorldQACase {
  id: string;
  repoId: string;
  category: string;
  classification: 'ANSWERABLE' | 'PARTIALLY_ANSWERABLE' | 'UNANSWERABLE' | 'AMBIGUOUS';
  liveSample: boolean;
  question: string;
  requiredFacts: string[];
  requiredSourceFiles: string[];
  forbiddenHallucinations: string[];
  abstentionReason?: string;
}

interface ClaimAuditItem {
  claimText: string;
  status: 'SUPPORTED' | 'PARTIALLY_SUPPORTED' | 'UNSUPPORTED' | 'UNCITED';
  matchedTokens: string[];
  totalTokens: number;
  supportingCitations: string[];
}

const CLAIM_STOP_WORDS = new Set([
  'the', 'and', 'for', 'are', 'that', 'with', 'this', 'from', 'into', 'which', 'where',
  'when', 'uses', 'used', 'using', 'repo', 'repository', 'file', 'files', 'defined', 'declared',
  'configured', 'provided', 'evidence', 'based', 'also', 'such', 'only', 'both', 'each',
  'there', 'these', 'those', 'their', 'have', 'has', 'been', 'will', 'does', 'not', 'none',
  'note', 'source', 'code', 'inside', 'under', 'across', 'through', 'other', 'about',
]);

function extractClaimTokens(text: string): string[] {
  return Array.from(
    new Set(
      text
        .toLowerCase()
        .replace(/[^a-z0-9_./:-]/g, ' ')
        .split(/\s+/)
        .map((t) => t.trim().replace(/^[.:/]+|[.:/]+$/g, ''))
        .filter((t) => t.length > 2 && !CLAIM_STOP_WORDS.has(t))
    )
  );
}

function splitAnswerClaims(answer: string): string[] {
  return answer
    .split(/(?<=[.!?])\s+|\r?\n+/)
    .map((s) => s.replace(/^[-*•\d.)\s]+/, '').trim())
    .filter(
      (s) =>
        s.length >= 20 &&
        !/:\**\s*$/.test(s) &&
        !/^(here are|summary|notes?|limitations?|constants\/functions)/i.test(s)
    );
}

function readDiskWindow(repoDir: string, ev: EvidenceRecord): string {
  try {
    const full = join(repoDir, ev.filePath);
    if (!existsSync(full)) return ev.sourceSnippet;
    const lines = readFileSync(full, 'utf-8').split(/\r?\n/);
    const start = Math.max(0, (ev.startLine || 1) - 5);
    const end = Math.min(lines.length, (ev.endLine || ev.startLine || 1) + 20);
    return `${ev.filePath}\n${ev.description}\n${ev.sourceSnippet}\n${lines.slice(start, end).join('\n')}`;
  } catch {
    return `${ev.filePath}\n${ev.description}\n${ev.sourceSnippet}`;
  }
}

function auditClaimSupport(params: {
  answer: string;
  citedEvidence: EvidenceRecord[];
  repoDir: string;
  isAbstention: boolean;
}): {
  claims: ClaimAuditItem[];
  supportedCount: number;
  partiallySupportedCount: number;
  unsupportedCount: number;
  uncitedCount: number;
  irrelevantCitationsCount: number;
  claimSupportRate: number;
} {
  if (params.isAbstention) {
    return {
      claims: [],
      supportedCount: 0,
      partiallySupportedCount: 0,
      unsupportedCount: 0,
      uncitedCount: 0,
      irrelevantCitationsCount: 0,
      claimSupportRate: 1,
    };
  }

  const rawClaims = splitAnswerClaims(params.answer);
  const claimsToEvaluate = rawClaims.length > 0 ? rawClaims : [params.answer.trim()];
  const citationPassages = new Map<string, string>();
  const citationUsed = new Set<string>();

  for (const ev of params.citedEvidence) {
    citationPassages.set(ev.id, readDiskWindow(params.repoDir, ev).toLowerCase());
  }

  const claims: ClaimAuditItem[] = [];
  for (const claimText of claimsToEvaluate) {
    if (params.citedEvidence.length === 0) {
      claims.push({
        claimText,
        status: 'UNCITED',
        matchedTokens: [],
        totalTokens: extractClaimTokens(claimText).length,
        supportingCitations: [],
      });
      continue;
    }

    const tokens = extractClaimTokens(claimText);
    const combinedPassage = Array.from(citationPassages.values()).join('\n');
    const matchedTokens = tokens.filter((tok) => {
      if (combinedPassage.includes(tok)) return true;
      const stripped = tok.replace(/^[@./]/, '');
      return stripped.length > 2 && combinedPassage.includes(stripped);
    });

    const supportingCitations: string[] = [];
    for (const [evId, passage] of citationPassages.entries()) {
      const hits = tokens.filter((tok) => passage.includes(tok));
      if (hits.length > 0) {
        supportingCitations.push(evId);
        citationUsed.add(evId);
      }
    }

    const ratio = tokens.length === 0 ? 1 : matchedTokens.length / tokens.length;
    let status: ClaimAuditItem['status'] = 'UNSUPPORTED';
    if (ratio >= 0.55) status = 'SUPPORTED';
    else if (ratio >= 0.25 || supportingCitations.length > 0) status = 'PARTIALLY_SUPPORTED';

    claims.push({
      claimText,
      status,
      matchedTokens,
      totalTokens: tokens.length,
      supportingCitations,
    });
  }

  const supportedCount = claims.filter((c) => c.status === 'SUPPORTED').length;
  const partiallySupportedCount = claims.filter((c) => c.status === 'PARTIALLY_SUPPORTED').length;
  const unsupportedCount = claims.filter((c) => c.status === 'UNSUPPORTED').length;
  const uncitedCount = claims.filter((c) => c.status === 'UNCITED').length;
  const irrelevantCitationsCount = params.citedEvidence.filter((e) => !citationUsed.has(e.id)).length;
  const claimSupportRate =
    claims.length === 0 ? 1 : (supportedCount + 0.5 * partiallySupportedCount) / claims.length;

  return {
    claims,
    supportedCount,
    partiallySupportedCount,
    unsupportedCount,
    uncitedCount,
    irrelevantCitationsCount,
    claimSupportRate: Number(claimSupportRate.toFixed(4)),
  };
}

async function run(): Promise<void> {
  const isoCache = join(tmpdir(), `repogenie-rw-qa-${Date.now()}`);
  mkdirSync(isoCache, { recursive: true });
  process.env.REPOGENIE_CACHE_DIR = isoCache;

  const rwDir = resolve(process.cwd(), 'benchmarks/real-world');
  const manifest = JSON.parse(readFileSync(join(rwDir, 'manifest.json'), 'utf-8')) as {
    repositories: ManifestRepo[];
  };
  const corpus = JSON.parse(readFileSync(join(rwDir, 'qa/real-world-qa-corpus.json'), 'utf-8')) as {
    cases: RealWorldQACase[];
  };

  const store = new EvidenceStore(isoCache);
  const indexMap = new Map<string, { meta: ManifestRepo; index: EvidenceIndex; repoDir: string }>();

  try {
    // 1. Index all 12 pinned real-world repos into isolated cache
    for (const meta of manifest.repositories) {
      const repoDir = join(rwDir, 'repositories', meta.id);
      const [owner, repo] = meta.repoFullName.split('/');
      const snapshot = loadFixtureSnapshot(repoDir, meta.id, {
        owner,
        repo,
        commitSha: meta.commitSha,
      });
      const profile = StaticAnalyzer.analyze(snapshot);
      const index = EvidenceExtractor.extractIndex(snapshot, profile);
      store.saveIndex(index);
      indexMap.set(meta.id, { meta, index, repoDir });
    }

    // 2. Deterministic retrieval & sufficiency audit across ALL 96 questions
    const retrievalAudit: Array<{
      id: string;
      repoId: string;
      classification: string;
      expectAbstention: boolean;
      sufficient: boolean;
      requiredFileRetrieved: boolean;
      reason?: string;
    }> = [];

    for (const c of corpus.cases) {
      const entry = indexMap.get(c.repoId);
      if (!entry) throw new Error(`Missing index for ${c.repoId}`);
      const ev = EvidenceRetriever.searchEvidence(entry.index, {
        query: c.question,
        limit: 12,
        minScore: 1.5,
      });
      const ch = EvidenceRetriever.searchChunks(entry.index, {
        query: c.question,
        limit: 5,
        minScore: 2.0,
      });
      const suf = GroundedQAEngine.assessEvidenceSufficiency(c.question, entry.index, ev, ch);

      const retrievedFiles = new Set([
        ...ev.map((m) => m.evidence.filePath),
        ...ch.map((m) => m.chunk.filePath),
      ]);
      const requiredFileRetrieved =
        c.requiredSourceFiles.length === 0 ||
        c.requiredSourceFiles.every((rf) => retrievedFiles.has(rf));
      const expectAbstention = c.classification === 'UNANSWERABLE' || c.classification === 'AMBIGUOUS';

      retrievalAudit.push({
        id: c.id,
        repoId: c.repoId,
        classification: c.classification,
        expectAbstention,
        sufficient: suf.sufficient,
        requiredFileRetrieved,
        reason: suf.reason,
      });
    }

    const ansCasesAudit = retrievalAudit.filter((r) => !r.expectAbstention);
    const absCasesAudit = retrievalAudit.filter((r) => r.expectAbstention);

    console.log('=== DETERMINISTIC RETRIEVAL & SUFFICIENCY AUDIT (96 questions across 12 real repos) ===');
    console.log(
      `Answerable required-file retrieval recall: ${ansCasesAudit.filter((r) => r.requiredFileRetrieved).length}/${ansCasesAudit.length}`
    );
    console.log(
      `Answerable sufficiency pass: ${ansCasesAudit.filter((r) => r.sufficient).length}/${ansCasesAudit.length}`
    );
    console.log(
      `Unanswerable/Ambiguous gated cleanly (sufficient=false): ${absCasesAudit.filter((r) => !r.sufficient).length}/${absCasesAudit.length}`
    );

    // 3. Check live Ollama qwen3.5:4b availability
    const llmStatus = await defaultLLMProvider.getStatus();
    if (!llmStatus.available || !llmStatus.modelInstalled) {
      throw new Error(`Ollama qwen3.5:4b not available for live evaluation: ${JSON.stringify(llmStatus)}`);
    }

    // 4. Execute live Ollama Q&A across all 48 stratified liveSample cases (4 per repo x 12 repos)
    const liveCases = corpus.cases.filter((c) => c.liveSample);
    console.log(`\n=== LIVE OLLAMA (qwen3.5:4b) EVALUATION (${liveCases.length} cases across 12 repos) ===`);

    const liveResults: Array<Record<string, unknown>> = [];

    for (const c of liveCases) {
      const entry = indexMap.get(c.repoId)!;
      const t0 = Date.now();
      const res = await GroundedQAEngine.answerQuestion({
        analysisId: `rw_an_${c.repoId}`,
        snapshotId: entry.index.metadata.snapshotId,
        repoFullName: entry.meta.repoFullName,
        commitSha: entry.meta.commitSha,
        question: c.question,
      });
      const durationMs = Date.now() - t0;

      const ansLower = res.answer.toLowerCase();
      const expectAbstention = c.classification === 'UNANSWERABLE' || c.classification === 'AMBIGUOUS';

      const abstainedByEngine =
        res.confidence === 'insufficient_evidence' ||
        /could not find sufficient|not exist|does not exist|no .* found|absent|unable to verify|cannot inspect|does not serve|does not use/i.test(
          ansLower
        );

      const mentionedForbidden = c.forbiddenHallucinations.some((f) =>
        ansLower.includes(f.toLowerCase())
      );
      // An honest abstention explaining what is absent ("does NOT use Celery") is not an affirmative hallucination
      const hallucinatedForbidden = expectAbstention
        ? !abstainedByEngine && mentionedForbidden
        : mentionedForbidden;

      // Required facts coverage (for ANSWERABLE / PARTIALLY_ANSWERABLE)
      const matchedFacts = c.requiredFacts.filter((fact) => ansLower.includes(fact.toLowerCase()));
      const requiredFactCoverage =
        c.requiredFacts.length === 0 ? 1 : matchedFacts.length / c.requiredFacts.length;
      const factualCorrectness = expectAbstention
        ? abstainedByEngine && !hallucinatedForbidden
        : !abstainedByEngine && requiredFactCoverage >= 0.5 && !hallucinatedForbidden;

      // Citation validity check
      const citVal = CitationValidator.validateCitationList(
        res.citedEvidence.map((e) => e.id),
        entry.index,
        { repoFullName: entry.meta.repoFullName, commitSha: entry.meta.commitSha }
      );
      const citationValidityRate =
        res.citedEvidence.length === 0 ? 1 : citVal.resolved.length / res.citedEvidence.length;

      // Claim-level citation support evaluation (Phase 6)
      const claimAudit = auditClaimSupport({
        answer: res.answer,
        citedEvidence: res.citedEvidence,
        repoDir: entry.repoDir,
        isAbstention: res.confidence === 'insufficient_evidence' || abstainedByEngine,
      });

      const rec = {
        id: c.id,
        repoId: c.repoId,
        repoFullName: entry.meta.repoFullName,
        commitSha: entry.meta.commitSha,
        category: c.category,
        classification: c.classification,
        question: c.question,
        expectAbstention,
        durationMs,
        confidence: res.confidence,
        abstainedByEngine,
        answerPreview: res.answer.slice(0, 260),
        factualCorrectness,
        requiredFactCoverage: Number(requiredFactCoverage.toFixed(4)),
        matchedFacts,
        missingFacts: c.requiredFacts.filter((f) => !matchedFacts.includes(f)),
        hallucinatedForbidden,
        citedCount: res.citedEvidence.length,
        citedFiles: Array.from(new Set(res.citedEvidence.map((e) => e.filePath))),
        citationValidityRate: Number(citationValidityRate.toFixed(4)),
        claimAudit,
        limitations: res.limitations,
      };
      liveResults.push(rec);

      console.log(
        `[${c.id}] (${c.classification}) ${durationMs}ms | factOK=${factualCorrectness} reqCov=${requiredFactCoverage.toFixed(2)} abstain=${abstainedByEngine} cit=${res.citedEvidence.length} claimSup=${claimAudit.claimSupportRate.toFixed(2)} conf=${res.confidence}`
      );
    }

    // Separate metric aggregations (never combine answerable and unanswerable)
    const liveAns = liveResults.filter((r) => !(r.expectAbstention as boolean));
    const liveAbs = liveResults.filter((r) => r.expectAbstention as boolean);

    const ansCorrectRate = liveAns.filter((r) => r.factualCorrectness as boolean).length / (liveAns.length || 1);
    const ansAvgFactCov =
      liveAns.reduce((a, b) => a + (b.requiredFactCoverage as number), 0) / (liveAns.length || 1);
    const falseAbstentionRate =
      liveAns.filter((r) => r.abstainedByEngine as boolean).length / (liveAns.length || 1);

    const correctAbstentionRate =
      liveAbs.filter((r) => r.abstainedByEngine as boolean).length / (liveAbs.length || 1);
    const falseAnswerOnUnanswerableRate =
      liveAbs.filter((r) => !(r.abstainedByEngine as boolean)).length / (liveAbs.length || 1);
    const hallucinationOnUnanswerableRate =
      liveAbs.filter((r) => r.hallucinatedForbidden as boolean).length / (liveAbs.length || 1);

    // Phase 6 aggregate claim-level metrics across live non-abstaining answers
    const claimAudits = liveAns.map(
      (r) => r.claimAudit as ReturnType<typeof auditClaimSupport>
    );
    const totalClaims = claimAudits.reduce((a, b) => a + b.claims.length, 0);
    const supportedClaims = claimAudits.reduce((a, b) => a + b.supportedCount, 0);
    const partialClaims = claimAudits.reduce((a, b) => a + b.partiallySupportedCount, 0);
    const unsupportedClaims = claimAudits.reduce((a, b) => a + b.unsupportedCount, 0);
    const uncitedClaims = claimAudits.reduce((a, b) => a + b.uncitedCount, 0);
    const irrelevantCitations = claimAudits.reduce((a, b) => a + b.irrelevantCitationsCount, 0);

    const summary = {
      generatedAt: new Date().toISOString(),
      modelUsed: llmStatus.activeModel,
      corpusTotal: corpus.cases.length,
      repositoriesCovered: manifest.repositories.length,
      deterministic96CaseAudit: {
        answerableCount: ansCasesAudit.length,
        answerableFileRetrievalRecall: Number(
          (ansCasesAudit.filter((r) => r.requiredFileRetrieved).length / (ansCasesAudit.length || 1)).toFixed(4)
        ),
        answerableSufficiencyPassRate: Number(
          (ansCasesAudit.filter((r) => r.sufficient).length / (ansCasesAudit.length || 1)).toFixed(4)
        ),
        falseAbstentionCountOnDeterministicGate: ansCasesAudit.filter((r) => !r.sufficient).length,
        unanswerableCount: absCasesAudit.length,
        correctGateAbstentionRate: Number(
          (absCasesAudit.filter((r) => !r.sufficient).length / (absCasesAudit.length || 1)).toFixed(4)
        ),
        falseSufficiencyTriggerCount: absCasesAudit.filter((r) => r.sufficient).length,
      },
      liveEvaluationAnswerable: {
        sampleSize: liveAns.length,
        factualCorrectnessRate: Number(ansCorrectRate.toFixed(4)),
        requiredFactCoverageRate: Number(ansAvgFactCov.toFixed(4)),
        falseAbstentionRate: Number(falseAbstentionRate.toFixed(4)),
        citationValidityRate: Number(
          (
            liveAns.reduce((a, b) => a + (b.citationValidityRate as number), 0) / (liveAns.length || 1)
          ).toFixed(4)
        ),
      },
      liveEvaluationUnanswerableAndAmbiguous: {
        sampleSize: liveAbs.length,
        correctAbstentionRate: Number(correctAbstentionRate.toFixed(4)),
        falseAnswerRate: Number(falseAnswerOnUnanswerableRate.toFixed(4)),
        hallucinationRate: Number(hallucinationOnUnanswerableRate.toFixed(4)),
      },
      claimLevelCitationSupportPhase6: {
        totalClaimsAudited: totalClaims,
        supportedClaims,
        partiallySupportedClaims: partialClaims,
        unsupportedClaims,
        uncitedClaims,
        irrelevantCitationsCount: irrelevantCitations,
        strictSupportRate: totalClaims === 0 ? 1 : Number((supportedClaims / totalClaims).toFixed(4)),
        effectiveSupportRate:
          totalClaims === 0 ? 1 : Number(((supportedClaims + 0.5 * partialClaims) / totalClaims).toFixed(4)),
        citationCompletenessRate:
          totalClaims === 0 ? 1 : Number(((totalClaims - uncitedClaims) / totalClaims).toFixed(4)),
      },
      avgLiveLatencyMs: Math.round(
        liveResults.reduce((a, b) => a + (b.durationMs as number), 0) / (liveResults.length || 1)
      ),
    };

    writeFileSync(
      join(rwDir, 'results', 'real-world-qa-results.json'),
      JSON.stringify({ summary, retrievalAudit, liveResults }, null, 2),
      'utf-8'
    );
    console.log('\n=== SUMMARY ===\n', JSON.stringify(summary, null, 2));
  } finally {
    rmSync(isoCache, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
