import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reviewFixture,scriptReviewFixture } from './fixtures';
import { finalReviewInputDigest, finalReviewIsBound, mediaCheckIssues, validateFinalReview } from '../../src/lib/tg/final-review-policy';
import { createAiApproval, approvalIsBound, auditIsBound } from '../../src/lib/tg/review';
import { mediaCommand, measurePcm, reviewSampleTimes } from '../../src/lib/tg/final-review-media';
import { classifyProviderFailure } from '../../src/lib/podcast/provider-failure';
import { produceTg } from '../../src/lib/tg/pipeline';
import { scriptDigest } from '../../src/lib/tg/editorial';
import { tgSpeechPlan } from '../../src/lib/tg/speech-plan';
import type { TgFinalReview, TgJob, TgManifest, TgState } from '../../src/lib/tg/types';
import {freshnessIsCurrent} from '../../src/lib/tg/freshness';
const now=new Date('2026-10-20T18:50:00Z');
const env={TG_IT_YOUTUBE_CHANNEL_ID:'fixture-channel'};
test('a media command deadline stays retryable while cancellation and decode errors stop inspection',async()=>{
 const pending=['-e','setTimeout(()=>{},1000)'];
 await assert.rejects(mediaCommand(process.execPath,pending,AbortSignal.timeout(20)),error=>{
  assert.deepEqual(classifyProviderFailure(error),{kind:'timeout',retryable:true});
  return true;
 });
 await assert.rejects(mediaCommand(process.execPath,pending,AbortSignal.abort()),error=>{
  assert.deepEqual(classifyProviderFailure(error),{kind:'cancelled',retryable:false});
  return true;
 });
 await assert.rejects(mediaCommand(process.execPath,['-e','process.exit(1)'],AbortSignal.timeout(5000)),/file non decodificabile/u);
});
function automaticJob(){const job=reviewFixture(now);job.product={...job.product,automatic:true,publishTime:'19:15',platforms:['youtube']};job.scriptReview=scriptReviewFixture(job.product,job.date,job.research!,job.script!,now);job.manifest={version:1,product:job.product,date:job.date,seconds:job.product.seconds,stories:[],sources:job.research!.sources,cues:job.script!.sentences.map((s,i)=>({...s,start:i*10,end:i*10+9}))};return job;}
function finalReview(job:TgJob):TgFinalReview{return {version:1,checkedAt:now.toISOString(),inputSha256:finalReviewInputDigest(job),model:'fixture-reviewer',passed:true,
 checks:{visual:true,headlines:true,captions:true,emotion:true,publication:true},issues:[],summary:'Controllo sintetico dei fotogrammi campionati; audio misurato.',
 media:([{format:'landscape',width:1920,height:1080},{format:'portrait',width:1080,height:1920}] as const).map(m=>({...m,seconds:job.product.seconds,rms:.1,peak:.8,clippedRatio:0,leadingSilence:.2,trailingSilence:2})),
 samples: ['landscape','portrait'].flatMap(format=>[1,90,177].map(at=>({format:format as 'landscape'|'portrait',at}))) };}
