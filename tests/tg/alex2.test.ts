import assert from 'node:assert/strict';
import {test} from 'node:test';
import timers from 'node:timers/promises';
import {mkdtemp,readFile,rm,writeFile,readdir} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {alex2Config,alex2ConfigStatus,verifyAlex2Identity} from '../../src/lib/tg/alex2-config';
import {alex2Passages,assembleAlex2Take,recordAlex2Passages,type Alex2Passage} from '../../src/lib/tg/alex2-speech';
import {dailyClosing,dailyGreeting} from '../../src/lib/tg/editorial';
import {dailyScriptDepthIssues} from '../../src/lib/tg/script-depth';
import {validMasterClock} from '../../src/lib/tg/media-contract';
import {alex2AudioTags,tgSpeechPlan} from '../../src/lib/tg/speech-plan';
import {createHash} from 'node:crypto';
import {alex2ConfigDigest} from '../../src/lib/tg/alex2-config';
import {TG_PRODUCTS} from '../../src/lib/tg/config';
import {mediaCheckIssues} from '../../src/lib/tg/final-review-policy';
import {synthesize} from '../../src/lib/tg/media';
import {classifyProviderFailure} from '../../src/lib/podcast/provider-failure';
import {technicalRetryDecision} from '../../src/lib/tg/technical-retry';
import type {TgManifest,TgSentence} from '../../src/lib/tg/types';

const sentence=(text:string,storyId='news'):TgSentence=>({text,storyId,speaker:0,mood:'attention',intensity:.5,intent:'explain',sourceIds:[]});

const identityConfig={apiKey:'offline-only',voiceId:'synthetic-voice-id',model:'eleven_v4' as const,settings:undefined};
test('voice identity defers long Retry-After to the worker and stops after two local retries',async t=>{
 let status=401,calls=0;
 const waits:number[]=[];
 t.mock.method(timers,'setTimeout',async(ms:number)=>{waits.push(ms);});
 t.mock.method(globalThis,'fetch',async()=>{calls++;return new Response('private provider details',{status,headers:status===429?{'retry-after':'360'}:{}});});
 const now=new Date('2026-12-08T05:30:00Z');
 for(const [code,kind,retry] of [[401,'permanent',false],[403,'permanent',false],[404,'permanent',false],[429,'rate_limit',true],[503,'transient',true]] as const){
  status=code;
  await assert.rejects(verifyAlex2Identity(AbortSignal.timeout(5000),identityConfig),error=>{
   const decision=technicalRetryDecision(error,8,now,true);
   assert.equal(decision.failure.kind,kind);assert.equal(decision.failure.statusCode,status);assert.equal(decision.retry,retry);
   if(status===429)assert.equal(decision.nextProductionAttemptAt,'2026-12-08T05:36:00.000Z');
   assert.doesNotMatch((error as Error).message,/private provider details/u);return true;
  });
 }
 assert.equal(calls,7);
 assert.deepEqual(waits,[2000,5000]);
});
test('only the identity GET retries a short throttle and a connection failure before accepting Alex',async t=>{
 const waits:number[]=[],requests:string[]=[];
 const signal=AbortSignal.timeout(5000);
 t.mock.method(timers,'setTimeout',async(ms:number,_:unknown,options:{signal:AbortSignal})=>{
  assert.equal(options.signal,signal);
  waits.push(ms);
 });
 t.mock.method(globalThis,'fetch',async(input:string,init:RequestInit)=>{
  requests.push((init.method??'GET')+' '+input);
  if(requests.length===1)return Response.json({detail:{status:'system_busy'}},{status:429,headers:{'retry-after':'4'}});
  if(requests.length===2)throw new TypeError('fetch failed');
  return Response.json({voice_id:identityConfig.voiceId,name:'Alex 2 - daily'});
 });
 assert.equal(await verifyAlex2Identity(signal,identityConfig),identityConfig);
 assert.deepEqual(waits,[4000,5000]);
 assert.deepEqual(requests,Array(3).fill('GET https://api.elevenlabs.io/v1/voices/'+identityConfig.voiceId));
});
test('identity retries stop for exhausted quota, identity mismatch and malformed HTTP 200',async t=>{
 let calls=0;
 const replies=[
  Response.json({detail:{status:'quota_exceeded',message:'private diagnostic'}},{status:429}),
  Response.json({voice_id:identityConfig.voiceId,name:'Another voice'}),
  Response.json({voice_id:'unexpected',name:'Alex 2 - daily'}),
 ];
 t.mock.method(globalThis,'fetch',async()=>replies[calls++]);
 t.mock.method(timers,'setTimeout',async()=>assert.fail('unexpected retry'));
 const check=()=>verifyAlex2Identity(AbortSignal.timeout(5000),identityConfig);
 await assert.rejects(check(),error=>{
  const failure=classifyProviderFailure(error);
  assert.equal(failure.kind,'credits_exhausted');
  assert.equal(failure.retryable,false);
  assert.doesNotMatch((error as Error).message,/private diagnostic/u);
  return true;
 });
 await assert.rejects(check(),/nessuna sostituzione automatica/);
 await assert.rejects(check(),/ElevenLabs API 502/);
 assert.equal(calls,3);
});
test('aborting the identity GET or the backoff cancels every subsequent attempt',async t=>{
 let calls=0;
 const controller=new AbortController();
 t.mock.method(globalThis,'fetch',async()=>{calls++;return new Response(null,{status:503});});
 t.mock.method(timers,'setTimeout',async()=>{controller.abort();});
 await assert.rejects(verifyAlex2Identity(controller.signal,identityConfig),{name:'AbortError'});
 await assert.rejects(verifyAlex2Identity(controller.signal,identityConfig),{name:'AbortError'});
 assert.equal(calls,1);
});
function passage(sentences:TgSentence[]):Alex2Passage{
  const text=sentences.map(s=>s.text).join(' '), tokens=text.split(/\s+/u);
  const words=tokens.map((text,i)=>({text,start:.1+i*.25,end:.28+i*.25}));
  const pcm=Buffer.alloc(Math.ceil((tokens.length*.25+.4)*24000)*2);
  for(const w of words)for(let i=Math.ceil(w.start*24000);i<Math.floor(w.end*24000);i++)pcm.writeInt16LE(Math.round(Math.sin(i*.2)*5000),i*2);
  return {sentences,words,pcm};
}

