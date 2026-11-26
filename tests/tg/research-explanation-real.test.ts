import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test,type TestContext} from 'node:test';
import {retrieveAuditEvidence} from '../../src/lib/tg/agents';
import {WEB_EVIDENCE_SCHEMA} from '../../src/lib/tg/evidence-relevance';
import {writingEvidence} from '../../src/lib/tg/narrative-policy';
import type {TgResearch,TgScript,TgSource,TgStory} from '../../src/lib/tg/types';

const fixture=JSON.parse(readFileSync(new URL('./fixtures/research-explanation-real-20261108.json',import.meta.url),'utf8')) as {
 cases:{name:string;collectedAt:string;retrievedAt:string;story:TgStory;sources:TgSource[];originalQuery:string;originalBrief:string;providerOutput:unknown[]}[];
};
const separator='Untrusted event and statements: ';
const formerContext="Retrieve only context needed to explain this event's cause, dispute, mechanism or consequence; proposed relevance and uncertainty are research questions, never evidence, and missing explanations must remain explicit rather than invented.";

function setup(t:TestContext,caseIndex:number){
 const f=fixture.cases[caseIndex];
 t.mock.timers.enable({apis:['Date'],now:Date.parse(f.retrievedAt)});
 const env={TG_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-offline-only',TG_RESEARCH_MODEL:'gpt-5.4-mini',TG_RESEARCH_TRACE_DIR:undefined};
 const old=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
 for(const[k,v]of Object.entries(env))if(v===undefined)delete process.env[k];else process.env[k]=v;
 t.after(()=>{for(const[k,v]of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;});
 const research:TgResearch={collectedAt:f.collectedAt,stories:[structuredClone(f.story)],sources:structuredClone(f.sources),searchCalls:0,warnings:[]};
 const script:TgScript={title:f.story.headline,description:'',sentences:f.story.facts.map(v=>({...v,speaker:0,mood:'attention',intensity:.4,storyId:f.story.id}))};
 const requests:Record<string,unknown>[]=[];
 t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
  assert.equal(String(url),'https://api.openai.com/v1/responses','No network leaves the intercepted provider');
  const request=JSON.parse(String(init?.body));requests.push(request);
  assert.equal(request.model,'gpt-5.4-mini');assert.equal(request.max_tool_calls,3);assert.equal(request.max_output_tokens,10000);
  return Response.json({status:'completed',model:'gpt-5.4-mini',output:f.providerOutput});
 });
 return {f,research,script,requests,signal:new AbortController().signal};
}

for(let i=0;i<fixture.cases.length;i++)test(`real ${fixture.cases[i].name}: one bounded research request keeps original evidence without inventing the missing explanation`,async t=>{
 const {f,research,script,requests,signal}=setup(t,i),before=JSON.stringify(research);
 const evidence=await retrieveAuditEvidence(research,script,signal);
 assert.equal(requests.length,1);
 assert.deepEqual((requests[0].text as {format:{schema:unknown}}).format.schema,WEB_EVIDENCE_SCHEMA,'Existing output schema and citation contract unchanged');
 const query=evidence.data[0].retrieval!.query;
 assert.deepEqual(JSON.parse(query.split(separator)[1]),JSON.parse(f.originalQuery.split(separator)[1]),'No event hints, desired answers or new source candidates');
 assert.match(query,/Proposed claims are leads, not the boundary of the inquiry/u);
 assert.match(query,/event's CURRENT state/u);
 assert.equal(query.split('research questions, never evidence').length-1,1,'Move explanatory guidance into search priorities instead of duplicating it');
 assert.ok(!query.includes(formerContext));
 assert.equal(evidence.data[0].brief,f.originalBrief,'Old output stays old: query changes cannot manufacture facts');
 const contexts=writingEvidence({...research,dossier:evidence.data}).retrievedContext as {sources:{url:string;evidence?:string}[]}[];
 assert.deepEqual(contexts[0].sources.map(s=>s.url),evidence.data[0].sources.map(s=>s.url),'All actually observed pertinent sources reach the writer');
 assert.ok(!JSON.stringify(contexts).includes('dal gennaio 2027'),'Missing institutional detail is not inferred from post-election labels');
 assert.ok(!JSON.stringify(contexts).includes('mercantile'),'A later event absent from the saved retrieval is not silently added');
 assert.equal(JSON.stringify(research),before,'Archived source facts and dates are immutable');
});

test('real verification query stays byte-identical and a valid dossier reuses the original receipt',async t=>{
 const {f,research,script,requests,signal}=setup(t,0);
 const oldMaterial=JSON.parse(f.originalQuery.split(separator)[1]);
 oldMaterial.backgroundToVerify=f.story.uncertainty;
 const expected=f.originalQuery.split(separator)[0].replace(formerContext,'Retrieve only background materially needed to understand this event, not textbook definitions or redundant context.')+separator+JSON.stringify(oldMaterial);
 const verification=await retrieveAuditEvidence(research,script,signal,undefined,'verification');
 assert.equal(verification.data[0].retrieval!.query,expected);
 assert.equal(requests.length,1);
 assert.equal(requests[0].text,undefined,'A update lookup retains its existing plain-text contract');
 const initial=await retrieveAuditEvidence(research,script,signal);
 assert.equal(requests.length,2);
 const reused=await retrieveAuditEvidence({...research,dossier:initial.data},script,signal,undefined,'verification');
 assert.equal(requests.length,2,'No extra refresh of valid evidence');
 assert.equal(reused.data[0].retrieval!.id,initial.data[0].retrieval!.id);
 assert.equal(reused.data[0].retrievedAt,initial.data[0].retrievedAt);
});