test('AI approval binds the actual report, media, destinations and schedule without human attestations',()=>{
 const job=automaticJob();job.finalReview=finalReview(job);const approval=createAiApproval(job,now,env),ready={...job,...approval,state:'ready' as const};
 assert.equal(approval.review.mode,'ai');assert.equal(approval.review.checks.facts,undefined);assert.equal(approval.publicationPlan.scheduledAt,'2026-10-20T19:15:00.000Z');
 assert.equal(approvalIsBound(ready,env,now),true);
 const changed=structuredClone(ready);changed.assets[0].sha256='c'.repeat(64);assert.equal(approvalIsBound(changed,env,now),false);
 assert.equal(approvalIsBound(ready,{TG_IT_YOUTUBE_CHANNEL_ID:'different'},now),false);
 const changedReport=structuredClone(ready);changedReport.finalReview!.checks.visual=false;assert.equal(approvalIsBound(changedReport,env,now),false);
});
test('failed, stale, altered or incomplete final evidence never approves; no destination or late release stops too',()=>{
 for(const mutation of [(j:TgJob)=>{j.finalReview!.passed=false;},(j:TgJob)=>{j.finalReview!.checkedAt='2026-10-19T00:00:00Z';},(j:TgJob)=>{j.finalReview!.samples=[];},(j:TgJob)=>{j.finalReview!.media[0].rms=0;},(j:TgJob)=>{j.script!.title='Changed';}]){
  const job=automaticJob();job.finalReview=finalReview(job);mutation(job);assert.throws(()=>createAiApproval(job,now,env));
 }
 const job=automaticJob();job.finalReview=finalReview(job);assert.throws(()=>createAiApproval(job,now,{}));assert.throws(()=>createAiApproval(job,new Date('2026-10-20T19:46:00Z'),env),/Finestra/);
 assert.equal(finalReviewIsBound({...job,finalReview:undefined},now),false);
});
test('local quality gate rejects silence, clipping, wrong dimensions and excessive tail silence',()=>{
 const report=finalReview(automaticJob());assert.deepEqual(mediaCheckIssues(report.media,180),[]);
 for(const update of [{rms:0},{clippedRatio:.5},{width:640},{seconds:179},{trailingSilence:12},{peak:NaN}]){const changed=structuredClone(report.media);Object.assign(changed[0],update);assert.ok(mediaCheckIssues(changed,180).length);}
 const silent=measurePcm(Buffer.alloc(32000));assert.equal(silent.rms,0);assert.equal(silent.leadingSilence,1);
 const tone=Buffer.alloc(32000);for(let i=0;i<16000;i++)tone.writeInt16LE(Math.round(Math.sin(i*.1)*10000),i*2);assert.ok(measurePcm(tone).rms>.2);
});
test('an inconclusive or malformed reviewer response fails closed',()=>{
 assert.throws(()=>validateFinalReview({passed:true,checks:{},issues:[],summary:'Ok'}));
 const raw={checks:{visual:true,headlines:true,captions:false,emotion:true,publication:true},issues:[],summary:'Sottotitoli da verificare'};
 assert.equal(validateFinalReview(raw).passed,false);assert.ok(validateFinalReview(raw).issues.length);
});
test('automatic production uses a separate final reviewer and stops on a negative verdict or missing port',async()=>{
 const old=process.env.TG_IT_YOUTUBE_CHANNEL_ID;process.env.TG_IT_YOUTUBE_CHANNEL_ID=env.TG_IT_YOUTUBE_CHANNEL_ID;
 try{for(const verdict of ['pass','fail','missing'] as const){
  const job=automaticJob(),states:TgState[]=[],saved:Partial<TgJob>[]=[];
  const manifest:TgManifest={version:1,product:job.product,date:job.date,seconds:180,speech:tgSpeechPlan(job.product),stories:[],sources:job.research!.sources,cues:job.script!.sentences.map((s,i)=>({...s,start:i*10,end:i*10+9}))};
  job.manifest=manifest;job.state='queued';job.audit!.scriptSha256=scriptDigest(job.script!);
  await produceTg(job,'',{research:async()=>job.research!,write:async()=>job.script!,reviewScript:async()=>job.scriptReview!,audit:async()=>job.audit!,voice:async()=>manifest,render:async()=>job.assets,
   ...(verdict!=='missing'?{finalReview:async(candidate:TgJob)=>{const report=finalReview(candidate);if(verdict==='fail'){report.passed=false;report.checks.visual=false;report.issues=['Mano sovrapposta al volto'];}return report;}}:{}),now:()=>now,
   checkpoint:async(state,data)=>{states.push(state);saved.push(data);}});
  assert.ok(states.includes('reviewing'));assert.equal(states.at(-1),verdict==='pass'?'ready':'blocked');
  assert.equal(saved.at(-1)?.review?.mode,verdict==='pass'?'ai':undefined);assert.equal(states.includes('needs_review'),false);
  assert.ok(reviewSampleTimes(job).length>=3);
 }}finally{if(old===undefined)delete process.env.TG_IT_YOUTUBE_CHANNEL_ID;else process.env.TG_IT_YOUTUBE_CHANNEL_ID=old;}
});

test('Mac manual media review preserves both rendered videos and the existing final report without approving distribution',async()=>{
 const job=automaticJob(),states:TgState[]=[],saved:Partial<TgJob>[]=[];let reviews=0,renders=0,voices=0;
 const manifest=job.manifest!;manifest.speech=tgSpeechPlan(job.product);job.state='queued';job.audit!.scriptSha256=scriptDigest(job.script!);
 await produceTg(job,'',{manualMediaReview:true,research:async()=>{assert.fail('No repeated research');},write:async()=>{assert.fail('No repeated writer');},reviewScript:async()=>job.scriptReview!,audit:async()=>job.audit!,
  voice:async()=>{voices++;return manifest;},render:async()=>{renders++;return job.assets;},finalReview:async(candidate:TgJob)=>{reviews++;return finalReview(candidate);},now:()=>now,
  checkpoint:async(state,data)=>{states.push(state);saved.push(data);}});
 assert.equal(renders,1);assert.equal(voices,0,'Already completed common audio is reused');assert.equal(reviews,1,'Only the already-existing final review');
 assert.equal(states.at(-1),'needs_review');assert.equal(states.includes('ready'),false);assert.equal(saved.at(-1)?.approvedAt,undefined);assert.equal(saved.at(-1)?.review,undefined);assert.equal(saved.at(-1)?.publicationPlan,undefined);
 const media=saved.find(s=>s.assets);assert.ok(media?.assets?.some(a=>a.name==='landscape.mp4'));assert.ok(media?.assets?.some(a=>a.name==='portrait.mp4'));assert.ok(saved.some(s=>s.finalReview?.passed));
});