test('existing semantic moods direct voice without random variation, extra passages or changes to the script',()=>{
  const lines=[{...sentence('È un fatto grave.'),mood:'empathy' as const},{...sentence('Resta da chiarire.'),mood:'empathy' as const},sentence('Spieghiamo i dati.'),{...sentence('Che cosa cambia?'),mood:'curiosity' as const}];
  const original=JSON.stringify(lines),tags=alex2AudioTags(lines),joined=lines.map(s=>s.text).join(' ');
  assert.equal(alex2Passages(lines).length,1);assert.equal(tags.length,3);assert.match(tags[0].tag,/serious, gentle/);
  assert.equal(joined.slice(tags[1].offset),'Spieghiamo i dati. Che cosa cambia?');assert.match(tags[2].tag,/curious/);
  assert.deepEqual(alex2AudioTags(lines),tags);assert.equal(JSON.stringify(lines),original);
});

test('historical plain takes remain reusable and their attempt markers cannot be bypassed by new direction',async()=>{
  const directory=await mkdtemp(path.join(os.tmpdir(),'daily-old-direction-')),original=globalThis.fetch;
  const values={ELEVENLABS_API_KEY:'synthetic-test-key',TG_IT_ELEVENLABS_VOICE_ID:'synthetic-voice-id',TG_ELEVENLABS_MODEL_ID:'eleven_v4',TG_ARTIFACT_DIR:directory};
  const saved=Object.fromEntries(Object.keys(values).map(k=>[k,process.env[k]]));Object.assign(process.env,values);
  globalThis.fetch=async(_url,init)=>{assert.notEqual(init?.method,'POST','No repeated paid synthesis');return Response.json({voice_id:values.TG_IT_ELEVENLABS_VOICE_ID,name:'Alex 2 - daily'});};
  try{
    const lines=[sentence('Ciao Daily.')],id='9'.repeat(24),old=passage(lines),config=alex2Config();
    const key=createHash('sha256').update(JSON.stringify({version:1,config:alex2ConfigDigest(config),text:'Ciao Daily.',previousText:undefined,nextText:undefined})).digest('hex');
    const cache=path.join(directory,id,'.speech','alex2');await (await import('node:fs/promises')).mkdir(cache,{recursive:true});
    await writeFile(path.join(cache,key+'.pcm'),old.pcm);
    await writeFile(path.join(cache,key+'.json'),JSON.stringify({pcmSha256:createHash('sha256').update(old.pcm).digest('hex'),words:old.words}));
    const replay=await recordAlex2Passages(id,lines,AbortSignal.timeout(5000));assert.deepEqual(replay[0].pcm,old.pcm);assert.deepEqual(replay[0].words,old.words);
    await rm(path.join(cache,key+'.json'));await writeFile(path.join(cache,key+'.attempt.json'),'{}');
    await assert.rejects(recordAlex2Passages(id,lines,AbortSignal.timeout(5000)),/già iniziata/u);
  }finally{globalThis.fetch=original;for(const [k,v]of Object.entries(saved))if(v===undefined)delete process.env[k];else process.env[k]=v;await rm(directory,{recursive:true,force:true});}
});

