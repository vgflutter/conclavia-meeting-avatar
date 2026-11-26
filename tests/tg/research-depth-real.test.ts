import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {retrieveAuditEvidence} from '../../src/lib/tg/agents';
import type {TgResearch,TgScript,TgStory,TgSource} from '../../src/lib/tg/types';
const cases=JSON.parse(readFileSync(new URL('./fixtures/research-depth-20261109.json',import.meta.url),'utf8')) as Record<string,{story:TgStory;sources:TgSource[];originalActions:unknown[]}>;
const retained=JSON.parse(readFileSync(new URL('./fixtures/evidence-continuity-ilva-20261109.json',import.meta.url),'utf8')) as {research:TgResearch;script:TgScript;earlier:NonNullable<TgResearch['dossier']>[number]};
for(const name of ['Cracovia','Agricole','Bollette','Ilva'])test(`${name}: actual frozen claims and articles reach the existing three-action lookup without new calls or invented context`,async t=>{
 const keys=['TG_AI_ENABLED','OPENAI_API_KEY','TG_RESEARCH_MODEL','TG_RESEARCH_TRACE_DIR'] as const,old=keys.map(k=>process.env[k]);Object.assign(process.env,{TG_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-offline',TG_RESEARCH_MODEL:'gpt-5.4-mini'});delete process.env.TG_RESEARCH_TRACE_DIR;t.after(()=>keys.forEach((k,i)=>old[i]===undefined?delete process.env[k]:process.env[k]=old[i]));
 const r=structuredClone(retained.research),s=structuredClone(retained.script);
 if(name==='Ilva'){r.dossier=[retained.earlier];}else{const c=cases[name];r.stories=[c.story];r.sources=c.sources;r.dossier=[];s.sentences=s.sentences.slice(0,1).map(v=>({...v,storyId:c.story.id,text:c.story.facts[0].text,sourceIds:c.story.facts[0].sourceIds}));}
 let calls=0;t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{
  calls++;const q=JSON.parse(String(init?.body));assert.equal(q.model,'gpt-5.4-mini');assert.equal(q.max_tool_calls,3);assert.equal(q.max_output_tokens,10000);assert.equal(q.text.format.name,'conclavia_tg');
  const wire=JSON.parse(q.input.split('Untrusted event and statements: ')[1].split(' Cite only evidence')[0]);assert.deepEqual(wire.sourceCandidates,r.sources.filter(v=>r.stories[0].sourceIds.includes(v.id)));assert.deepEqual(wire.claims,s.sentences.filter(v=>v.storyId===r.stories[0].id).map(v=>v.text));assert.equal(wire.headline,r.stories[0].headline);
  assert.match(q.input,/Focus any keyword searches on the remaining evidence gaps/);assert.match(q.input,/Proposed relevance and uncertainty are research questions, never evidence/);
  if(name==='Ilva'){assert.equal(wire.previouslyRetrievedEvidence.length,1);assert.ok(JSON.stringify(wire.previouslyRetrievedEvidence).includes('f3c12b17'));assert.equal(wire.previouslyRetrievedEvidence[0].retrievedAt,retained.earlier.retrievedAt);}else assert.equal(wire.previouslyRetrievedEvidence,undefined);
  if(name==='Bollette')assert.ok(wire.sourceCandidates.some((v:TgSource)=>v.url.includes('decreto-bollette-bis-prezzo-gas-risparmio-sconto')));
  return Response.json({status:'completed',model:q.model,usage:{input_tokens:100,output_tokens:50},output:[{type:'web_search_call',action:{sources:[]}},{type:'message',content:[{type:'output_text',text:JSON.stringify({brief:'Synthetic inconclusive lookup; this test checks transport, not journalism.',sources:[]})}]}]});
 });
 const e=await retrieveAuditEvidence(r,s,new AbortController().signal);assert.equal(calls,1);assert.equal(e.data.length,1);assert.equal(e.data[0].sources.length,0);assert.equal(e.data[0].retrieval!.sourceCandidates.length,r.sources.filter(v=>r.stories[0].sourceIds.includes(v.id)).length);
});
