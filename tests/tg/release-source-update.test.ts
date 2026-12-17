import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import {test} from 'node:test';
import ts from 'typescript';
import {checkedDailyFixture} from './editorial-fixture';
import {scriptReviewFixture} from './fixtures';
import {freshnessFixture} from './freshness-fixture';
import {parseAgentSchedule} from '../../src/lib/tg/agent-schedule';
import {auditTargets,scriptDigest} from '../../src/lib/tg/editorial';
import {produceTg} from '../../src/lib/tg/pipeline';
import {finalReviewInputDigest} from '../../src/lib/tg/final-review-policy';
import {releaseChangedTargets,releaseFreshnessInputDigest} from '../../src/lib/tg/release-freshness';
import {canRetainReleaseCentralAdmission} from '../../src/lib/tg/release-source-update';
import type {TgJob,TgResearch,TgScript} from '../../src/lib/tg/types';
import type {TgProductionPorts} from '../../src/lib/tg/pipeline';

const at=new Date('2026-12-12T14:00:00Z');
const {product}=parseAgentSchedule(JSON.parse(readFileSync(new URL('../../config/tg/daily-agent.json',import.meta.url),'utf8')));delete product.editorialMode; // Explicit legacy AI-review fixture.
function fixture(){
 const job=checkedDailyFixture(at,product),script=job.script!,research=job.research!,index=1;
 const before='Il primo conteggio sintetico era dieci.',after='Secondo l’autorità, il conteggio sintetico aggiornato è undici.';
 script.sentences[index].text+=' '+before;
 job.audit!.scriptSha256=scriptDigest(script);job.audit!.freshness=freshnessFixture(research,script,at);
 job.scriptReview=scriptReviewFixture(job.product,job.date,research,script,at);
 job.finalReview!.inputSha256=finalReviewInputDigest(job);
 const previous={audit:structuredClone(job.audit!),finalReview:structuredClone(job.finalReview!),manifest:structuredClone(job.manifest!),assets:structuredClone(job.assets)};
 const storyId=script.sentences[index].storyId,target='sentence_'+index,urls=research.sources.filter(source=>research.stories.find(story=>story.id===storyId)!.sourceIds.includes(source.id)).map(source=>source.url);
 job.audit={...structuredClone(job.audit!),passed:false,issues:[target+': Conteggio aggiornato documentato.'],
  checks:auditTargets(script).map(item=>({key:item.key,status:item.key===target?'unsupported':'supported',evidence:item.key===target?'Conteggio aggiornato documentato.':'Synthetic supported fixture.',sourceUrls:urls}))};
 const update=job.audit.freshness!.checks.find(check=>check.storyId===storyId)!;
 Object.assign(update,{status:'stale',evidence:'Synthetic update, not real news.',latest:{status:'superseded',evidence:'Attributed update in the supplied source.',webUrls:urls,supersededText:before,replacementText:after}});
 job.audit.freshness!.issues=[storyId+': Dato aggiornato.'];job.audit.freshness!.passed=false;
 job.releaseFreshness={version:1,attempts:3,status:'changed',startedAt:at.toISOString(),scriptSha256:scriptDigest(script),inputSha256:releaseFreshnessInputDigest(job),
  audit:structuredClone(job.audit),previous,copyCorrection:{scriptSha256:scriptDigest(script),targets:[target],claimedAt:at.toISOString()}};
 job.state='verifying';job.issues=[...job.audit.issues];delete job.manifest;job.assets=[];delete job.finalReview;
 const targets=new Set(releaseChangedTargets(job,job.audit));
 assert.deepEqual([...targets],[target]);
 return{job,research,script,update,targets,target,before,after,storyId};
}
test('a scoped update retains only the same event admission, without approving its new number',()=>{
 const f=fixture(),before=JSON.stringify(f.job);
 assert.equal(canRetainReleaseCentralAdmission(f.job,f.research,f.script,f.update,f.targets,at),true);
 assert.equal(f.job.audit!.passed,false);assert.equal(JSON.stringify(f.job),before);
});
test('changed events and central or unverifiable negatives keep strict corroboration',()=>{
 for(const change of [
  (f:ReturnType<typeof fixture>)=>{f.research.stories[0].id='new-event';},
  (f:ReturnType<typeof fixture>)=>{f.job.audit!.researchRequired=[f.storyId];},
  (f:ReturnType<typeof fixture>)=>{f.job.audit!.checks!.find(check=>check.key===f.target)!.status='unverifiable';},
  (f:ReturnType<typeof fixture>)=>{f.job.releaseFreshness!.previous!.audit.passed=false;},
  (f:ReturnType<typeof fixture>)=>{f.targets.add('sentence_10');},
  (f:ReturnType<typeof fixture>)=>{f.update.latest!.status='unverifiable';},
 ]){const f=fixture();change(f);assert.equal(canRetainReleaseCentralAdmission(f.job,f.research,f.script,f.update,f.targets,at),false);}
});
test('manual, private, historical and unclaimed repairs retain the existing source gate',()=>{
 for(const change of [
  (job:TgJob)=>{job.product.automatic=false;},(job:TgJob)=>{job.product.textReviewMode='manual';},
  (job:TgJob)=>{job.privateEditorial={kind:'private-editorial',publicationEligible:false,startedAt:at.toISOString(),deadline:at.toISOString()};},(job:TgJob)=>{job.date='2026-12-11';},
  (job:TgJob)=>{delete job.releaseFreshness!.copyCorrection!.claimedAt;},
  (job:TgJob)=>{delete job.script;},(job:TgJob)=>{delete job.research;},
 ]){const f=fixture();change(f.job);assert.equal(canRetainReleaseCentralAdmission(f.job,f.research,f.script,f.update,f.targets,at),false);}
});