test('same words with different mood use different directed cache keys, while identical direction is synthesized once',async()=>{
  const directory=await mkdtemp(path.join(os.tmpdir(),'daily-directed-cache-')),original=globalThis.fetch;
  const values={ELEVENLABS_API_KEY:'synthetic-test-key',TG_IT_ELEVENLABS_VOICE_ID:'synthetic-voice-id',TG_ELEVENLABS_MODEL_ID:'eleven_v4',TG_ARTIFACT_DIR:directory};
  const saved=Object.fromEntries(Object.keys(values).map(k=>[k,process.env[k]]));Object.assign(process.env,values);const requests:string[]=[];
  globalThis.fetch=async(_url,init)=>{
    if(init?.method!=='POST')return Response.json({voice_id:values.TG_IT_ELEVENLABS_VOICE_ID,name:'Alex 2 - daily'});
    const directed=JSON.parse(String(init.body)).text as string;requests.push(directed);const chars=[...directed.replace(/\[[a-z, -]+\] /gu,'')];
    return Response.json({audio_base64:Buffer.alloc(48000).toString('base64'),alignment:{characters:chars,character_start_times_seconds:chars.map((_,i)=>i*.04),character_end_times_seconds:chars.map((_,i)=>(i+1)*.04)}});
  };
  try{
    const lines=[sentence('Ciao Daily.')],changed=[{...lines[0],mood:'empathy' as const}],id='8'.repeat(24);
    for(const copy of [lines,lines,changed,changed])await recordAlex2Passages(id,copy,AbortSignal.timeout(5000));
    assert.equal(requests.length,2);assert.equal(requests[0],`[${alex2AudioTags(lines)[0].tag}] Ciao Daily.`);assert.equal(requests[1],`[${alex2AudioTags(changed)[0].tag}] Ciao Daily.`);
  }finally{globalThis.fetch=original;for(const [k,v]of Object.entries(saved))if(v===undefined)delete process.env[k];else process.env[k]=v;await rm(directory,{recursive:true,force:true});}
});

test('private Alex 2 status exposes booleans, requires explicit model and cannot choose another casting',()=>{
  const env={ELEVENLABS_API_KEY:'synthetic-secret',TG_IT_ELEVENLABS_VOICE_ID:'synthetic-voice-id',TG_ELEVENLABS_MODEL_ID:'eleven_v4'};
  assert.equal(alex2ConfigStatus(env).configured,true);
  assert.ok(!JSON.stringify(alex2ConfigStatus(env)).includes('synthetic-secret'));
  assert.throws(()=>alex2Config({...env,TG_ELEVENLABS_MODEL_ID:'eleven_multilingual_v2'}));
  assert.throws(()=>alex2Config({...env,TG_IT_ELEVENLABS_SETTINGS:'{"speed":1.2}'}));
  assert.equal(tgSpeechPlan({...TG_PRODUCTS[0],productionStandard:'cdaily-v1'}).provider,'elevenlabs');
});

