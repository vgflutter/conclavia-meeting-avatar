import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {sourceReviewContract,applySourceEditorReview} from '../../src/lib/tg/selection-review';
import {corroborateResearch} from '../../src/lib/tg/agents';
import {recoverDailyCoverage,type CoverageRecoveryState} from '../../src/lib/tg/coverage-recovery';
import {produceTg} from '../../src/lib/tg/pipeline';
import {recordProductionFailure} from '../../src/lib/tg/production-runner';
import {TgEditorialError,requireDailyCoverage} from '../../src/lib/tg/editorial';
import {canResumeEditorial} from '../../src/lib/tg/editorial-patch';
import type {TgProduct,TgResearch,TgJob} from '../../src/lib/tg/types';
import type {TgAuditEvidence} from '../../src/lib/tg/evidence-cache';
const fixture=JSON.parse(readFileSync(new URL('./fixtures/corroboration-20261031.json',import.meta.url),'utf8'));
const research=fixture.research as TgResearch,evidence=fixture.evidence as TgAuditEvidence,product=fixture.product as TgProduct;
const at=new Date(fixture.provenance.clock),bosnia='c_f9ca523b481dc261ac8c24c4',ukraine='c_1c9f5b7cb7faa1731b00d99c';
const contract=()=>sourceReviewContract(structuredClone(research),structuredClone(evidence));

test('all three actual responses: four ANSA citations are one origin; preserve and validate the other candidates individually',()=>{
 const original=structuredClone(fixture),c=contract();
 for(const [id,ref] of Object.entries(c.material.references)){
  const {declaredOrigin,publisherFamily,...actual}=ref,{group:old,...saved}=fixture.material.references[id];void declaredOrigin;void publisherFamily;void old;
  assert.deepEqual(actual,saved,'Original URL, date and excerpt are preserved');
 }
 assert.equal(Object.keys(c.material.candidates.find(s=>s.id===bosnia)!.publisherFamilies).length,3);
 for(const [attempt,output] of fixture.outputs.entries()){
  assert.equal(output.httpStatus,200);assert.deepEqual(output.data.checks[bosnia].evidenceRefs,[5,6,7,8]);
  assert.equal(new Set(output.data.checks[bosnia].evidenceRefs.map((n:number)=>c.material.references[String(n)].declaredOrigin)).size,1);
  const checked=c.validate(output.data).checks;
  assert.equal(checked[bosnia].coherentSources,false);assert.equal(checked[bosnia].decisionReason,'corroboration');
  assert.match(checked[bosnia].reason,/Citazioni insufficienti, non prova di falsità/u);
  assert.deepEqual(checked[bosnia].sourceUrls,output.data.checks[bosnia].evidenceRefs.map((n:number)=>c.material.references[String(n)].url),'No automatically appended source');
  assert.equal(checked[ukraine].coreSupported,false);assert.match(checked[ukraine].reason,/Kiev|Kyiv/u);
  const accepted=applySourceEditorReview(research,checked,product);assert.equal(accepted.stories.length,attempt===2?3:4);requireDailyCoverage(product,accepted);
  assert.deepEqual(accepted.stories.map(s=>s.importance),attempt===2?[95,90,82]:[95,90,84,82]);
  if(attempt===2)assert.match(checked[research.stories.find(s=>s.importance===84)!.id].reason,/pubblicazione verificabile/u);
  for(const s of accepted.stories){
   assert.ok(checked[s.id].coherentSources);assert.deepEqual(s,research.stories.find(v=>v.id===s.id));
   const mutated=structuredClone(output.data);mutated.checks[s.id].evidenceRefs=mutated.checks[s.id].evidenceRefs.slice(0,1);
   const individuallyChecked=c.validate(mutated).checks;assert.equal(individuallyChecked[s.id].coherentSources,false);
   assert.equal(applySourceEditorReview(research,individuallyChecked,product).stories.length,accepted.stories.length-1);
   const inconsistent=structuredClone(output.data);inconsistent.checks[s.id].scope='exclude';
   assert.match(c.validate(inconsistent).checks[s.id].reason,/ambito di esclusione/u);
  }
  assert.equal(accepted.selectionReport!.candidates.find(s=>s.id===bosnia)!.decision,'excluded');
 }
 assert.deepEqual(fixture,original,'Fixture never rewritten');
});

test('available Bosnia excerpts do not independently establish the complete four-death claim; no citation repair is fabricated',()=>{
 const c=contract(),story=c.material.candidates.find(s=>s.id===bosnia)!;
 const other=story.refs.map(n=>c.material.references[String(n)]).filter(r=>r.declaredOrigin!=='ansa');
 assert.equal(other.length,2);
 assert.ok(other.some(r=>/procura militare/iu.test(r.excerpt??'')));
 assert.ok(other.some(r=>/ipotesi.*guasto/iu.test(r.title+' '+r.excerpt)));
 assert.ok(other.every(r=>!/(?:quattro|4)\s+(?:militari\s+)?mort/iu.test(r.title+' '+r.excerpt)));
 assert.ok(fixture.evidence.data.find((d:{storyId:string})=>d.storyId===bosnia).brief.includes('usando fonti ANSA'));
});

