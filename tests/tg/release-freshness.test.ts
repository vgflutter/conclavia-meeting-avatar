import assert from 'node:assert/strict';
import {test} from 'node:test';
import {preserveReleaseSnapshot} from '../../src/lib/tg/artifacts';
import {reviewFixture,scriptReviewFixture} from './fixtures';
import {freshnessFixture} from './freshness-fixture';
import {auditTargets,scriptDigest} from '../../src/lib/tg/editorial';
import {completeCheckedMediaRelease,produceTg} from '../../src/lib/tg/pipeline';
import {finalEvidenceCanBeRechecked,finalReviewInputDigest,finalReviewIsBound} from '../../src/lib/tg/final-review-policy';
import {reviewFinalVideo} from '../../src/lib/tg/final-review';
import {publicationCopy} from '../../src/lib/tg/presentation';
import {publicationAuditIsCurrent,auditIsBound,approvalIsBound,createAiApproval} from '../../src/lib/tg/review';
import {blockedReleaseStoryPlan,releaseAuditCandidate,beginReleaseFreshness,releaseContentChanged,releaseCopyCorrectionPlan,releaseRepairTargets} from '../../src/lib/tg/release-freshness';
import {extractKnownArticle} from '../../src/lib/tg/article-retrieval';
import {assertSiteReady} from '../../src/lib/tg/site-publication';
import {macProductionStage} from '../../src/lib/tg/mac-production-stage';
import {canResumeEditorial,patchRequestTargets,TgPatchValidationError} from '../../src/lib/tg/editorial-patch';
import {boundLocalCopyChanges,recoveryState} from '../../src/lib/tg/editorial-recovery';
import {mkdtemp,mkdir,readFile,readdir,writeFile,rm} from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import {parseAgentSchedule} from '../../src/lib/tg/agent-schedule';
import {checkedDailyFixture} from './editorial-fixture';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {classifyProviderFailure,ProviderHttpError} from '../../src/lib/podcast/provider-failure';
import {EditorialBudgetError} from '../../src/lib/tg/consumption';
import {publishEditionToSite} from '../../src/lib/tg/site-publication';
import {runProductionJob} from '../../src/lib/tg/production-runner';