test('moods remain clauses within a connected story; actual intro pause and comment pointer share native word times',()=>{
  const intro=[sentence(dailyGreeting('it','2026-10-24'),'intro'),sentence('Ecco le notizie da capire.','intro')];
  const body=[sentence('Il fatto è verificato.'),{...sentence('Gli effetti restano da confermare.'),mood:'doubt' as const,intent:'reflect' as const}];
  const closing=dailyClosing('it');
  assert.equal(alex2Passages([...intro,...body,...closing]).length,3);
  const take=assembleAlex2Take([passage(intro),passage(body),passage(closing)],'2026-10-24');
  assert.ok(Math.abs(take.cues[2].start-take.cues[1].end-.5)<1/24000);
  assert.ok(take.cues.every(c=>c.alignment==='word'));
  assert.deepEqual(take.cues.map(c=>c.text),[...intro,...body,...closing].map(c=>c.text));
  const cue=take.cues.find(c=>c.intent==='point-down')!, word=take.words.find(w=>w.text==='commenti')!;
  assert.ok(Math.abs(cue.start+cue.gestureAccent!-word.start)<1e-6);
  assert.equal(cue.choreography?.strokes[0].kind,'point-down');
  assert.ok(cue.levels!.some(level=>level>0));
  assert.ok(take.cues[3].choreography,'semantic acting survives the mood change');
});

test('story changes preserve the complete connected body PCM, including releases and breaths between measured words',()=>{
  const intro=passage([sentence('Una introduzione.','intro')]);
  const body=passage([sentence('Un primo servizio.','a'),sentence('Un altro servizio.','b')]);
  // Nonzero samples in the word-free gap model a release/breath that must
  // never be split by a forced two-second pause at a story ID change.
  for(let i=0;i<body.pcm.length/2;i++)body.pcm.writeInt16LE(500+(i%137),i*2);
  const take=assembleAlex2Take([intro,body,passage(dailyClosing('it'))],'2026-11-10');
  const words=take.words.slice(intro.words.length,intro.words.length+body.words.length);
  const offset=words[0].start-body.words[0].start,first=Math.round(offset*24000)*2;
  assert.deepEqual(take.pcm.subarray(first,first+body.pcm.length),body.pcm);
  for(let i=0;i<words.length;i++){
    assert.ok(Math.abs(words[i].start-body.words[i].start-offset)<1/24000);
    assert.ok(Math.abs(words[i].end-body.words[i].end-offset)<1/24000);
  }
  assert.ok(take.cues[2].start-take.cues[1].end<.1);
});

test('a short multi-story bulletin is stopped before it can be mistaken for the explained Daily',()=>{
  const product={...TG_PRODUCTS[0],productionStandard:'cdaily-v1' as const};
  const script={title:'Test',description:'Test',sentences:Array.from({length:5},(_,i)=>sentence('Solo un titolo molto breve.',`story-${i}`))};
  assert.ok(dailyScriptDepthIssues(product,script).length>=6);
  assert.deepEqual(dailyScriptDepthIssues({...product,productionStandard:undefined},script),[]);
});

test('natural master duration is distinct from its editorial target; low FPS and wrong pause/voice are blocked',()=>{
  const product={...TG_PRODUCTS[0],productionStandard:'cdaily-v1' as const};
  const take=assembleAlex2Take([passage([sentence('Ciao Daily.','intro')]),passage([sentence('Test.')]),passage(dailyClosing('it'))],'2026-10-24');
  const manifest:TgManifest={version:1,product,date:'2026-10-24',seconds:326.64,fps:50,lipSync:'word-anchored-estimate',speech:tgSpeechPlan(product),
    voiceConfigSha256:'a'.repeat(64),openingPause:take.openingPause,stories:[],sources:[],cues:take.cues};
  assert.equal(validMasterClock(product,manifest),true);
  assert.equal(validMasterClock(product,{...manifest,seconds:599.9}),true);
  for(const change of [{seconds:600},{fps:25},{speech:{...manifest.speech!,voices:['Another voice']}},{openingPause:{...manifest.openingPause!,wordGapSeconds:.18}}])assert.equal(validMasterClock(product,{...manifest,...change} as TgManifest),false);
  const media=([{format:'landscape',width:1920,height:1080},{format:'portrait',width:1080,height:1920}] as const).map(m=>({...m,seconds:326.64,fps:50,rms:.1,peak:.8,clippedRatio:0,leadingSilence:.1,trailingSilence:1}));
  assert.deepEqual(mediaCheckIssues(media,manifest.seconds,true),[]);
  assert.ok(mediaCheckIssues(media.map(m=>({...m,fps:25})),manifest.seconds,true).length);
});

