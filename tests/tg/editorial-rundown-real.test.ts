import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {applySourceEditorReview,type SourceEditorCheck} from '../../src/lib/tg/selection-review';
import {requireDailyCoverage} from '../../src/lib/tg/editorial';
import {writingEvidence} from '../../src/lib/tg/narrative-policy';
import type {TgProduct,TgResearch} from '../../src/lib/tg/types';

const fixture=JSON.parse(readFileSync(new URL('./fixtures/editorial-rundown-20261107.json',import.meta.url),'utf8')) as {product:TgProduct;research:TgResearch;checks:Record<string,SourceEditorCheck>;originalSpokenIds:string[]};

test('7 November: the existing clock keeps the first eight priorities, all seven other admissions remain usable reserves',()=>{
 const {product,research,checks}=fixture,before=JSON.stringify(fixture);
 const result=applySourceEditorReview(research,checks,product);
 assert.equal(result.stories.length,8);assert.equal(result.reservePool!.length,7);
 assert.deepEqual(result.stories.map(s=>s.id),research.stories.slice(0,8).map(s=>s.id));
 const long=applySourceEditorReview({...research,stories:research.stories.map(s=>({...s,coverageSeconds:200}))},checks,product);
 assert.deepEqual(long.stories.map(s=>s.id),result.stories.map(s=>s.id),'Story choice is independent of planned duration');
 assert.deepEqual(new Set([...result.stories,...result.reservePool!.map(r=>r.story)].map(s=>s.id)),new Set(research.stories.map(s=>s.id)));
 for(const reserve of result.reservePool!){
  assert.deepEqual(reserve.check,checks[reserve.story.id]);
  assert.ok(reserve.story.sourceIds.every(id=>reserve.sources.some(s=>s.id===id)));
  assert.equal(result.selectionReport!.candidates.find(c=>c.id===reserve.story.id)!.decision,'reserve');
 }
 assert.ok(result.stories.some(s=>s.importance===93),'Iran: admitted original priority, not an injected topic rule');
 assert.ok(result.stories.some(s=>s.importance===89),'US appointment: same original score');
 assert.ok(result.stories.some(s=>s.importance===87),'Markets: same original score');
 assert.ok(result.reservePool!.some(r=>r.story.importance===76),'The former low-priority choice stays available, not factually rejected');
 const payload=writingEvidence(result);
 for(const s of result.stories){
  const written=payload.stories.find(v=>v.id===s.id)!;
  assert.ok(!Object.hasOwn(written,'coverageSeconds'));assert.deepEqual(written.proposedFacts,s.facts);
 }
 assert.deepEqual(result.dossier,research.dossier);assert.equal(JSON.stringify(fixture),before);
});

test('priority never overrides a negative central-fact verdict; no fixed minimum count or empty rundown from the clock',()=>{
 const {product,research,checks}=fixture,first=research.stories[0];
 const bad={...checks,[first.id]:{...checks[first.id],coreSupported:false,reason:'The original central event is not supported by sufficient independent evidence.'}};
 assert.ok(!applySourceEditorReview(research,bad,product).stories.some(s=>s.id===first.id));
 const large={...research,stories:research.stories.map(s=>({...s,coverageSeconds:200}))};
 const one=applySourceEditorReview({...large,stories:large.stories.slice(0,1)},checks,product);assert.equal(one.stories.length,1);
 assert.doesNotThrow(()=>requireDailyCoverage(product,one));
 assert.throws(()=>requireDailyCoverage(product,one,{title:'',description:'',sentences:[]}),/deve sviluppare tutte/u);
 assert.equal(applySourceEditorReview(large,checks,{...product,seconds:100}).stories.length,8);
});

test('five substantive candidates remain five even with a large nominal video clock',()=>{
 const {research,checks,product}=fixture;
 const five={...research,stories:research.stories.slice(0,5)};
 const result=applySourceEditorReview(five,checks,{...product,seconds:600});
 assert.equal(result.stories.length,5);assert.equal(result.reservePool!.length,0);
 assert.doesNotThrow(()=>requireDailyCoverage(product,result));
});