test('successful media retry archives the old technical issue before final review and retains a new negative verdict',async()=>{
 const job=automaticJob(),saved:Partial<TgJob>[]=[],states:TgState[]=[];
 job.state='queued';job.attempts=2;job.issues=['browserType.launch: missing executable'];
 job.manifest!.speech=tgSpeechPlan(job.product);job.audit!.scriptSha256=scriptDigest(job.script!);
 let reviews=0;
 await produceTg(job,'',{manualMediaReview:true,research:async()=>{assert.fail('No new research');},write:async()=>{assert.fail('No new writer');},audit:async()=>job.audit!,reviewScript:async()=>job.scriptReview!,
  voice:async()=>{assert.fail('Paid voice must be reused');},render:async()=>job.assets,now:()=>now,
  finalReview:async candidate=>{reviews++;assert.equal(auditIsBound(candidate,now),true,'Recovered browser error cannot invalidate bound positive A/B');assert.deepEqual(candidate.issues,[]);const report=finalReview(candidate);return {...report,passed:false,checks:{...report.checks,captions:false},issues:['Subtitles need verification']};},
  checkpoint:async(state,data)=>{states.push(state);saved.push(data);}});
 assert.equal(reviews,1);assert.equal(states.at(-1),'needs_review');
 assert.deepEqual(saved.at(-1)?.issues,['Subtitles need verification'],'A new failed final check must remain visible');
 assert.equal(states.includes('ready'),false);assert.equal(saved.at(-1)?.approvedAt,undefined);
 assert.ok(saved.some(s=>s.assets&&s.issues?.length===0),'Resolved technical issue is cleared only after successful render and bound A/B');
});

test('automatic media can finish twenty minutes after valid A/B without renewing receipts or granting release',async()=>{
 const job=automaticJob();job.product.textReviewMode='ai';job.state='queued';
 const manifest=job.manifest!;manifest.speech=tgSpeechPlan(job.product);
 job.audit!.freshness!.evidenceRetrievedAt=Object.fromEntries(job.research!.stories.map(s=>[s.id,now.toISOString()]));
 // B's bound input includes the final product configuration.
 job.scriptReview=scriptReviewFixture(job.product,job.date,job.research!,job.script!,now);
 let clock=now,reviews=0,renders=0;const states:TgState[]=[],saved:Partial<TgJob>[]=[];
 const evidence=structuredClone(job.audit!.freshness);
 await produceTg(job,'',{manualMediaReview:true,research:async()=>assert.fail('No repeat collection'),write:async()=>assert.fail('No rewrite'),
  audit:async()=>assert.fail('No repeat A'),reviewScript:async()=>assert.fail('No repeat B'),voice:async()=>assert.fail('Reuse completed audio'),
  render:async()=>{renders++;clock=new Date(now.getTime()+20*60000);assert.equal(freshnessIsCurrent(job,clock),false);return job.assets;},
  finalReview:async candidate=>{reviews++;assert.equal(auditIsBound(candidate,clock),true);return {...finalReview(candidate),checkedAt:clock.toISOString()};},
  now:()=>clock,checkpoint:async(state,data)=>{states.push(state);saved.push(data);}});
 assert.equal(renders,1);assert.equal(reviews,1);assert.equal(states.at(-1),'needs_review');
 assert.ok(saved.some(s=>s.assets?.some(a=>a.name==='landscape.mp4')&&s.assets.some(a=>a.name==='portrait.mp4')));
 assert.deepEqual(job.audit!.freshness,evidence,'original proof times stay untouched');
 assert.equal(saved.at(-1)?.approvedAt,undefined);assert.equal(saved.at(-1)?.publicationPlan,undefined);
 const candidate={...job,finalReview:{...finalReview(job),checkedAt:clock.toISOString()}};
 assert.throws(()=>createAiApproval(candidate,clock,env),'public release retains current-freshness requirements');
});

test('a media render changing text, evidence or A/B cannot use the previous verdict',async()=>{
 for(const change of ['text','source','A','B'] as const){
  const job=automaticJob();job.state='queued';job.product.textReviewMode='ai';
  job.scriptReview=scriptReviewFixture(job.product,job.date,job.research!,job.script!,now);
  job.manifest!.speech=tgSpeechPlan(job.product);const states:TgState[]=[];let reviews=0;
  await produceTg(job,'',{manualMediaReview:true,research:async()=>job.research!,write:async()=>assert.fail('No rewrite'),
   audit:async()=>assert.fail('No unexpected A'),reviewScript:async()=>assert.fail('No unexpected B'),voice:async()=>assert.fail('No TTS'),
   render:async()=>{if(change==='text')job.script!.sentences[0].text+=' Changed after A/B.';
    if(change==='source')job.research!.sources[0].evidence+=' Changed after A/B.';
    if(change==='A')job.audit!.passed=false;if(change==='B')job.scriptReview!.passed=false;return job.assets;},
   finalReview:async candidate=>{reviews++;return finalReview(candidate);},now:()=>now,checkpoint:async state=>{states.push(state);}});
  assert.equal(states.at(-1),'blocked',change);assert.equal(reviews,0,change);
 }
});
