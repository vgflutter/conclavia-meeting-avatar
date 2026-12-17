import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,mkdtemp,readdir,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {test,type TestContext} from 'node:test';
import {SPEECH_SAMPLE_RATE as rate} from '@conclavia/avatar-kit/speech';
import {alex2Config,alex2ConfigDigest} from '../../src/lib/tg/alex2-config';
import {alex2SynthesisVerified} from '../../src/lib/tg/alex2-proof';
import {recordAlex2Passages} from '../../src/lib/tg/alex2-speech';
import {captionEvidenceIsBound} from '../../src/lib/tg/final-review-policy';
import type {TgCaptionEvidence,TgSentence} from '../../src/lib/tg/types';
import {reviewFixture} from './fixtures';

const text='Il progetto interessa molti cittadini europei.';
const sentence:TgSentence={text,storyId:'test',speaker:0,mood:'attention',intensity:.5,sourceIds:[]};
const timingSource='elevenlabs-native-characters+pcm-end';
const sha=(data:string|Buffer)=>createHash('sha256').update(data).digest('hex');
const id=(n:number)=>n.toString(16).padStart(24,'0');

// A three-second take with a voiced final word at 2.08s, fading away by
// 2.56s. The provider puts just its final vowel and punctuation past the PCM.
function recording({spokenEnd=2.56,nativeEnd=3.184}={}){
 const pcm=Buffer.alloc(3*rate*2);
 // A low recording noise floor distinguishes quiet from digital padding.
 for(let n=0;n<pcm.length/2;n++)pcm.writeInt16LE((n*17%11)%5-2,2*n);
 const words=text.split(' ').map((word,i,all)=>({word,start:(8+40*i)/100,end:i===all.length-1?spokenEnd:(40+40*i)/100}));
 const spans=words.flatMap(({word,start,end},i)=>{
  for(let n=Math.round(start*rate);n<Math.round(end*rate);n++){
   const fade=Math.min(1,(end-n/rate)/.14);
   pcm.writeInt16LE(Math.round(4000*fade*Math.sin(2*Math.PI*180*n/rate)),2*n);
  }
  const last=i===words.length-1;
  const step=(end-start)/word.length;
  return [...(i?[{character:' ',start,end:start}]:[]),...[...word].map((character,j)=>({
   character,start:last&&j===word.length-1?nativeEnd:start+j*step,
   end:last&&j>=word.length-2?nativeEnd:start+(j+1)*step,
  }))];
 });
 const body=JSON.stringify({audio_base64:pcm.toString('base64'),alignment:{
  characters:spans.map(s=>s.character),character_start_times_seconds:spans.map(s=>s.start),character_end_times_seconds:spans.map(s=>s.end),
 }});
 return {pcm,body,words,nativeEnd,spokenEnd};
}