test('release can retry an unchanged pre-claim snapshot without rewriting the audit trail',async()=>{
 const directory=await mkdtemp(path.join(tmpdir(),'tg-release-snapshot-'));
 try{
  const file=path.join(directory,'before.json'),data='{"revision":35}\n';
  await Promise.all([preserveReleaseSnapshot(file,data),preserveReleaseSnapshot(file,data)]);
  await preserveReleaseSnapshot(file,data);
  await assert.rejects(preserveReleaseSnapshot(file,'{"revision":36}\n'),/diverso da quello già registrato/u);
  assert.equal(await readFile(file,'utf8'),data);
  assert.deepEqual(await readdir(directory),['before.json']);
 }finally{await rm(directory,{recursive:true,force:true});}
});
import {tgSpeechPlan} from '../../src/lib/tg/speech-plan';
import {archiveRejectedRelease,writeArtifact} from '../../src/lib/tg/artifacts';
import {freshnessIsCurrent,researchDigest,requireFreshCandidates,validateFreshness,VERIFICATION_EVIDENCE_MAX_AGE_MS} from '../../src/lib/tg/freshness';
import {CENTRAL_EVIDENCE_WINDOW_MS} from '../../src/lib/tg/editorial-profile';
import {judgeEdition,patchEdition} from '../../src/lib/tg/agents';
import {targetStoryId} from '../../src/lib/tg/audit-context';
import type {TgJob,TgAudit,TgFinalReview} from '../../src/lib/tg/types';
const initial=new Date('2026-10-24T08:40:00Z'),later=new Date('2026-10-24T09:10:00Z');
function fixture(){
 const job=reviewFixture(initial);job.product={...job.product,automatic:true,siteFirst:true,productionMode:'full',productionTime:'08:00',publishTime:'09:00'};
 job.audit!.freshness!.evidenceRetrievedAt=Object.fromEntries(job.research!.stories.map(s=>[s.id,initial.toISOString()]));
 job.scriptReview=scriptReviewFixture(job.product,job.date,job.research!,job.script!,initial);
 job.manifest={version:1,product:job.product,date:job.date,seconds:180,speech:tgSpeechPlan(job.product),stories:[],sources:job.research!.sources,cues:job.script!.sentences.map((s,i)=>({...s,start:i*10,end:i*10+9}))};
 job.finalReview=final(job,initial);return job;
}
function final(job:TgJob,now:Date):TgFinalReview{return{version:1,checkedAt:now.toISOString(),inputSha256:finalReviewInputDigest(job),model:'synthetic-only',passed:true,checks:{visual:true,headlines:true,captions:true,emotion:true,publication:true},issues:[],summary:'Synthetic regression fixture, no provider or real media.',media:([{format:'landscape',width:1920,height:1080},{format:'portrait',width:1080,height:1920}] as const).map(m=>({...m,seconds:180,rms:.1,peak:.8,clippedRatio:0,leadingSilence:0,trailingSilence:0})),samples:['landscape','portrait'].flatMap(format=>[1,90,177].map(at=>({format:format as 'landscape'|'portrait',at})))}}
function audit(job:TgJob,now:Date):TgAudit{return{...structuredClone(job.audit!),passed:true,issues:[],scriptSha256:scriptDigest(job.script!),checkedAt:now.toISOString(),freshness:{...freshnessFixture(job.research!,job.script!,now),evidenceRetrievedAt:Object.fromEntries(job.research!.stories.map(s=>[s.id,now.toISOString()]))}}}
function persistence(job:TgJob){return async(state:TgJob['state'],data:Partial<TgJob>)=>{for(const[k,v]of Object.entries(data))if(v===undefined)delete (job as unknown as Record<string,unknown>)[k];Object.assign(job,data,{state})}}
test('ordinary Mac runner sends the writer draft to editorial verification without a narrative rewrite',async t=>{
 const at=new Date('2026-12-06T06:35:00Z');
 t.mock.timers.enable({apis:['Date'],now:at.getTime()});
 const {product}=parseAgentSchedule(JSON.parse(readFileSync(new URL('../../config/tg/daily-agent.json',import.meta.url),'utf8')));delete product.editorialMode; // Explicit legacy AI-review fixture.
 const job=checkedDailyFixture(at,product),{script,research}=job as Required<Pick<TgJob,'script'|'research'>>;
 Object.assign(job,{state:'writing',script:undefined,audit:undefined,scriptReview:undefined,manifest:undefined,assets:[],finalReview:undefined,approvedAt:undefined,review:undefined});
 const temp=await mkdtemp(path.join(tmpdir(),'daily-writer-direct-'));
 const env={TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-fixture-only',TG_ARTIFACT_DIR:temp};
 for(const [key,value] of Object.entries(env)){
  const previous=process.env[key];process.env[key]=value;
  t.after(()=>{if(previous===undefined)delete process.env[key];else process.env[key]=previous;});
 }
 t.after(()=>rm(temp,{recursive:true,force:true}));
 const grouped=Object.fromEntries(research.stories.map(story=>[story.id,script.sentences.filter(sentence=>sentence.storyId===story.id)
  .map(sentence=>({...sentence,voice:{tone:'serious',pace:'measured'}}))]));
 const data={title:script.title,description:script.description,sentences:grouped,
  headlines:Object.fromEntries(research.stories.map(story=>[story.id,story.headline])),
  cards:Object.fromEntries(research.stories.map(story=>[story.id,{context:'Contesto sintetico per il solo collaudo editoriale.',change:''}]))};
 const operations:string[]=[];
 const stop=Object.assign(Error('End of offline fixture at A/B evidence retrieval'),{name:'AbortError'});
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{
  const request=JSON.parse(String(init?.body));
  const operation=request.text?.format?.name??request.tools?.[0]?.type;
  operations.push(operation);
  if(operation==='tg_script')return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify(data)}]}]});
  throw stop;
 });
 await assert.rejects(runProductionJob(structuredClone(job),[],{editorialOnly:false,manualMediaReview:false,allowSiteReleaseChecksBeyondRequestLimit:true,
  signal:new AbortController().signal,readJob:async()=>job,checkpoint:persistence(job)}),error=>error===stop||error instanceof Error&&error.cause===stop);
 assert.deepEqual([...new Set(operations)],['tg_script','web_search']);
 assert.equal(job.state,'verifying');
 assert.ok(job.script);assert.equal(job.narrativeRevision,undefined);assert.equal(job.approvedAt,undefined);
});
test('ordinary Daily keeps bound A/B and finishes the media when the original admission window crosses during voice',async()=>{
 const at=new Date('2026-12-06T06:35:00Z');
 const {product}=parseAgentSchedule(JSON.parse(readFileSync(new URL('../../config/tg/daily-agent.json',import.meta.url),'utf8')));delete product.editorialMode; // Explicit legacy AI-review fixture.
 const job=checkedDailyFixture(at,product),{manifest,assets,finalReview}=job;
 for(const source of job.research!.sources)source.publishedAt=new Date(at.getTime()-CENTRAL_EVIDENCE_WINDOW_MS+1000).toISOString();
 job.audit=audit(job,at);
 job.scriptReview=scriptReviewFixture(product,job.date,job.research!,job.script!,at);
 const original=structuredClone(job.script!);
 Object.assign(job,{state:'voicing',manifest:undefined,assets:[],finalReview:undefined,approvedAt:undefined,review:undefined});
 let clock=at;const calls:string[]=[];
 const forbidden=async():Promise<never>=>assert.fail('The paid voice must not reopen selection, A/B or a rewrite');
 const interrupted=new ProviderHttpError('Offline release check',503,{});
 await assert.rejects(produceTg(job,'[]',{editorialRecovery:true,retryInterruptedRelease:true,now:()=>clock,checkpoint:persistence(job),
  research:forbidden,write:forbidden,patch:forbidden,verifyPair:forbidden,audit:forbidden,reviewScript:forbidden,
  voiceConfigurationSha256:()=>manifest!.voiceConfigSha256!,voice:async(_research,script)=>{
   calls.push('voice');assert.deepEqual(script,original);
   clock=new Date(at.getTime()+VERIFICATION_EVIDENCE_MAX_AGE_MS+1);
   assert.throws(()=>requireFreshCandidates(job.research!,clock,[]),/mancano due riscontri/u);
   return manifest!;
  },render:async(rendered)=>{calls.push('render');assert.equal(rendered,manifest);return assets;},
  finalReview:async candidate=>{calls.push('video');return {...finalReview!,checkedAt:clock.toISOString(),inputSha256:finalReviewInputDigest(candidate)};},
  releaseAudit:async(_research,script)=>{calls.push('release-A');assert.deepEqual(script,original);throw interrupted;},
 }),error=>error===interrupted);
 assert.deepEqual(calls,['voice','render','video','release-A']);
 assert.equal(job.state,'reviewing');assert.equal(job.approvedAt,undefined);
 assert.deepEqual(job.assets,assets);
});
test('release A retains a dated, previously proved filing after a lookup with no new citations',async t=>{
 const checkedAt=new Date('2026-12-03T05:55:00Z'),at=new Date('2026-12-03T06:35:00Z');
 const {product}=parseAgentSchedule(JSON.parse(readFileSync(new URL('../../config/tg/daily-agent.json',import.meta.url),'utf8')));delete product.editorialMode; // Explicit legacy AI-review fixture.
 const job=checkedDailyFixture(checkedAt,product),{script,research}=job as Required<Pick<TgJob,'script'|'research'>>;
 const scope=research.stories[0],source=research.sources.find(s=>scope.sourceIds.includes(s.id))!;
 const claim='La procura ha impugnato il rigetto dei domiciliari.';
 const proof='La procura ha quindi presentato appello al tribunale del Riesame, che ha fissato l’udienza in cui verrà discussa la richiesta.';
 const index=script.sentences.findIndex(line=>line.storyId===scope.id),key=`sentence_${index}`;
 script.sentences[index].text+=' '+claim;
 job.manifest!.cues[index].text=script.sentences[index].text;
 source.evidence=proof;
 job.audit=audit(job,checkedAt);
 job.audit.checks=auditTargets(script).map(target=>{
  const story=research.stories.find(story=>story.id===targetStoryId(script,target.key));
  return {key:target.key,status:'supported',evidence:'',sourceUrls:target.factual?[research.sources.find(s=>!story||story.sourceIds.includes(s.id))!.url]:[]};
 });
 const historicalDate='2026-11-12',baseline=job.audit;
 baseline.freshness!.checks[0].eventDate='2026-11-18'; // The earlier report dated the procedural update.
 job.scriptReview=scriptReviewFixture(product,job.date,research,script,checkedAt);
 job.finalReview!.captions!.words=script.sentences.map(s=>s.text).join(' ').split(/\s+/u).length;
 job.finalReview!.inputSha256=finalReviewInputDigest(job);
 const checked=audit(job,at),first=checked.freshness!.checks[0];
 first.eventDate=historicalDate;
 first.latest={status:'documented',evidence:'Il deposito risulta dal passaggio originale. Il successivo Riesame riguarda la stessa impugnazione.',webUrls:[],supersededText:'',replacementText:''};
 first.webUrls=[];
 const webByStory=Object.fromEntries(checked.freshness!.checks.map(check=>[check.storyId,check.latest!.webUrls]));
 const lookup={data:research.stories.map(story=>({storyId:story.id,retrievedAt:at.toISOString(),brief:story.id===scope.id?'Aggiornamento cercato, nessun’altra citazione pertinente.':'Ricerca di prova.',sources:research.sources.filter(s=>webByStory[story.id].includes(s.url))})),
  sources:research.sources,webByStory,verification:{version:1 as const,checkedAt:at.toISOString(),researchSha256:researchDigest(research),scriptSha256:scriptDigest(script)}};
 const env={PODCAST_AI_ENABLED:'true',TG_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-fixture-key'};
 for(const [name,value] of Object.entries(env)){
  const previous=process.env[name];process.env[name]=value;
  t.after(()=>{if(previous===undefined)delete process.env[name];else process.env[name]=previous;});
 }
 const modelFreshness={checks:Object.fromEntries(checked.freshness!.checks.map(check=>[check.storyId,check]))};
 let calls=0;
 t.mock.method(globalThis,'fetch',async(url:Parameters<typeof fetch>[0],init?:RequestInit)=>{
  assert.equal(String(url),'https://api.openai.com/v1/responses');calls++;
  const request=JSON.parse(String(init?.body)),schema=request.text.format.schema;
  assert.ok(schema.properties.freshness.properties.checks.properties[scope.id].properties.latest.properties.status.enum.includes('documented'));
  assert.match(request.instructions,/Use unverifiable and request evidence only for a material unsupported state actually asserted by the copy/u);
  assert.match(request.input,/ha quindi presentato appello al tribunale del Riesame/u);
  const data={issues:[],checks:Object.fromEntries(baseline.checks!.map(({key,status,evidence,sourceUrls})=>[key,{status,evidence,sourceUrls}])),freshness:modelFreshness,researchRequired:[]};
  return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(data)}]}]});
 });
 const before=structuredClone(job);
 let auditError:unknown;
 await completeCheckedMediaRelease(job,[],{now:()=>at,checkpoint:persistence(job),audit:async()=>assert.fail('Expected the release audit'),
  releaseAudit:(r,s,prior)=>judgeEdition(product,r,s,lookup,new AbortController().signal,[],at,undefined,prior).catch(error=>{auditError=error;throw error;})});
 assert.ifError(auditError);
 assert.equal(job.state,'ready',job.issues.join(' | '));
 assert.equal(calls,1);
 assert.equal(job.releaseFreshness!.audit!.freshness!.checks[0].latest!.status,'documented');
 assert.deepEqual(job.releaseFreshness!.audit!.freshness!.checks[0].latest!.webUrls,[]);
 assert.equal(releaseContentChanged(job,job.releaseFreshness!.audit!),false);
 for(const field of ['script','audit','scriptReview','manifest','assets','finalReview'] as const)assert.deepEqual(job[field],before[field]);
 assert.doesNotThrow(()=>assertSiteReady(job,[],at));
 const report=job.releaseFreshness!.audit!,receipts=report.freshness!.evidenceRetrievedAt!;
 assert.equal(freshnessIsCurrent({...job,audit:report},at),false);
 assert.equal(validateFreshness(modelFreshness,research,script,[],webByStory,at,at.toISOString(),undefined,baseline).passed,false);
 const unsupported=structuredClone(baseline);
 unsupported.checks!.find(check=>check.key===key)!.sourceUrls=[];
 assert.equal(validateFreshness(modelFreshness,research,script,[],webByStory,at,at.toISOString(),receipts,unsupported).passed,false);
 first.latest.status='unverifiable';
 assert.equal(validateFreshness(modelFreshness,research,script,[],webByStory,at,at.toISOString(),receipts,baseline).passed,false);
 assert.equal(publicationAuditIsCurrent(job,new Date(at.getTime()+6*60_000)),false);
});
test('a thirty-minute production renews only release currentness and retains the exact A/B, script, hash and media',async()=>{
 const job=fixture(),original=structuredClone(job),calls={writer:0,B:0,voice:0,render:0,video:0,currentness:0};let clock=initial;
 await produceTg(job,'[]',{research:async()=>assert.fail('No collection'),write:async()=>{calls.writer++;throw Error('No writer')},audit:async()=>{calls.currentness++;return audit(job,clock)},reviewScript:async()=>{calls.B++;throw Error('No B')},voice:async()=>{calls.voice++;throw Error('No voice')},render:async()=>{calls.render++;clock=later;return original.assets},finalReview:async j=>{calls.video++;return final(j,clock)},now:()=>clock,checkpoint:persistence(job)});
 assert.equal(job.state,'ready');assert.deepEqual(calls,{writer:0,B:0,voice:0,render:1,video:0,currentness:1});
 for(const key of ['script','audit','scriptReview','assets','manifest','finalReview'] as const)assert.deepEqual(job[key],original[key]);
 assert.equal(finalReviewIsBound(job,later),true);assert.equal(publicationAuditIsCurrent(job,later),true);assert.doesNotThrow(()=>assertSiteReady(job,[],later));
 assert.equal(job.releaseFreshness?.status,'passed');assert.equal(job.releaseFreshness?.attempts,1);assert.equal(job.audit!.checkedAt,initial.toISOString());
});
test('a material development after rendering blocks and enters ordinary recovery without changing saved media or copy',async()=>{
 const job=fixture(),original=structuredClone(job),report=audit(job,later);report.passed=false;report.issues=['sentence_0: the provisional count has been superseded'];report.checks=[{key:'sentence_0',status:'unsupported',evidence:'A later counted result supersedes the old count.',sourceUrls:['https://www.bbc.com/update']}];report.freshness!.passed=false;report.freshness!.checks[0].status='stale';report.freshness!.checks[0].latest!.status='superseded';report.freshness!.checks[0].latest!.supersededText=job.script!.sentences[0].text;report.freshness!.checks[0].latest!.replacementText='The later count replaces the provisional count.';
 await completeCheckedMediaRelease(job,[],{audit:async()=>report,now:()=>later,checkpoint:persistence(job)});
 assert.equal(job.state,'blocked');assert.equal(job.releaseFreshness?.status,'changed');assert.deepEqual(job.script,original.script);assert.deepEqual(job.assets,[]);assert.equal(job.manifest,undefined);assert.deepEqual(job.releaseFreshness?.previous?.assets,original.assets);assert.deepEqual(job.releaseFreshness?.previous?.manifest,original.manifest);assert.equal(job.audit,report);assert.equal(job.finalReview,undefined);assert.deepEqual(job.releaseFreshness?.previous?.audit,original.audit);assert.deepEqual(job.releaseFreshness?.previous?.finalReview,original.finalReview);assert.equal(job.approvedAt,undefined);assert.equal(canResumeEditorial(job),true);
});
test('19 November replay: incomplete lookup needs one follow-up, and the original ANSA passage confirms the appeal',async()=>{
 const job=fixture();
 const url='https://videoembed.ansa.it/sicilia/notizie/2026/11/16/borsellino-gianni-de-gennaro-indagato-per-depistaggio_5afd49fb-cd57-4ca6-be51-936aeeff047c.html';
 const claim='La procura ha impugnato il rigetto dei domiciliari.';
 const retained='Nell’appello della Procura contro il no della gip ai domiciliari';
 const passage='La procura ha quindi presentato appello al tribunale del Riesame, che ha fissato l’udienza in cui verrà discussa la richiesta.';
 const article=extractKnownArticle(`<link rel="canonical" href="${url}"><article><h1>Controllo della fonte citata il 19 novembre</h1><p>${passage}</p><p>Fixture ridotta tratta dalla fonte citata nel rapporto. Il comunicato del procuratore del 16 novembre distingue il deposito dell’atto, il 12 novembre, e la successiva notifica della fissazione dell’udienza.</p></article>`,url);
 job.script!.sentences[0].text=claim;
 job.research!.sources[0].evidence=retained;
 job.audit=audit(job,initial);
 job.audit.checks=[{key:'sentence_0',status:'supported',evidence:'',sourceUrls:[job.research!.sources[0].url]}];
 job.scriptReview=scriptReviewFixture(job.product,job.date,job.research!,job.script!,initial);
 job.manifest!.cues[0].text=claim;
 job.finalReview=final(job,initial);
 const before=structuredClone(job),storyId=job.script!.sentences[0].storyId;
 const missed=audit(job,later);
 missed.passed=false;
 missed.issues=['sentence_0: nessuna conferma nel nuovo estratto'];
 missed.checks=[{key:'sentence_0',status:'unsupported',evidence:'Nessuna conferma nel nuovo estratto.',sourceUrls:[url]}];
 missed.researchRequired=[storyId];
 Object.assign(missed.freshness!.checks[0],{status:'unverifiable'});
 missed.freshness!.checks[0].latest!.status='unverifiable';
 assert.equal(releaseContentChanged(job,missed),false);
 let calls=0;
 await completeCheckedMediaRelease(job,[],{now:()=>later,checkpoint:persistence(job),audit:async()=>assert.fail('No generic audit'),
  releaseAudit:async(r,s,baseline,unresolved)=>{
   calls++;
   assert.equal(s.sentences[0].text,claim);
   assert.equal(r.sources[0].evidence,retained);
   assert.equal(baseline.checks?.[0].status,'supported');
   if(!unresolved)return missed;
   assert.deepEqual(unresolved.researchRequired,[storyId]);
   assert.equal(article.passages[0].text,passage);
   assert.match(passage,/presentato appello.*ha fissato l’udienza/u);
   return audit(job,later);
  }});
 assert.equal(calls,2);
 assert.equal(job.state,'ready');
 assert.equal(job.releaseFreshness?.status,'passed');
 for(const key of ['script','audit','scriptReview','manifest','assets','finalReview','attempts'] as const)assert.deepEqual(job[key],before[key]);
 const blocked=structuredClone(before);calls=0;
 await completeCheckedMediaRelease(blocked,[],{now:()=>later,checkpoint:persistence(blocked),audit:async()=>missed,releaseAudit:async()=>{calls++;return missed;}});
 assert.equal(calls,2);
 assert.equal(blocked.state,'blocked');
 assert.equal(blocked.releaseFreshness?.status,'unavailable');
 assert.deepEqual(blocked.assets,before.assets);
});
test('unavailable currentness fails closed, preserves the independent video verdict, and never automatically retries the same script',async()=>{
 const job=fixture(),original=structuredClone(job);let calls=0;
 const ports={audit:async():Promise<TgAudit>=>{calls++;throw Error('mock provider unavailable')},now:()=>later,checkpoint:persistence(job)};
 await completeCheckedMediaRelease(job,[],ports);assert.equal(job.state,'blocked');assert.equal(job.releaseFreshness?.status,'unavailable');assert.match(job.issues[0],/attualità/u);assert.deepEqual(job.finalReview,original.finalReview);assert.equal(finalReviewIsBound(job,later),true);
 await completeCheckedMediaRelease(job,[],ports);assert.equal(calls,1);assert.equal(job.releaseFreshness?.attempts,1);assert.equal(job.approvedAt,undefined);
});
test('the 25 November budget stop preserves the inconclusive report and permits one checked-media completion',async()=>{
 const job=fixture(),original=structuredClone(job),first=audit(job,later);
 first.passed=false;first.issues=['One passage requires a targeted check'];first.freshness!.passed=false;
 const ports={now:()=>later,checkpoint:persistence(job),audit:async()=>assert.fail('Use the dedicated release check')};
 await completeCheckedMediaRelease(job,[],{...ports,releaseAudit:async(_r,_s,_baseline,unresolved)=>{
  if(!unresolved)return first;
  throw new EditorialBudgetError('Simulated cumulative request ceiling');
 }});
 assert.equal(job.state,'blocked');
 assert.equal(job.releaseFreshness?.failure?.code,'editorial_budget_limit');
 assert.deepEqual(job.releaseFreshness?.audit,first);
 assert.throws(()=>beginReleaseFreshness(job,later),/già tentato/u);
 const quota=structuredClone(job);quota.releaseFreshness!.failure={kind:'credits_exhausted',retryable:false};
 assert.throws(()=>beginReleaseFreshness(quota,later,false,true),/checkpoint/u);
 const changed=structuredClone(job);changed.assets[0].sha256='d'.repeat(64);
 assert.throws(()=>beginReleaseFreshness(changed,later,false,true),/checkpoint/u);
 await completeCheckedMediaRelease(job,[],{...ports,resumeBudgetReleaseCheck:true,releaseAudit:async()=>audit(job,later)});
 assert.equal(job.state,'ready');
 assert.equal(job.releaseFreshness?.attempts,2);
 for(const key of ['script','audit','scriptReview','finalReview','manifest','assets','attempts'] as const)assert.deepEqual(job[key],original[key]);
 assert.throws(()=>beginReleaseFreshness(job,later,false,true),/checkpoint/u);
});
test('unchanged completed media resume without render, final-video review, B, repeated approval or provider cost',async()=>{
 const job=fixture();let calls=0;
 const ports={audit:async()=>{calls++;return audit(job,later)},now:()=>later,checkpoint:persistence(job)};
 await completeCheckedMediaRelease(job,[],ports);const key=job.review!.bundleSha256,approvalAt=job.approvedAt,verdict=structuredClone(job.finalReview);
 await produceTg(job,'[]',{...ports,checkedMediaReleaseOnly:true,research:async()=>assert.fail('No collection'),write:async()=>assert.fail('No writer'),reviewScript:async()=>assert.fail('No B'),voice:async()=>assert.fail('No TTS/ASR'),render:async()=>assert.fail('No render'),finalReview:async()=>assert.fail('No repeated media review')});
 assert.equal(calls,1);assert.equal(job.review!.bundleSha256,key);assert.equal(job.approvedAt,approvalAt);assert.deepEqual(job.finalReview,verdict);assert.equal(approvalIsBound(job,{},later),true);
});
test('a changed script invalidates old A/B, video and release receipt; refreshed A/B and coherent media are mandatory',async()=>{
 const job=fixture();await completeCheckedMediaRelease(job,[],{audit:async()=>audit(job,later),now:()=>later,checkpoint:persistence(job)});
 job.script!.sentences[0].text+=' A different claim.';assert.equal(auditIsBound({...job,issues:[]},later),false);assert.equal(finalReviewIsBound(job,later),false);assert.equal(releaseAuditCandidate(job),undefined);assert.equal(publicationAuditIsCurrent(job,later),false);assert.throws(()=>assertSiteReady(job,[],later));
 let calls=0;await completeCheckedMediaRelease(job,[],{audit:async()=>{calls++;return audit(job,later)},now:()=>later,checkpoint:persistence(job)});assert.equal(calls,0);assert.equal(job.state,'blocked');
});
test('freshness and video errors are distinct; a failed media verdict cannot spend a release-check call',async()=>{
 const job=fixture();job.finalReview!.passed=false;job.finalReview!.issues=['Video caption mismatch'];let calls=0;
 await completeCheckedMediaRelease(job,[],{audit:async()=>{calls++;return audit(job,later)},now:()=>later,checkpoint:persistence(job)});assert.equal(calls,0);assert.equal(job.state,'blocked');assert.match(job.issues[0],/caption/u);assert.equal(job.releaseFreshness,undefined);
});
test('manual confirmation is preserved and is never replaced by the currentness recovery',async()=>{
 const job=fixture();let calls=0;await completeCheckedMediaRelease(job,[],{manualMediaReview:true,audit:async()=>{calls++;return audit(job,later)},now:()=>later,checkpoint:persistence(job)});assert.equal(calls,1);assert.equal(job.state,'needs_review');assert.equal(job.approvedAt,undefined);assert.equal(job.review,undefined);assert.equal(job.releaseFreshness?.status,'passed');assert.equal(publicationAuditIsCurrent(job,later),true);
});
test('a passed refresh cannot be retimestamped or reused after expiry, and total automatic refreshes stay bounded',async()=>{
 const job=fixture();let calls=0;const refresh=async()=>{calls++;return audit(job,later)};await completeCheckedMediaRelease(job,[],{audit:refresh,now:()=>later,checkpoint:persistence(job)});
 const expired=new Date(later.getTime()+6*60000);assert.equal(publicationAuditIsCurrent(job,expired),false);await completeCheckedMediaRelease(job,[],{audit:refresh,now:()=>expired,checkpoint:persistence(job)});assert.equal(calls,1);assert.equal(job.state,'blocked');
 job.script!.sentences[0].text+=' Different edition wording.';assert.equal(beginReleaseFreshness(job,expired).attempts,2);job.releaseFreshness!.attempts=2;assert.throws(()=>beginReleaseFreshness(job,expired),/limite/u);
});
test('inconclusive evidence never becomes a new currentness receipt or invalidates the independent saved media verdict',async()=>{
 const job=fixture(),old=structuredClone(job),report=audit(job,later);report.passed=false;report.issues=['Current development unverifiable'];report.freshness!.passed=false;report.freshness!.checks[0].status='unverifiable';report.freshness!.checks[0].latest!.status='unverifiable';
 await completeCheckedMediaRelease(job,[],{audit:async()=>report,now:()=>later,checkpoint:persistence(job)});assert.equal(job.state,'blocked');assert.equal(job.releaseFreshness?.status,'unavailable');assert.deepEqual(job.audit,old.audit);assert.deepEqual(job.finalReview,old.finalReview);assert.equal(publicationAuditIsCurrent(job,later),false);
});
test('the Bengasi case queues a cited local copy repair after the follow-up even when worker retries are spent',async()=>{
 const checkedAt=new Date('2026-11-25T10:00:00Z'),releaseAt=new Date('2026-11-25T11:10:00Z');
 const {product}=parseAgentSchedule(JSON.parse(readFileSync(new URL('../../config/tg/daily-agent.json',import.meta.url),'utf8')));delete product.editorialMode; // Explicit legacy AI-review fixture.
 const job=checkedDailyFixture(checkedAt,product);
 job.attempts=6;
 const original=structuredClone(job),story=job.research!.stories[0];
 const key='sentence_'+job.script!.sentences.findIndex(s=>s.storyId===story.id),report=audit(job,releaseAt);
 report.passed=false;report.issues=[key+': The closing turns a documented risk into a fact.'];
 report.checks=[{key,status:'unsupported',evidence:'The sources document an attack and a risk of wider conflict.',sourceUrls:[job.research!.sources[0].url]}];
 const inconclusive=structuredClone(report);
 inconclusive.researchRequired=[story.id];inconclusive.checks![0].status='unverifiable';
 let calls=0;
 await completeCheckedMediaRelease(job,[],{audit:async()=>assert.fail('Expected the release audit'),now:()=>releaseAt,checkpoint:persistence(job),releaseAudit:async(_r,_s,_base,followUp)=>{
  calls++;return followUp?report:inconclusive;
 },checkedMediaReleaseOnly:true},true);
 assert.equal(calls,2,job.issues.join(' | '));
 assert.equal(releaseContentChanged(job,report),false);
 assert.equal(job.state,'queued');
 assert.equal(job.approvedAt,undefined);
 assert.deepEqual(job.assets,original.assets);
 assert.deepEqual(job.releaseFreshness?.copyCorrection?.targets,[key]);
 const claimed=releaseCopyCorrectionPlan(job,releaseAt);
 assert.ok(claimed?.copyCorrection.claimedAt);
 const transport=structuredClone(original);
 Object.assign(transport,createAiApproval(transport,checkedAt,{}),{state:'reviewing'});
 await completeCheckedMediaRelease(transport,[],{audit:async()=>assert.fail('Expected the release audit'),now:()=>releaseAt,
  checkpoint:persistence(transport),releaseAudit:async(_r,_s,_base,followUp)=>followUp?report:inconclusive,
  checkedMediaReleaseOnly:true,retryInterruptedRelease:true},true);
 assert.equal(transport.state,'queued');
 assert.equal(transport.approvedAt,undefined);
 assert.deepEqual(transport.assets,original.assets);
 assert.deepEqual(releaseCopyCorrectionPlan(transport,releaseAt)?.copyCorrection.targets,[key]);
 assert.deepEqual(patchRequestTargets(job.script!,[`${key}: rilievo di profondità citato anche nel title.`],claimed.copyCorrection.targets).map(target=>target.target),[key]);
 const altered=structuredClone(job);altered.assets[0].sha256='d'.repeat(64);
 assert.equal(releaseCopyCorrectionPlan(altered,releaseAt),undefined);
 const alteredArchive=structuredClone(job),saved=alteredArchive.releaseFreshness!.previous!;
 saved.assets=saved.assets.map((asset,i)=>i?asset:{...asset,sha256:'d'.repeat(64)});
 assert.equal(releaseCopyCorrectionPlan(alteredArchive,releaseAt),undefined);
 const unproved=structuredClone(job);unproved.releaseFreshness!.audit=inconclusive;
 assert.equal(releaseCopyCorrectionPlan(unproved,releaseAt),undefined);
 const unresolved=structuredClone(original);
 await completeCheckedMediaRelease(unresolved,[],{audit:async()=>inconclusive,now:()=>releaseAt,checkpoint:persistence(unresolved),releaseAudit:async()=>inconclusive},true);
 assert.equal(unresolved.state,'blocked');
 assert.equal(unresolved.releaseFreshness?.copyCorrection,undefined);
 assert.deepEqual(unresolved.assets,original.assets);
 job.releaseFreshness={...claimed,attempts:2,continuedBudgetCheck:true};
 assert.equal(releaseCopyCorrectionPlan(job,releaseAt),undefined);
 job.script!.sentences[Number(key.split('_')[1])].text+=' Corrected copy.';
 job.releaseFreshness=beginReleaseFreshness(job,releaseAt);
 assert.equal(job.releaseFreshness.attempts,2);
 job.releaseFreshness.status='unavailable';
 job.script!.sentences[Number(key.split('_')[1])].text+=' Another copy.';
 assert.throws(()=>beginReleaseFreshness(job,releaseAt),/limite/u);
});
test('a documented date correction can enter scoped release recovery after the ordinary worker attempts',async()=>{
 const checkedAt=new Date('2026-11-26T06:00:00Z'),releaseAt=new Date('2026-11-26T07:10:00Z');
 const {product}=parseAgentSchedule(JSON.parse(readFileSync(new URL('../../config/tg/daily-agent.json',import.meta.url),'utf8')));delete product.editorialMode; // Explicit legacy AI-review fixture.
 const job=checkedDailyFixture(checkedAt,product);job.attempts=4;
 const {id}=job.research!.stories[0],i=job.script!.sentences.findIndex(s=>s.storyId===id),key='sentence_'+i;
 const report=audit(job,releaseAt),first=report.freshness!.checks.find(check=>check.storyId===id)!;
 report.passed=false;report.freshness!.passed=false;
 const source=job.research!.sources[0].url;
 first.status='stale';first.latest={status:'superseded',evidence:'A primary source establishes the earlier event date.',webUrls:[source],
  supersededText:job.script!.sentences[i].text,replacementText:'The documented date is 22 November.'};
 report.checks=[{key,status:'unsupported',evidence:'The original date is incorrect.',sourceUrls:[source]}];report.issues=[`${key}: The original date is incorrect.`];
 await completeCheckedMediaRelease(job,[],{audit:async()=>report,now:()=>releaseAt,checkpoint:persistence(job)},true);
 assert.equal(job.state,'queued');assert.equal(job.releaseFreshness?.status,'changed');
 const targets=job.script!.sentences.flatMap((s,index)=>s.storyId===id&&s.text===first.latest!.supersededText?[`sentence_${index}`]:[]);
 assert.deepEqual(job.releaseFreshness?.copyCorrection?.targets,targets);assert.deepEqual(job.assets,[]);
 const plan=releaseCopyCorrectionPlan(job,releaseAt);assert.ok(plan?.copyCorrection.claimedAt);
 const tampered=structuredClone(job);tampered.releaseFreshness!.previous!.assets[0].sha256='d'.repeat(64);
 assert.equal(releaseCopyCorrectionPlan(tampered,releaseAt),undefined);
});

