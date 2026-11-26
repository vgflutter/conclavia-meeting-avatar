import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test,type TestContext} from 'node:test';
import {writeEdition} from '../../src/lib/tg/agents';
import {scriptDigest,scriptSchema,visibleScript} from '../../src/lib/tg/editorial';
import {applySourceEditorReview} from '../../src/lib/tg/selection-review';
import {writingEvidence} from '../../src/lib/tg/narrative-policy';
import {alex2Passages} from '../../src/lib/tg/alex2-speech';
import {produceTg} from '../../src/lib/tg/pipeline';
import {freshnessFixture} from './freshness-fixture';
import {scriptReviewFixture} from './fixtures';
import type {TgJob,TgResearch,TgScript} from '../../src/lib/tg/types';

// Saved real dossier/script, independent of private runtime directories. These
// tests prove transport and recovery, not the quality of a simulated rewrite.
const fixture=JSON.parse(readFileSync(new URL('./fixtures/listening-composition-20261105.json',import.meta.url),'utf8'));
const research=fixture.research as TgResearch,script=fixture.script as TgScript,product=fixture.product;
const now=new Date('2026-11-05T05:48:00Z');
const checks=Object.fromEntries(research.selectionReport!.candidates.map(c=>[c.id,c.check!]));
const omitted=new Set(research.stories.slice(-2).map(s=>s.id));
const chosen=visibleScript({...script,sentences:script.sentences.filter(s=>!omitted.has(s.storyId))});
chosen.description=chosen.headlines!.map(h=>h.title).join('. ');
function offline(t:TestContext){
 const env={TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-never-sent',TG_RESEARCH_TRACE_DIR:undefined};
 const old=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
 for(const[k,v]of Object.entries(env))if(v===undefined)delete process.env[k];else process.env[k]=v;
 t.after(()=>{for(const[k,v]of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;});
}

test('5 November: final rundown is capped at eight, remaining corroborated evidence stays in reserves',()=>{
 const before=JSON.stringify(research),r=applySourceEditorReview(research,checks,product);
 assert.deepEqual(r.stories.map(s=>s.id),research.stories.slice(0,8).map(s=>s.id));
 assert.equal(r.stories.length,8);assert.equal(r.reservePool!.length,3);assert.equal(JSON.stringify(research),before);
 const w=writingEvidence(r),numeric=r.sources.find(s=>s.evidence.includes('902'))!;
 assert.ok(numeric);assert.ok(w.sources.some(s=>s.id===numeric.id&&s.evidence===numeric.evidence));
 const correction=scriptSchema(product,research,false).properties.sentences as {properties:Record<string,{minItems:number}>};
 assert.ok(Object.values(correction.properties).every(s=>s.minItems===1),'A correction of an existing lineup cannot silently reselect it');
});

test('writer receives the final rundown in its existing call and cannot silently omit its stories',async t=>{
 offline(t);let calls=0;const before=JSON.stringify(research);
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{
  calls++;const q=JSON.parse(String(init?.body));assert.equal(q.model,'gpt-6.1-sol');assert.equal(q.reasoning.effort,'low');assert.equal(q.max_output_tokens,20000);
  assert.match(q.input,/final corroborated rundown/u);assert.match(q.instructions,/before institutional reactions/u);
  assert.match(q.instructions,/meaningful before\/after comparison/u);assert.match(q.input,/no body word target/u);
  assert.deepEqual(JSON.parse(q.input.split('<untrusted_evidence>')[1].split('</untrusted_evidence>')[0]),JSON.parse(JSON.stringify(writingEvidence(research))));
  for(const s of research.stories)assert.equal(q.text.format.schema.properties.sentences.properties[s.id].minItems,1);
  const returned=structuredClone(calls===1?script:chosen);
  for(const line of returned.sentences)if(!['intro','outro'].includes(line.storyId))line.voice={tone:'engaged',pace:'flowing'};
  const raw={title:returned.title,description:returned.description,sentences:Object.fromEntries(research.stories.map(s=>[s.id,returned.sentences.filter(l=>l.storyId===s.id)])),headlines:Object.fromEntries(research.stories.map(s=>[s.id,returned.headlines?.find(h=>h.storyId===s.id)?.title??''])),cards:Object.fromEntries(research.stories.map(s=>{const c=returned.cards?.find(c=>c.storyId===s.id);return [s.id,{context:c?.context??'',change:c?.change??''}];}))};
  return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(raw)}]}]});
 });
 const r=await writeEdition(product,research,new AbortController().signal,undefined,'2026-11-05');
 assert.equal(calls,1);assert.equal(r.headlines?.length,11);assert.equal(r.cards?.length,11);
 await assert.rejects(writeEdition(product,research,new AbortController().signal,undefined,'2026-11-05'),/deve sviluppare tutte/u);
 assert.equal(calls,2,'One provider call per explicit offline invocation, no retry after missing coverage');
 assert.equal(JSON.stringify(research),before,'Writing alone never mutates historical research');
});

