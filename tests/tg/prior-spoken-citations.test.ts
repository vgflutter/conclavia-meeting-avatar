import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import {test} from 'node:test';
import ts from 'typescript';
import {checkedDailyFixture} from './editorial-fixture';
import {parseAgentSchedule} from '../../src/lib/tg/agent-schedule';
import {auditTargets,scriptDigest} from '../../src/lib/tg/editorial';
import {researchDigest} from '../../src/lib/tg/freshness';
import {priorSpokenCitations} from '../../src/lib/tg/prior-spoken-citations';
import {completeAuditEvidence,evidenceContentDigest,evidenceSourceDigest,retainReleaseCitations,verificationEvidenceIsCurrent,type TgAuditEvidence,type TgEvidenceStory} from '../../src/lib/tg/evidence-cache';
import {validateAudit} from '../../src/lib/tg/editorial';
import {auditCitationScopes} from '../../src/lib/tg/audit-context';
import type {TgJob,TgScript} from '../../src/lib/tg/types';
import type {TgProductionPorts} from '../../src/lib/tg/pipeline';

const initial=new Date('2026-12-12T08:00:00Z'),now=new Date('2026-12-12T14:00:00Z');
const {product}=parseAgentSchedule(JSON.parse(readFileSync(new URL('../../config/tg/daily-agent.json',import.meta.url),'utf8')));delete product.editorialMode; // Explicit legacy AI-review fixture.
function fixture(){
 const job=checkedDailyFixture(initial,product),research=job.research!,original=structuredClone(job.script!),storyId=research.stories[0].id;
 const url=research.sources.find(source=>research.stories[0].sourceIds.includes(source.id))!.url;
 const old:TgEvidenceStory={storyId,brief:'Synthetic original cited summary: fifty coalition votes plus eight external votes.',retrievedAt:'2026-12-12T07:59:00Z',sources:[{url,title:'Synthetic original cited article',evidence:''}]};
 const rawOutput=[{type:'web_search_call',action:{sources:old.sources}}];
 old.retrieval={version:1,id:'original-synthetic-receipt',query:'Synthetic exact lookup',model:'offline-model',policySha256:'offline-policy',sourceSha256:evidenceSourceDigest(research,storyId),sourceCandidates:research.sources.filter(source=>research.stories[0].sourceIds.includes(source.id)),rawOutput,contentSha256:evidenceContentDigest(old,rawOutput)};
 research.dossier=[old];
 job.audit!.checks=auditTargets(original).map(target=>({key:target.key,status:'supported',evidence:'Synthetic positive fixture, not real news.',sourceUrls:[url]}));
 job.audit!.freshness!.researchSha256=researchDigest(research);
 job.releaseFreshness={version:1,attempts:3,status:'changed',startedAt:now.toISOString(),scriptSha256:scriptDigest(original),inputSha256:'f'.repeat(64),
  previous:{audit:structuredClone(job.audit!),finalReview:structuredClone(job.finalReview!),manifest:structuredClone(job.manifest!),assets:structuredClone(job.assets)}};
 const current=structuredClone(original),changedStory=research.stories[1].id,index=current.sentences.findIndex(sentence=>sentence.storyId===changedStory);
 current.sentences[index].text+=' Nuovo dato sintetico da verificare.';current.description+=' Nuova descrizione da verificare.';
 job.script=current;job.state='verifying';job.audit={...job.audit!,passed:false,issues:['Synthetic negative retained; no approval.']};
 const data=research.stories.map(story=>({storyId:story.id,brief:'New synthetic lookup: a material contradiction must remain visible.',retrievedAt:now.toISOString(),sources:[{url:'https://www.rainews.it/synthetic-'+story.id,title:'Synthetic fresh lookup'}]}));
 const latest:TgAuditEvidence={data,sources:data.flatMap(item=>item.sources),webByStory:Object.fromEntries(data.map(item=>[item.storyId,item.sources.map(source=>source.url)])),verification:{version:1,checkedAt:now.toISOString(),researchSha256:researchDigest(research),scriptSha256:scriptDigest(current)}};
 return{job,research,original,current,storyId,changedStory,url,old,latest};
}
test('only exact unchanged spoken claims retain dated cited context; changed siblings, cards and summary are excluded',()=>{
 const f=fixture(),before=JSON.stringify(f),context=priorSpokenCitations(f.job,f.research,f.current,f.original,now)!;
 assert.ok(context.citationUrls.has(f.storyId));assert.equal(context.citationUrls.has(f.changedStory),false);
 assert.ok(context.targets.every(target=>/^sentence_\d+$/u.test(target)));
 assert.ok(!context.targets.some(target=>f.current.sentences[Number(target.slice(9))].storyId===f.changedStory));
 assert.equal(context.checkedAt,+initial);assert.equal(context.baselineScriptSha256,scriptDigest(f.original));
 assert.equal(JSON.stringify(f),before,'No original clock, receipt, model, script or negative verdict changes');
});
test('missing or malformed drafts, changed digest/research, negative original A and unsafe clocks decline context',()=>{
 const absent=fixture();assert.equal(priorSpokenCitations(absent.job,absent.research,absent.current,undefined,now),undefined);
 for(const wrong of [{},null,{sentences:null},{...absent.original,cards:[null]}])assert.equal(priorSpokenCitations(absent.job,absent.research,absent.current,wrong as unknown as TgScript,now),undefined);
 for(const mutate of [
  (f:ReturnType<typeof fixture>)=>{f.original.title+=' changed';},
  (f:ReturnType<typeof fixture>)=>{f.research.stories[0].headline+=' changed';},
  (f:ReturnType<typeof fixture>)=>{f.job.releaseFreshness!.previous!.audit.passed=false;},
  (f:ReturnType<typeof fixture>)=>{f.job.releaseFreshness!.previous!.audit.checkedAt=new Date(+now+120_000).toISOString();},
  (f:ReturnType<typeof fixture>)=>{f.job.date='2026-12-11';},
  (f:ReturnType<typeof fixture>)=>{f.job.product.textReviewMode='manual';},
 ]){const f=fixture();mutate(f);assert.equal(priorSpokenCitations(f.job,f.research,f.current,f.original,now),undefined);}
});
test('same words with different cue, story, source IDs or unsupported original target cannot inherit its citations',()=>{
 for(const mutate of [
  (f:ReturnType<typeof fixture>,i:number)=>{f.job.releaseFreshness!.previous!.manifest.cues[i].text+=' changed';},
  (f:ReturnType<typeof fixture>,i:number)=>{f.current.sentences[i].sourceIds=[...f.current.sentences[i].sourceIds,'new-source'];},
  (f:ReturnType<typeof fixture>,i:number)=>{f.current.sentences[i].storyId=f.changedStory;},
  (f:ReturnType<typeof fixture>,i:number)=>{f.job.releaseFreshness!.previous!.audit.checks!.find(check=>check.key==='sentence_'+i)!.status='unsupported';},
 ]){const f=fixture(),i=f.current.sentences.findIndex(sentence=>sentence.storyId===f.storyId);mutate(f,i);assert.equal(priorSpokenCitations(f.job,f.research,f.current,f.original,now)?.citationUrls.has(f.storyId)??false,false);}
});
test('expired source summary remains explicitly historical; only fresh lookup owns currentness and all negatives survive',()=>{
 const f=fixture(),context=priorSpokenCitations(f.job,f.research,f.current,f.original,now)!,combined=completeAuditEvidence(f.research,f.latest,now);
 const retained=retainReleaseCitations(combined,[f.old],context.citationUrls,context.checkedAt,f.research),item=retained.data.find(item=>item.storyId===f.storyId)!;
 const view=item.brief as {currentCheck:unknown;priorCitedBriefs:{retrievedAt:string;receiptSha256:string;verbatim:boolean;freshnessEvidence:boolean;independentConfirmation:boolean}[]};
 assert.match(String(view.currentCheck),/contradiction/u);assert.equal(view.priorCitedBriefs[0].retrievedAt,f.old.retrievedAt);
 assert.equal(view.priorCitedBriefs[0].receiptSha256,f.old.retrieval!.contentSha256);
 assert.equal(view.priorCitedBriefs[0].verbatim,false);assert.equal(view.priorCitedBriefs[0].freshnessEvidence,false);assert.equal(view.priorCitedBriefs[0].independentConfirmation,false);
 assert.deepEqual(retained.verification,f.latest.verification);assert.deepEqual(retained.webByStory,f.latest.webByStory);
 assert.equal(verificationEvidenceIsCurrent(retained,f.research,f.current,now),true);
 assert.equal(verificationEvidenceIsCurrent(retained,f.research,f.current,new Date(+now+2*3600_000)),false);
 assert.equal(f.job.audit!.passed,false);
 // Run the real verdict validator: historical context cannot promote the
 // new contradictory factual review into a positive result.
 const scopes=auditCitationScopes(f.research,f.current,retained);
 const checks=Object.fromEntries(auditTargets(f.current).map(target=>[target.key,{status:target.key==='sentence_1'?'unsupported':'supported',evidence:target.key==='sentence_1'?'Synthetic new contradiction, no old verdict reused.':'',sourceUrls:target.factual?scopes[target.key].slice(0,1):[]}]));
 const report=validateAudit({checks,issues:[]},f.current,[...f.research.sources,...retained.sources],now,scopes);
 assert.equal(report.passed,false);assert.ok(report.checks!.some(check=>check.key==='sentence_1'&&check.status==='unsupported'));
});
test('receipt corruption or an unobserved old URL never gains historical context through the ordinary path',()=>{
 for(const mutate of [
  (f:ReturnType<typeof fixture>)=>{f.old.brief='Corrupt historical summary';},
  (f:ReturnType<typeof fixture>)=>{f.old.retrieval!.rawOutput=[];f.old.retrieval!.contentSha256=evidenceContentDigest(f.old,[]);},
 ]){const f=fixture(),context=priorSpokenCitations(f.job,f.research,f.current,f.original,now)!;mutate(f);const retained=retainReleaseCitations(f.latest,[f.old],context.citationUrls,context.checkedAt,f.research);assert.equal(typeof retained.data[0].brief,'string');}
});
async function ordinaryRunner(draft:'valid'|'missing'|'malformed'|'io-error'){
 const f=fixture(),file=new URL('../../src/lib/tg/production-runner.ts',import.meta.url),require=createRequire(file);
 let audited:TgAuditEvidence|undefined,calls=0;
 const mocks:Record<string,unknown>={
  'node:fs/promises':{async mkdir(){},async readFile(name:string){
   if(name.includes('/drafts/')){if(draft==='valid')return JSON.stringify(f.original);if(draft==='malformed')return'{"sentences":null}';throw Object.assign(Error('Synthetic optional context unavailable'),{code:draft==='io-error'?'EACCES':'ENOENT'});}
   if(name.endsWith('provider-calls.jsonl'))return'';if(name.endsWith('evidence-dossier.json'))return JSON.stringify([f.old]);throw Object.assign(Error('Missing fixture'),{code:'ENOENT'});
  },async writeFile(){},async rename(){},async appendFile(){}},
  '../podcast/provider-telemetry':{withProviderTelemetry:async(_record:unknown,work:()=>Promise<unknown>)=>work()},
  './agents':{async retrieveAuditEvidence(){return f.latest;},async judgeEdition(_product:unknown,_research:unknown,_script:unknown,evidence:TgAuditEvidence){audited=evidence;calls++;return f.job.audit;}},
  './pipeline':{async produceTg(_job:TgJob,_history:unknown,ports:TgProductionPorts){await ports.audit(f.research,f.current);}},
 };
 const output={exports:{}};
 const code=ts.transpileModule(readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;
 class Clock extends Date{constructor(...args:unknown[]){super(args.length?args[0] as string:now.getTime());}static now(){return now.getTime();}}
 runInNewContext(code,{module:output,exports:output.exports,require:(name:string)=>name in mocks?mocks[name]:require(name),Date:Clock,process:{env:{}},console,structuredClone,AbortSignal,AbortController,Buffer,Set,Map});
 const run=(output.exports as {runProductionJob:(...args:unknown[])=>Promise<void>}).runProductionJob;
 await run(f.job,[],{signal:new AbortController().signal,editorialOnly:false,readJob:async()=>f.job,checkpoint:async()=>{}});
 assert.equal(calls,1,'The ordinary A still runs, even when optional original context cannot be loaded');
 return{audited:audited!,f};
}
test('actual ordinary runner supplies intact prior brief to new A without changing its current lookup or negative',async t=>{
 // The VM clock does not control imports evaluated in the host realm.
 t.mock.timers.enable({apis:['Date'],now:now.getTime()});
 const {audited,f}=await ordinaryRunner('valid'),item=audited.data.find(item=>item.storyId===f.storyId)!;
 assert.ok(JSON.stringify(item.brief).includes('priorCitedBriefs'));assert.equal(item.retrievedAt,now.toISOString());
 assert.deepEqual(audited.verification,f.latest.verification);assert.equal(f.job.audit!.passed,false);
});
test('actual ordinary runner continues new A when optional draft is absent, malformed or unreadable',async t=>{
 t.mock.timers.enable({apis:['Date'],now:now.getTime()});
 for(const mode of ['missing','malformed','io-error'] as const){const{audited}=await ordinaryRunner(mode);assert.equal(JSON.stringify(audited.data).includes('priorCitedBriefs'),false);}
});