test('a completed automatic Daily release with mixed scoped findings resumes the existing editor after upload',async()=>{
 const checkedAt=new Date('2026-12-09T05:55:00Z'),at=new Date('2026-12-09T08:37:00Z');
 const {product}=parseAgentSchedule(JSON.parse(readFileSync(new URL('../../config/tg/daily-agent.json',import.meta.url),'utf8')));delete product.editorialMode; // Explicit legacy AI-review fixture.
 const job=checkedDailyFixture(checkedAt,product),original=structuredClone(job);
 const first=job.research!.stories[0],second=job.research!.stories[1];
 assert.ok(second,'This proof needs distinct affected services');
 const i=job.script!.sentences.findIndex(s=>s.storyId===first.id),j=job.script!.sentences.findIndex(s=>s.storyId===second.id);
 const source=job.research!.sources[0].url,key='sentence_'+i,other='sentence_'+j;
 const report=audit(job,at);report.passed=false;report.freshness!.passed=false;
 const update=report.freshness!.checks.find(c=>c.storyId===first.id)!;
 update.status='stale';update.latest={status:'superseded',evidence:'An official session is now scheduled.',webUrls:[source],
  supersededText:job.script!.sentences[i].text,replacementText:'The official session is scheduled for tomorrow.'};
 report.checks=[{key,status:'unsupported',evidence:'The estimate is superseded.',sourceUrls:[source]},
  {key:other,status:'unverifiable',evidence:'The announcement is verified; the closing inference has no current proof.',sourceUrls:[source]}];
 report.issues=[key+': The estimate is superseded.',other+': The closing inference has no current proof.'];
 await completeCheckedMediaRelease(job,[],{audit:async()=>report,now:()=>at,checkpoint:persistence(job)});
 assert.equal(job.state,'blocked');assert.equal(job.releaseFreshness?.status,'changed');
 const plan=releaseCopyCorrectionPlan(job,at);
 const expected=[...job.script!.sentences.flatMap((s,index)=>s.storyId===first.id?[`sentence_${index}`]:[]),other];
 assert.deepEqual(plan?.copyCorrection.targets,expected);assert.equal(plan?.copyCorrection.claimedAt,at.toISOString());
 assert.deepEqual(job.script,original.script);assert.deepEqual(job.releaseFreshness?.previous?.assets,original.assets);
 for(const altered of [
  {...structuredClone(job),date:'2026-12-08'},
  {...structuredClone(job),publishedAt:at.toISOString()},
  {...structuredClone(job),product:{...job.product,textReviewMode:'manual' as const}},
 ])assert.equal(releaseCopyCorrectionPlan(altered,at),undefined);
 const claimed=structuredClone(job);claimed.releaseFreshness=plan;assert.equal(releaseCopyCorrectionPlan(claimed,at),undefined);
 const missingSource=structuredClone(job);missingSource.releaseFreshness!.audit!.checks![1].sourceUrls=[];
 assert.equal(releaseCopyCorrectionPlan(missingSource,at),undefined);
 const central=structuredClone(job);central.releaseFreshness!.audit!.researchRequired=[second.id];
 assert.equal(releaseCopyCorrectionPlan(central,at),undefined);
});