test('another candidate cannot borrow references from a different story; a real two-origin central fact stays admissible',()=>{
 const c=contract(),data=structuredClone(fixture.outputs[0].data),id=research.stories[0].id;
 const genuine=data.checks[id].evidenceRefs;assert.ok(new Set(genuine.map((n:number)=>c.material.references[String(n)].declaredOrigin)).size>=2);
 const central=genuine.map((n:number)=>c.material.references[String(n)]).filter((r:{excerpt?:string;title:string})=>/bollinat/iu.test(r.title+' '+r.excerpt));
 assert.ok(new Set(central.map((r:{declaredOrigin:string})=>r.declaredOrigin)).size>=2,'Two actual independent excerpts corroborate the central budget-bill clearance');
 assert.equal(c.validate(data).checks[id].coherentSources,true);
 data.checks[id].evidenceRefs=[5,6];const local=c.validate(data).checks;
 assert.equal(local[id].coherentSources,false);assert.deepEqual(local[id].sourceUrls,[]);
 assert.equal(Object.values(local).filter(s=>s.coherentSources&&s.coreSupported).length,3);
});

test('a globally malformed response is still blocked as editorial contract failure, with no scheduled technical retry',async()=>{
 for(const value of [null,{}, {checks:[]},{checks:{unknown:{}}}, {checks:{...fixture.outputs[0].data.checks,[bosnia]:{decision:'admit',scope:'italy',reason:'',evidenceRefs:'not-an-array'}}}]){
  let failure:unknown;try{contract().validate(value);}catch(error){failure=error;}
  assert.ok(failure instanceof TgEditorialError);
  let job={id:fixture.provenance.jobId,date:'2026-10-31',edition:'it',product,state:'researching',attempts:1,revision:0,issues:[],events:[],assets:[],deliveries:[],createdAt:at.toISOString(),updatedAt:at.toISOString()} as TgJob;
  const result=await recordProductionFailure(job,failure,{signal:new AbortController().signal,editorialOnly:true,readJob:async()=>job,checkpoint:async(state,data)=>{job={...job,...data,state};}});
  assert.equal(result.retry,false);assert.equal(job.state,'blocked');assert.equal(job.attempts,1);assert.equal(job.nextProductionAttemptAt,undefined);
 }
});

test('production pipeline replays the actual provider response once and reaches the writer with four valid candidates; no reselection/search/A/B fabrication',async t=>{
 const env={PODCAST_AI_ENABLED:'true',TG_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-never-sent',PODCAST_OPENAI_MODEL:'gpt-5.4-mini',TG_RESEARCH_TRACE_DIR:undefined};
 const previous=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
 for(const[k,v]of Object.entries(env))if(v===undefined)delete process.env[k];else process.env[k]=v;
 t.after(()=>{for(const[k,v]of Object.entries(previous))if(v===undefined)delete process.env[k];else process.env[k]=v;});
 t.mock.timers.enable({apis:['Date'],now:at.getTime()});
 let calls=0,writes=0;const reached=new Error('Writer boundary reached; no new script or A/B verdict fabricated');
 t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
  assert.equal(String(url),'https://api.openai.com/v1/responses');const request=JSON.parse(String(init?.body));assert.equal(request.text.format.name,'tg_research_corroboration');assert.equal(request.model,'gpt-5.4-mini');
  assert.match(request.input,/publisherFamilies identifies hosting publisher families only/u);calls++;
  return Response.json({status:'completed',model:'gpt-5.4-mini',usage:{input_tokens:19015,output_tokens:852},output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(fixture.outputs[0].data)}]}]});
 });
 let saved:CoverageRecoveryState|undefined,job={id:fixture.provenance.jobId,date:'2026-10-31',edition:'it',product,state:'researching',attempts:1,revision:0,issues:[],events:[],assets:[],deliveries:[],createdAt:at.toISOString(),updatedAt:at.toISOString()} as TgJob;
 const forbidden=async():Promise<never>=>assert.fail('No other provider, media, or editorial stage is needed to prove the writer is reachable');
 await assert.rejects(produceTg(job,'[]',{
  now:()=>at,editorialOnly:true,
  research:()=>recoverDailyCoverage(product,{now:()=>at,signal:new AbortController().signal,
   initial:{version:1,rounds:[{round:1,status:'started',at:at.toISOString(),incoming:structuredClone(research),incomingAt:at.toISOString()}],retained:{stories:[],sources:[],collectedAt:at.toISOString(),searchCalls:0,warnings:[]},rejectedKeys:[]},
   find:forbidden,verify:async pool=>{const result=await corroborateResearch(pool,evidence,new AbortController().signal,at,product);return {checks:result.review.checks,dossier:result.research.dossier};},save:async state=>{saved=state;}}),
  write:async r=>{writes++;assert.equal(r.stories.length,4);assert.ok(!r.stories.some(s=>[bosnia,ukraine].includes(s.id)));requireDailyCoverage(product,r);throw reached;},
  audit:forbidden,reviewScript:forbidden,voice:forbidden,render:forbidden,
  checkpoint:async(state,data)=>{job={...job,...data,state};},
 }),error=>error===reached);
 assert.equal(calls,1);assert.equal(writes,1);assert.equal(job.state,'writing');assert.equal(job.research?.stories.length,4);
 assert.equal(saved!.rounds.length,1);assert.equal(saved!.rounds[0].status,'completed');assert.equal(saved!.rounds[0].acceptedCount,4);
 assert.equal(fixture.provenance.attempts,3,'Real terminal job is never reset');
});

test('the actual failed 3/3 job is not made resumable by this fix',()=>{
 const job={id:fixture.provenance.jobId,edition:'it',date:'2026-10-31',product,state:'failed',attempts:fixture.provenance.attempts,revision:fixture.provenance.revision,issues:['Ammissione senza due origini indipendenti nelle prove citate'],events:[],assets:[],deliveries:[],createdAt:at.toISOString(),updatedAt:at.toISOString()} as TgJob;
 assert.equal(canResumeEditorial(job),false);assert.equal(canResumeEditorial(job,{schemaFixConfirmed:true}),false);
 assert.equal(job.attempts,3);
});