test('the production synthesis route preserves natural speed, the editorial target and the same cached take for both formats',async()=>{
  const directory=await mkdtemp(path.join(os.tmpdir(),'daily-alex2-production-')),original=globalThis.fetch;
  const values={ELEVENLABS_API_KEY:'synthetic-test-key',TG_IT_ELEVENLABS_VOICE_ID:'synthetic-voice-id',TG_ELEVENLABS_MODEL_ID:'eleven_v4',TG_ARTIFACT_DIR:directory,PODCAST_SPEECH_ENABLED:'true'};
  const saved=Object.fromEntries(Object.keys(values).map(k=>[k,process.env[k]]));Object.assign(process.env,values);
  let calls=0;
  globalThis.fetch=async(_url,init)=>{
    if(init?.method!=='POST')return Response.json({voice_id:values.TG_IT_ELEVENLABS_VOICE_ID,name:'Alex 2 - daily'});
    calls++;
    const text=(JSON.parse(String(init.body)).text as string).replace(/\[[a-z, -]+\] /gu,''),chars=[...text],seconds=text.length>1000?185:8;
    const pcm=Buffer.alloc(seconds*48000);
    for(let i=2400;i<pcm.length/2-2400;i++)pcm.writeInt16LE(Math.round(Math.sin(i*.2)*5000),i*2);
    const step=(seconds-.3)/chars.length;
    return Response.json({audio_base64:pcm.toString('base64'),alignment:{characters:chars,character_start_times_seconds:chars.map((_,i)=>.1+i*step),character_end_times_seconds:chars.map((_,i)=>.1+(i+1)*step)}});
  };
  try{
    const product={...TG_PRODUCTS[0],productionStandard:'cdaily-v1' as const};
    const body=Array.from({length:20},()=>sentence('Il fatto verificato richiede una spiegazione chiara per capire le conseguenze.'));
    const script={title:'Fixture sintetica',description:'Solo un test, senza notizie reali.',sentences:[sentence(dailyGreeting('it','2026-10-24'),'intro'),...body,...dailyClosing('it')]};
    const research={stories:[],sources:[],collectedAt:new Date().toISOString(),searchCalls:0,warnings:[]};
    const manifest=await synthesize('3'.repeat(24),product,'2026-10-24',research,script,AbortSignal.timeout(30000));
    assert.equal(calls,3);assert.equal(manifest.product.seconds,300);assert.notEqual(manifest.seconds,300);
    assert.equal(manifest.fps,50);assert.equal(manifest.lipSync,'word-anchored-estimate');assert.equal(validMasterClock(product,manifest),true);
    await synthesize('3'.repeat(24),product,'2026-10-24',research,script,AbortSignal.timeout(30000));assert.equal(calls,3);
    const raw=await readFile(path.join(directory,'3'.repeat(24),'raw.wav'));
    assert.ok(raw.length/48000<205,'the take is never slowed to fill 300 seconds');
  }finally{globalThis.fetch=original;for(const [key,value]of Object.entries(saved)){if(value===undefined)delete process.env[key];else process.env[key]=value;}await rm(directory,{recursive:true,force:true});}
});