/** Run the real adapter assembly and real A/B pair, with in-memory IO and
 * synthetic provider functions. No environment key, HTTP, database or media. */
async function runner(strict=false){
 const f=fixture();if(strict)f.job.releaseFreshness!.previous!.audit.passed=false;
 const file=new URL('../../src/lib/tg/production-runner.ts',import.meta.url),require=createRequire(file);
 let admissions=0,patches=0,aChecks=0,bChecks=0,passedToPatch:TgResearch|undefined;
 const writes:string[]=[],baselineSources=JSON.stringify(f.research.sources),baselineIds=JSON.stringify(f.research.stories.map(story=>story.sourceIds));
 const evidence=(research:TgResearch)=>({data:research.stories.map(story=>({storyId:story.id,retrievedAt:at.toISOString(),brief:'Synthetic newly retrieved attribution: the proposed count is deliberately false for this test.',sources:research.sources.filter(source=>story.sourceIds.includes(source.id)).map(source=>({url:source.url,title:source.title}))})),sources:research.sources,verification:{checkedAt:at.toISOString(),evidenceRetrievedAt:Object.fromEntries(research.stories.map(story=>[story.id,at.toISOString()]))}});
 const mocks:Record<string,unknown>={
  'node:fs/promises':{async mkdir(){},async readFile(name:string){if(name.endsWith('evidence-dossier.json'))return'[]';if(name.endsWith('provider-calls.jsonl'))return'';throw Object.assign(Error('Missing fixture'),{code:'ENOENT'});},async appendFile(_name:string,value:string){writes.push(value);},async writeFile(){},async rename(){}},
  '../podcast/provider-telemetry':{withProviderTelemetry:async(_record:unknown,work:()=>Promise<unknown>)=>work()},
  './agents':{async retrieveAuditEvidence(research:TgResearch){return evidence(research);},async corroborateResearch(){admissions++;throw Error('Strict central admission retained');},
   async patchEdition(_product:unknown,research:TgResearch,script:TgScript){patches++;passedToPatch=structuredClone(research);const copy=structuredClone(script);copy.sentences[1].text=copy.sentences[1].text.replace(f.before,f.after);return copy;},
   async judgeEdition(_product:unknown,research:TgResearch,script:TgScript){aChecks++;return{...structuredClone(f.job.audit!),scriptSha256:scriptDigest(script),freshness:freshnessFixture(research,script,at),passed:false,issues:[f.target+': New number is unsupported.']};},
   async reviewEditionScript(_product:unknown,_date:string,research:TgResearch,script:TgScript){bChecks++;return scriptReviewFixture(f.job.product,f.job.date,research,script,at);}},
  './pipeline':{async produceTg(_job:TgJob,_history:unknown,ports:TgProductionPorts){
   const patched=await ports.patch!(structuredClone(f.research),structuredClone(f.script),f.job.audit!.issues,undefined,[f.target]);
   const reports=await ports.verifyPair!(passedToPatch!,patched);
   assert.equal(reports.audit.passed,false,'The new A must be able to reject the proposed count');
   assert.equal(reports.audit.scriptSha256,scriptDigest(patched));
  }},
  './edition-text-files':{async saveEditionDraft(){},async saveEditionTexts(){},async saveSelectionReport(){}},
 };
 const output={exports:{}};
 const code=ts.transpileModule(readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;
 class Clock extends Date{constructor(...args:unknown[]){super(args.length?args[0] as string:at.getTime());}static now(){return at.getTime();}}
 runInNewContext(code,{module:output,exports:output.exports,require:(name:string)=>name in mocks?mocks[name]:require(name),Date:Clock,process:{env:{}},console,structuredClone,AbortSignal,AbortController,Buffer,Set,Map});
 const run=(output.exports as {runProductionJob:(...args:unknown[])=>Promise<void>}).runProductionJob;
 const work=run(f.job,[],{signal:new AbortController().signal,editorialOnly:false,readJob:async()=>f.job,checkpoint:async()=>{}});
 if(strict)await assert.rejects(work,/Strict central admission retained/u);else await work;
 assert.equal(JSON.stringify(f.research.sources),baselineSources);assert.equal(JSON.stringify(f.research.stories.map(story=>story.sourceIds)),baselineIds);
 return{admissions,patches,aChecks,bChecks,passedToPatch,writes};
}
test('real runner retains original IDs, carries fresh passages and still obtains new negative A plus B',async()=>{
 const result=await runner();assert.equal(result.admissions,0);assert.equal(result.patches,1);assert.equal(result.aChecks,1);assert.equal(result.bChecks,1);
 assert.ok(result.passedToPatch!.dossier!.some(item=>String(item.brief).includes('deliberately false')));
 assert.ok(result.writes.some(line=>line.includes('release-central-admission-reuse')));
});
test('real runner still invokes the original central gate when baseline admission is negative',async()=>{
 const result=await runner(true);assert.equal(result.admissions,1);assert.equal(result.patches,0);assert.equal(result.aChecks,0);
});
test('the real pipeline blocks a newly false number after the retained admission and never reaches media',async()=>{
 const f=fixture(),negative=structuredClone(f.job.audit!);let reviews=0,media=0;
 f.script.sentences[1].text=f.script.sentences[1].text.replace(f.before,f.after);
 delete f.job.audit;delete f.job.scriptReview;delete f.job.releaseFreshness;f.job.editorialRepairs=1;
 const forbidden=async():Promise<never>=>{media++;throw Error('Unexpected media or writing');};
 await produceTg(f.job,'[]',{now:()=>at,research:forbidden,write:forbidden,audit:forbidden,reviewScript:forbidden,voice:forbidden,render:forbidden,
  verifyPair:async(research,script)=>{reviews++;return{audit:{...negative,scriptSha256:scriptDigest(script),freshness:freshnessFixture(research,script,at),passed:false,issues:[f.target+': Nuovo conteggio non sostenuto dalla fonte.']},scriptReview:scriptReviewFixture(f.job.product,f.job.date,research,script,at)};},
  checkpoint:async(state,data)=>{Object.assign(f.job,data,{state});}});
 assert.equal(reviews,1);assert.equal(f.job.state,'blocked');assert.equal(f.job.audit!.passed,false);assert.equal(media,0);
 assert.ok(f.job.issues.some(issue=>issue.includes('Nuovo conteggio non sostenuto')));
});
