import { readFileSync } from 'fs';
import { resolve } from 'path';
import { StaticAnalyzer } from '../../server/src/analysis/staticAnalyzer.ts';
import { EvidenceExtractor } from '../../server/src/evidence/evidenceExtractor.ts';
import { EvidenceRetriever } from '../../server/src/evidence/retrieval.ts';
import { GroundedQAEngine } from '../../server/src/intelligence/qaEngine.ts';
import { loadFixtureSnapshot } from '../runner/fixtureLoader.ts';

interface QACase {
  id: string;
  fixtureName: string;
  question: string;
  expectAbstention: boolean;
}

const corpus = JSON.parse(
  readFileSync(resolve('benchmarks/ground-truth/qa-evaluation-corpus.json'), 'utf8')
) as { cases: QACase[] };

const indexes: Record<string, ReturnType<typeof EvidenceExtractor.extractIndex>> = {};
for (const name of ['medium-fullstack', 'monorepo-workspace', 'unfamiliar-layout']) {
  const s = loadFixtureSnapshot(resolve('benchmarks/fixtures', name), name);
  const p = StaticAnalyzer.analyze(s);
  indexes[name] = EvidenceExtractor.extractIndex(s, p);
}

let ansPass = 0;
let ansTot = 0;
const falseAbstainIds: string[] = [];
const falseTriggerIds: string[] = [];

for (const c of corpus.cases) {
  const idx = indexes[c.fixtureName];
  const ev = EvidenceRetriever.searchEvidence(idx, { query: c.question, limit: 12, minScore: 1.5 });
  const ch = EvidenceRetriever.searchChunks(idx, { query: c.question, limit: 5, minScore: 2.0 });
  const suf = GroundedQAEngine.assessEvidenceSufficiency(c.question, idx, ev, ch);
  if (!c.expectAbstention) {
    ansTot++;
    if (suf.sufficient) {
      ansPass++;
    } else {
      falseAbstainIds.push(`${c.id} (${suf.reason})`);
    }
  } else {
    if (suf.sufficient) {
      falseTriggerIds.push(c.id);
    }
  }
}

console.log(`M4 Answerable Sufficiency Pass: ${ansPass}/${ansTot}`);
console.log(`M4 False Abstentions: ${falseAbstainIds.length}`, falseAbstainIds);
console.log(`M4 False Sufficiency Triggers on Abstain: ${falseTriggerIds.length}`, falseTriggerIds);

// Inspect express detected routes by file
const expSnap = loadFixtureSnapshot(resolve('benchmarks/real-world/repositories/express'), 'express');
const expProf = StaticAnalyzer.analyze(expSnap);
const byFile: Record<string, number> = {};
for (const r of expProf.routes) byFile[r.sourceFile] = (byFile[r.sourceFile] || 0) + 1;
console.log('Express routes by file:', byFile);
