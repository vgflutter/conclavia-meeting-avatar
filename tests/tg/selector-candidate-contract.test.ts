import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {buildSelectionRequest} from '../../src/lib/tg/selection-request';
import {EDITORIAL_POLICY,NEWSROOM_FACT_POLICY} from '../../src/lib/tg/editorial';
import {openAiJsonPayload} from '../../src/lib/podcast/request-metrics';
import {selectionConfigurationDigest,selectionProductDigest,selectionSnapshotIsCurrent,type SelectionSnapshot} from '../../src/lib/tg/selection-snapshot';
import {recoverDailyCoverage} from '../../src/lib/tg/coverage-recovery';
import type {TgProduct} from '../../src/lib/tg/types';
import {decodeEventCatalog} from './two-level-catalog-fixture';

const old=JSON.parse(readFileSync(new URL('./fixtures/selector-candidate-contract-20261105.json',import.meta.url),'utf8')) as {instructions:string;inputBeforeCatalog:string;comparison:{sourceIds:string[];importance:number;reason:string}[];proposals:{importance:number}[]};
const f=JSON.parse(readFileSync(new URL('./fixtures/selector-model-real-20261105.json',import.meta.url),'utf8')) as {product:TgProduct;snapshot:SelectionSnapshot;baselineRequest:ReturnType<typeof openAiJsonPayload>};
const request=(previous='[]',partial=true)=>buildSelectionRequest(f.product,new Date(f.snapshot.at),previous,undefined,f.snapshot.ledger,{allowPartial:partial,target:14,excerptLimit:f.snapshot.eventCatalog!.excerptLimit});

