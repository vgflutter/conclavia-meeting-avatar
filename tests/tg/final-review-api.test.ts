import assert from 'node:assert/strict';
import { test } from 'node:test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import { reviewFinalVideo } from '../../src/lib/tg/final-review';
import {reconcileRenderedCaptions} from '../../src/lib/tg/final-review-media';
import {jobDirectory,writeArtifact} from '../../src/lib/tg/artifacts';
import { reviewFixture,scriptReviewFixture } from './fixtures';
import {checkedDailyFixture} from './editorial-fixture';
import {parseAgentSchedule} from '../../src/lib/tg/agent-schedule';
import {captionsVtt,inspectCaptionText} from '../../src/lib/tg/timeline';
import {scriptDigest} from '../../src/lib/tg/editorial';
import { finalReviewIsBound } from '../../src/lib/tg/final-review-policy';
import {withProviderTelemetry,type ProviderObservation} from '../../src/lib/podcast/provider-telemetry';
import {dailyOpenAiRetry} from '../../src/lib/tg/technical-retry';
import type { TgFinalAssessment,TgJob } from '../../src/lib/tg/types';
function fixture():TgJob{
 const job=reviewFixture();job.product.automatic=true;job.scriptReview=scriptReviewFixture(job.product,job.date,job.research!,job.script!);
 job.manifest={version:1,product:job.product,date:job.date,seconds:180,stories:[],sources:job.research!.sources,cues:job.script!.sentences.map((s,i)=>({...s,start:i*10,end:i*10+9}))};return job;
}

