import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test,type TestContext} from 'node:test';
import {searchJson} from '../../src/lib/tg/agents';
import {WEB_EVIDENCE_SCHEMA} from '../../src/lib/tg/evidence-relevance';
import {sourceReviewContract,applySourceEditorReview} from '../../src/lib/tg/selection-review';
import {validateFreshness} from '../../src/lib/tg/freshness';
import {reviewFixture} from './fixtures';
import type {TgResearch} from '../../src/lib/tg/types';
import type {TgAuditEvidence} from '../../src/lib/tg/evidence-cache';

const fixture=JSON.parse(readFileSync(new URL('./fixtures/source-extraction-20261105.json',import.meta.url),'utf8'));
const now=new Date(fixture.provenance.clock),research=fixture.research as TgResearch,id=research.stories[0].id;
function setup(t:TestContext){
 const env={TG_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-never-sent',TG_RESEARCH_TRACE_DIR:undefined};
 const old=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
 for(const[k,v]of Object.entries(env))if(v===undefined)delete process.env[k];else process.env[k]=v;
 t.after(()=>{for(const[k,v]of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;});
 t.mock.method(globalThis,'fetch',async()=>assert.fail('No network in historical regression'));
}
function contract(r=research,data:TgAuditEvidence['data']=[fixture.evidence]){
 return sourceReviewContract(r,{data,sources:[],webByStory:{}},now);
}

test('actual 5 November web output: find_in_page plus an explicit citation retains Euronews, not an unobserved declared source or an uncited opened page',async t=>{
 setup(t);const original=JSON.stringify(fixture),output=fixture.evidence.retrieval.rawOutput;let calls=0;
 assert.equal(fixture.evidence.sources.length,0,'Original persisted extraction was empty');
 const result=await searchJson(WEB_EVIDENCE_SCHEMA,'Offline original output replay',new AbortController().signal,async()=>{
  calls++;return Response.json({status:'completed',output}); // Reconstructed envelope; output is exact saved provider material.
 },3,0,'cited');
 const declared=JSON.parse(output.find((o:{type:string})=>o.type==='message').content[0].text);
 const euronews=declared.sources.find((s:{publisher:string})=>s.publisher==='Euronews Italia');
 assert.deepEqual(result.sources,[euronews]);assert.equal(result.data,fixture.evidence.brief);assert.equal(calls,1);
 assert.equal(JSON.stringify(fixture),original,'Dates, brief and historical receipts are unchanged');
 const updated=contract(research,[{...fixture.evidence,sources:result.sources}]);
 const candidate=updated.material.candidates[0];
 assert.equal(candidate.importance,97);assert.equal(candidate.sourceIds,undefined);
 assert.equal(candidate.evidence[0].refs.length,1,'Actually observed Euronews reaches the existing corroborator');
 assert.equal(candidate.refs.length,6,'Original RSS references remain available');
});

test('real RSS references remain structurally usable without web citations, but do not manufacture a historical admission',()=>{
 const c=contract(),candidate=c.material.candidates[0];
 const citations=fixture.originalCheck.sourceUrls.map((url:string)=>candidate.refs.find(n=>c.material.references[String(n)].url===url));
 assert.ok(citations.every((n:unknown)=>typeof n==='number'));
 assert.equal(new Set(citations.map((n:number)=>c.material.references[String(n)].declaredOrigin)).size,3);
 // The original raw corroborator decision was not archived. This exercises
 // the contract conditional on a real admission, NOT a new factual verdict.
 const positive=c.validate({checks:{[id]:{decision:'admit',scope:'major-world',reason:'',evidenceRefs:citations}}}).checks[id];
 assert.equal(positive.coreSupported,true);assert.equal(positive.coherentSources,true);
 assert.equal(applySourceEditorReview(research,{[id]:positive}).stories[0].importance,97);
 assert.deepEqual(positive.sources?.map(s=>s.url),fixture.originalCheck.sourceUrls);
 for(const [decision,reason] of [
  ['unsupported','Le prove non sostengono l’affermazione centrale proposta.'],
  ['sources','I riferimenti disponibili non confermano lo stesso fatto centrale da due origini indipendenti.'],
  ['stale','Non è documentato uno sviluppo nuovo nella finestra editoriale.'],
 ]){
  const rejected=c.validate({checks:{[id]:{decision,scope:'major-world',reason,evidenceRefs:citations}}});
  assert.equal(applySourceEditorReview(research,rejected.checks).stories.length,0,decision);
  assert.equal(rejected.checks[id].reason,reason,'Keep the substantive reason, not an automatic empty-web rejection');
 }
});

test('one origin, syndicated copies, unknown references and expired or future RSS cannot pass the source contract',()=>{
 const c=contract(),candidate=c.material.candidates[0];
 const qn=candidate.refs.filter(n=>c.material.references[String(n)].declaredOrigin==='quotidiano.net');
 assert.equal(qn.length,2);
 for(const refs of [[qn[0]],[qn[0],qn[0]],qn,[candidate.refs[0],999]]){
  const check=c.validate({checks:{[id]:{decision:'admit',scope:'major-world',reason:'',evidenceRefs:refs}}});
  assert.equal(applySourceEditorReview(research,check.checks).stories.length,0);
 }
 for(const publishedAt of [new Date(now.getTime()-73*3600000).toISOString(),new Date(now.getTime()+3600000).toISOString()]){
  const r=structuredClone(research);r.sources.forEach(s=>{s.publishedAt=publishedAt;});
  const expired=contract(r,[]),refs=expired.material.candidates[0].refs.slice(0,2);
  assert.equal(expired.validate({checks:{[id]:{decision:'admit',scope:'major-world',reason:'',evidenceRefs:refs}}}).checks[id].coherentSources,false);
 }
});

test('empty web evidence never renews an expired RSS acquisition or overrides an unverifiable latest-update check',()=>{
 const job=reviewFixture(now),r=job.research!,s=job.script!,web=Object.fromEntries(r.stories.map(story=>[story.id,[]]));
 const checks=Object.fromEntries(job.audit!.freshness!.checks.map(({storyId,...c})=>[storyId,{...c,webUrls:[],latest:{...c.latest!,webUrls:[]}}]));
 assert.equal(validateFreshness({checks},r,s,[],web,now).passed,true,'A judgement can cite the freshly acquired dated RSS');
 r.collectedAt=new Date(now.getTime()-6*60000).toISOString();
 const expired=validateFreshness({checks},r,s,[],web,now);
 assert.equal(expired.passed,false);assert.match(expired.issues.join(' '),/acquisizione RSS scaduta/u);
 r.collectedAt=now.toISOString();checks[r.stories[0].id].latest.status='unverifiable';
 assert.equal(validateFreshness({checks},r,s,[],web,now).passed,false,'An empty lookup is not proof of no updates');
});
