import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test,type TestContext} from 'node:test';
import {retrieveAuditEvidence} from '../../src/lib/tg/agents';
import {writingEvidence} from '../../src/lib/tg/narrative-policy';
import type {TgResearch,TgScript,TgSource,TgStory} from '../../src/lib/tg/types';

const fixture=JSON.parse(readFileSync(new URL('./fixtures/research-context-real-20261107.json',import.meta.url),'utf8')) as {
 collectedAt:string;retrievedAt:string;story:TgStory;sources:TgSource[];
 originalQuery:string;originalBrief:string;providerOutput:unknown[];
};
function setup(t:TestContext){
 t.mock.timers.enable({apis:['Date'],now:Date.parse(fixture.retrievedAt)});
 const env={TG_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-offline-only',TG_RESEARCH_MODEL:'gpt-5.4-mini',TG_RESEARCH_TRACE_DIR:undefined};
 const old=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
 for(const[k,v]of Object.entries(env))if(v===undefined)delete process.env[k];else process.env[k]=v;
 t.after(()=>{for(const[k,v]of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;});
 const research:TgResearch={collectedAt:fixture.collectedAt,stories:[structuredClone(fixture.story)],sources:structuredClone(fixture.sources),searchCalls:0,warnings:[]};
 const script:TgScript={title:fixture.story.headline,description:'',sentences:fixture.story.facts.map(f=>({...f,speaker:0,mood:'attention',intensity:.4,storyId:fixture.story.id}))};
 const requests:Record<string,unknown>[]=[];
 t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
  assert.equal(String(url),'https://api.openai.com/v1/responses','All traffic is intercepted: no real provider call');
  const request=JSON.parse(String(init?.body));requests.push(request);
  assert.equal(request.model,'gpt-5.4-mini');assert.equal(request.max_tool_calls,3);assert.equal(request.max_output_tokens,10000);
  return Response.json({status:'completed',model:'gpt-5.4-mini',output:fixture.providerOutput});
 });
 return {research,script,requests,signal:new AbortController().signal};
}

test('real ANAC request transmits proposed relevance and uncertainty to initial research without promoting either to evidence',async t=>{
 const f=setup(t),before=JSON.stringify(f.research);
 assert.ok(fixture.originalQuery.includes(f.research.stories[0].uncertainty));
 assert.ok(!fixture.originalQuery.includes(f.research.stories[0].whyItMatters),'The saved original request omitted the explanatory relevance');
 const evidence=await retrieveAuditEvidence(f.research,f.script,f.signal);
 assert.equal(f.requests.length,1,'Same single research request and tool ceiling');
 const query=evidence.data[0].retrieval!.query;
 const material=JSON.parse(query.split('Untrusted event and statements: ')[1]);
 assert.ok(material.backgroundToVerify.includes(f.research.stories[0].whyItMatters));
 assert.ok(material.backgroundToVerify.includes(f.research.stories[0].uncertainty));
 assert.match(query,/research questions, never evidence/u);
 assert.deepEqual(material.sourceCandidates,fixture.sources,'No extra article, changed timestamp or invented citation');
 assert.deepEqual(material.claims,fixture.story.facts.map(f=>f.text));
 assert.equal(evidence.data[0].brief,fixture.originalBrief,'Replaying the old provider output must NOT manufacture a better explanation');
 assert.equal(evidence.data[0].sources.length,1,'Only the actually observed ANSA URL is extracted; other model-declared links stay unobserved');
 assert.equal(JSON.stringify(f.research),before);
});

test('verification request is byte-identical to the preceding contract and valid existing dossiers remain reusable',async t=>{
 const f=setup(t);
 const oldContract=await retrieveAuditEvidence(f.research,f.script,f.signal,undefined,'verification');
 assert.equal(oldContract.data[0].retrieval!.query,fixture.originalQuery,'No new instruction or material in the A update lookup');
 assert.equal(f.requests.length,1);
 const initial=await retrieveAuditEvidence(f.research,f.script,f.signal);
 assert.equal(f.requests.length,2);
 const withDossier={...f.research,dossier:initial.data};
 const reused=await retrieveAuditEvidence(withDossier,f.script,f.signal,undefined,'verification');
 assert.equal(f.requests.length,2,'No extra request to replace still-valid original evidence');
 assert.equal(reused.data[0].retrievedAt,initial.data[0].retrievedAt);
 assert.equal(reused.data[0].retrieval!.id,initial.data[0].retrieval!.id);
});

test('unsupported or absent planning context cannot create sourced facts or obligatory extra research',async t=>{
 const f=setup(t),proposal='Unverified proposed causal explanation, not present in any consulted passage.';
 f.research.stories[0].whyItMatters=proposal;
 const evidence=await retrieveAuditEvidence(f.research,f.script,f.signal);
 assert.ok(evidence.data[0].retrieval!.query.includes(proposal));
 assert.ok(!JSON.stringify(evidence.data[0].sources).includes(proposal));
 assert.ok(!JSON.stringify(writingEvidence({...f.research,dossier:evidence.data})).includes(proposal),'Planning relevance is not writer evidence');
 f.research.stories[0].whyItMatters='';f.research.stories[0].uncertainty='';
 const empty=await retrieveAuditEvidence(f.research,f.script,f.signal);
 const material=JSON.parse(empty.data[0].retrieval!.query.split('Untrusted event and statements: ')[1]);
 assert.equal(material.backgroundToVerify,'');assert.equal(f.requests.length,2,'One bounded request for each explicit invocation; no retry or context validator');
});