for(const count of [1,2])test(`late missing proofs on ${count} services preserve the verified remainder across restart`,async()=>{
 const checkedAt=new Date('2026-12-01T06:00:00Z'),releaseAt=new Date('2026-12-01T07:10:00Z');
 const {product}=parseAgentSchedule(JSON.parse(readFileSync(new URL('../../config/tg/daily-agent.json',import.meta.url),'utf8')));delete product.editorialMode; // Explicit legacy AI-review fixture.
 const original=checkedDailyFixture(checkedAt,product);
 original.script!.cards=original.research!.stories.map(story=>({storyId:story.id,context:'Il servizio espone il fatto principale con le attribuzioni necessarie.',change:''}));
 original.audit=audit(original,checkedAt);
 original.scriptReview=scriptReviewFixture(product,original.date,original.research!,original.script!,checkedAt);
 original.finalReview!.inputSha256=finalReviewInputDigest(original);
 const job=structuredClone(original);
 const contested=count===1?job.research!.stories.slice(-1):[job.research!.stories[0],job.research!.stories.at(-1)!];
 const retained=job.research!.stories.filter(story=>!contested.includes(story));
 const ids=contested.map(story=>story.id);
 const keys=ids.map(id=>'sentence_'+job.script!.sentences.findIndex(s=>s.storyId===id));
 const report=audit(job,releaseAt);
 const freshness=report.freshness!;
 for(const status of freshness.checks.filter(c=>ids.includes(c.storyId))){
  status.status='unverifiable';status.latest!.status='unverifiable';
 }
 freshness.passed=false;freshness.issues=ids.map(id=>`${id}: stato dell’evento non verificabile al rilascio`);
 report.passed=false;report.researchRequired=[...ids].reverse();
 report.issues=[...keys.map(key=>`${key}: la ricerca non ha verificato l’ultimo sviluppo`),...freshness.issues];
 report.checks=auditTargets(job.script!).map(target=>({key:target.key,status:keys.includes(target.key)?'unverifiable':'supported',
  evidence:keys.includes(target.key)?'Non ci sono prove contemporanee sullo stato corrente.':'',sourceUrls:target.factual?[job.research!.sources[0].url]:[]}));
 const summaryIssue='description: Il riepilogo ripete lo stato contestato nel servizio.';
 report.issues.unshift(summaryIssue);
 const description=report.checks.find(check=>check.key==='description')!;
 Object.assign(description,{status:'unverifiable',evidence:summaryIssue,sourceUrls:[job.research!.sources[0].url]});
 const forbidden=async():Promise<never>=>assert.fail('No paid provider, new writer, or real media');
 let calls=0;
 await completeCheckedMediaRelease(job,[],{audit:forbidden,now:()=>releaseAt,checkpoint:persistence(job),releaseAudit:async()=>{calls++;return report;}},true);
 assert.equal(job.state,'queued',job.issues.join(' | '));assert.equal(calls,2);
 assert.deepEqual(job.releaseFreshness?.storyRecovery,{storyIds:ids});
 assert.equal(job.approvedAt,undefined);assert.equal(job.finalReview,undefined);
 assert.deepEqual(job.assets,[]);assert.deepEqual(job.releaseFreshness?.previous?.assets,original.assets);
 const afterQueue=structuredClone(job);
 if(count===1)job.releaseFreshness!.storyRecovery={storyId:ids[0]};
 const stop=Error('Voice port reached after new A/B'),crash=Error('Interrupted before composition commit');
 let spoken:string[]=[];
 const run=async(candidate:TgJob,interrupt=false)=>produceTg(candidate,'[]',{
  audit:forbidden,reviewScript:forbidden,write:forbidden,research:forbidden,render:forbidden,editorialRecovery:true,
  now:()=>releaseAt,checkpoint:async(state,data,detail)=>{
   if(interrupt&&detail.startsWith('Composizione recuperata')){
    assert.deepEqual(data.research?.stories.map(story=>story.id),retained.map(story=>story.id));
    throw crash;
   }
   await persistence(candidate)(state,data);
  },
  verifyPair:async(research,script)=>{
   assert.deepEqual(research.stories.map(s=>s.id),retained.map(s=>s.id));
   const currentAudit=audit({...candidate,research,script},releaseAt);
   return {audit:currentAudit,scriptReview:scriptReviewFixture(candidate.product,candidate.date,research,script,releaseAt)};
  },
  voice:async(_research,script)=>{spoken=script.sentences.map(s=>s.storyId);throw stop;},
 }).catch((error:unknown)=>error);
 if(count===2){
  assert.equal(await run(job,true),crash);
  assert.equal(scriptDigest(job.script!),scriptDigest(original.script!));
  assert.deepEqual(job.research!.stories,original.research!.stories);
  assert.equal(job.editorialRecovery?.excludedStoryIds.length??0,0);
 }
 const outcome=await run(job);
 assert.equal(outcome,stop,job.issues.join(' | '));
 assert.ok(spoken.length);assert.ok(ids.every(id=>!spoken.includes(id)));
 assert.deepEqual(job.editorialRecovery?.excludedStoryIds,ids);
 assert.equal(job.audit?.passed,true);assert.equal(job.scriptReview?.passed,true);
 assert.equal(job.approvedAt,undefined);
 if(count===2){
  assert.equal(await run(job),stop);
  assert.deepEqual(job.editorialRecovery?.excludedStoryIds,ids);
  assert.equal(job.editorialRecovery?.decisions.filter(decision=>decision.action==='story-excluded').length,2);
 }
 for(const failure of [
  {...report,issues:[...report.issues,'Fattualità complessiva non verificata']},
  {...report,checks:report.checks.map(check=>check.key==='description'?{...check,sourceUrls:['https://example.com/unrelated']}:check)},
  {...report,checks:report.checks.map(check=>keys.includes(check.key)?{...check,status:'supported' as const}:check)},
  {...report,freshness:{...freshness,evidenceRetrievedAt:{...freshness.evidenceRetrievedAt,[retained[0].id]:checkedAt.toISOString()}}},
  {...report,researchRequired:[...ids,ids[0]]},
  {...report,researchRequired:[...ids,'unknown']},
  {...report,researchRequired:original.research!.stories.map(story=>story.id)},
 ]){
  const candidate=structuredClone(original);
  await completeCheckedMediaRelease(candidate,[],{audit:forbidden,now:()=>releaseAt,checkpoint:persistence(candidate),releaseAudit:async()=>failure},true);
  assert.equal(candidate.state,'blocked');
  assert.equal(candidate.releaseFreshness?.storyRecovery,undefined);
  assert.deepEqual(candidate.assets,original.assets);
 }
 const transport=structuredClone(original);
 Object.assign(transport,createAiApproval(transport,checkedAt,{}),{state:'reviewing'});
 const alreadyPublished=structuredClone(transport);
 alreadyPublished.sitePublication={url:'https://daily.conclavia.me/edizioni/it/2026-12-01/',
  releaseUrl:'https://daily.conclavia.me/release.json',bundleSha256:alreadyPublished.review!.bundleSha256!,
  publishedAt:checkedAt.toISOString(),stories:[]};
 for(const candidate of [transport,alreadyPublished]){
  await completeCheckedMediaRelease(candidate,[],{audit:forbidden,now:()=>releaseAt,checkpoint:persistence(candidate),
   releaseAudit:async()=>report,checkedMediaReleaseOnly:true,retryInterruptedRelease:true},true);
 }
 assert.equal(transport.state,'queued');assert.equal(transport.approvedAt,undefined);
 assert.equal(alreadyPublished.state,'blocked');assert.equal(alreadyPublished.releaseFreshness?.storyRecovery,undefined);
 assert.equal(blockedReleaseStoryPlan(alreadyPublished,releaseAt),undefined);
 const blocked=structuredClone(original);
 Object.assign(blocked,createAiApproval(blocked,checkedAt,{}),{state:'reviewing'});
 await completeCheckedMediaRelease(blocked,[],{audit:forbidden,now:()=>releaseAt,checkpoint:persistence(blocked),
  releaseAudit:async()=>report,checkedMediaReleaseOnly:true,retryInterruptedRelease:true});
 assert.equal(blocked.state,'blocked');
 assert.deepEqual(blockedReleaseStoryPlan(blocked,releaseAt)?.storyRecovery,{storyIds:ids});
 assert.equal(blockedReleaseStoryPlan({...blocked,issues:['Problema diverso']},releaseAt),undefined);
 const corrupt=structuredClone(afterQueue);
 corrupt.releaseFreshness!.previous!.assets[0].sha256='d'.repeat(64);
 await produceTg(corrupt,'[]',{audit:forbidden,reviewScript:forbidden,write:forbidden,research:forbidden,render:forbidden,voice:forbidden,
  editorialRecovery:true,now:()=>releaseAt,checkpoint:persistence(corrupt)});
 assert.equal(corrupt.state,'blocked');
});
test('incomplete caption evidence and a publication finding can be checked once on the original media',async t=>{
 const now=new Date('2026-11-25T12:10:00Z');
 const {product}=parseAgentSchedule(JSON.parse(readFileSync(new URL('../../config/tg/daily-agent.json',import.meta.url),'utf8')));delete product.editorialMode; // Explicit legacy AI-review fixture.
 const keys=['TG_AUTOMATIC_REVIEW_ENABLED','TG_AI_ENABLED','PODCAST_AI_ENABLED','OPENAI_API_KEY'];
 const values=keys.map(key=>process.env[key]);
 Object.assign(process.env,Object.fromEntries(keys.map(key=>[key,key==='OPENAI_API_KEY'?'synthetic-only':'true'])));
 t.after(()=>keys.forEach((key,i)=>{if(values[i]===undefined)delete process.env[key];else process.env[key]=values[i];}));
 t.mock.timers.enable({apis:['Date'],now:now.getTime()});
 for(const verdict of ['passed','failed'] as const){
  const job=checkedDailyFixture(now,product);
  const captionVtt='WEBVTT\n\n00:00:00.000 --> 00:00:01.000\n'+job.script!.sentences[0].text+'\n';
  const digest=createHash('sha256').update(captionVtt).digest('hex');
  job.assets.find(a=>a.name==='captions.vtt')!.sha256=digest;
  job.finalReview!.captions!.vttSha256=digest;
  job.finalReview!.inputSha256=finalReviewInputDigest(job);
  const technical=structuredClone(job.finalReview!);
  job.state='blocked';job.attempts=7;
  job.finalReview!.passed=false;job.finalReview!.checks.publication=false;
  job.finalReview!.assessments!.publication={status:'failed',findings:['The application AI disclosure is part of the rendered description.']};
  job.finalReview!.checks.captions=false;
  job.finalReview!.assessments!.captions={status:'inconclusive',findings:['The complete WebVTT was not provided.']};
  job.finalReview!.issues=['captions: The complete WebVTT was not provided.',...job.finalReview!.assessments!.publication.findings.map(finding=>`publication: ${finding}`)];
  const altered=structuredClone(job);altered.assets[0].sha256='f'.repeat(64);
  assert.equal(finalEvidenceCanBeRechecked(altered,now),false);
  const failedCaptions=structuredClone(job);failedCaptions.finalReview!.assessments!.captions.status='failed';
  assert.equal(finalEvidenceCanBeRechecked(failedCaptions,now),false);
  assert.equal(finalEvidenceCanBeRechecked(job,now),true);
  const patch={baseSha256:scriptDigest(job.script!),changes:[{target:'description',before:job.script!.description,after:'Riepilogo completo.'}]};
  assert.equal(canResumeEditorial(job,{patch},now),false,'Resolve missing caption evidence before replacing copy');
  const copyFinding=structuredClone(job);
  copyFinding.finalReview!.checks.captions=true;
  copyFinding.finalReview!.assessments!.captions={status:'passed',findings:[]};
  copyFinding.finalReview!.issues=copyFinding.finalReview!.issues.slice(1);
  copyFinding.issues=[copyFinding.finalReview!.issues.join('; ')];
  assert.equal(canResumeEditorial(copyFinding,{patch},now),true);
  assert.equal(canResumeEditorial(copyFinding,{},now),false);
  assert.equal(finalReviewIsBound(job,now),false);
  const original=structuredClone(job),forbidden=async():Promise<never>=>assert.fail('Existing script, factual receipts and media are frozen');
  let calls=0;
  await produceTg(job,'[]',{checkedMediaReleaseOnly:true,recheckFinalVideo:true,research:forbidden,write:forbidden,audit:forbidden,reviewScript:forbidden,voice:forbidden,render:forbidden,now:()=>now,checkpoint:persistence(job),
   finalReview:candidate=>reviewFinalVideo(candidate,AbortSignal.timeout(1000),{
    inspect:async()=>({media:technical.media,captions:technical.captions,captionVtt,frames:technical.samples.map(sample=>({...sample,data:'synthetic'}))}),
    fetch:async(_url,init)=>{
     calls++;
     const request=JSON.parse(String(init?.body)),input=JSON.parse(request.input[0].content[0].text);
     assert.equal(input.captionVtt,captionVtt);
     assert.match(request.instructions,/SOCIAL SUMMARY rules exclusively to script\.description/u);
     assert.equal(input.script.description,job.script!.description);
     for(const item of input.publication){
      assert.equal(item.renderedDescription,publicationCopy(job,item.platform).description);
      assert.match(item.renderedDescription,/Edizione preparata con AI/u);
     }
     const assessments={...technical.assessments,publication:{status:verdict,findings:verdict==='failed'?['The title reports a decision the narration presents as a proposal.']:[]}};
     return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({assessments})}]}]});
    },
   }),
  });
  assert.equal(calls,1);
  assert.equal(job.state,verdict==='passed'?'ready':'blocked');
  assert.equal(job.attempts,original.attempts);
  for(const key of ['script','audit','scriptReview','assets','manifest'] as const)assert.deepEqual(job[key],original[key]);
 }
});
test('a failed subtitle segmentation can replace only the checked sidecar, with no voice or render',async()=>{
 const now=new Date('2026-12-01T06:35:00Z');
 const {product}=parseAgentSchedule(JSON.parse(readFileSync(new URL('../../config/tg/daily-agent.json',import.meta.url),'utf8')));delete product.editorialMode; // Explicit legacy AI-review fixture.
 const forbidden=async():Promise<never>=>assert.fail('Only the final review may be repeated');
 for(const passed of [true,false]){
  const job=checkedDailyFixture(now,product),original=structuredClone(job),report=job.finalReview!;
  job.state='blocked';
  report.passed=false;
  report.checks.captions=false;
  report.assessments!.captions={status:'failed',findings:['Ultima parola isolata.']};
  report.issues=['captions: Ultima parola isolata.'];
  const repairedCaption={...job.assets.find(a=>a.name==='captions.vtt')!,sha256:'c'.repeat(64),bytes:200};
  assert.equal(finalEvidenceCanBeRechecked(job,now),false);
  assert.equal(finalEvidenceCanBeRechecked(job,now,true),true);
  await produceTg(job,'[]',{checkedMediaReleaseOnly:true,recheckFinalVideo:true,repairedCaption,
   research:forbidden,write:forbidden,audit:forbidden,reviewScript:forbidden,voice:forbidden,render:forbidden,
   now:()=>now,checkpoint:persistence(job),finalReview:async candidate=>{
    assert.deepEqual(candidate.assets.find(a=>a.name==='captions.vtt'),repairedCaption);
    const result=structuredClone(passed?original.finalReview!:report);
    result.inputSha256=finalReviewInputDigest(candidate);
    result.captions!.vttSha256=repairedCaption.sha256;
    return result;
   },
  });
  assert.equal(job.state,passed?'ready':'blocked');
  assert.deepEqual(job.assets,original.assets.map(asset=>asset.name==='captions.vtt'&&passed?repairedCaption:asset));
  assert.deepEqual(job.manifest,original.manifest);
  assert.deepEqual(job.script,original.script);
 }
});
test('a publication-only description repair repeats the checks and keeps the original voice and both masters',async()=>{
 const now=new Date('2026-12-01T06:35:00Z');
 const {product}=parseAgentSchedule(JSON.parse(readFileSync(new URL('../../config/tg/daily-agent.json',import.meta.url),'utf8')));delete product.editorialMode; // Explicit legacy AI-review fixture.
 const job=checkedDailyFixture(now,product),original=structuredClone(job),report=job.finalReview!;
 job.state='blocked';
 report.passed=false;
 report.checks.publication=false;
 report.assessments!.publication={status:'failed',findings:['Manca il soggetto nella sintesi.']};
 report.issues=['publication: Manca il soggetto nella sintesi.'];
 const before=job.script!.description,after=before.replace(/\.$/u,'!'),calls:string[]=[];
 const forbidden=async():Promise<never>=>assert.fail('Only the existing release checks are permitted');
 await produceTg(job,'[]',{checkedMediaReleaseOnly:true,recheckFinalVideo:true,
  publicationDescriptionPatch:{baseSha256:scriptDigest(job.script!),changes:[{target:'description',before,after}]},
  research:forbidden,write:forbidden,audit:forbidden,reviewScript:forbidden,voice:forbidden,render:forbidden,
  now:()=>now,checkpoint:persistence(job),verifyPair:async(research,script)=>{
   calls.push('A/B');assert.equal(script.description,after);assert.deepEqual(script.sentences,original.script!.sentences);
   return {audit:audit({...job,script},now),scriptReview:scriptReviewFixture(product,job.date,research,script,now)};
  },finalReview:async candidate=>{
   calls.push('final');assert.equal(candidate.script?.description,after);assert.deepEqual(candidate.assets,original.assets);
   return {...original.finalReview!,inputSha256:finalReviewInputDigest(candidate)};
  },
 });
 assert.deepEqual(calls,['A/B','final']);
 assert.equal(job.state,'ready');
 assert.equal(job.script?.description,after);
 assert.deepEqual(job.manifest,original.manifest);
 assert.deepEqual(job.assets,original.assets);
 assert.equal(job.attempts,original.attempts);
});
test('a late doubt in one service and a cited wording defect in another go to the same scoped repair',async t=>{
 const checkedAt=new Date('2026-12-03T05:55:00Z'),at=new Date('2026-12-03T06:35:00Z');
 const {product}=parseAgentSchedule(JSON.parse(readFileSync(new URL('../../config/tg/daily-agent.json',import.meta.url),'utf8')));delete product.editorialMode; // Explicit legacy AI-review fixture.
 const job=checkedDailyFixture(checkedAt,product);
 job.audit=audit(job,checkedAt);
 job.finalReview!.inputSha256=finalReviewInputDigest(job);
 const original=structuredClone(job),report=audit(job,at),first=report.freshness!.checks[0];
 const [unresolved,local,unaffected]=job.research!.stories.map(story=>story.id);
 const localKey='sentence_'+job.script!.sentences.findIndex(line=>line.storyId===local);
 const localSource=job.research!.sources.find(source=>job.research!.stories[1].sourceIds.includes(source.id))!.url;
 const localIssue=`${localKey}: Il testo può distinguere la proposta dalla misura già adottata.`;
 const unknownIssue=`${unresolved}: Il conteggio attuale non è confermato, ma il fatto principale è documentato.`;
 first.status='unverifiable';first.latest!.status='unverifiable';
 report.passed=false;report.freshness!.passed=false;report.freshness!.issues=[unknownIssue];
 report.researchRequired=[unresolved];report.issues=[localIssue,unknownIssue];
 report.checks=auditTargets(job.script!).map(target=>({key:target.key,status:target.key===localKey?'unsupported':'supported',
  evidence:target.key===localKey?localIssue:'',sourceUrls:target.factual?[localSource]:[]}));
 assert.deepEqual(releaseRepairTargets(job,report),[]);
 const never=async():Promise<never>=>assert.fail('Only the existing release check is permitted');
 let calls=0;
 await completeCheckedMediaRelease(job,[],{now:()=>at,checkpoint:persistence(job),audit:never,releaseAudit:async()=>{calls++;return report;}},true);
 assert.equal(calls,2);assert.equal(job.state,'queued');
 const receipt=releaseCopyCorrectionPlan(job,at),targets=receipt?.copyCorrection.targets;
 assert.deepEqual(targets,['description',...original.script!.sentences.flatMap((line,index)=>line.storyId===unresolved?['sentence_'+index]:[]),localKey]);
 assert.equal(targets?.some(key=>targetStoryId(original.script!,key)===unaffected),false);
 assert.deepEqual(patchRequestTargets(original.script!,report.issues,targets).map(target=>target.target),targets);
 assert.deepEqual(releaseRepairTargets(original,{...report,researchRequired:[]},true),targets);
 assert.deepEqual(releaseRepairTargets(original,{...report,issues:[...report.issues,'Attribuzione generale irrisolta']},true),[]);
 assert.deepEqual(releaseRepairTargets(original,{...report,researchRequired:['outside-edition']},true),[]);
 const transport=structuredClone(original);
 Object.assign(transport,createAiApproval(transport,checkedAt,{}),{state:'reviewing'});
 await completeCheckedMediaRelease(transport,[],{now:()=>at,checkpoint:persistence(transport),audit:never,releaseAudit:async()=>report,
  checkedMediaReleaseOnly:true,retryInterruptedRelease:true},true);
 assert.equal(transport.state,'queued');
 assert.equal(transport.approvedAt,undefined);
 assert.deepEqual(releaseCopyCorrectionPlan(transport,at)?.copyCorrection.targets,targets);
 for(const [name,value] of Object.entries({PODCAST_AI_ENABLED:'true',TG_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-fixture-key'})){
  const previous=process.env[name];process.env[name]=value;
  t.after(()=>{if(previous===undefined)delete process.env[name];else process.env[name]=previous;});
 }
 const repairedKey=targets!.find(key=>targetStoryId(original.script!,key)===unresolved)!;
 const sentence=original.script!.sentences[Number(repairedKey.slice(9))].text;
 t.mock.method(globalThis,'fetch',async(url:Parameters<typeof fetch>[0],init?:RequestInit)=>{
  assert.equal(String(url),'https://api.openai.com/v1/responses');
  const request=JSON.parse(String(init?.body)),input=JSON.parse(request.input);
  assert.deepEqual(input.storyFindings,{[unresolved]:[unknownIssue]});
  assert.equal(input.targets.find((target:{target:string})=>target.target===repairedKey).storyId,unresolved);
  assert.deepEqual(input.targets.find((target:{target:string})=>target.target===localKey).issues,[localIssue]);
  assert.equal(input.targets.some((target:{storyId?:string})=>target.storyId===unaffected),false);
  const data={baseSha256:scriptDigest(original.script!),changes:[{target:repairedKey,after:sentence.replace(/\.$/u,'!')}]};
  return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(data)}]}]});
 });
 const prospective=await patchEdition(original.product,original.research!,original.script!,report.issues,new AbortController().signal,original.date,[],targets);
 assert.equal(prospective.sentences[Number(repairedKey.slice(9))].text,sentence.replace(/\.$/u,'!'));
});