test('completed takes reuse PCM and timing; changed cache or uncertain paid call cannot trigger rebilling',async()=>{
  const directory=await mkdtemp(path.join(os.tmpdir(),'daily-alex2-')),original=globalThis.fetch;
  const values={ELEVENLABS_API_KEY:'synthetic-test-key',TG_IT_ELEVENLABS_VOICE_ID:'synthetic-voice-id',TG_ELEVENLABS_MODEL_ID:'eleven_v4',TG_ARTIFACT_DIR:directory};
  const saved=Object.fromEntries(Object.keys(values).map(k=>[k,process.env[k]]));Object.assign(process.env,values);
  let paid=0,fail=false;
  globalThis.fetch=async(url,init)=>{
    assert.ok(String(url).startsWith('https://api.elevenlabs.io/'));
    if(init?.method!=='POST')return Response.json({voice_id:values.TG_IT_ELEVENLABS_VOICE_ID,name:'Alex 2 - daily'});
    paid++;if(fail)throw Error('uncertain result');
    const text=(JSON.parse(String(init?.body)).text as string).replace(/\[[a-z, -]+\] /gu,''),chars=[...text];
    return Response.json({audio_base64:Buffer.alloc(48000).toString('base64'),alignment:{characters:chars,character_start_times_seconds:chars.map((_,i)=>i*.02),character_end_times_seconds:chars.map((_,i)=>(i+1)*.02)}});
  };
  try{
    const id='1'.repeat(24),lines=[sentence('Ciao Daily.')];
    const first=await recordAlex2Passages(id,lines,AbortSignal.timeout(10000));
    const again=await recordAlex2Passages(id,lines,AbortSignal.timeout(10000));
    assert.equal(paid,1);assert.deepEqual(again[0].pcm,first[0].pcm);assert.deepEqual(again[0].words,first[0].words);
    const cache=path.join(directory,id,'.speech','alex2'),name=(await readdir(cache)).find(n=>n.endsWith('.json')&&!n.endsWith('.attempt.json'))!;
    const metadata=JSON.parse(await readFile(path.join(cache,name),'utf8'));metadata.words=[];
    await writeFile(path.join(cache,name),JSON.stringify(metadata));
    await assert.rejects(recordAlex2Passages(id,lines,AbortSignal.timeout(10000)),/Cache/);assert.equal(paid,1);
    fail=true;
    await assert.rejects(recordAlex2Passages('2'.repeat(24),lines,AbortSignal.timeout(10000)),/Registrazione/);
    await assert.rejects(recordAlex2Passages('2'.repeat(24),lines,AbortSignal.timeout(10000)),/già iniziata/);
    assert.equal(paid,2,'uncertain successful/failed synthesis is never automatically rebilled');
  }finally{globalThis.fetch=original;for(const [key,value]of Object.entries(saved)){if(value===undefined)delete process.env[key];else process.env[key]=value;}await rm(directory,{recursive:true,force:true});}
});

test('the automatic Daily resumes a definitively refused voice request with identical text and leaves other refusals stopped',async t=>{
  const directory=await mkdtemp(path.join(os.tmpdir(),'daily-alex2-rate-'));
  const values={ELEVENLABS_API_KEY:'synthetic-test-key',TG_IT_ELEVENLABS_VOICE_ID:'synthetic-voice-id',TG_ELEVENLABS_MODEL_ID:'eleven_v4',TG_ARTIFACT_DIR:directory};
  const saved=Object.fromEntries(Object.keys(values).map(k=>[k,process.env[k]]));Object.assign(process.env,values);
  t.after(async()=>{for(const [key,value]of Object.entries(saved)){if(value===undefined)delete process.env[key];else process.env[key]=value;}await rm(directory,{recursive:true,force:true});});
  const bodies:string[]=[];
  let code:string|undefined='system_busy';
  t.mock.method(globalThis,'fetch',async (_url:unknown,init?:RequestInit)=>{
    if(init?.method!=='POST')return Response.json({voice_id:values.TG_IT_ELEVENLABS_VOICE_ID,name:'Alex 2 - daily'});
    bodies.push(String(init.body));
    if(code)return Response.json({detail:{code}},{status:429,headers:{'Retry-After':'600'}});
    const text=(JSON.parse(String(init.body)).text as string).replace(/\[[a-z, -]+\] /gu,''),chars=[...text];
    return Response.json({audio_base64:Buffer.alloc(48000).toString('base64'),alignment:{characters:chars,character_start_times_seconds:chars.map((_,i)=>i*.02),character_end_times_seconds:chars.map((_,i)=>(i+1)*.02)}});
  });
  const record=(id:string)=>recordAlex2Passages(id.repeat(24),[sentence('Ciao Daily.')],AbortSignal.timeout(10000),{retryRefusedVoice:true});
  await assert.rejects(record('1'),error=>{
    assert.deepEqual(classifyProviderFailure(error),{kind:'rate_limit',retryable:true,statusCode:429,code:'system_busy',retryAfterMs:600000});
    const now=new Date('2026-12-01T08:00:00Z');
    assert.equal(technicalRetryDecision(error,6,now,true).nextProductionAttemptAt,'2026-12-01T08:10:00.000Z');
    return true;
  });
  code=undefined;
  await record('1');
  await record('1');
  assert.equal(bodies.length,2);
  assert.equal(bodies[0],bodies[1]);
  code='daily_generation_limit_reached';
  await assert.rejects(record('2'),/Registrazione Alex 2 non completata/u);
  await assert.rejects(record('2'),/già iniziata/u);
  assert.equal(bodies.length,3);
});
