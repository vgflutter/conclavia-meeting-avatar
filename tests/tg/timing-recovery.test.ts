import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile,writeFile,mkdir,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {recordAlex2Passages} from '../../src/lib/tg/alex2-speech';
import {alex2Config,alex2ConfigDigest} from '../../src/lib/tg/alex2-config';
import {synthesize} from '../../src/lib/tg/media';
import {TG_PRODUCTS} from '../../src/lib/tg/config';
import {dailyGreeting,dailyClosing} from '../../src/lib/tg/editorial';
import type {TgSentence} from '../../src/lib/tg/types';

test('the automatic recorder replaces confirmed timing-only failures once across word positions and numeric endings, without rebilling uncertain or different copy',async t=>{
 const root=await mkdtemp(path.join(tmpdir(),'daily-timing-recovery-'));t.after(()=>rm(root,{recursive:true,force:true}));
 for(const [key,value] of Object.entries({TG_ARTIFACT_DIR:root,TG_ELEVENLABS_API_KEY:'offline-only',TG_IT_ELEVENLABS_VOICE_ID:'offline-voice-id',TG_ELEVENLABS_MODEL_ID:'eleven_v4',OPENAI_API_KEY:'offline-only'})){
  const previous=process.env[key];process.env[key]=value;t.after(()=>{if(previous===undefined)delete process.env[key];else process.env[key]=previous;});
 }
 const hash=(value:string|Buffer)=>createHash('sha256').update(value).digest('hex');
 const pcm=Buffer.alloc(2*48000);
 for(let i=0;i<pcm.length/2;i++)pcm.writeInt16LE(i%2?1500:-1500,i*2);
 const response=(text:string,invalidAt?:number)=>{
  const tokens=text.split(/\s+/u),step=1.8/tokens.length;
  const spans=tokens.flatMap((text,i)=>{
   const start=invalidAt!==undefined&&i>invalidAt?2.55+(i-invalidAt-1)*step:.05+i*step;
   const end=i===invalidAt?2.5:start+step-.05;
   return [...(i?[{character:' ',start,end:start}]:[]),...[...text].map((character,j)=>({character,start:start+(end-start)*j/text.length,end:start+(end-start)*(j+1)/text.length}))];
  });
  return JSON.stringify({audio_base64:pcm.toString('base64'),alignment:{characters:spans.map(s=>s.character),character_start_times_seconds:spans.map(s=>s.start),character_end_times_seconds:spans.map(s=>s.end)}});
 };
 const asr=(text:string)=>({text,words:text.split(/\s+/u).map((word,i)=>({word,start:.05+i*.35,end:.05+i*.35}))});
 let tts=0,asrCalls=0,expectedCopy='';
 t.mock.method(globalThis,'fetch',async(input:unknown,init?:RequestInit)=>{
  const url=String(input);
  if(url==='https://api.elevenlabs.io/v1/voices/offline-voice-id')return Response.json({voice_id:'offline-voice-id',name:'Alex 2 - daily'});
  if(url==='https://api.openai.com/v1/audio/transcriptions'){asrCalls++;throw Error('No new ASR is permitted with saved definitive or uncertain receipts');}
  assert.equal(new URL(url).origin,'https://api.elevenlabs.io');
  assert.equal(new URL(url).pathname,'/v1/text-to-speech/offline-voice-id/with-timestamps');
  tts++;assert.equal(JSON.parse(init!.body as string).text,expectedCopy);
  return new Response(response(expectedCopy));
 });
 async function prepare(id:string,text:string,invalidAt:number,transcript:string|undefined,wordTranscript=transcript){
  const dir=path.join(root,id,'.speech/alex2');await mkdir(dir,{recursive:true});
  const file=path.join(dir,hash(JSON.stringify({version:1,config:alex2ConfigDigest(alex2Config()),text})));
  const original=response(text,invalidAt);await writeFile(file+'.response.json',original);
  if(transcript===undefined)await writeFile(file+'.asr-attempt.json',JSON.stringify({startedAt:new Date().toISOString()}));
  else await writeFile(file+'.asr-response.json',JSON.stringify({...asr(wordTranscript!),text:transcript}));
  return {file,original};
 }
 const run=(id:string,text:string,automatic=true)=>{
  expectedCopy=text;
  const sentence:TgSentence={text,storyId:'synthetic',speaker:0,mood:'attention',intensity:.5,sourceIds:[]};
  return recordAlex2Passages(id,[sentence],AbortSignal.timeout(10000),{editionDate:'2026-12-09',retryRefusedVoice:automatic});
 };
 const text='La stima riguarda 58,9.';
 for(const [i,invalidAt] of [1,3].entries()){
  const id=String(i+1).repeat(24),saved=await prepare(id,text,invalidAt,text),before=tts;
  const [take]=await run(id,text);
  assert.equal(tts,before+1,'Both a nonterminal clock failure and a numeric final word use the same bounded replacement');
  assert.deepEqual(take.pcm,pcm);assert.equal(take.words.map(w=>w.text).join(' '),text);
  assert.ok(take.words.every((w,i)=>w.end>w.start&&w.end<=2&&(!i||w.start>=take.words[i-1].end)));
  const [again]=await run(id,text);assert.deepEqual(again.pcm,take.pcm);assert.deepEqual(again.words,take.words);
  assert.equal(again.timingSource,take.timingSource);assert.equal(tts,before+1);
  assert.equal(await readFile(saved.file+'.response.json','utf8'),saved.original,'The original paid take is preserved');
  const metadata=JSON.parse(await readFile(saved.file+'.json','utf8'));
  assert.ok(metadata.recovery.replacement);assert.equal(metadata.pcmSha256,hash(pcm));
 }
 const beforeNegatives=tts;
 for(const [i,receipt] of [
  {text:'La stima riguarda 58,8.'},
  {text:'La stima riguarda 58,9. Altro.'},
  {text:undefined},
  {text,words:'La stima riguarda 58,8.'},
 ].entries()){
  const id=String(i+3).repeat(24);await prepare(id,text,1,receipt.text,receipt.words??receipt.text);
  await assert.rejects(run(id,text));await assert.rejects(run(id,text));
  assert.equal(tts,beforeNegatives,'Different numbers, extra words and an uncertain ASR request cannot authorize a replacement');
 }
 const manual='7'.repeat(24);await prepare(manual,text,1,text);
 await assert.rejects(run(manual,text,false));await assert.rejects(run(manual,text,false));
 assert.equal(tts,beforeNegatives);assert.equal(asrCalls,0);
});