test('a resumed render restores a missing measured WebVTT and recognizes an interrupted write',async t=>{
 const root=await mkdtemp(path.join(tmpdir(),'daily-caption-repair-'));
 const previous=process.env.TG_ARTIFACT_DIR;
 process.env.TG_ARTIFACT_DIR=root;
 t.after(async()=>{
  if(previous===undefined)delete process.env.TG_ARTIFACT_DIR;else process.env.TG_ARTIFACT_DIR=previous;
  await rm(root,{recursive:true,force:true});
 });
 const {product}=parseAgentSchedule(JSON.parse(readFileSync(new URL('../../config/tg/daily-agent.json',import.meta.url),'utf8')));delete product.editorialMode; // Explicit legacy AI-review fixture.
 const job=checkedDailyFixture(new Date('2026-12-03T08:00:00Z'),product),manifest=job.manifest!;
 const comparison=manifest.cues[1];
 comparison.text='milioni di clienti, la spesa dell’utente tipo è aumentata dell’1,2% rispetto a ottobre.';
 job.script!.sentences[1].text=comparison.text;
 const limits=[[0,.88],[.96,1.04],[1.28,1.96],[2,2.08],[2.16,2.4],[2.427,2.88],[3.04,3.2],[3.36,3.387],[3.413,3.92],[3.96,4.8],[4.84,6],[6.08,6.16],[6.24,6.47]];
 const words=manifest.cues.flatMap(cue=>{
  const tokens=cue.text.split(' '),duration=cue.end-cue.start,step=duration/tokens.length;
  return tokens.map((text,index)=>({text,
   start:cue.start+(cue===comparison?limits[index][0]*duration/6.47:index*step),
   end:cue.start+(cue===comparison?limits[index][1]*duration/6.47:(index+1)*step)}));
 });
 const original=captionsVtt({...manifest,date:'2026-12-02'},words),expected=captionsVtt(manifest,words);
 assert.notEqual(original,expected);
 const sha=(text:string)=>createHash('sha256').update(text).digest('hex');
 const saved=await writeArtifact(job.id,'captions.vtt',original);
 const video=await writeArtifact(job.id,'portrait.mp4','existing encoded media');
 job.assets=[saved,video];
 const directory=jobDirectory(job.id),timingFile=path.join(directory,'word-timings.json'),captionFile=path.join(directory,'captions.vtt');
 const timing=JSON.stringify({version:1,words,sources:['elevenlabs-native-characters']});
 await writeFile(timingFile,timing);
 await writeFile(path.join(directory,'render-profile.json'),JSON.stringify({version:1,state:'video-rendered',manifestSha256:sha(JSON.stringify(manifest)),wordTimingsSha256:sha(JSON.stringify(words))}));
 job.finalReview!.captions={...job.finalReview!.captions!,timingSha256:sha(timing),vttSha256:saved.sha256};
 const signal=new AbortController().signal,repaired=await reconcileRenderedCaptions(job,signal);
 assert.equal(repaired.sha256,sha(expected));
 assert.equal(await readFile(path.join(directory,'captions.vtt'),'utf8'),expected);
 assert.equal(await readFile(path.join(directory,'portrait.mp4'),'utf8'),'existing encoded media');
 assert.equal(await readFile(timingFile,'utf8'),timing);
 assert.deepEqual(await reconcileRenderedCaptions(job,signal),repaired,'Same result with the original database asset after an interrupted promotion');
 const wrongCaption={...job,assets:[{...saved,sha256:'f'.repeat(64)},video]};
 await assert.rejects(reconcileRenderedCaptions(wrongCaption,signal),/pacchetto congelato/u);
 await rm(captionFile);
 await assert.rejects(reconcileRenderedCaptions(wrongCaption,signal),/pacchetto congelato/u);
 await assert.rejects(readFile(captionFile),{code:'ENOENT'});
 assert.deepEqual(await reconcileRenderedCaptions(job,signal),repaired);
 assert.equal(await readFile(captionFile,'utf8'),expected);
 assert.equal(await readFile(path.join(directory,'portrait.mp4'),'utf8'),'existing encoded media');
 await writeArtifact(job.id,'captions.vtt',original.replace('ottobre.','novembre.'));
 await assert.rejects(reconcileRenderedCaptions(job,signal),/pacchetto congelato/u);
 await writeArtifact(job.id,'captions.vtt',original);
 await writeFile(timingFile,JSON.stringify({version:1,words,sources:['whisper-1-verified-anchors']}));
 await assert.rejects(reconcileRenderedCaptions(job,signal),/tempi dei sottotitoli diversi/iu);
 assert.equal(await readFile(captionFile,'utf8'),original);
 await rm(captionFile);
 await assert.rejects(reconcileRenderedCaptions(job,signal),/tempi dei sottotitoli diversi/iu);
 await assert.rejects(readFile(captionFile),{code:'ENOENT'});
});
const checked={media:([{format:'landscape',width:1920,height:1080},{format:'portrait',width:1080,height:1920}] as const).map(m=>({...m,seconds:180,rms:.1,peak:.8,clippedRatio:0,leadingSilence:.2,trailingSilence:2})),frames:(['landscape','portrait'] as const).flatMap(format=>[1,90,177].map(at=>({format,at,data:'synthetic-jpeg-fixture'})))};
const verdict={checks:{visual:true,headlines:true,captions:true,emotion:true,publication:true},issues:[],summary:'Fotogrammi campionati leggibili nei due formati; audio misurato, non ascoltato.'};
async function withEnabled(work:()=>Promise<void>){
 const vars={TG_AUTOMATIC_REVIEW_ENABLED:'true',TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',TG_MEDIA_REVIEW_MODE:'ai',OPENAI_API_KEY:'synthetic-test-only'};
 const old=Object.fromEntries(Object.keys(vars).map(k=>[k,process.env[k]]));Object.assign(process.env,vars);
 try{await work();}finally{for(const k of Object.keys(vars)){if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k];}}
}
test('final reviewer sees actual sampled formats and public copy; incomplete, oversized and refused outputs fail closed',async()=>withEnabled(async()=>{
 let calls=0;const job=fixture();
 const ports={inspect:async()=>checked,fetch:async(_input:Parameters<typeof fetch>[0],init?:RequestInit)=>{
  calls++;const request=JSON.parse(String(init?.body));assert.equal(request.store,false);assert.equal(request.max_output_tokens,3000);
  assert.equal(request.input[0].content.filter((p:{type:string})=>p.type==='input_image').length,6);
  assert.equal(request.text.format.strict,true);assert.equal(JSON.stringify(request).includes('remoteSession'),false);
  return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify(verdict)}]}]});}};
 const report=await reviewFinalVideo(job,new AbortController().signal,ports);assert.equal(calls,1);assert.equal(finalReviewIsBound({...job,finalReview:report}),true);
 for(const payload of [{status:'incomplete',output:[]},{status:'completed',output:[{content:[{type:'refusal'}]}]},{status:'completed',output:[{content:[{type:'output_text',text:'not-json'}]}]}])await assert.rejects(reviewFinalVideo(job,new AbortController().signal,{...ports,fetch:async()=>Response.json(payload)}));
 await assert.rejects(reviewFinalVideo(job,new AbortController().signal,{...ports,fetch:async()=>new Response('x'.repeat(256001))}),/troppo grande/);
}));
test('media failure and stale fact evidence stop before any provider request',async()=>withEnabled(async()=>{
 const job=fixture();let calls=0;const ports={inspect:async()=>{throw new Error('Video silent');},fetch:async()=>{calls++;return Response.json({});}};
 await assert.rejects(reviewFinalVideo(job,new AbortController().signal,ports),/silent/);assert.equal(calls,0);
 job.audit!.checkedAt=new Date(Date.now()-7*3600000).toISOString();await assert.rejects(reviewFinalVideo(job,new AbortController().signal,ports),/valida/);assert.equal(calls,0);
}));