test('a summary-only final finding is repaired automatically on the same media',async()=>{
 const now=new Date('2026-12-03T06:35:00Z');
 const {product}=parseAgentSchedule(JSON.parse(readFileSync(new URL('../../config/tg/daily-agent.json',import.meta.url),'utf8')));delete product.editorialMode; // Explicit legacy AI-review fixture.
 const job=checkedDailyFixture(now,product),original=structuredClone(job),before=job.script!.description;
 delete job.finalReview;
 const description=before.replace(/\.$/u,'!'),calls:string[]=[];
 const finding='description: Il riepilogo autonomo non identifica il soggetto.';
 const forbidden=async():Promise<never>=>assert.fail('Summary correction must reuse the spoken master');
 await produceTg(job,'[]',{editorialRecovery:true,now:()=>now,checkpoint:persistence(job),research:forbidden,write:forbidden,audit:forbidden,reviewScript:forbidden,
  voiceConfigurationSha256:()=>original.manifest!.voiceConfigSha256!,voice:forbidden,render:async()=>original.assets,
  patch:async(_research,script,issues,_facts,targets)=>{
   calls.push('description');assert.deepEqual(issues,[finding]);assert.deepEqual(targets,['description']);return {...script,description};
  },verifyPair:async(research,script,_original,preservePartial)=>{
   calls.push('A/B');assert.equal(preservePartial,false);assert.equal(script.description,description);
   return {audit:audit({...job,script},now),scriptReview:scriptReviewFixture(product,job.date,research,script,now)};
  },finalReview:async candidate=>{
   calls.push('final');assert.deepEqual(candidate.manifest,original.manifest);assert.deepEqual(candidate.assets,original.assets);
   const report={...structuredClone(original.finalReview!),inputSha256:finalReviewInputDigest(candidate)};
   if(candidate.script!.description===before){
    report.passed=false;report.checks.publication=false;report.assessments!.publication={status:'failed',findings:[finding]};report.issues=[`publication: ${finding}`];
   }
   return report;
  }});
 assert.deepEqual(calls,['final','description','A/B','final']);
 assert.equal(job.state,'ready',job.issues.join(' | '));
 assert.deepEqual(job.script,{...original.script,description});
 assert.deepEqual(job.assets,original.assets);
 assert.equal(job.editorialRecovery?.decisions.at(-1)?.action,'description-corrected');
 assert.doesNotThrow(()=>assertSiteReady(job,[],now));
});

