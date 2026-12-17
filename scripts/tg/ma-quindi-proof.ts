/** Offline archive replay. Synthetic responses and a local voice may only
 * enter the isolated replay publisher, which refuses distribution eligibility. */
import {cp,mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {promisify} from 'node:util';
import {execFile} from 'node:child_process';
import {auditTargets,scriptDigest,validateAudit} from '../../src/lib/tg/editorial';
import {validateFreshness} from '../../src/lib/tg/freshness';
import {validateScriptReview} from '../../src/lib/tg/script-review';
import {bindMaQuindiSelection,maQuindiProduct,type MaQuindiArchive,type MaQuindiDraft} from '../../src/lib/tg/ma-quindi-editorial';
import {collectMaQuindiFiles} from '../../src/lib/tg/ma-quindi-media';
import {runMaQuindi,type MaQuindiDaily} from '../../src/lib/tg/ma-quindi';
import {inspectFinalMedia,mediaCommand,measurePcm,reviewSampleTimes} from '../../src/lib/tg/final-review-media';
import {FINAL_REVIEW_CHECKS,finalReviewInputDigest,validateFinalReview} from '../../src/lib/tg/final-review-policy';
import {assembleAlex2Take,type Alex2Passage} from '../../src/lib/tg/alex2-speech';
import {jobDirectory} from '../../src/lib/tg/artifacts';
import {command,renderMedia,wave} from '../../src/lib/tg/media';
import {SPEECH_SAMPLE_RATE} from '@conclavia/avatar-kit/speech';
import type {TgJob,TgManifest} from '../../src/lib/tg/types';
import {macRenderServer} from './mac-render-server.mjs';

const exec=promisify(execFile),origin='https://daily.conclavia.me';
interface Fixture {
 now:string;archive:MaQuindiArchive;daily:{releaseUrl:string;url:string;distribution:{eligible:true};kind:'daily';date:string;edition:'it';publicationKey:string};
 eventDate:string;decision:Parameters<typeof bindMaQuindiSelection>[0];case:'ready'|'skip'|'failure';
}
type DailyResult={state:string;date:string;publicationKey?:string;distributionEligible?:boolean};
type After=(daily:DailyResult,callback:(daily:MaQuindiDaily)=>Promise<unknown>)=>Promise<unknown>;
type Verify=(date:string,fetcher:(input:string)=>Promise<Response>)=>Promise<DailyResult>;

async function localVoice(job:TgJob,signal:AbortSignal):Promise<TgManifest>{
 const dir=jobDirectory(job.id),parts:Alex2Passage[]=[];
 await mkdir(dir,{recursive:true,mode:0o700});
 for(const [index,sentence] of job.script!.sentences.entries()){
  const file=path.join(dir,'speech-'+index+'.aiff');
  await writeFile(file+'.txt',sentence.text);
  await exec('/usr/bin/say',['-v','Alice','-r','143','-f',file+'.txt','-o',file],{signal});
  const pcm=await mediaCommand('ffmpeg',['-v','error','-i',file,'-ac','1','-ar',String(SPEECH_SAMPLE_RATE),'-f','s16le','pipe:1'],signal);
  const duration=pcm.length/(2*SPEECH_SAMPLE_RATE);
  const sound=measurePcm(pcm);
  const first=Math.max(0,sound.leadingSilence*16000/SPEECH_SAMPLE_RATE-.01);
  const last=duration-Math.max(0,sound.trailingSilence*16000/SPEECH_SAMPLE_RATE-.015);
  const tokens=sentence.text.split(/\s+/u),weights=tokens.map(token=>Math.sqrt(token.length)+.7);
  const total=weights.reduce((sum,n)=>sum+n,0);
  let at=first;
  const words=tokens.map((text,i)=>{
   const start=at;at+=(last-first)*weights[i]/total;
   return {text,start,end:at};
  });
  parts.push({sentences:[sentence],pcm,words,timingSource:'elevenlabs-native-characters'});
 }
 const take=assembleAlex2Take(parts,job.date,{openingPause:false});
 await writeFile(path.join(dir,'raw.wav'),wave(take.pcm));
 await command('ffmpeg',['-y','-v','error','-i',path.join(dir,'raw.wav'),'-af',
  'loudnorm=I=-16:TP=-1.5:LRA=11,apad,atrim=duration='+take.seconds,'-ar',String(SPEECH_SAMPLE_RATE),path.join(dir,'track.wav')],signal);
 await writeFile(path.join(dir,'word-timings.json'),JSON.stringify({version:1,sources:take.timingSources,words:take.words,
  fixture:'Offline local voice with apportioned word timings. No claim of ElevenLabs or ASR provenance.'}));
 return {version:1,date:job.date,product:job.product,seconds:take.seconds,sources:job.research!.sources,cues:take.cues,
  stories:job.research!.stories.map(story=>({...story,headline:job.script!.title})),fps:50,lipSync:'word-anchored-estimate',
  speech:{provider:'elevenlabs',model:'eleven_v4',speakingRate:1,direction:'alex2-connected-v1',voices:['Alex 2 - daily']}};
}

export async function replayMaQuindi(fixturePath:string,after:After,verify:Verify){
 const file=path.resolve(fixturePath),work=path.dirname(file);
 if(!work.startsWith(path.resolve('.tg-artifacts/ma-quindi-proof')+path.sep))throw Error('La prova richiede una directory di archivio isolata');
 const fixture=JSON.parse(await readFile(file,'utf8')) as Fixture;
 const {date,publicationKey}=fixture.archive,now=new Date(fixture.now);
 if(fixture.daily.date!==date||fixture.daily.publicationKey!==publicationKey)throw Error('Daily di prova non coerente');
 const web=path.join(work,'site'),publicRoot=path.join(web,'edizioni'),server=path.join(work,'receiver');
 const dailyDir=path.join(publicRoot,'it',date,publicationKey);
 await mkdir(dailyDir,{recursive:true,mode:0o700});
 const dailyEntry={kind:'daily',edition:'it',date,publicationKey,releaseUrl:fixture.daily.releaseUrl};
 await writeFile(path.join(publicRoot,'index.json'),JSON.stringify({editions:[dailyEntry]}));
 await writeFile(path.join(dailyDir,'release.json'),JSON.stringify(fixture.daily));
 const confirmed=await verify(date,async url=>url.endsWith('latest.json')?Response.json(dailyEntry)
  :url===fixture.daily.releaseUrl?Response.json(fixture.daily):new Response(null,{status:404}));
 const calls={selection:0,review:0,voice:0,render:0,mediaReview:0,delivery:0};
 const state=path.join(work,'state');
 process.env.TG_ARTIFACT_DIR=path.join(work,'media');
 const signal=AbortSignal.timeout(30*60_000);
 const facts=(draft:MaQuindiDraft)=>{
  const {research,script}=draft,story=research.stories[0],sourceIds=story.sourceIds.filter(id=>research.sources.some(s=>s.id===id));
  const urls=research.sources.map(s=>s.url),reason='Risposta di replay limitata alle citazioni registrate nel dossier di archivio.';
  const audit=validateAudit({issues:[],checks:Object.fromEntries(auditTargets(script).map(t=>[t.key,
   {status:'supported',evidence:reason,sourceUrls:urls}]))},script,research.sources,now);
  audit.freshness=validateFreshness({checks:{[story.id]:{status:'update',development:reason,eventDate:fixture.eventDate,
   evidence:reason,sourceIds,webUrls:urls,previousStoryKeys:[],latest:{status:'current',evidence:reason,webUrls:urls,supersededText:'',replacementText:''}}}},
  research,script,[],{[story.id]:urls},now);
  audit.passed=audit.passed&&audit.freshness.passed;
  return audit;
 };
 const result=await after(confirmed,daily=>runMaQuindi(daily,{
  root:state,origin,preview:true,clock:()=>now,input:async()=>({date,now,archives:[fixture.archive],previous:[]}),
  async select(input){calls.selection++;if(fixture.case==='failure')throw Error('Guasto simulato');return bindMaQuindiSelection(fixture.decision,input);},
  async review(draft){
   calls.review++;
   return {audit:facts(draft),scriptSha256:scriptDigest(draft.script),
    scriptReview:validateScriptReview({reviewedSentenceCount:draft.script.sentences.length,
     summary:'Esito B simulato per il collaudo del contratto, con controllo separato della clip.',findings:[]},
     maQuindiProduct,date,draft.research,draft.script,'archive-replay',now)};
  },
  freshen:async draft=>facts(draft),
  async synthesize(job){calls.voice++;return localVoice(job,signal);},
  async render(job){
   calls.render++;
   const renderer=await macRenderServer();
   try{
    process.env.TG_RENDER_ORIGIN=renderer.origin;
    process.env.TG_RENDER_PATH='/__cdaily-render__/';
    process.env.TG_CHROME_CHANNEL='chrome';
    return await renderMedia(job.id,job.manifest!,signal);
   }finally{await renderer.close();}
  },
  async reviewCopy(){return {passed:true,issues:[],model:'archive-replay'};},
  async inspect(job){
   calls.mediaReview++;
   const measured=await inspectFinalMedia(job,signal),passed=validateFinalReview({assessments:Object.fromEntries(
    FINAL_REVIEW_CHECKS.map(key=>[key,{status:'passed',findings:[]}]))},true);
   return {...passed,version:1,checkedAt:now.toISOString(),inputSha256:finalReviewInputDigest(job),
    model:'archive-replay',media:measured.media,captions:measured.captions,
    samples:['landscape','portrait'].flatMap(format=>reviewSampleTimes(job).map(at=>({format:format as 'landscape'|'portrait',at})))};
  },
  files:(job,draft,directory)=>collectMaQuindiFiles(job,draft,directory,signal),
  async deliver(transfer){
   calls.delivery++;
   const name='ma-quindi-'+date+'-'+transfer.digest,staging=path.join(server,'incoming',name);
   await mkdir(path.dirname(staging),{recursive:true,mode:0o700});
   await cp(transfer.directory,staging,{recursive:true});
   const code='from pathlib import Path\nfrom datetime import datetime\nimport json,runpy,sys\n'
    +'fn=runpy.run_path(sys.argv[1])["publish_ma_quindi"]\n'
    +'print(json.dumps(fn(sys.argv[2],base=Path(sys.argv[3]),public=Path(sys.argv[4]),now=datetime.fromisoformat(sys.argv[5]),preview=True)))';
   const receiver=path.resolve('../conclavia-deploy/remote/daily_covers.py');
   return JSON.parse((await exec('python3',['-c',code,receiver,name,server,publicRoot,fixture.now],{signal})).stdout);
  },
 }));
 return {proof:true,fixture:fixture.case,calls,result,site:publicRoot};
}