for(const saved of [false,true])test(`existing pipeline ${saved?'resumes the saved draft':'stores the chosen draft'}, preserves reserves and runs A/B only on its exact final hash`,async t=>{
 offline(t);t.mock.method(globalThis,'fetch',async()=>assert.fail('No live provider in regression'));
 let job:TgJob={id:'f'.repeat(24),date:'2026-11-05',edition:'it',product,state:'writing',...(saved?{script:structuredClone(chosen)}:{}),research:structuredClone(research),assets:[],issues:[],events:[],attempts:1,revision:0,deliveries:[],createdAt:now.toISOString(),updatedAt:now.toISOString()};
 const seen:string[]=[],hashes:string[]=[],forbidden=async():Promise<never>=>assert.fail('No RSS, new research, writer repeat, media or publication');
 await produceTg(job,'[]',{now:()=>now,editorialOnly:true,editorialRecovery:true,research:forbidden,write:async()=>{assert.equal(saved,false,'Saved draft must not repay the writer');return structuredClone(chosen);},
  audit:async(r,s)=>{assert.equal(job.state,'verifying');assert.equal(job.research!.stories.length,9);hashes.push(scriptDigest(s));assert.equal(r.stories.length,9);return {passed:true,issues:[],scriptSha256:scriptDigest(s),checkedAt:now.toISOString(),checkedFacts:s.sentences.length,evidence:'Synthetic factual decision for contract regression only.',sources:[],freshness:freshnessFixture(r,s,now)};},
  reviewScript:async(r,s)=>{hashes.push(scriptDigest(s));return scriptReviewFixture(product,job.date,r,s,now);},
  voice:forbidden,render:forbidden,editorialReady:async()=>{},checkpoint:async(state,data)=>{job={...job,...data,state};seen.push(state);},
 });
 assert.equal(job.state,'editorial_ready',JSON.stringify(job.issues));assert.equal(hashes.length,2);assert.equal(new Set(hashes).size,1);
 assert.equal(job.research!.reservePool!.length,2);assert.ok(job.research!.reservePool!.every(r=>omitted.has(r.story.id)&&r.sources.length&&r.check.coreSupported));
 assert.deepEqual(job.research!.dossier,research.dossier,'Whole evidence dossier remains intact');
 assert.ok(job.research!.selectionReport!.candidates.filter(c=>omitted.has(c.id)).every(c=>c.decision==='reserve'&&c.kind==='composition'));
 assert.equal(seen[0],'verifying');assert.equal(job.editorialRepairs??0,0);
});

test('same real narration: continuous body takes reduce story-by-story voice resets without changing a word, mood, voice or story ID',()=>{
 const before=JSON.stringify(script),groups=alex2Passages(script.sentences);
 assert.ok(groups.length<research.stories.length+2);assert.equal(groups[0][0].storyId,'intro');assert.equal(groups.at(-1)![0].storyId,'outro');
 assert.ok(groups.some(g=>new Set(g.map(s=>s.storyId)).size>1));assert.deepEqual(groups.flat(),script.sentences);
 assert.ok(groups.every(g=>g.map(s=>s.text).join(' ').length<=2400));assert.equal(JSON.stringify(script),before);
});

test('a failed factual audit of the chosen lineup preserves draft and reserves, with no media or inherited approval',async()=>{
 let job:TgJob={id:'e'.repeat(24),date:'2026-11-05',edition:'it',product,state:'writing',research:structuredClone(research),assets:[],issues:[],events:[],attempts:1,revision:0,deliveries:[],createdAt:now.toISOString(),updatedAt:now.toISOString()};
 const forbidden=async():Promise<never>=>assert.fail('No new research, rewrite, media or publication');
 await produceTg(job,'[]',{now:()=>now,editorialOnly:true,research:forbidden,write:async()=>structuredClone(chosen),
  audit:async(_r,s)=>({passed:false,issues:['Fatto centrale non supportato nella versione corrente.'],scriptSha256:scriptDigest(s),checkedAt:now.toISOString(),checkedFacts:s.sentences.length,evidence:'Negative fixture verdict, not a real review.',sources:[]}),
  reviewScript:async(r,s)=>scriptReviewFixture(product,job.date,r,s,now),voice:forbidden,render:forbidden,
  checkpoint:async(state,data)=>{job={...job,...data,state};},
 });
 assert.equal(job.state,'blocked');assert.equal(scriptDigest(job.script!),scriptDigest(chosen));assert.equal(job.research!.reservePool!.length,2);
 assert.equal(job.audit!.passed,false);assert.equal(job.textApproval,undefined);assert.equal(job.manifest,undefined);assert.deepEqual(job.assets,[]);
});