test('a cited release A finding only in the summary queues one patch and never renders again',async()=>{
 const checkedAt=new Date('2026-12-03T05:55:00Z'),at=new Date('2026-12-03T06:35:00Z');
 const {product}=parseAgentSchedule(JSON.parse(readFileSync(new URL('../../config/tg/daily-agent.json',import.meta.url),'utf8')));delete product.editorialMode; // Explicit legacy AI-review fixture.
 const job=checkedDailyFixture(checkedAt,product);
 job.audit=audit(job,checkedAt);
 job.finalReview!.inputSha256=finalReviewInputDigest(job);
 const original=structuredClone(job),report=audit(job,at);
 const evidence='La descrizione va circoscritta al fatto documentato nel parlato.';
 report.passed=false;report.issues=['description: '+evidence];
 report.checks=[{key:'description',status:'unsupported',sourceUrls:[job.research!.sources[0].url],evidence}];
 const forbidden=async():Promise<never>=>assert.fail('No unrelated operation during the copy repair');
 let releaseCalls=0;
 await completeCheckedMediaRelease(job,[],{now:()=>at,checkpoint:persistence(job),audit:forbidden,
  releaseAudit:async()=>{releaseCalls++;return report;}},true);
 assert.equal(releaseCalls,1);
 assert.equal(job.state,'queued');
 const receipt=releaseCopyCorrectionPlan(job,at);
 assert.deepEqual(receipt?.copyCorrection.targets,['description']);
 Object.assign(job,{state:'verifying',releaseFreshness:receipt,audit:report,assets:[],manifest:undefined,finalReview:undefined});
 const description=job.script!.description.replace(/\.$/u,'!');
 await produceTg(job,'[]',{editorialRecovery:true,now:()=>at,checkpoint:persistence(job),research:forbidden,write:forbidden,audit:forbidden,reviewScript:forbidden,
  voiceConfigurationSha256:()=>original.manifest!.voiceConfigSha256!,voice:forbidden,render:forbidden,
  patch:async(_r,script,_issues,_facts,targets)=>{assert.deepEqual(targets,['description']);return {...script,description};},
  verifyPair:async(research,script)=>({audit:audit({...job,script},at),scriptReview:scriptReviewFixture(product,job.date,research,script,at)}),
  finalReview:async candidate=>{
   assert.deepEqual(candidate.assets,original.assets);assert.deepEqual(candidate.manifest,original.manifest);
   return {...original.finalReview!,checkedAt:at.toISOString(),inputSha256:finalReviewInputDigest(candidate)};
  }});
 assert.equal(job.state,'ready',job.issues.join(' | '));
 assert.deepEqual(job.script,{...original.script,description});
 assert.deepEqual(job.assets,original.assets);
 assert.doesNotThrow(()=>assertSiteReady(job,[],at));
});
test('assisted release follow-up only permits the exact disputed suffix on its actual segment',()=>{
 const at=new Date('2026-11-26T09:00:00Z');
 const {product}=parseAgentSchedule(JSON.parse(readFileSync(new URL('../../config/tg/daily-agent.json',import.meta.url),'utf8')));delete product.editorialMode; // Explicit legacy AI-review fixture.
 const job=checkedDailyFixture(at,product),initial=beginReleaseFreshness(job,at),quote='Resta da definire il perimetro';
 const index=job.script!.sentences.findIndex(s=>s.storyId===job.research!.stories[0].id),target=`sentence_${index}`;
 job.releaseFreshness={...initial,status:'changed',previous:{audit:job.audit!,finalReview:job.finalReview!,manifest:job.manifest!,assets:job.assets},
  copyCorrection:{targets:['sentence_5'],scriptSha256:initial.scriptSha256,claimedAt:at.toISOString()}};
 job.state='blocked';job.assets=[];delete job.manifest;delete job.finalReview;
 const segment=job.script!.sentences[index],original=segment.text;segment.text+=` ${quote}.`;
 job.audit=audit(job,at);job.audit.passed=false;job.audit.issues=['A targeted statement could not be verified.'];
 job.audit.checks=[{key:'sentence_5',status:'unverifiable',evidence:`“${quote}” lacks direct support`,sourceUrls:[]}];
 job.scriptReview=scriptReviewFixture(job.product,job.date,job.research!,job.script!,at);
 const patch={baseSha256:scriptDigest(job.script!),changes:[{target,before:segment.text,after:original}]};
 assert.equal(releaseCopyCorrectionPlan(job,at,false,patch),undefined);
 assert.equal(releaseCopyCorrectionPlan(job,at,true,{...patch,changes:[{...patch.changes[0],after:original+' Different.'}]}),undefined);
 const claimed=releaseCopyCorrectionPlan(job,at,true,patch);assert.equal(claimed?.copyCorrection?.followUpAt,at.toISOString());
 job.releaseFreshness=claimed;assert.equal(releaseCopyCorrectionPlan(job,at,true,patch),undefined);
});
test('a resumed production preserves the media of a rejected release even if the working files are replaced',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'daily-rejected-release-')),old=process.env.TG_ARTIFACT_DIR;
 process.env.TG_ARTIFACT_DIR=dir;
 try{
  const job=fixture();
  job.assets=await Promise.all(job.assets.map(asset=>writeArtifact(job.id,asset.name,`previous ${asset.name}`,asset.duration)));
  const receipt={...beginReleaseFreshness(job,later),status:'changed' as const,previous:{audit:job.audit!,finalReview:job.finalReview!,manifest:job.manifest!,assets:job.assets}};
  await Promise.all([archiveRejectedRelease(job.id,receipt),archiveRejectedRelease(job.id,receipt)]);
  await writeArtifact(job.id,'portrait.mp4','new portrait');
  await archiveRejectedRelease(job.id,receipt);
  const archive=path.join(dir,job.id,'release-recovery',receipt.inputSha256);
  assert.equal(await readFile(path.join(archive,'portrait.mp4'),'utf8'),'previous portrait.mp4');
  assert.deepEqual(JSON.parse(await readFile(path.join(archive,'receipt.json'),'utf8')).previous.assets,receipt.previous.assets);
 }finally{
  if(old===undefined)delete process.env.TG_ARTIFACT_DIR;else process.env.TG_ARTIFACT_DIR=old;
  await rm(dir,{recursive:true,force:true});
 }
});
test('automatic release resumes a targeted check and keeps its original media after a temporary outage',async()=>{
 const job=fixture(),report=audit(job,later),original=structuredClone(job);
 const finding={...report,passed:false,issues:['A targeted check is needed'],researchRequired:[job.research!.stories[0].id]};
 const failure=new ProviderHttpError('synthetic',503,{});
 let calls=0;
 const ports={retryInterruptedRelease:true,now:()=>later,checkpoint:persistence(job),audit:async()=>assert.fail('Expected the release audit'),
  releaseAudit:async(_r:TgJob['research'],_s:TgJob['script'],_baseline:TgJob['audit'],unresolved?:TgJob['audit'])=>{
   calls++;
   if(calls===1){assert.equal(unresolved,undefined);return finding;}
   assert.deepEqual(unresolved,finding);
   if(calls===2)throw failure;
   return report;
  }};
 await assert.rejects(completeCheckedMediaRelease(job,[],ports),error=>error===failure);
 assert.equal(job.releaseFreshness?.status,'checking');
 await completeCheckedMediaRelease(job,[],ports);
 assert.equal(calls,3);
 assert.equal(job.state,'ready');
 assert.equal(job.releaseFreshness?.attempts,1);
 assert.deepEqual(job.assets,original.assets);
});