test('the Daily synthesis entry passes automatic recovery to the recorder and reuses the recovered master on restart',async t=>{
 const root=await mkdtemp(path.join(tmpdir(),'daily-synthesis-recovery-'));t.after(()=>rm(root,{recursive:true,force:true}));
 for(const [key,value] of Object.entries({TG_ARTIFACT_DIR:root,TG_ELEVENLABS_API_KEY:'offline-only',TG_IT_ELEVENLABS_VOICE_ID:'offline-voice-id',TG_ELEVENLABS_MODEL_ID:'eleven_v4',OPENAI_API_KEY:'offline-only',PODCAST_SPEECH_ENABLED:'true'})){
  const previous=process.env[key];process.env[key]=value;t.after(()=>{if(previous===undefined)delete process.env[key];else process.env[key]=previous;});
 }
 const line=(text:string,storyId='news'):TgSentence=>({text,storyId,speaker:0,mood:'attention',intensity:.5,intent:'explain',sourceIds:[]});
 // Same synthesis entry as today's worker; the earlier date keeps this
 // regression independent of the approved fixed bookend/sting assets.
 const date='2026-10-24',id='8'.repeat(24);
 const product={...TG_PRODUCTS[0],productionStandard:'cdaily-v1' as const,automatic:true,siteFirst:true,textReviewMode:'ai' as const};
 const script={title:'Synthetic timing recovery',description:'Offline production-path fixture.',sentences:[line(dailyGreeting('it',date),'intro'),
  ...Array.from({length:20},()=>line('La stima riguarda 58,9 unità. Il contesto verificato serve per capire il confronto.')),
  ...dailyClosing('it')]};
 const research={stories:[],sources:[],collectedAt:new Date().toISOString(),searchCalls:0,warnings:[]};
 let tts=0,asr=0,bodyCalls=0,bodyText='';
 t.mock.method(globalThis,'fetch',async(input:unknown,init?:RequestInit)=>{
  const url=String(input);
  if(url==='https://api.elevenlabs.io/v1/voices/offline-voice-id')return Response.json({voice_id:'offline-voice-id',name:'Alex 2 - daily'});
  if(url==='https://api.openai.com/v1/audio/transcriptions'){
   asr++;return Response.json({text:bodyText,words:bodyText.split(/\s+/u).map((word,i)=>({word,start:i*.1,end:i*.1}))});
  }
  assert.equal(new URL(url).pathname,'/v1/text-to-speech/offline-voice-id/with-timestamps');tts++;
  const text=(JSON.parse(init!.body as string).text as string).replace(/\[[a-z, -]+\] /gu,''),body=text.startsWith('La stima riguarda');
  if(body){bodyCalls++;bodyText=text;}
  const seconds=body?185:8,chars=[...text],step=(seconds-.3)/chars.length,pcm=Buffer.alloc(seconds*48000);
  for(let i=2400;i<pcm.length/2-2400;i++)pcm.writeInt16LE(i%2?1500:-1500,i*2);
  const bad=body&&bodyCalls===1,shift=(i:number)=>bad&&i>=3?seconds:0;
  return Response.json({audio_base64:pcm.toString('base64'),alignment:{characters:chars,
   character_start_times_seconds:chars.map((_,i)=>.1+i*step+shift(i)),
   character_end_times_seconds:chars.map((_,i)=>.1+(i+1)*step+shift(i))}});
 });
 const run=()=>synthesize(id,product,date,research,script,AbortSignal.timeout(30000),{retryRefusedVoice:true});
 const manifest=await run();assert.equal(bodyCalls,2,'The production entry must enable one body replacement');assert.equal(asr,1);
 assert.equal(manifest.fps,50);assert.equal(manifest.lipSync,'word-anchored-estimate');
 assert.deepEqual(manifest.cues.map(c=>c.text),script.sentences.map(s=>s.text));
 const track=await readFile(path.join(root,id,'raw.wav')),before=tts;
 const again=await run();assert.equal(tts,before);assert.equal(asr,1);assert.deepEqual(again,manifest);
 assert.deepEqual(await readFile(path.join(root,id,'raw.wav')),track);
});
