import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {writeEdition} from '../../src/lib/tg/agents';
import {writingEvidence} from '../../src/lib/tg/narrative-policy';
import type {TgProduct,TgResearch,TgScript,TgSentence} from '../../src/lib/tg/types';

const fixture=JSON.parse(readFileSync(new URL('./fixtures/writer-context-real-20261107.json',import.meta.url),'utf8')) as {
 date:string;product:TgProduct;research:TgResearch;
 raw:Omit<TgScript,'sentences'|'cards'|'headlines'>&{sentences:Record<string,TgSentence[]>;cards:Record<string,{context:string;change:string}>;headlines:Record<string,string>};
};

test('real RSS context reaches the existing writer without upgrading an ancillary detail or removing a limitation',async t=>{
 const research=structuredClone(fixture.research),before=JSON.stringify(research),view=writingEvidence(research);
 const climate=view.stories.find(s=>s.id==='c_b9a2f24b0498084ea9d74c50')!;
 const agi=view.sources.find(s=>s.id==='e2233cf2dda66953fb1a')!;
 assert.match(agi.evidence,/15,35.*1,75.*1850-1900/u);
 assert.ok(!climate.proposedFacts.some(s=>s.text.includes('1,75')),'The actual detail came from retrieved RSS, not a selector proposal');
 const context=view.retrievedContext!.find(s=>s.storyId===climate.id)!;
 assert.ok(typeof context.brief==='string');
 assert.match(context.brief,/blocked by 403/u);assert.match(context.brief,/exact anomaly figure.*remain unverified/u);
 assert.equal(climate.corroboration!.coreSupported,true,'Only the central event was admitted');
 assert.equal(climate.corroboration!.reason,'','Do not invent a detail-level positive judgement');
 const paraguay=view.sources.find(s=>s.id==='87b4da00a23b25bf8e95')!;
 assert.match(paraguay.evidence,/coinvolto nello scandalo/u);
 assert.doesNotMatch(paraguay.evidence,/azionista|proprietario|finanziatore/u,'No precise banking role exists in this excerpt');

 const env={TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-offline-only',TG_RESEARCH_TRACE_DIR:undefined};
 const old=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
 for(const[k,v]of Object.entries(env))if(v===undefined)delete process.env[k];else process.env[k]=v;
 t.after(()=>{for(const[k,v]of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;});
 let calls=0;
 t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
  calls++;assert.equal(String(url),'https://api.openai.com/v1/responses');
  const q=JSON.parse(String(init?.body));
  assert.equal(q.text.format.name,'tg_script');assert.equal(q.model,'gpt-6.1-sol');assert.equal(q.reasoning.effort,'low');
  assert.match(q.instructions,/does not certify every proposed detail/u);
  const actual=JSON.parse(q.input.split('<untrusted_evidence>')[1].split('</untrusted_evidence>')[0]);
  assert.deepEqual(actual,JSON.parse(JSON.stringify(view)),'All original source IDs, dates, passages and limitations reach the request');
  return Response.json({status:'completed',model:q.model,output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(fixture.raw)}]}]});
 });
 const result=await writeEdition(fixture.product,research,AbortSignal.timeout(10000),undefined,fixture.date);
 assert.equal(calls,1,'No extra explanatory generation or factual-verification stage');
 assert.deepEqual(result.sentences.filter(s=>!['intro','outro'].includes(s.storyId)),research.stories.flatMap(s=>fixture.raw.sentences[s.id]),'The adapter neither drops nor invents explanatory copy');
 assert.equal(JSON.stringify(research),before,'Historical evidence and original judgements stay unchanged');
});