test('the Mac worker resumes the frozen release from the targeted checkpoint without opening media production',async()=>{
 const checkedAt=new Date('2026-12-03T05:55:00Z'),at=new Date('2026-12-03T06:35:00Z');
 const {product}=parseAgentSchedule(JSON.parse(readFileSync(new URL('../../config/tg/daily-agent.json',import.meta.url),'utf8')));delete product.editorialMode; // Explicit legacy AI-review fixture.
 const job=checkedDailyFixture(checkedAt,product);
 const report=audit(job,at),finding={...report,passed:false,issues:['Un riscontro mirato è stato richiesto']};
 job.releaseFreshness={...beginReleaseFreshness(job,at),audit:finding};
 job.state='queued';job.issues=['Errore temporaneo del fornitore'];
 const original=structuredClone(job);
 assert.equal(macProductionStage(product,job,at),'release');
 const tampered=structuredClone(job);tampered.assets[0].sha256='c'.repeat(64);
 assert.equal(macProductionStage(product,tampered,at),'media');
 const forbidden=async():Promise<never>=>assert.fail('Only the pending release check should run');
 let calls=0;
 await produceTg(job,'[]',{retryInterruptedRelease:true,editorialRecovery:true,
  now:()=>at,checkpoint:persistence(job),research:forbidden,write:forbidden,audit:forbidden,reviewScript:forbidden,
  verifyPair:forbidden,editorialReady:forbidden,voice:forbidden,render:forbidden,finalReview:forbidden,
  releaseAudit:async(_research,_script,_baseline,unresolved)=>{calls++;assert.deepEqual(unresolved,finding);return report;}});
 assert.equal(calls,1);
 assert.equal(job.state,'ready',job.issues.join(' | '));
 assert.equal(job.releaseFreshness?.attempts,1);
 for(const key of ['script','audit','scriptReview','manifest','assets','finalReview'] as const)assert.deepEqual(job[key],original[key]);
 assert.doesNotThrow(()=>assertSiteReady(job,[],at));
});

test('distinct verified versions of the automatic Daily can recover after two previous release checks',async()=>{
 const checkedAt=new Date('2026-12-03T05:55:00Z'),at=new Date('2026-12-03T06:35:00Z');
 const {product}=parseAgentSchedule(JSON.parse(readFileSync(new URL('../../config/tg/daily-agent.json',import.meta.url),'utf8')));delete product.editorialMode; // Explicit legacy AI-review fixture.
 const job=checkedDailyFixture(checkedAt,product);
 job.audit=audit(job,checkedAt);
 job.finalReview!.inputSha256=finalReviewInputDigest(job);
 const priorCopy={...job,script:{...job.script!,description:'Riepilogo della versione precedente.'}};
 const prior=beginReleaseFreshness(priorCopy,checkedAt);
 job.releaseFreshness={...prior,status:'unavailable',attempts:2,copyCorrection:{scriptSha256:prior.scriptSha256,
  targets:['description'],claimedAt:checkedAt.toISOString()}};
 const earlier=structuredClone(job.releaseFreshness);
 assert.throws(()=>beginReleaseFreshness({...priorCopy,releaseFreshness:earlier},at),/già tentato/u);

 const positive=structuredClone(job),report=audit(job,at);
 const story=job.research!.stories[0],target='sentence_'+job.script!.sentences.findIndex(line=>line.storyId===story.id);
 const issue=target+': Un nuovo documento corregge una frase di questo servizio.';
 const negative={...report,passed:false,issues:[issue],checks:[{key:target,status:'unsupported' as const,
  evidence:issue,sourceUrls:[job.research!.sources.find(source=>story.sourceIds.includes(source.id))!.url]}]};
 await completeCheckedMediaRelease(job,[],{audit:async()=>negative,now:()=>at,checkpoint:persistence(job)},true);
 assert.equal(job.state,'queued',job.issues.join(' | '));
 assert.equal(job.releaseFreshness?.attempts,3);
 const plan=releaseCopyCorrectionPlan(job,at);
 assert.deepEqual(plan?.copyCorrection.targets,[target]);
 assert.equal(plan?.copyCorrection.scriptSha256,scriptDigest(job.script!));

 await completeCheckedMediaRelease(positive,[],{audit:async()=>report,now:()=>at,checkpoint:persistence(positive)});
 assert.equal(positive.state,'ready',positive.issues.join(' | '));
 assert.equal(positive.releaseFreshness?.attempts,3);
 assert.equal(positive.releaseFreshness?.copyCorrection,undefined);
 assert.doesNotThrow(()=>assertSiteReady(positive,[],at));
});

test('transport can renew an expired positive release receipt without consuming another editorial correction',async()=>{
 const job=fixture(),start=audit(job,later);
 const ports={audit:async()=>start,now:()=>later,checkpoint:persistence(job)};
 await completeCheckedMediaRelease(job,[],ports);
 const prior=structuredClone(job.releaseFreshness!),laterAgain=new Date(later.getTime()+6*60_000);
 const assets=structuredClone(job.assets),refreshed=audit(job,laterAgain);
 assert.equal(publicationAuditIsCurrent(job,laterAgain),false);
 await completeCheckedMediaRelease(job,[],{...ports,retryInterruptedRelease:true,now:()=>laterAgain,audit:async()=>refreshed});
 assert.equal(job.state,'ready');
 assert.equal(job.releaseFreshness?.status,'passed');
 assert.equal(job.releaseFreshness?.attempts,prior.attempts);
 assert.equal(job.releaseFreshness?.startedAt,laterAgain.toISOString());
 assert.deepEqual(job.assets,assets);
});