async function setup(t:TestContext,take=recording()){
 const root=await mkdtemp(path.join(tmpdir(),'daily-native-tail-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 for(const [key,value] of Object.entries({TG_ARTIFACT_DIR:root,TG_ELEVENLABS_API_KEY:'offline-only',TG_IT_ELEVENLABS_VOICE_ID:'offline-voice-id',TG_ELEVENLABS_MODEL_ID:'eleven_v4',OPENAI_API_KEY:'offline-only'})){
  const old=process.env[key];process.env[key]=value;
  t.after(()=>{if(old===undefined)delete process.env[key];else process.env[key]=old;});
 }
 const calls={tts:0,asr:0};
 t.mock.method(globalThis,'fetch',async(input:unknown,init?:RequestInit)=>{
  const url=String(input);
  if(url==='https://api.elevenlabs.io/v1/voices/offline-voice-id')return Response.json({voice_id:'offline-voice-id',name:'Alex 2 - daily'});
  if(url==='https://api.openai.com/v1/audio/transcriptions'){calls.asr++;return new Response(null,{status:503});}
  assert.equal(new URL(url).pathname,'/v1/text-to-speech/offline-voice-id/with-timestamps');
  assert.ok(JSON.parse(init!.body as string).text.endsWith(text));
  calls.tts++;return new Response(take.body);
 });
 const dir=(job:string)=>path.join(root,job,'.speech','alex2');
 const seed=async(job:string)=>{
  await mkdir(dir(job),{recursive:true});
  const file=path.join(dir(job),sha(JSON.stringify({version:1,config:alex2ConfigDigest(alex2Config()),text})));
  await writeFile(file+'.response.json',take.body);
  return file;
 };
 const run=(job:string,editionDate='2026-12-16',retryRefusedVoice=true)=>
  recordAlex2Passages(job,[sentence],AbortSignal.timeout(10000),{editionDate,retryRefusedVoice});
 return {calls,dir,seed,run,...take};
}

test('the automatic recorder measures just the missing end, persists its provenance and replays unchanged audio without ASR',async t=>{
 const f=await setup(t),job=id(1);
 const [take]=await f.run(job);
 assert.equal(take.timingSource,timingSource);
 assert.deepEqual(take.pcm,f.pcm);
 assert.equal(take.words.length,f.words.length);
 for(const [i,word] of take.words.entries()){
  const expected=f.words[i];
  assert.equal(word.text,expected.word);
  assert.equal(word.start,expected.start);
  assert.ok(Math.abs(word.end-expected.end)<(i===take.words.length-1 ? .015 : 1e-8));
 }
 const files=await readdir(f.dir(job));
 const file=path.join(f.dir(job),files.find(name=>name.endsWith('.pcm'))!.slice(0,-4));
 const receipt=await readFile(file+'.json','utf8');
 const metadata=JSON.parse(receipt);
 assert.equal(metadata.timingSource,timingSource);
 assert.equal(metadata.pcmSha256,sha(f.pcm));
 assert.equal(metadata.recovery.method,'native-onset-pcm-end-v1');
 assert.equal(metadata.recovery.sourcePcmSha256,sha(f.pcm));
 assert.equal(metadata.recovery.nativeEnd,f.nativeEnd);
 assert.deepEqual(metadata.recovery.word,take.words.at(-1));
 assert.equal(metadata.recovery.quietFromSample,Math.round(take.words.at(-1)!.end*rate));
 assert.equal(metadata.recovery.quietToSample,f.pcm.length/2);
 assert.ok(metadata.recovery.quietToSample-metadata.recovery.quietFromSample>=.3*rate);
 assert.equal(metadata.recovery.trailingSamples,0);
 assert.equal(await readFile(file+'.response.json','utf8'),f.body);
 assert.ok(alex2SynthesisVerified(),'a short verified take must remain valid in the voice readiness check');
 const [cached]=await f.run(job);
 assert.equal(cached.timingSource,timingSource);
 assert.deepEqual(cached.words,take.words);
 assert.deepEqual(cached.pcm,f.pcm);
 assert.equal(await readFile(file+'.json','utf8'),receipt);
 assert.ok(alex2SynthesisVerified(),'cached recording retains the measured boundary');
 metadata.recovery.quietFromSample++;
 await writeFile(file+'.json',JSON.stringify(metadata));
 await assert.rejects(f.run(job),/Cache Alex 2 alterata/);
 assert.deepEqual(f.calls,{tts:1,asr:0});
 assert.ok(!(await readdir(f.dir(job))).some(name=>name.includes('.asr')||name.includes('.terminal-replacement-')));
});

test('older and manual editions retain their existing alignment path',async t=>{
 const f=await setup(t);
 for(const [job,date,automatic] of [[id(2),'2026-12-15',true],[id(3),'2026-12-16',false]] as const){
  const file=await f.seed(job);
  await assert.rejects(f.run(job,date,automatic),/Misurazione finale|Riallineamento Alex/u);
  assert.equal(await readFile(file+'.response.json','utf8'),f.body);
 }
 assert.deepEqual(f.calls,{tts:0,asr:2});
});

test('a saved full measurement wins over a fresh acoustic repair',async t=>{
 const f=await setup(t),job=id(4),file=await f.seed(job);
 const words=structuredClone(f.words);
 words.at(-1)!.end=2.63;
 const body=JSON.stringify({text,words});
 await writeFile(file+'.asr-response.json',body);
 const [take]=await f.run(job);
 assert.equal(take.timingSource,'elevenlabs-native-characters+whisper-1-verified-anchors');
 assert.equal(take.words.at(-1)?.end,2.63);
 assert.equal(await readFile(file+'.asr-response.json','utf8'),body);
 assert.deepEqual(f.calls,{tts:0,asr:0});
});

test('previously uncertain v2, v3 and full attempts keep their original resolution paths and markers',async t=>{
 const f=await setup(t),marker=JSON.stringify({binding:'0'.repeat(64),startedAt:'2026-12-16T05:10:00.000Z'});
 for(const [i,suffix] of ['.asr-targeted-attempt.json','.asr-targeted-v3-attempt.json','.asr-attempt.json'].entries()){
  const job=id(5+i),file=await f.seed(job);
  await writeFile(file+suffix,marker);
  await assert.rejects(f.run(job),/esito incerto|senza risposta confermata/u);
  assert.equal(await readFile(file+suffix,'utf8'),marker);
  // A full-ASR marker can still reach the existing independent narrow request.
  assert.equal(f.calls.asr,i===2?1:0);
 }
 assert.equal(f.calls.tts,0);
});

test('a short tail or excessive overflow cannot produce a local success',async t=>{
 const f=await setup(t);
 for(const [i,variant] of [{spokenEnd:2.86},{nativeEnd:3.26}].entries()){
  const job=id(8+i),file=await f.seed(job);
  await writeFile(file+'.response.json',recording(variant).body);
  await assert.rejects(f.run(job),/Misurazione finale/u);
 }
 assert.deepEqual(f.calls,{tts:0,asr:2});
});

test('a saved replacement attempt cannot be bypassed by locally accepting the original take',async t=>{
 const f=await setup(t),job=id(10),file=await f.seed(job);
 const marker=JSON.stringify({version:1,startedAt:'2026-12-16T05:10:00.000Z'});
 await writeFile(file+'.terminal-replacement-v1.attempt.json',marker);
 await assert.rejects(f.run(job),/Misurazione finale|esito incerto/u);
 assert.equal(await readFile(file+'.terminal-replacement-v1.attempt.json','utf8'),marker);
 assert.equal(f.calls.tts,0);
});

test('caption evidence accepts the measured PCM end only for the eligible automatic Daily',()=>{
 const job=reviewFixture(new Date('2026-12-16T05:00:00Z'));
 job.product={...job.product,productionStandard:'cdaily-v1',publicationDriver:'chatgpt-work',siteFirst:true,automatic:true,
  productionMode:'full',editorialMode:'source-based',textReviewMode:'ai'};
 job.script!.sentences=[sentence];
 const evidence:TgCaptionEvidence={mode:'separate-webvtt',textVerified:true,timingVerified:true,words:6,measuredAnchors:6,
  cues:2,maxLines:2,maxLineCharacters:32,timingSha256:'a'.repeat(64),vttSha256:job.assets.find(a=>a.name==='captions.vtt')!.sha256,
  timingSources:['elevenlabs-native-characters',timingSource],samples:[{start:2.08,end:2.56,text:'europei.'}]};
 assert.ok(captionEvidenceIsBound(job,evidence));
 assert.equal(captionEvidenceIsBound({...job,date:'2026-12-15'},evidence),false);
 assert.equal(captionEvidenceIsBound({...job,product:{...job.product,automatic:false}},evidence),false);
 assert.equal(captionEvidenceIsBound({...job,product:{...job.product,siteFirst:false}},evidence),false);
 assert.equal(captionEvidenceIsBound(job,{...evidence,timingSources:['estimated']}),false);
 assert.equal(captionEvidenceIsBound(job,{...evidence,vttSha256:'f'.repeat(64)}),false);
});
