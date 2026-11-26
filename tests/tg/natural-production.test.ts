import assert from 'node:assert/strict';
import {test} from 'node:test';
import {reviewFixture,scriptReviewFixture} from './fixtures';
import {freshnessFixture} from './freshness-fixture';
import {dailyClosing,dailyGreeting,scriptDigest} from '../../src/lib/tg/editorial';
import {produceTg,type TgProductionPorts} from '../../src/lib/tg/pipeline';
import {tgSpeechPlan} from '../../src/lib/tg/speech-plan';
import {finalReviewInputDigest} from '../../src/lib/tg/final-review-policy';
import {macProductionStage} from '../../src/lib/tg/mac-production-stage';
import type {TgJob,TgManifest,TgState,TgAudit,TgScript} from '../../src/lib/tg/types';

const now=new Date('2026-10-24T06:40:00Z');
function candidate(storyCount=5){
  const job=reviewFixture(now);job.product={...job.product,productionStandard:'cdaily-v1',automatic:false};
  job.research!.stories.push(...Array.from({length:storyCount-3},(_,i)=>({...job.research!.stories[0],id:`story-${i+3}`})));
  const source=job.script!.sentences[0];
  job.script!.sentences=[{...source,text:dailyGreeting('it',job.date),storyId:'intro',intent:'acknowledge'},
    ...job.research!.stories.flatMap(s=>Array.from({length:4},()=>({...source,storyId:s.id,sourceIds:s.sourceIds,intent:'explain' as const,
      text:'Questo testo sintetico serve soltanto alla prova del percorso tecnico e non racconta fatti reali. Il contesto viene esposto in frasi collegate che chiariscono chi è coinvolto e perché il passaggio richiede una spiegazione accessibile a tutte le persone.'}))),...dailyClosing('it')];
  job.audit!.scriptSha256=scriptDigest(job.script!);job.audit!.freshness=freshnessFixture(job.research!,job.script!,now);
  job.scriptReview=scriptReviewFixture(job.product,job.date,job.research!,job.script!,now);
  return job;
}
function timeline(job:TgJob):TgManifest{
  const step=192/(job.script!.sentences.length-1);
  const cues=job.script!.sentences.map((s,i)=>({...s,start:i?7+(i-1)*step:0,end:i?7+i*step-.1:5,alignment:'word' as const,
    ...(s.intent==='point-down'?{gestureAlignment:'word' as const,gestureAccent:1}:{})}));
  return {version:1,product:job.product,date:job.date,seconds:200,stories:[],sources:[],speech:tgSpeechPlan(job.product),fps:50,
    voiceConfigSha256:'c'.repeat(64),lipSync:'word-anchored-estimate',openingPause:{atSeconds:6,addedSeconds:1.8,wordGapSeconds:2,quietRms:0,fadeSeconds:.006},cues};
}

test('the production state machine accepts the measured master length while retaining the editorial target',async()=>{
  const job=candidate(),manifest=timeline(job),states:TgState[]=[];
  const assets=job.assets.map(a=>a.name.endsWith('.mp4')?{...a,duration:200}:a);
  await produceTg(job,'',{research:async()=>job.research!,write:async()=>{assert.fail('No rewrite needed');},audit:async()=>job.audit!,
    reviewScript:async()=>job.scriptReview!,voice:async()=>manifest,voiceConfigurationSha256:()=>manifest.voiceConfigSha256!,render:async()=>assets,
    now:()=>now,checkpoint:async(state)=>{states.push(state);}});
  assert.equal(states.at(-1),'needs_review');assert.equal(manifest.product.seconds,180);assert.equal(manifest.seconds,200);
});
test('positive AI reports cannot bypass insufficient explanation after the repair budget has been used',async()=>{
  const job=candidate();job.script!.sentences=job.script!.sentences.map(s=>({...s,text:s.storyId==='intro'?s.text:'Solo poche parole.'}));
  job.editorialRepairs=1;const states:TgState[]=[];
  await produceTg(job,'',{research:async()=>job.research!,write:async()=>{assert.fail('No second repair');},audit:async()=>job.audit!,reviewScript:async()=>job.scriptReview!,
    voice:async()=>{assert.fail('No voice credits');},render:async()=>{assert.fail('No render');},now:()=>now,checkpoint:async(state)=>{states.push(state);}});
  assert.equal(states.at(-1),'blocked');
});
test('a resumed master with changed private voice configuration is not silently reused',async()=>{
  const job=candidate();job.manifest=timeline(job);let recordings=0;
  await assert.rejects(produceTg(job,'',{research:async()=>job.research!,write:async()=>job.script!,audit:async()=>job.audit!,reviewScript:async()=>job.scriptReview!,
    voiceConfigurationSha256:()=>'d'.repeat(64),voice:async()=>{recordings++;throw Error('Synthetic voice interruption');},render:async()=>{assert.fail('No old video');},now:()=>now,checkpoint:async()=>{}}),/Synthetic/);
  assert.equal(recordings,1);
});

test('the broader edition accepts shorter complete audio without padding on the measured master and binds its editorial profile',async()=>{
 const {validMasterClock}=await import('../../src/lib/tg/media-contract');
 const job=candidate(),legacy=timeline(job),product={...job.product,editorialProfile:'italia-morning-v2' as const};
 assert.equal(validMasterClock(job.product,legacy),true);
 assert.equal(validMasterClock(product,legacy),false);
 const manifest={...legacy,product,seconds:59.99};assert.equal(validMasterClock(product,manifest),false);
 manifest.seconds=200;assert.equal(validMasterClock(product,manifest),true);
 manifest.seconds=600;assert.equal(validMasterClock(product,manifest),false);
});