test('the Mac retries release A on the same package if live evidence expires during review',async()=>{
 const checkedAt=new Date('2026-12-04T05:55:00Z'),at=new Date('2026-12-04T06:35:00Z');
 const {product}=parseAgentSchedule(JSON.parse(readFileSync(new URL('../../config/tg/daily-agent.json',import.meta.url),'utf8')));delete product.editorialMode; // Explicit legacy AI-review fixture.
 const job=checkedDailyFixture(checkedAt,product);
 job.audit=audit(job,checkedAt);
 job.finalReview!.inputSha256=finalReviewInputDigest(job);
 job.state='reviewing';
 const original=structuredClone(job);
 const forbidden=async():Promise<never>=>assert.fail('Only release A should run');
 let clock=at,calls=0;
 const ports={retryInterruptedRelease:true,editorialRecovery:true,
  now:()=>clock,checkpoint:persistence(job),research:forbidden,write:forbidden,audit:forbidden,reviewScript:forbidden,
  verifyPair:forbidden,editorialReady:forbidden,voice:forbidden,render:forbidden,finalReview:forbidden,
  releaseAudit:async()=>{
   const report=audit(job,clock);
   if(++calls===1)clock=new Date(at.getTime()+VERIFICATION_EVIDENCE_MAX_AGE_MS+1);
   return report;
  }};
 await assert.rejects(produceTg(job,'[]',ports),error=>{
  assert.deepEqual(classifyProviderFailure(error),{kind:'transient',retryable:true,code:'daily_verification_evidence_expired'});
  return true;
 });
 assert.equal(job.state,'reviewing');
 assert.equal(job.releaseFreshness?.status,'checking');
 assert.equal(structuredClone(job.releaseFreshness)?.audit,undefined);
 assert.equal(job.approvedAt,undefined);
 assert.equal(publicationAuditIsCurrent(job,clock),false);

 // The worker records the temporary failure as queued; the next tick uses the frozen release route.
 job.state='queued';job.issues=['Le evidenze sono scadute mentre il controllo A era in corso'];
 assert.equal(macProductionStage(product,job,clock),'release');
 await produceTg(job,'[]',ports);
 assert.equal(calls,2);
 assert.equal(job.state,'ready',job.issues.join(' | '));
 assert.equal(job.releaseFreshness?.attempts,1);
 assert.equal(job.releaseFreshness?.audit?.checkedAt,clock.toISOString());
 for(const key of ['script','audit','scriptReview','manifest','assets','finalReview'] as const)assert.deepEqual(job[key],original[key]);
 assert.doesNotThrow(()=>assertSiteReady(job,[],clock));
});

test('a provider billing error is recorded precisely without an invented video failure, retry or raw provider payload',async()=>{
 const job=fixture();let calls=0;await completeCheckedMediaRelease(job,[],{audit:async()=>{calls++;throw new ProviderHttpError('synthetic',429,{error:{code:'insufficient_quota',message:'private mock provider detail'}})},now:()=>later,checkpoint:persistence(job)});
 assert.equal(calls,1);assert.equal(job.releaseFreshness?.failure?.kind,'credits_exhausted');assert.match(job.issues[0],/credits_exhausted, HTTP 429/u);assert.doesNotMatch(job.issues[0],/private mock|video/u);assert.equal(finalReviewIsBound(job,later),true);
});

test('a proved story keeps its narration when a display field is wrong, with independent review after each useful correction',async()=>{
 const at=new Date('2026-12-04T06:35:00Z');
 const {product}=parseAgentSchedule(JSON.parse(readFileSync(new URL('../../config/tg/daily-agent.json',import.meta.url),'utf8')));delete product.editorialMode; // Explicit legacy AI-review fixture.
 const job=checkedDailyFixture(at,product),story=job.research!.stories[0];
 const expected='La commissione ha approvato la proposta per le famiglie.';
 job.script!.cards=[{storyId:story.id,context:'La nuova misura è già in vigore.',change:'Il pagamento arriverà il 6 dicembre.'}];
 job.script!.headlines=[{storyId:story.id,title:'La nuova misura è già legge'}];
 const line=job.script!.sentences.find(sentence=>sentence.storyId===story.id)!;
 line.text=expected+' '+line.text;
 const before=structuredClone(job.script!);
 const source=job.research!.sources.find(s=>story.sourceIds.includes(s.id))!.url;
 job.audit=audit(job,at);
 job.scriptReview=scriptReviewFixture(product,job.date,job.research!,job.script!,at);
 const confirmed=job.script!.sentences.flatMap((sentence,index)=>sentence.storyId===story.id?[{key:`sentence_${index}`,status:'supported' as const,evidence:'',sourceUrls:[source]}]:[]);
 job.audit={...job.audit,passed:false,checks:[...confirmed,{key:'headline_0',status:'unsupported',sourceUrls:[source],evidence:'Il titolo presenta una proposta come legge.'},
  {key:'context_0',status:'unsupported',sourceUrls:[source],evidence:'La scheda presenta una proposta come vigente.'},
  {key:'change_0',status:'unverifiable',sourceUrls:[],evidence:'La data del pagamento non risulta dalle fonti.'}],
 issues:['headline_0: Il titolo presenta una proposta come legge.','context_0: La scheda presenta una proposta come vigente.','change_0: La data del pagamento non risulta dalle fonti.']};
 const failedSpoken=structuredClone(job);
 failedSpoken.audit!.checks![0].status='unsupported';
 assert.deepEqual(boundLocalCopyChanges(failedSpoken),[],'A negative spoken fact cannot be repaired by erasing the card');
 const stale=structuredClone(job);stale.audit!.freshness!.checks[0].status='stale';
 assert.deepEqual(boundLocalCopyChanges(stale),[]);
 const pending=structuredClone(job);pending.audit!.researchRequired=[story.id];
 assert.ok(!boundLocalCopyChanges(pending).some(change=>change.target==='headline_0'));

 const earlier='a'.repeat(64),ordinary=async():Promise<never>=>assert.fail('Only the local copies and reviews should run');
 job.editorialRecovery={...recoveryState(job),patchRequests:2,invalidPatches:2,decisions:[1,2].map(()=>({at:at.toISOString(),action:'invalid-patch',reason:'Previous copy',beforeSha256:earlier}))};
 let reviewed=0,patches=0;
 await produceTg(job,'[]',{editorialRecovery:true,editorialOnly:true,now:()=>at,checkpoint:persistence(job),
  research:ordinary,write:ordinary,audit:ordinary,reviewScript:ordinary,voice:ordinary,render:ordinary,editorialReady:async()=>{},
  verifyPair:async(research,script)=>{
   reviewed++;
   assert.equal(script.headlines![0].title,expected);
   assert.equal(script.cards![0].context,expected);
   assert.equal(script.cards![0].change,'');
   assert.deepEqual(script.sentences,before.sentences);
   const next={audit:audit({...job,research,script},at),scriptReview:scriptReviewFixture(product,job.date,research,script,at)};
   if(reviewed===1){next.scriptReview.passed=false;next.scriptReview.issues=['description: Rendere esplicito il soggetto del riepilogo.'];}
   return next;
  },
  patch:async(_research,script,issues)=>{
   patches++;
   assert.match(issues[0],/^description:/u);
   if(patches===1)throw new TgPatchValidationError('Testo restituito identico');
   return {...script,description:'La commissione ha approvato la proposta per le famiglie. Seguono gli altri aggiornamenti verificati.'};
  }});
 assert.equal(job.state,'editorial_ready',job.issues.join(' | '));
 assert.equal(reviewed,2);
 assert.equal(patches,2);
 assert.equal(job.editorialRecovery!.invalidPatches,3);
 assert.equal(job.editorialRecovery!.patchRequests,4);
 assert.equal(job.audit?.passed,true);
 assert.equal(job.scriptReview?.passed,true);
 assert.deepEqual(job.research!.stories.map(item=>item.id),[...new Set(before.sentences.map(item=>item.storyId).filter(id=>!['intro','outro'].includes(id)))]);
});

test('a useful description patch survives an untouched card, while a wholly unchanged response still fails',async t=>{
 const at=new Date('2026-12-04T06:35:00Z');
 const {product}=parseAgentSchedule(JSON.parse(readFileSync(new URL('../../config/tg/daily-agent.json',import.meta.url),'utf8')));delete product.editorialMode; // Explicit legacy AI-review fixture.
 const job=checkedDailyFixture(at,product),script=job.script!;
 script.cards=[{storyId:job.research!.stories[0].id,context:'La commissione ha adottato la misura.',change:''}];
 for(const [key,value] of Object.entries({PODCAST_AI_ENABLED:'true',TG_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-fixture-key'})){
  const previous=process.env[key];process.env[key]=value;
  t.after(()=>{if(previous===undefined)delete process.env[key];else process.env[key]=previous;});
 }
 const corrected='La commissione ha approvato una proposta per le famiglie.';
 let calls=0;
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{
  calls++;
  const input=JSON.parse(JSON.parse(String(init?.body)).input);
  assert.deepEqual(input.targets.map((target:{target:string})=>target.target),['description','context_0']);
  const changes=[{target:'description',after:calls===1?corrected:script.description},
   {target:'context_0',after:' '+script.cards![0].context+' '}];
  return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({baseSha256:scriptDigest(script),changes})}]}]});
 });
 const run=()=>patchEdition(product,job.research!,script,['description: Il testo confonde proposta e decisione.','context_0: La scheda va verificata.'],AbortSignal.timeout(5000),job.date);
 const result=await run();
 assert.equal(result.description,corrected);
 assert.deepEqual(result.sentences,script.sentences);
 assert.deepEqual(result.cards,script.cards);
 assert.notEqual(scriptDigest(result),job.audit!.scriptSha256);
 await assert.rejects(run(),/senza modifiche effettive/u);
});

test('a refreshed release uploads idempotently and cannot accept a different receipt, old timestamp or altered media',async()=>{
 const root=await mkdtemp(path.join(tmpdir(),'daily-release-fresh-')),old=process.env.TG_ARTIFACT_DIR;process.env.TG_ARTIFACT_DIR=path.join(root,'private');
 try{
  const job=fixture(),dir=path.join(process.env.TG_ARTIFACT_DIR,job.id);await mkdir(dir,{recursive:true});
  for(const asset of job.assets){const data=Buffer.from('synthetic '+asset.name);await writeFile(path.join(dir,asset.name),data);asset.bytes=data.length;asset.sha256=createHash('sha256').update(data).digest('hex');}job.finalReview=final(job,initial);
  let calls=0;await completeCheckedMediaRelease(job,[],{audit:async()=>{calls++;return audit(job,later)},now:()=>later,checkpoint:persistence(job)});
  const a=await publishEditionToSite(job,path.join(root,'public'),[],later,async()=>{}),b=await publishEditionToSite(job,path.join(root,'public'),[],new Date(later.getTime()+1000),async()=>{});assert.deepEqual(a,b);assert.equal(calls,1);
  for(const mutate of[(j:TgJob)=>{j.releaseFreshness!.audit!.checkedAt=initial.toISOString()},(j:TgJob)=>{j.releaseFreshness!.inputSha256='c'.repeat(64)},(j:TgJob)=>{j.assets[0].sha256='d'.repeat(64)}]){const changed=structuredClone(job);mutate(changed);assert.throws(()=>assertSiteReady(changed,[],later));assert.equal(approvalIsBound(changed,{},later),false);}
 }finally{if(old===undefined)delete process.env.TG_ARTIFACT_DIR;else process.env.TG_ARTIFACT_DIR=old;await rm(root,{recursive:true,force:true});}
});
