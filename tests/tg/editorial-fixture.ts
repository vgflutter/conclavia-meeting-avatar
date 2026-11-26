import {reviewFixture,scriptReviewFixture} from './fixtures';
import {freshnessFixture} from './freshness-fixture';
import {dailyClosing,dailyGreeting,scriptDigest} from '../../src/lib/tg/editorial';
import {finalReviewInputDigest,FINAL_REVIEW_CHECKS} from '../../src/lib/tg/final-review-policy';
import {NEWS_SEPARATOR} from '../../src/lib/tg/news-separator-policy';
import {tgSpeechPlan} from '../../src/lib/tg/speech-plan';
import type {TgFinalReview,TgJob,TgProduct} from '../../src/lib/tg/types';

export function editorialFixture(now:Date){
  const job=reviewFixture(now);job.product={...job.product,productionStandard:'cdaily-v1',publicationDriver:'chatgpt-work',productionMode:'editorial',automatic:true};
  job.research!.stories.push(...[3,4].map(i=>({...job.research!.stories[0],id:`story-${i}`})));
  const source=job.script!.sentences[0];
  job.script!.sentences=[{...source,text:dailyGreeting('it',job.date),storyId:'intro',intent:'acknowledge'},
    ...job.research!.stories.flatMap(s=>Array.from({length:4},()=>({...source,storyId:s.id,sourceIds:s.sourceIds,intent:'explain' as const,
      text:'Questo testo sintetico serve soltanto alla prova del percorso tecnico e non racconta fatti reali. Il contesto viene esposto in frasi collegate che chiariscono chi è coinvolto e perché il passaggio richiede una spiegazione accessibile a tutte le persone.'}))),...dailyClosing('it')];
  job.audit!.scriptSha256=scriptDigest(job.script!);job.audit!.freshness=freshnessFixture(job.research!,job.script!,now);
  job.scriptReview=scriptReviewFixture(job.product,job.date,job.research!,job.script!,now);
  return job;
}

/** Synthetic positive checks exercise release gates, never certify real news. */
export function checkedDailyFixture(at:Date,product:TgProduct):TgJob{
 const job=editorialFixture(at);job.product={...product};
 job.scriptReview=scriptReviewFixture(job.product,job.date,job.research!,job.script!,at);
 job.audit!.freshness=freshnessFixture(job.research!,job.script!,at);
 let cursor=0;
 const transitions:NonNullable<NonNullable<TgJob['manifest']>['bookends']>['newsSeparators']={revision:NEWS_SEPARATOR.revision,audioSha256:NEWS_SEPARATOR.sha256,seconds:NEWS_SEPARATOR.seconds,gain:1,transitions:[]};
 const cues=job.script!.sentences.map((s,i,all)=>{
  const before=all[i-1],boundary=before&&before.storyId!==s.storyId&&![before.storyId,s.storyId].some(id=>['intro','outro'].includes(id));
  if(before?.storyId==='intro'&&s.storyId!=='intro')cursor+=2;
  if(boundary){const end=cursor;cursor+=1.1;transitions.transitions.push({beforeStoryId:before.storyId,afterStoryId:s.storyId,voiceEnd:end,nextVoiceStart:cursor,start:end+.1,addedSeconds:1.1,quietRms:0,quietPeak:0});}
  const start=cursor;cursor+=8;
  return {...s,start,end:cursor,alignment:'word' as const,...(s.intent==='point-down'?{gestureAlignment:'word' as const,gestureAccent:1}:{})};
 });
 const seconds=cursor+1;
 job.manifest={version:1,product:job.product,date:job.date,seconds,stories:[],sources:job.research!.sources,cues,fps:50,speech:tgSpeechPlan(job.product),voiceConfigSha256:'c'.repeat(64),lipSync:'word-anchored-estimate',openingPause:{atSeconds:8,addedSeconds:2,wordGapSeconds:2,quietRms:0,fadeSeconds:0},bookends:{revision:'cdaily-bookends-v1',openingSeconds:8,closingStart:cues.find(c=>c.storyId==='outro')!.start,stingStarts:transitions.transitions.map(t=>t.start),newsSeparators:transitions}};
 job.assets=job.assets.map(a=>({...a,...(a.name.endsWith('.mp4')?{duration:seconds}:{})}));
 const assessments={} as NonNullable<TgFinalReview['assessments']>;
 for(const k of FINAL_REVIEW_CHECKS)assessments[k]={status:'passed',findings:[]};
 const words=job.script!.sentences.map(s=>s.text).join(' ').split(/\s+/u).length;
 job.finalReview={version:1,checkedAt:at.toISOString(),inputSha256:finalReviewInputDigest(job),model:'synthetic-offline-only',passed:true,checks:{visual:true,headlines:true,captions:true,emotion:true,publication:true},issues:[],summary:'Synthetic report solely for technical gate regression.',assessments,
  captions:{mode:'separate-webvtt',textVerified:true,timingVerified:true,words,cues:100,measuredAnchors:words,maxLines:2,maxLineCharacters:42,timingSha256:'d'.repeat(64),vttSha256:job.assets.find(a=>a.name==='captions.vtt')!.sha256,timingSources:['whisper-1-verified-anchors'],samples:[{start:0,end:1,text:job.script!.sentences[0].text}]},
  media:([{format:'landscape',width:1920,height:1080},{format:'portrait',width:1080,height:1920}] as const).map(m=>({...m,seconds,fps:50,rms:.1,peak:.8,clippedRatio:0,leadingSilence:0,trailingSilence:1,audioSha256:'e'.repeat(64)})),
  samples:['landscape','portrait'].flatMap(format=>[1,seconds/2,seconds-2].map(at=>({format:format as 'landscape'|'portrait',at})))};
 return job;
}