test('a temporary OpenAI error retries the same final-review request without resampling media',async()=>withEnabled(async()=>{
 const job=fixture(),events:ProviderObservation[]=[],bodies:string[]=[];
 let now=Date.now(),inspections=0;
 const retry=dailyOpenAiRetry(undefined,async()=>{},{now:()=>now,wait:async ms=>{now+=ms;}});
 const report=await withProviderTelemetry(async event=>{events.push(event);},()=>reviewFinalVideo(job,new AbortController().signal,{
  inspect:async()=>{inspections++;return checked;},
  fetch:async(_url,init)=>{
   bodies.push(String(init?.body));
   if(bodies.length===1)return new Response('offline service unavailable',{status:503});
   return Response.json({status:'completed',usage:{input_tokens:710,output_tokens:20},output:[{content:[{type:'output_text',text:JSON.stringify(verdict)}]}]});
  },
 }),undefined,undefined,retry);
 assert.equal(inspections,1);
 assert.equal(bodies.length,2);
 assert.equal(bodies[0],bodies[1]);
 assert.deepEqual(events.map(event=>[event.operation,event.statusCode,event.ok]),[['tg_final_video_review',503,false],['tg_final_video_review',undefined,true]]);
 assert.equal(events[1].inputTokens,710);
 assert.equal(finalReviewIsBound({...job,finalReview:report}),true);
}));

test('video inspection accepts automatic A/B verified twenty minutes earlier, without a manual receipt',async()=>withEnabled(async()=>{
 const at=new Date(Date.now()-20*60000),job=reviewFixture(at);
 job.product.automatic=true;job.product.textReviewMode='ai';
 job.scriptReview=scriptReviewFixture(job.product,job.date,job.research!,job.script!,at);
 job.audit!.freshness!.evidenceRetrievedAt=Object.fromEntries(job.research!.stories.map(s=>[s.id,at.toISOString()]));
 job.manifest={version:1,product:job.product,date:job.date,seconds:180,stories:[],sources:job.research!.sources,cues:job.script!.sentences.map((s,i)=>({...s,start:i*10,end:i*10+9}))};
 let inspections=0;
 const ports={inspect:async()=>{inspections++;throw Error('Reached media inspection');},fetch:async()=>assert.fail('No provider in this regression')};
 await assert.rejects(reviewFinalVideo(job,new AbortController().signal,ports),/Reached media inspection/u);
 assert.equal(inspections,1);assert.equal(job.textApproval,undefined);
 for(const invalid of [
  {...job,audit:{...job.audit!,passed:false}},
  {...job,scriptReview:{...job.scriptReview!,passed:false}},
  {...job,script:{...job.script!,title:'Changed after A/B'}},
 ])await assert.rejects(reviewFinalVideo(invalid,new AbortController().signal,ports),/verifica dei fatti/u);
 assert.equal(inspections,1,'invalid verdicts/text never reach video inspection');
}));

