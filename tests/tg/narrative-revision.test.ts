import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {applyNarrativeRevision,narrativeRevisionEnabled,narrativeRevisionRequest,prepareNarrativeRevision,reviseEditionNarrative} from '../../src/lib/tg/narrative-revision';
import {buildScriptReviewRequest} from '../../src/lib/tg/agents';
import {scriptDigest} from '../../src/lib/tg/editorial';
import {scriptReviewIsCurrent,validateScriptReview} from '../../src/lib/tg/script-review';
import {produceTg,type TgProductionPorts} from '../../src/lib/tg/pipeline';
import {freshnessFixture} from './freshness-fixture';
import type {TgJob,TgProduct,TgResearch,TgScript} from '../../src/lib/tg/types';
const fixture=JSON.parse(readFileSync(new URL('./fixtures/narrative-preservation-20261110.json',import.meta.url),'utf8')) as {date:string;product:TgProduct;research:TgResearch;script:TgScript};
const now=new Date('2026-11-10T05:52:04.136Z');
function edited(){
 const request=narrativeRevisionRequest(fixture.product,fixture.research,fixture.script);
 const input=JSON.parse(request.input),passages=Object.fromEntries(Object.entries(input.passages as Record<string,{text:string}>).map(([k,v])=>[k,v.text]));
 const key=Object.keys(passages).find(k=>passages[k].includes('2,4 miliardi'))!;
 passages[key]=passages[key].replace('Sul finanziamento sanitario, Quotidiano Sanità riporta un altro rilievo della Corte:', 'Per la sanità, la Corte segnala:');
 return {request,passages,key,candidate:applyNarrativeRevision({passages},fixture.product,fixture.research,fixture.script)};
}
function verdict(script:TgScript,original?:TgScript){return {reviewedSentenceCount:script.sentences.length,summary:'Letta tutta la puntata e confrontate le informazioni sostanziali presenti nella bozza originale.',findings:[],...(original?{originalScriptSha256:scriptDigest(original),substantialOmissions:[]}:{})};}
function harness(){
 const job:TgJob={id:'e'.repeat(24),edition:'it',date:fixture.date,state:'queued',product:{...fixture.product,productionMode:'editorial'},research:structuredClone(fixture.research),assets:[],issues:[],events:[],attempts:1,createdAt:now.toISOString(),updatedAt:now.toISOString(),deliveries:[]};
 const calls:string[]=[];const reports:Partial<TgJob>[]=[];
 const pair:TgProductionPorts['verifyPair']=async(r,s,original)=>{calls.push('A/B');return {audit:{passed:true,issues:[],scriptSha256:scriptDigest(s),checkedAt:now.toISOString(),evidence:'Synthetic independent factual verdict for pipeline regression.',checkedFacts:s.sentences.length,sources:[],freshness:freshnessFixture(r,s,now)},scriptReview:validateScriptReview(verdict(s,original),job.product,job.date,r,s,'fixture-B',now,original)};};
 const ports:TgProductionPorts={now:()=>now,editorialOnly:true,editorialReady:async pack=>{assert.equal(scriptReviewIsCurrent(pack,now),true);},research:async()=>job.research!,write:async()=>{calls.push('writer');return structuredClone(fixture.script);},reviseNarrative:async()=>{calls.push('revision');return edited().candidate;},verifyPair:pair,audit:async()=>{throw Error('Pair required');},reviewScript:async()=>{throw Error('Pair required');},voice:async()=>{assert.fail('No media');},render:async()=>{assert.fail('No render');},checkpoint:async(state,data)=>{Object.assign(job,data,{state});reports.push(structuredClone(data));}};
 return {job,calls,ports,reports,pair};
}
test('10 November: prose-only editing preserves bookends, story order, score and every locked accessory',()=>{
 const {candidate,passages}=edited(),ids=new Set(fixture.research.stories.map(s=>s.id));
 assert.notEqual(scriptDigest(candidate),scriptDigest(fixture.script));
 const locked=structuredClone(candidate);locked.sentences.forEach((s,i)=>{if(ids.has(s.storyId))s.text=fixture.script.sentences[i].text;});
 assert.deepEqual(locked,fixture.script);
 assert.match(candidate.sentences.map(s=>s.text).join(' '),/2,4 miliardi.*138 milioni/);
 const missing={...passages};delete missing[Object.keys(missing)[0]];
 assert.throws(()=>applyNarrativeRevision({passages:missing},fixture.product,fixture.research,fixture.script),/incompleta/);
});
test('B binds the original draft and blocks a lost quantitative comparison even when every new claim is correct',()=>{
 const {candidate,key}=edited();candidate.sentences[Number(key.slice(9))].text='La Corte segnala che quasi tutte le nuove risorse sanitarie sono vincolate.';
 const raw={...verdict(candidate,fixture.script),substantialOmissions:[{storyId:candidate.sentences[Number(key.slice(9))].storyId,missingInformation:'2,4 miliardi aggiuntivi, 138 milioni senza vincoli di destinazione',reason:'La sostituzione con quasi tutte elimina la misura concreta delle risorse regionali disponibili.'}]};
 const review=validateScriptReview(raw,fixture.product,fixture.date,fixture.research,candidate,'fixture',now,fixture.script);
 assert.equal(review.passed,false);assert.match(review.issues.join(' '),/Omissione sostanziale/);
 assert.throws(()=>validateScriptReview(verdict(candidate),fixture.product,fixture.date,fixture.research,candidate,'fixture',now,fixture.script),/non attestato/);
 const positive=validateScriptReview(verdict(candidate,fixture.script),fixture.product,fixture.date,fixture.research,candidate,'fixture',now,fixture.script);
 const revision={...prepareNarrativeRevision(fixture.script),status:'applied' as const,outputSha256:scriptDigest(candidate)};
 const job={product:fixture.product,date:fixture.date,research:fixture.research,script:candidate,scriptReview:positive,narrativeRevision:revision};
 assert.equal(scriptReviewIsCurrent(job,now),true);
 const changed=structuredClone(job);changed.narrativeRevision.originalScript.sentences[3].text+=' Un altro fatto.';
 assert.equal(scriptReviewIsCurrent(changed,now),false);
 const input=JSON.parse(buildScriptReviewRequest(fixture.product,fixture.date,fixture.research,candidate,fixture.script).input);
 assert.deepEqual(input.originalNarration.sentences,fixture.script.sentences);assert.ok(input.documentedContext.sources.length);
});
test('pipeline revises once before A/B, persists the baseline and reuses the bound result on resume',async()=>{
 const h=harness();await produceTg(structuredClone(h.job),'[]',h.ports);
 assert.deepEqual(h.calls,['writer','revision','A/B']);assert.equal(h.job.state,'editorial_ready');
 assert.ok(h.reports.some(r=>r.narrativeRevision?.status==='attempted'));
 assert.equal(h.job.narrativeRevision?.status,'applied');
 h.calls.length=0;await produceTg(structuredClone(h.job),'[]',h.ports);assert.deepEqual(h.calls,[]);
});
test('interrupted or failed narrative requests preserve the original and still require ordinary A/B',async()=>{
 for(const interrupted of [false,true]){
  const h=harness();h.ports.reviseNarrative=async()=>{h.calls.push('revision');throw Error('Synthetic failure');};
  if(interrupted){h.job.script=structuredClone(fixture.script);h.job.narrativeRevision={...prepareNarrativeRevision(fixture.script),status:'attempted',attemptedAt:now.toISOString()};}
  await produceTg(structuredClone(h.job),'[]',h.ports);
  assert.deepEqual(h.calls,interrupted?['A/B']:['writer','revision','A/B']);
  assert.deepEqual(h.job.script,fixture.script);assert.equal(h.job.narrativeRevision?.status,'fallback');assert.equal(h.job.state,'editorial_ready');
 }
});
test('substantive A/B rejection falls back without another rewrite or automatic approval of the original',async()=>{
 const h=harness();let pairs=0;h.ports.verifyPair=async(r,s,original)=>{const pair=await h.pair!(r,s,original);if(++pairs===1)pair.scriptReview={...pair.scriptReview,passed:false,issues:['Omissione sostanziale nel testo riscritto.']};return pair;};
 await produceTg(structuredClone(h.job),'[]',h.ports);
 assert.deepEqual(h.calls,['writer','revision','A/B','A/B']);assert.deepEqual(h.job.script,fixture.script);assert.equal(h.job.narrativeRevision?.status,'fallback');
 const failed=harness();failed.ports.reviseNarrative=async()=>{throw Error('Synthetic failure');};failed.ports.verifyPair=async()=>{failed.calls.push('A/B');throw Error('Independent controls unavailable');};
 await assert.rejects(produceTg(structuredClone(failed.job),'[]',failed.ports),/Independent controls/);assert.notEqual(failed.job.state,'editorial_ready');
});
test('legacy saved scripts never acquire a retrospective revision',async()=>{
 const h=harness();h.job.script=structuredClone(fixture.script);await produceTg(structuredClone(h.job),'[]',h.ports);
 assert.deepEqual(h.calls,['A/B']);assert.equal(h.job.narrativeRevision,undefined);
});
test('a saved ready draft resumes once; locked-field changes are rejected before A/B',async()=>{
 const ready=harness();ready.job.script=structuredClone(fixture.script);ready.job.narrativeRevision=prepareNarrativeRevision(fixture.script);
 await produceTg(structuredClone(ready.job),'[]',ready.ports);assert.deepEqual(ready.calls,['revision','A/B']);
 const changed=harness();changed.ports.reviseNarrative=async()=>{changed.calls.push('revision');const candidate=edited().candidate;candidate.title='An unauthorized title';return candidate;};
 await produceTg(structuredClone(changed.job),'[]',changed.ports);assert.equal(changed.job.narrativeRevision?.status,'fallback');assert.deepEqual(changed.job.script,fixture.script);assert.deepEqual(changed.calls,['writer','revision','A/B']);
 const newer=harness();newer.job.script=edited().candidate;newer.job.narrativeRevision=prepareNarrativeRevision(fixture.script);
 await produceTg(structuredClone(newer.job),'[]',newer.ports);assert.deepEqual(newer.calls,['A/B']);assert.deepEqual(newer.job.script,edited().candidate);
});
test('the provider adapter makes one bounded call and has no incomplete-output retry',async t=>{
 const prior={PODCAST_AI_ENABLED:process.env.PODCAST_AI_ENABLED,OPENAI_API_KEY:process.env.OPENAI_API_KEY};
 Object.assign(process.env,{PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-test-only'});let calls=0;
 t.mock.method(globalThis,'fetch',async(_url:Parameters<typeof fetch>[0],init?:RequestInit)=>{calls++;const request=JSON.parse(String(init?.body));assert.equal(request.model,'gpt-6.1-sol');assert.equal(request.text.format.name,'tg_narrative_revision');return new Response(JSON.stringify({id:'mock',status:'incomplete',incomplete_details:{reason:'max_output_tokens'},output:[],usage:{input_tokens:10,output_tokens:10}}),{status:200,headers:{'content-type':'application/json'}});});
 try{await assert.rejects(reviseEditionNarrative(fixture.product,fixture.research,fixture.script,new AbortController().signal));assert.equal(calls,1);}finally{for(const [k,v] of Object.entries(prior))if(v===undefined)delete process.env[k];else process.env[k]=v;}
});

test('rollout covers future Daily editions in both languages without revisiting archived or other-format jobs',()=>{
 assert.equal(narrativeRevisionEnabled(fixture.product,'2026-11-10'),false);
 assert.equal(narrativeRevisionEnabled(fixture.product,'2026-11-11'),true);
 assert.equal(narrativeRevisionEnabled({...fixture.product,language:'en',edition:'world'},'2027-01-01'),true);
 assert.match(narrativeRevisionRequest({...fixture.product,language:'en'},fixture.research,fixture.script).instructions,/output language is English/);
 assert.equal(narrativeRevisionEnabled({...fixture.product,productionStandard:undefined},'2027-01-01'),false);
});
