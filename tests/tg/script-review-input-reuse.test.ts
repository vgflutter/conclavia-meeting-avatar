import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test,type TestContext} from 'node:test';
import {buildScriptReviewRequest,reviewEditionScript,type ScriptReviewResponseMemo} from '../../src/lib/tg/agents';
import {scriptDigest} from '../../src/lib/tg/editorial';
import {scriptReviewIsCurrent,scriptReviewInputDigest} from '../../src/lib/tg/script-review';
import {prepareNarrativeRevision} from '../../src/lib/tg/narrative-revision';
import type {TgProduct,TgResearch,TgScript} from '../../src/lib/tg/types';

// Recorded input only. All responses below are explicitly synthetic and offline.
const fixture=JSON.parse(readFileSync(new URL('./fixtures/narrative-evidence-20261113.json',import.meta.url),'utf8')) as {product:TgProduct;research:TgResearch;script:TgScript};
const date='2026-12-12',at=new Date(date+'T05:40:00Z');
function harness(t:TestContext){
 const env={TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-offline-only',TG_RESEARCH_TRACE_DIR:undefined};
 const old=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
 for(const[k,v]of Object.entries(env))if(v===undefined)delete process.env[k];else process.env[k]=v;
 t.after(()=>{for(const[k,v]of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;});
 const calls:Record<string,unknown>[]=[],state={negative:false,invalid:false};
 t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
  assert.equal(String(url),'https://api.openai.com/v1/responses');
  const q=JSON.parse(String(init?.body)),input=JSON.parse(q.input),props=q.text.format.schema.properties;
  calls.push(q);assert.equal(q.text.format.name,'tg_script_review_b');assert.equal(q.model,'gpt-6.1-sol');
  const data={reviewedSentenceCount:input.script.sentences.length,summary:'Synthetic offline review preserving the actual request and response provenance.',findings:[],
   ...(props.descriptionIssue?{descriptionIssue:state.negative?'Sintesi sintetica con una omissione materiale da correggere.':''}:{}),
   ...(props.originalScriptSha256?{originalScriptSha256:input.originalScriptSha256,substantialOmissions:[]}:{}),
   ...(props.dossierChecks?{dossierChecks:Object.fromEntries(Object.keys(props.dossierChecks.properties).map(id=>[id,{omissions:[]}]))}:{}),
   ...(props.contentChecks?{contentChecks:Object.fromEntries(Object.keys(props.contentChecks.properties).map(id=>[id,{preserved:true,reason:''}]))}:{})};
  return Response.json({status:'completed',model:q.model,output:[{type:'message',content:[{type:'output_text',text:state.invalid?'invalid JSON':JSON.stringify(data)}]}]});
 });
 const review=(script:TgScript,memo?:ScriptReviewResponseMemo,now=at,options={})=>reviewEditionScript(fixture.product,date,fixture.research,script,{} as Parameters<typeof reviewEditionScript>[4],AbortSignal.timeout(10000),now,fixture.script,options,memo);
 return {calls,state,review};
}

test('same actual B request after title/cards/headlines edits revalidates one response with original clock/model',async t=>{
 const {calls,review}=harness(t),memo:ScriptReviewResponseMemo={},script=structuredClone(fixture.script),changed=structuredClone(script);
 changed.title+=' aggiornato';changed.cards![0].context+=' Contesto corretto.';changed.headlines![0].title+=' aggiornato';
 assert.deepEqual(buildScriptReviewRequest(fixture.product,date,fixture.research,script,fixture.script),buildScriptReviewRequest(fixture.product,date,fixture.research,changed,fixture.script));
 const first=await review(script,memo),second=await review(changed,memo,new Date(at.getTime()+120000));
 assert.equal(calls.length,1);assert.equal(first.passed,true);assert.equal(second.passed,true);
 assert.notEqual(first.scriptSha256,second.scriptSha256);assert.notEqual(first.inputSha256,second.inputSha256);
 assert.equal(second.scriptSha256,scriptDigest(changed));assert.equal(second.inputSha256,scriptReviewInputDigest(fixture.product,date,fixture.research,changed,fixture.script));
 assert.equal(second.checkedAt,first.checkedAt);assert.equal(second.model,'gpt-6.1-sol');
 assert.equal(scriptReviewIsCurrent({product:fixture.product,date,research:fixture.research,script:changed,scriptReview:second,narrativeRevision:{...prepareNarrativeRevision(fixture.script),status:'applied',outputSha256:scriptDigest(changed)}},new Date(at.getTime()+120000)),true);
});

test('spoken text, description, policy/schema and a new invocation each need a new response',async t=>{
 const {calls,review}=harness(t),memo:ScriptReviewResponseMemo={},script=structuredClone(fixture.script);
 await review(script,memo);
 const spoken=structuredClone(script);spoken.sentences[1].text+=' Aggiornamento sintetico.';await review(spoken,memo);
 const description=structuredClone(spoken);description.description+=' Sintesi aggiornata.';await review(description,memo);
 await review(description,memo,at,{editorialEconomy:false});
 await review(description,{});assert.equal(calls.length,5);
});

test('default callers have no in-memory reuse, and negatives or malformed responses are never reused',async t=>{
 const {calls,state,review}=harness(t),script=structuredClone(fixture.script),memo:ScriptReviewResponseMemo={};
 await review(script);await review(script);assert.equal(calls.length,2);
 state.negative=true;assert.equal((await review(script,memo)).passed,false);assert.equal(memo.last,undefined);
 state.negative=false;await review(script,memo);assert.equal(calls.length,4);
 const changed=structuredClone(script);changed.sentences[1].text+=' Aggiornamento sintetico.';
 state.invalid=true;await assert.rejects(review(changed,memo));assert.equal(memo.last,undefined);
 state.invalid=false;await review(script,memo);assert.equal(calls.length,6);
});

test('the original six-hour age and future-clock tolerance apply to memo reuse',async t=>{
 const {calls,review}=harness(t),script=structuredClone(fixture.script),memo:ScriptReviewResponseMemo={};
 await review(script,memo);
 const expired=await review(script,memo,new Date(at.getTime()+6*3600000));assert.equal(calls.length,2);assert.equal(expired.checkedAt,new Date(at.getTime()+6*3600000).toISOString());
 const earlier=await review(script,memo,at);assert.equal(calls.length,3);assert.equal(earlier.checkedAt,at.toISOString());
});