for(const date of ['2026-12-03','2026-12-04'] as const)test(`the automatic Daily on ${date} requests only the checks owned by the model`,async t=>withEnabled(async()=>{
 const now=new Date(date+'T08:00:00Z'),copyCheckedLocally=date==='2026-12-04';
 t.mock.timers.enable({apis:['Date'],now:now.getTime()});
 const {product}=parseAgentSchedule(JSON.parse(readFileSync(new URL('../../config/tg/daily-agent.json',import.meta.url),'utf8')));delete product.editorialMode; // Explicit legacy AI-review fixture.
 const job=checkedDailyFixture(now,product),manifest=job.manifest!;
 const words=manifest.cues.flatMap(cue=>{
  const tokens=cue.text.split(/\s+/u),step=(cue.end-cue.start)/tokens.length;
  return tokens.map((text,index)=>({text,start:cue.start+index*step,end:cue.start+(index+1)*step}));
 });
 const captionVtt=captionsVtt(manifest,words);
 const captionAsset=job.assets.find(a=>a.name==='captions.vtt')!;
 captionAsset.sha256=createHash('sha256').update(captionVtt).digest('hex');
 captionAsset.bytes=Buffer.byteLength(captionVtt);
 const measured={captionVtt,captions:{...job.finalReview!.captions!,...inspectCaptionText(manifest,words,captionVtt),vttSha256:captionAsset.sha256},
  media:job.finalReview!.media,frames:job.finalReview!.samples.map(sample=>({...sample,data:'synthetic-jpeg-fixture'}))};
 const keys=copyCheckedLocally?['visual','headlines','emotion']:['visual','headlines','emotion','publication'];
 const positive:Record<string,TgFinalAssessment>=Object.fromEntries(keys.map(key=>[key,{status:'passed',findings:[]}]));
 const uncertain:typeof positive={...positive,visual:{status:'inconclusive',findings:['Un dettaglio in verticale non è chiaro.']}};
 const negative:typeof positive={...positive,visual:{status:'failed',findings:['Doppio volto visibile in verticale.']}};
 const requests:{instructions:string;input:unknown}[]=[];
 let inspections=0;
 let replies=[positive];
 const ports={inspect:async()=>{inspections++;return measured;},fetch:async(_url:Parameters<typeof fetch>[0],init?:RequestInit)=>{
  const body=JSON.parse(String(init?.body)),material=JSON.parse(body.input[0].content[0].text);
  assert.deepEqual(body.text.format.schema.properties.assessments.required,keys);
  assert.equal(Object.hasOwn(material,'captionVtt'),false);
  if(copyCheckedLocally){
   assert.equal(Object.hasOwn(material,'publication'),false);
   assert.equal(Object.hasOwn(material,'editorialSelection'),false);
   assert.match(body.instructions,/timestamp and observable evidence/u);
  }else assert.match(body.instructions,/Do not evaluate captions/u);
  const response=replies[requests.length];assert.ok(response,'Only the expected review is performed');
  requests.push(body);
  return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({assessments:response})}]}]});
 }};
 const signal=new AbortController().signal;
 const reviewed=await reviewFinalVideo(job,signal,ports);
 assert.equal(reviewed.captionReview,'measured-vtt');
 assert.equal(reviewed.publicationReview,copyCheckedLocally?'checked-copy':undefined);
 assert.equal(reviewed.checks.publication,true);
 assert.equal(reviewed.checks.captions,true);
 assert.equal(finalReviewIsBound({...job,finalReview:reviewed},now),true);
 await assert.rejects(reviewFinalVideo(job,signal,{...ports,inspect:async()=>({...measured,captionVtt:captionVtt+'Parole estranee'})}),/Prova di fedeltà/u);
 assert.equal(requests.length,1);
 for(const [answers,passed] of [[[negative],false],[[uncertain,positive],true],[[uncertain,uncertain],false]] as const){
  requests.length=0;inspections=0;replies=[...answers];
  const result=await reviewFinalVideo(job,signal,ports);
  assert.equal(result.passed,passed);
  assert.equal(result.checks.captions,true);
  assert.equal(inspections,1);
  assert.equal(requests.length,answers.length);
  if(requests.length===2){
   assert.deepEqual(requests[0].input,requests[1].input);
   assert.match(requests[1].instructions,/material uncertainty in visual/u);
  }
 }
 if(copyCheckedLocally){
  requests.length=0;replies=[positive];
  const missingActor=structuredClone(job);
  missingActor.scriptReview!.passed=false;
  missingActor.scriptReview!.issues=['description: Manca il soggetto indispensabile per capire il servizio.'];
  await assert.rejects(reviewFinalVideo(missingActor,signal,ports),/verifica dei fatti/u);
  assert.equal(requests.length,0);
  const truncated=structuredClone(job);
  truncated.script!.description='Il riepilogo verificato deve restare intero. '.repeat(65).trim();
  truncated.audit!.scriptSha256=scriptDigest(truncated.script!);
  truncated.audit!.freshness!.scriptSha256=truncated.audit!.scriptSha256;
  truncated.scriptReview=scriptReviewFixture(product,date,truncated.research!,truncated.script!,now);
  const result=await reviewFinalVideo(truncated,signal,ports);
  assert.equal(result.checks.publication,false);
  assert.match(result.issues.join(' '),/perde il riepilogo verificato/u);
  assert.equal(finalReviewIsBound({...truncated,finalReview:result},now),false);

  await t.test('server errors and explicit output truncation recover using the same inspected media',async()=>{
   const complete={status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({assessments:positive})}]}]};
   const partial={status:'incomplete',incomplete_details:{reason:'max_output_tokens'},usage:{input_tokens:710,output_tokens:3000},output:[]};
   const unavailable={status:'failed',error:{code:'server_error'},output:[]};
   for(const {answers,caps,code,passed} of [
    {answers:[unavailable,complete],caps:[3000,3000],code:'server_error',passed:true},
    {answers:[partial,complete],caps:[3000,6000],code:'max_output_tokens',passed:true},
    {answers:[partial,partial],caps:[3000,6000],code:'max_output_tokens',passed:false},
   ]){
    const sent:string[]=[],observations:ProviderObservation[]=[];
    let inspected=0,clock=now.getTime();
    const retry=dailyOpenAiRetry(undefined,async()=>{},{now:()=>clock,wait:async ms=>{clock+=ms;}});
    const pending=withProviderTelemetry(async event=>{observations.push(event);},()=>reviewFinalVideo(job,signal,{
     inspect:async()=>{inspected++;return measured;},
     fetch:async(_input,init)=>{
      const answer=answers[sent.length];
      assert.ok(answer,'No extra provider request after the configured follow-up');
      sent.push(String(init?.body));
      return Response.json(answer);
     },
    }),undefined,undefined,retry);
    if(passed){
     const review=await pending;
     assert.equal(finalReviewIsBound({...job,finalReview:review},now),true);
    }else{
     await assert.rejects(pending,/Revisione finale incompleta/u);
    }
    assert.equal(inspected,1);
    assert.equal(sent.length,2);
    const [{max_output_tokens:first,...firstEvidence},{max_output_tokens:second,...secondEvidence}]=sent.map(body=>JSON.parse(body));
    assert.deepEqual([first,second],caps);
    assert.deepEqual(secondEvidence,firstEvidence);
    assert.deepEqual(observations.map(event=>event.maxOutputTokens),caps);
    assert.equal(observations[0].providerCode,code);
    assert.equal(observations[0].inputTokens,code==='max_output_tokens'?710:undefined);
    assert.equal(observations[1].ok,passed);
   }
  });
 }
}));