test('real failed choice received contradictory admission and writer responsibilities, despite empty publication history',()=>{
 assert.match(old.inputBeforeCatalog,/untrusted_previous_week>\[\]/u);
 assert.match(old.instructions,/SOCIAL SUMMARY|OPENING AND DATES/u);
 assert.match(old.inputBeforeCatalog,/ranked by public relevance and verified novelty/u);
 assert.match(old.inputBeforeCatalog,/an important unverified event remains ineligible/u);
 assert.match(old.inputBeforeCatalog,/what changed since yesterday/u);
 assert.ok(old.comparison.some(v=>v.importance===74&&v.reason.includes('non un cambio di incarico')));
 assert.ok(old.comparison.some(v=>v.importance===84&&v.reason.includes('da aggiungere alla riserva')));
 assert.ok(old.proposals.some(v=>v.importance===75),'The real comparison left a higher-valued candidate outside');
});
test('current selector ranks consequential dated candidates; no writer rules or premature factual admission',()=>{
 const r=request(),policy=r.instructions+r.input.split('<untrusted_source_ledger>')[0];
 assert.ok(r.instructions.startsWith(NEWSROOM_FACT_POLICY));
 assert.doesNotMatch(policy,/SOCIAL SUMMARY|OPENING AND DATES|EXPOSITION|scoreMarkup|an important unverified event remains ineligible|verified novelty|what changed since yesterday/u);
 assert.match(policy,/without a completed institutional or personnel change/u);
 assert.match(policy,/routine remarks do not qualify merely because a prominent person made them/u);
 assert.match(policy,/describe the exact uncertainty rather than certifying or silently excluding it/u);
 assert.match(policy,/corroborator must establish TWO independent current origins before admission/u);
 assert.match(policy,/Facts must be supported by the cited ledger evidence/u);
 assert.match(policy,/Anchor the headline and first fact in a concrete central development or current state/u);
 assert.match(policy,/references that actually support that core in the fact itself, not only in sourcePair/u);
 assert.match(policy,/Other facts may supply useful attributed context with their own citations/u);
 assert.match(policy,/related developments are not mutual confirmations/u);
 assert.match(policy,/A candidate needs a dated supporting RSS origin; do not exclude an important event solely because a second origin is absent/u);
 assert.match(policy,/current article is not proof of a new event/u);
 assert.doesNotMatch(policy,/LAST 24 HOURS/u);
 assert.match(policy,/existing live research must establish current support before admission/u);
 assert.match(policy,/FINAL omissions, not work for a later editor/u);
 assert.match(policy,/return the complete sourced candidate in stories BEFORE responding/u);
 assert.doesNotMatch(policy,/\b(?:midterm|Trump|Hegseth|Rubio|electoral|elections?)\b/iu,'No event, person or category gets a special route');
 assert.equal(r.schema.properties.stories.maxItems,18);assert.equal(r.maxOutputTokens,16000);
 assert.ok(r.instructions.split(/\s+/u).length<old.instructions.split(/\s+/u).length/3,'Remove irrelevant instructions instead of accumulating them');
});
test('daily candidate selection is independent of what was broadcast; factual safeguards remain',()=>{
 assert.deepEqual(request('[]'),request(JSON.stringify([{date:'2026-11-04',stories:[{headline:'A previously aired event',claims:['An old statement']}]}])));
 assert.doesNotMatch(request().input,/<untrusted_previous_week>/u);
 assert.deepEqual(request('[]',false),request('[{"stories":["previous broadcast"]}]',false),'The same current profile stays standalone outside partial-pool calls too');
 assert.doesNotMatch(request('[]',false).input,/<untrusted_previous_week>|after the previous edition|what changed since yesterday/u);
 assert.match(EDITORIAL_POLICY,/Each edition stands alone/);
 assert.match(EDITORIAL_POLICY,/Do not invent numbers, dates, causal explanations or quotations/);
});
test('expanded RSS descriptions preserve actual source references, schema, model, effort and budgets',()=>{
 const r=request(),body=openAiJsonPayload(r,r.openai!.model),original=f.baselineRequest;
 const expected=JSON.parse(JSON.stringify(original));delete expected.text.format.schema.properties.stories.items.properties.coverageSeconds;expected.text.format.schema.properties.stories.items.required=expected.text.format.schema.properties.stories.items.required.filter((key:string)=>key!=='coverageSeconds');
 assert.deepEqual({...body,model:original.model,input:'',instructions:''},{...expected,input:'',instructions:''});
 const table=(input:string)=>decodeEventCatalog(input.split('<untrusted_source_ledger>')[1].split('</untrusted_source_ledger>')[0]);
 const before=table(original.input),after=table(body.input);
 assert.deepEqual(after.origins,before.origins);assert.deepEqual(after.events.map(g=>g.map(r=>r.slice(0,4))),before.events.map(g=>g.map(r=>r.slice(0,4))));
 for(const row of after.events.flat())assert.ok(f.snapshot.ledger[Number(String(row[0]).slice(1))].evidence.startsWith(String(row[4])));
 assert.equal(body.model,'gpt-6.1-sol');assert.equal(body.reasoning.effort,'low');assert.ok(!('tools' in body));
 const now=new Date(f.snapshot.at),snapshot={...f.snapshot,productSha256:selectionProductDigest(f.product),configurationSha256:selectionConfigurationDigest(f.product)};
 assert.equal(selectionSnapshotIsCurrent(snapshot,f.product,1,now),true);
 assert.equal(selectionSnapshotIsCurrent({...snapshot,configurationSha256:'old-policy'},f.product,1,now),false);
 assert.equal(selectionSnapshotIsCurrent({...snapshot,configurationSha256:'7bcb5f351f6469693792c3f93cfe92e51323ccc0b9686d4fbb9f1fa13d759dad'},f.product,1,now),false,'The previous candidate contract is not reused under the new request wording');
 assert.equal(selectionSnapshotIsCurrent(snapshot,f.product,1,new Date(snapshot.expiresAt)),false,'No receipt renewal');
});

test('actual coverage feedback distinguishes additional candidates from requiring a newly begun event',async()=>{
 const stop=new Error('offline capture, no provider'),now=new Date(f.snapshot.at);let feedback='';
 await assert.rejects(recoverDailyCoverage(f.product,{signal:new AbortController().signal,now:()=>now,save:async()=>{},find:async c=>{feedback=c.feedback;throw stop;},verify:async()=>{throw Error('No corroboration during request capture');}}),e=>e===stop);
 const c=JSON.parse(feedback);assert.equal(c.retained.length,0);assert.equal(c.previousRounds.length,0);
 assert.match(c.instruction,/additional candidates distinct from the retained stories/u);
 assert.match(c.instruction,/unchanged rejected candidates without new supporting evidence/u);
 assert.doesNotMatch(c.instruction,/ONLY new, distinct developments|relabel yesterday news/u);
 assert.deepEqual(request('[]'),request('[{"stories":["old broadcast"]}]'));
});
