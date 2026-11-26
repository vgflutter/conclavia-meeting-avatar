import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {sourceReviewContract,applySourceEditorReview} from '../../src/lib/tg/selection-review';
import type {TgResearch,TgProduct} from '../../src/lib/tg/types';
const f=JSON.parse(readFileSync(new URL('./fixtures/source-origin-semantics-20261107.json',import.meta.url),'utf8'));
const research=f.research as TgResearch,now=new Date('2026-11-07T12:54:17Z'),id=research.stories[0].id;
test('actual flight evidence: publisher grouping no longer presents independent reporting as established',()=>{
 const frozen=JSON.stringify(f),c=sourceReviewContract(research,f.evidence,now),candidate=c.material.candidates[0];
 assert.ok(!('origins' in candidate));
 assert.deepEqual(Object.keys(candidate.publisherFamilies).sort(),['ansa','mediaset.it']);
 for(const ref of Object.values(c.material.references)){
  assert.ok(!('group' in ref));assert.ok(ref.publisherFamily);assert.ok(ref.declaredOrigin);
  assert.ok(research.sources.some(s=>s.url===ref.url&&s.publishedAt===ref.publishedAt&&s.evidence===ref.excerpt));
 }
 assert.match(String(candidate.evidence[0].brief),/whether the Russian piste is corroborated by an independent primary report beyond the FT/u);
 assert.equal(JSON.stringify(f),frozen,'Original evidence and dates remain immutable');
});
test('the original positive judgment is not retroactively reclassified by a lexical heuristic; an actual source rejection stays local',()=>{
 const c=sourceReviewContract(research,f.evidence,now),refs=c.material.candidates[0].refs;
 // A stored model verdict is not a second semantic experiment. The unchanged
 // structural validator cannot independently establish whether a passage is a copy.
 const historical=c.validate({checks:{[id]:{...f.rawDecision,evidenceRefs:refs}}});
 assert.equal(historical.checks[id].coherentSources,true);
 const negative=c.validate({checks:{[id]:{...f.rawDecision,decision:'sources',reason:'Le prove conservate non stabiliscono una seconda origine indipendente per la pista russa.',evidenceRefs:refs}}});
 assert.equal(negative.checks[id].coherentSources,false);
 const result=applySourceEditorReview(research,negative.checks,{edition:'it',editorialProfile:'italia-events-v3'} as TgProduct);
 assert.equal(result.stories.length,0);assert.ok(result.selectionReport?.candidates.some(s=>s.id===id&&s.decision==='excluded'));
});
