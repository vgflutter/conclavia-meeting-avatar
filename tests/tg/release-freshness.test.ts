import assert from 'node:assert/strict';
import {test} from 'node:test';
import {reviewFixture,scriptReviewFixture} from './fixtures';
import {freshnessFixture} from './freshness-fixture';
import {scriptDigest} from '../../src/lib/tg/editorial';
import {completeCheckedMediaRelease,produceTg} from '../../src/lib/tg/pipeline';
import {finalPublicationCanBeRechecked,finalReviewInputDigest,finalReviewIsBound} from '../../src/lib/tg/final-review-policy';
import {reviewFinalVideo} from '../../src/lib/tg/final-review';
import {publicationCopy} from '../../src/lib/tg/presentation';
import {publicationAuditIsCurrent,auditIsBound,approvalIsBound} from '../../src/lib/tg/review';
import {releaseAuditCandidate,beginReleaseFreshness,releaseContentChanged,releaseCopyCorrectionPlan} from '../../src/lib/tg/release-freshness';
import {extractKnownArticle} from '../../src/lib/tg/article-retrieval';
import {assertSiteReady} from '../../src/lib/tg/site-publication';
import {canResumeEditorial,patchRequestTargets} from '../../src/lib/tg/editorial-patch';
import {mkdtemp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import {parseAgentSchedule} from '../../src/lib/tg/agent-schedule';
import {checkedDailyFixture} from './editorial-fixture';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {ProviderHttpError} from '../../src/lib/podcast/provider-failure';
import {EditorialBudgetError} from '../../src/lib/tg/consumption';
import {publishEditionToSite} from '../../src/lib/tg/site-publication';
import {tgSpeechPlan} from '../../src/lib/tg/speech-plan';
import {archiveRejectedRelease,writeArtifact} from '../../src/lib/tg/artifacts';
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
test('a thirty-minute production renews only release currentness and retains the exact A/B, script, hash and media',async()=>{
 const job=fixture(),original=structuredClone(job),calls={writer:0,B:0,voice:0,render:0,video:0,currentness:0};let clock=initial;
 await produceTg(job,'[]',{research:async()=>assert.fail('No collection'),write:async()=>{calls.writer++;throw Error('No writer')},audit:async()=>{calls.currentness++;return audit(job,clock)},reviewScript:async()=>{calls.B++;throw Error('No B')},voice:async()=>{calls.voice++;throw Error('No voice')},render:async()=>{calls.render++;clock=later;return original.assets},finalReview:async j=>{calls.video++;return final(j,clock)},now:()=>clock,checkpoint:persistence(job)});
 assert.equal(job.state,'ready');assert.deepEqual(calls,{writer:0,B:0,voice:0,render:1,video:1,currentness:1});
 for(const key of ['script','audit','scriptReview','assets','manifest'] as const)assert.deepEqual(job[key],original[key]);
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
 const {product}=parseAgentSchedule(JSON.parse(readFileSync(new URL('../../config/tg/daily-agent.json',import.meta.url),'utf8')));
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
 const {product}=parseAgentSchedule(JSON.parse(readFileSync(new URL('../../config/tg/daily-agent.json',import.meta.url),'utf8')));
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
test('a publication-only finding can get a new verdict on the same media with footer and editorial summary distinguished',async t=>{
 const now=new Date('2026-11-25T12:10:00Z');
 const {product}=parseAgentSchedule(JSON.parse(readFileSync(new URL('../../config/tg/daily-agent.json',import.meta.url),'utf8')));
 const keys=['TG_AUTOMATIC_REVIEW_ENABLED','TG_AI_ENABLED','PODCAST_AI_ENABLED','OPENAI_API_KEY'];
 const values=keys.map(key=>process.env[key]);
 Object.assign(process.env,Object.fromEntries(keys.map(key=>[key,key==='OPENAI_API_KEY'?'synthetic-only':'true'])));
 t.after(()=>keys.forEach((key,i)=>{if(values[i]===undefined)delete process.env[key];else process.env[key]=values[i];}));
 t.mock.timers.enable({apis:['Date'],now:now.getTime()});
 for(const verdict of ['passed','failed'] as const){
  const job=checkedDailyFixture(now,product),technical=structuredClone(job.finalReview!);
  job.state='blocked';job.attempts=7;
  job.finalReview!.passed=false;job.finalReview!.checks.publication=false;
  job.finalReview!.assessments!.publication={status:'failed',findings:['The application AI disclosure is part of the rendered description.']};
  job.finalReview!.issues=job.finalReview!.assessments!.publication.findings.map(finding=>`publication: ${finding}`);
  const altered=structuredClone(job);altered.assets[0].sha256='f'.repeat(64);
  assert.equal(finalPublicationCanBeRechecked(altered,now),false);
  assert.equal(finalPublicationCanBeRechecked(job,now),true);
  assert.equal(finalReviewIsBound(job,now),false);
  const original=structuredClone(job),forbidden=async():Promise<never>=>assert.fail('Existing script, factual receipts and media are frozen');
  let calls=0;
  await produceTg(job,'[]',{checkedMediaReleaseOnly:true,recheckFinalVideo:true,research:forbidden,write:forbidden,audit:forbidden,reviewScript:forbidden,voice:forbidden,render:forbidden,now:()=>now,checkpoint:persistence(job),
   finalReview:candidate=>reviewFinalVideo(candidate,AbortSignal.timeout(1000),{
    inspect:async()=>({media:technical.media,captions:technical.captions,frames:technical.samples.map(sample=>({...sample,data:'synthetic'}))}),
    fetch:async(_url,init)=>{
     calls++;
     const request=JSON.parse(String(init?.body)),input=JSON.parse(request.input[0].content[0].text);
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
test('assisted release follow-up only permits the exact disputed suffix on its actual segment',()=>{
 const at=new Date('2026-11-26T09:00:00Z');
 const {product}=parseAgentSchedule(JSON.parse(readFileSync(new URL('../../config/tg/daily-agent.json',import.meta.url),'utf8')));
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
  await archiveRejectedRelease(job.id,receipt);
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
test('a provider billing error is recorded precisely without an invented video failure, retry or raw provider payload',async()=>{
 const job=fixture();let calls=0;await completeCheckedMediaRelease(job,[],{audit:async()=>{calls++;throw new ProviderHttpError('synthetic',429,{error:{code:'insufficient_quota',message:'private mock provider detail'}})},now:()=>later,checkpoint:persistence(job)});
 assert.equal(calls,1);assert.equal(job.releaseFreshness?.failure?.kind,'credits_exhausted');assert.match(job.issues[0],/credits_exhausted, HTTP 429/u);assert.doesNotMatch(job.issues[0],/private mock|video/u);assert.equal(finalReviewIsBound(job,later),true);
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