for(const scenario of ['correctable','no effective correction','unscoped','exhausted'] as const){
 test(`release recovery handles a ${scenario} finding with the ordinary Daily worker`,async()=>{
  const job=candidate(6);
  job.product={...job.product,automatic:true,siteFirst:true,textReviewMode:'ai',productionTime:'06:00',publishTime:'06:30'};
  job.attempts=scenario==='exhausted'?3:1;
  const original=structuredClone(job.script!),storyId=original.sentences[1].storyId;
  const correction=' La verifica circoscritta conserva il contesto utile.';
  const reportAt=(script:TgScript,at:Date):TgAudit=>({
   ...job.audit!,passed:true,issues:[],checks:[],researchRequired:[],checkedAt:at.toISOString(),scriptSha256:scriptDigest(script),
   freshness:{...freshnessFixture(job.research!,script,at),evidenceRetrievedAt:Object.fromEntries(job.research!.stories.map(s=>[s.id,at.toISOString()]))},
  });
  job.audit=reportAt(original,now);
  job.scriptReview=scriptReviewFixture(job.product,job.date,job.research!,original,now);
  let clock=now,patches=0,voices=0,checks=0;
  const assets=job.assets.map(a=>a.name.endsWith('.mp4')?{...a,duration:200}:a);
  const forbidden=async()=>assert.fail('No new collection or edition rewrite');
  const ports:TgProductionPorts={
   editorialRecovery:true,now:()=>clock,research:forbidden,write:forbidden,
   audit:async(_r,s)=>{
    checks++;
    const report=reportAt(s,clock);
    if(scriptDigest(s)!==scriptDigest(original))return report;
    const targets=scenario==='unscoped'?['title','sentence_1']:['description','sentence_1'];
    report.passed=false;report.researchRequired=[storyId];
    report.checks=targets.map(key=>({key,status:'unsupported',sourceUrls:[],evidence:'Il deposito non è attestato. La decisione precedente è documentata.'}));
    report.issues=report.checks.map(c=>`${c.key}: ${c.evidence}`);
    report.freshness!.passed=false;
    report.freshness!.checks[0].status='unverifiable';
    report.freshness!.checks[0].latest!.status='unverifiable';
    report.freshness!.checks[0].status='stale';
    Object.assign(report.freshness!.checks[0].latest!,{status:'superseded',supersededText:s.sentences[1].text,replacementText:'La decisione successiva modifica il dato precedente.'});
    report.freshness!.issues=[`${storyId}: sviluppo documentato`];
    return report;
   },
   reviewScript:forbidden,
   verifyPair:async(r,s)=>({audit:reportAt(s,clock),scriptReview:scriptReviewFixture(job.product,job.date,r,s,clock)}),
   patch:async(_r,s,issues)=>{
    patches++;
    assert.ok(issues.some(i=>i.startsWith('description:')));
    assert.ok(issues.some(i=>i.startsWith('sentence_1:')));
    if(scenario==='correctable'){
     s.sentences[1].text+=correction;
     s.description+=' Confermata la decisione precedente.';
    }
    return s;
   },
   voice:async(_r,s)=>{voices++;return timeline({...job,script:s});},voiceConfigurationSha256:()=>'c'.repeat(64),
   render:async()=>{clock=new Date(clock.getTime()+6*60000);return assets;},
   finalReview:async j=>({version:1,checkedAt:clock.toISOString(),inputSha256:finalReviewInputDigest(j),model:'synthetic',passed:true,issues:[],summary:'Synthetic review',
    checks:{visual:true,headlines:true,captions:true,emotion:true,publication:true},
    media:(['landscape','portrait'] as const).map(format=>({format,width:format==='landscape'?1920:1080,height:format==='landscape'?1080:1920,fps:50,seconds:200,rms:.1,peak:.8,clippedRatio:0,leadingSilence:0,trailingSilence:0})),
    samples:(['landscape','portrait'] as const).flatMap(format=>[2,50,190].map(at=>({format,at}))),
   }),
   checkpoint:async(state,data)=>{Object.assign(job,structuredClone(data),{state});},
  };
  await produceTg(job,'[]',ports);
  assert.equal(job.releaseFreshness?.status,'changed');
  assert.deepEqual(job.releaseFreshness?.previous?.assets,assets);
  assert.equal(job.approvedAt,undefined);
  if(scenario==='unscoped'||scenario==='exhausted'){
   assert.equal(job.state,'blocked');
   assert.equal(patches,0);
   return;
  }
  assert.equal(job.state,'queued');
  assert.equal(macProductionStage(job.product,job,clock),'media');
  job.attempts++;
  await produceTg(job,'[]',ports);
  assert.equal(job.state,'ready');
  assert.equal(checks,2);
  assert.equal(job.releaseFreshness?.status,'passed');
  assert.equal(voices,2);
  assert.equal(patches,scenario==='correctable'?1:2);
  assert.equal(job.research!.stories.some(s=>s.id===storyId),scenario==='correctable');
  assert.deepEqual(job.script!.sentences.filter(s=>s.storyId!==storyId),original.sentences.filter(s=>s.storyId!==storyId));
 });
}
