import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtemp,mkdir,rm,readdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import {assembleAlex2Take,recordAlex2Passages} from '../../src/lib/tg/alex2-speech';
import {alignAlex2Pcm,reviewedAsrSpellings} from '../../src/lib/tg/alex2-alignment';
import {elevenLabsSpeechPcm,ElevenLabsSpeechError} from '@conclavia/avatar-kit/speech/server';
import type {TgSentence} from '../../src/lib/tg/types';
import type {SpeechWord} from '@conclavia/avatar-kit/speech';
import {alex2Config,alex2ConfigDigest} from '../../src/lib/tg/alex2-config';
import {technicalRetryDecision} from '../../src/lib/tg/technical-retry';

test('only equivalent integer spellings can reconcile ASR; different facts remain blocked',()=>{
 assert.equal(reviewedAsrSpellings('Oggi ventisei ottobre',[{text:'Oggi',start:0,end:.2},{text:'26',start:.2,end:.5},{text:'ottobre',start:.5,end:.8}])[1].text,'ventisei');
 assert.throws(()=>reviewedAsrSpellings('Oggi ventisei ottobre',[{text:'Oggi',start:0,end:.2},{text:'27',start:.2,end:.5}]),/copione/);
});

test('numeric punctuation requires the same value; split decimals use the original ASR transcript, never a guess',()=>{
 const words=(...text:string[])=>text.map((text,i)=>({text,start:i*.3,end:(i+1)*.3}));
 assert.equal(reviewedAsrSpellings('58,9 euro',words('58.9','euro'))[0].text,'58.9');
 assert.equal(reviewedAsrSpellings('58,9 euro',words('58','9','euro'),'58,9 euro').length,3);
 assert.equal(reviewedAsrSpellings('8.622 persone',words('8622','persone'))[0].text,'8622');
 for(const raw of ['589','58,8','59,9','-58,9'])assert.throws(()=>reviewedAsrSpellings('58,9 euro',words(raw,'euro')),/numero|copione/);
 assert.throws(()=>reviewedAsrSpellings('58,9 euro',words('58','9','euro')),/separatore ambiguo/);
 assert.throws(()=>reviewedAsrSpellings('58,9 euro',words('58','9','euro'),'589 euro'),/numero/);
 assert.throws(()=>reviewedAsrSpellings('8,622 persone',words('8622','persone')),/numero/);
 assert.equal(reviewedAsrSpellings('megawattora',words('megavattora'))[0].text,'megawattora');
 assert.equal(reviewedAsrSpellings('dopoguerra',words('dopo','guerra')).map(w=>w.text).join(''),'dopoguerra');
 assert.throws(()=>reviewedAsrSpellings('Seul',words('Seoul')),/copione/,'proper names are not fuzzy matched');
});

test('two possible measured suffixes remain ambiguous instead of selecting one arbitrarily',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'daily-ambiguous-suffix-'));
 try{
  const file=path.join(dir,'take');
  await writeFile(file+'.asr.json',JSON.stringify([{text:'coda',start:.5,end:1},{text:'coda',start:.5,end:1}]));
  await assert.rejects(alignAlex2Pcm(file,['Fine coda.'],Buffer.alloc(2*48000),AbortSignal.timeout(10000),[{text:'Fine',start:0,end:.3}]),/completo e univoco/);
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('real 10 November: retain all 335 native words and its incomplete word start, with the saved ASR end',async()=>{
 const f=JSON.parse(await readFile(new URL('./fixtures/alex2-overlap-real-20261110.json',import.meta.url),'utf8'));
 const texts=f.sentences.map((s:TgSentence)=>s.text),pcm=Buffer.alloc(f.pcmBytes),text=texts.join(' ');
 let prefix:SpeechWord[]=[],wordStart:{text:string;start:number}|undefined;
 await assert.rejects(elevenLabsSpeechPcm({text,voiceId:'synthetic-voice',model:'eleven_v4',language:'it',audioTags:f.audioTags,signal:AbortSignal.timeout(10000)},
  {apiKey:'synthetic',fetcher:async()=>Response.json({audio_base64:pcm.toString('base64'),alignment:f.alignment})}),e=>{
   assert.ok(e instanceof ElevenLabsSpeechError);prefix=e.alignedPrefix!;wordStart=e.unalignedWordStart;return true;
  });
 assert.equal(pcm.length/48000,130.8);assert.equal(prefix.length,335);assert.deepEqual(wordStart,{text:'meccanismo.',start:129.957});
 const dir=await mkdtemp(path.join(os.tmpdir(),'daily-10-overlap-')),network=globalThis.fetch,key=process.env.OPENAI_API_KEY;
 process.env.OPENAI_API_KEY='synthetic';globalThis.fetch=async()=>assert.fail('No new speech or ASR request');
 try{
  const file=path.join(dir,'take'),receipt=JSON.stringify(f.asrResponse);await writeFile(file+'.asr-response.json',receipt);
  const wider=await alignAlex2Pcm(file,texts,pcm,AbortSignal.timeout(10000),prefix);
  assert.notDeepEqual(wider.words.slice(0,335),prefix,'without the partial native start the repair must replace more already measured words');
  const fixed=await alignAlex2Pcm(file,texts,pcm,AbortSignal.timeout(10000),prefix,wordStart);
  assert.deepEqual(fixed.words.slice(0,335),prefix);
  assert.deepEqual(fixed.words.at(-1),{text:'meccanismo.',start:129.957,end:130.24000549316406});
  assert.equal(fixed.words.map(w=>w.text).join(' '),text);
  assert.equal(await readFile(file+'.asr-response.json','utf8'),receipt);
  assert.ok(fixed.words.every((w,i)=>w.end<=130.8+.02&&(!i||w.start>=fixed.words[i-1].end-.03)));
  for(const response of [{...f.asrResponse,words:f.asrResponse.words.slice(0,-1)},
    {...f.asrResponse,words:[...f.asrResponse.words.slice(0,-1),{...f.asrResponse.words.at(-1),word:'provvedimento'}]}]){
   await writeFile(file+'.asr-response.json',JSON.stringify(response));
   await assert.rejects(alignAlex2Pcm(file,texts,pcm,AbortSignal.timeout(10000),prefix,wordStart),/completo e univoco/);
  }
 }finally{globalThis.fetch=network;if(key===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=key;await rm(dir,{recursive:true,force:true});}
});

test('real ASR response on the paid take is not approved when its names differ from the script',async()=>{
 const fixture=JSON.parse(await readFile(new URL('./fixtures/alex2-timestamp-real-20261106.json',import.meta.url),'utf8'));
 assert.ok(fixture.asrWords.some((w:{text:string})=>w.text==='Futsimib'));
 assert.ok(fixture.asrWords.some((w:{text:string})=>w.text==='Seoul'));
 assert.throws(()=>reviewedAsrSpellings(fixture.sentences.map((s:TgSentence)=>s.text).join(' '),fixture.asrWords),/copione/);
});

test('real 137.36-second native overflow retains valid clauses and repairs its suffix with the real ASR; no repeated synthesis',async()=>{
 const fixture=JSON.parse(await readFile(new URL('./fixtures/alex2-timestamp-real-20261106.json',import.meta.url),'utf8'));
 const sentences=fixture.sentences as TgSentence[],text=sentences.map(s=>s.text).join(' '),pcm=Buffer.alloc(fixture.pcmBytes);
 const payload={audio_base64:pcm.toString('base64'),alignment:fixture.alignment,normalized_alignment:fixture.normalized_alignment};
 assert.equal(pcm.length/48000,137.36);
 let nativePrefix:SpeechWord[]=[];
 await assert.rejects(elevenLabsSpeechPcm({text,voiceId:'synthetic-voice',model:'eleven_v4',language:'it',audioTags:fixture.audioTags,signal:AbortSignal.timeout(10000)},
  {apiKey:'synthetic',fetcher:async()=>Response.json(payload)}),e=>{
   assert.ok(e instanceof ElevenLabsSpeechError);assert.equal(e.stage,'timing');nativePrefix=e.alignedPrefix!;assert.ok(nativePrefix.length);return true;
  });
 const directory=await mkdtemp(path.join(os.tmpdir(),'daily-long-alignment-')),fetcher=globalThis.fetch;
 const values={TG_ARTIFACT_DIR:directory,ELEVENLABS_API_KEY:'synthetic',OPENAI_API_KEY:'synthetic',TG_IT_ELEVENLABS_VOICE_ID:'synthetic-voice',TG_ELEVENLABS_MODEL_ID:'eleven_v4'};
 const previous=Object.fromEntries(Object.keys(values).map(k=>[k,process.env[k]]));Object.assign(process.env,values);
 const cache=path.join(directory,'3'.repeat(24),'.speech/alex2');await mkdir(cache,{recursive:true});
 const request={version:1,config:alex2ConfigDigest(alex2Config()),text,previousText:undefined,nextText:undefined,audioTags:fixture.audioTags};
 const savedKey=createHash('sha256').update(JSON.stringify(request)).digest('hex');
 await writeFile(path.join(cache,savedKey+'.response.json'),JSON.stringify(payload));
 let speech=0,asr=0;
 globalThis.fetch=async(url,init)=>{
  if(String(url).includes('/voices/'))return Response.json({voice_id:values.TG_IT_ELEVENLABS_VOICE_ID,name:'Alex 2 - daily'});
  if(String(url).includes('/audio/transcriptions')){
   asr++;assert.ok(init?.body instanceof FormData);assert.equal((init.body.get('file') as Blob).size,pcm.length+44);
   // Exact previously recorded ASR response, including Futsimib/Seoul defects.
   return Response.json({words:fixture.asrWords.map((w:SpeechWord)=>({word:w.text,start:w.start,end:w.end}))});
  }
  speech++;assert.equal(JSON.parse(String(init?.body)).text,fixture.alignment.characters.join(''));
  return Response.json(payload);
 };
 try{
  const first=await recordAlex2Passages('3'.repeat(24),sentences,AbortSignal.timeout(10000));
  assert.equal(first.length,1);assert.equal(first[0].timingSource,'elevenlabs-native-characters+whisper-1-verified-anchors');
  assert.deepEqual(first[0].pcm,pcm);assert.equal(first[0].words.map(w=>w.text).join(' '),text);
  assert.ok(first[0].words.at(-1)!.end>120);assert.ok(first[0].words.every(w=>w.end<=137.36+.02));
  const nativeCount=sentences.slice(0,-1).map(s=>s.text).join(' ').split(/\s+/u).length;
  assert.deepEqual(first[0].words.slice(0,nativeCount),nativePrefix.slice(0,nativeCount));
  assert.equal(first[0].words.at(-1)!.end,fixture.asrWords.at(-1).end);
  const again=await recordAlex2Passages('3'.repeat(24),sentences,AbortSignal.timeout(10000));
  assert.deepEqual(again,first);assert.equal(speech,0);assert.equal(asr,1);
 }finally{globalThis.fetch=fetcher;for(const [k,v] of Object.entries(previous)){if(v===undefined)delete process.env[k];else process.env[k]=v;}await rm(directory,{recursive:true,force:true});}
});

test('a local timing repair still rejects changed numbers, missing/extra words and overlap in the repaired clause',async()=>{
 const fixture=JSON.parse(await readFile(new URL('./fixtures/alex2-timestamp-real-20261106.json',import.meta.url),'utf8'));
 const texts=(fixture.sentences as TgSentence[]).map(s=>s.text),pcm=Buffer.alloc(fixture.pcmBytes);
 let nativePrefix:SpeechWord[]=[];
 await assert.rejects(elevenLabsSpeechPcm({text:texts.join(' '),voiceId:'synthetic-voice',model:'eleven_v4',language:'it',audioTags:fixture.audioTags,signal:AbortSignal.timeout(10000)},
  {apiKey:'synthetic',fetcher:async()=>Response.json({audio_base64:pcm.toString('base64'),alignment:fixture.alignment})}),e=>{
   assert.ok(e instanceof ElevenLabsSpeechError);nativePrefix=e.alignedPrefix!;return true;
  });
 const directory=await mkdtemp(path.join(os.tmpdir(),'daily-repair-negatives-')),fetcher=globalThis.fetch;
 globalThis.fetch=async()=>assert.fail('all evidence is already saved');
 try{
  const raw=fixture.asrWords as SpeechWord[];
  const number=raw.findIndex(w=>w.start>112.4&&w.text==='9');assert.ok(number>0);
  const variants=[raw.slice(0,-1),[...raw.slice(0,-1),{...raw.at(-1)!,text:'contribuenti'}],
   raw.map((w,i)=>i===number?{...w,text:'8'}:w),[...raw,{text:'aggiunta',start:136.9,end:137.1}],
   raw.map((w,i)=>i===raw.length-1?{...w,start:0}:w)];
  for(const [i,words] of variants.entries()){
   const file=path.join(directory,String(i));await writeFile(file+'.asr.json',JSON.stringify(words));
   await assert.rejects(alignAlex2Pcm(file,texts,pcm,AbortSignal.timeout(10000),nativePrefix),/completo e univoco/,'variant '+i);
  }
  const file=path.join(directory,'no-complete-native-clause');await writeFile(file+'.asr.json',JSON.stringify(raw));
  await assert.rejects(alignAlex2Pcm(file,texts,pcm,AbortSignal.timeout(10000),nativePrefix.slice(0,1)),/copione|completo e univoco/);
  const overflow=path.join(directory,'final-pcm-bound');
  await writeFile(overflow+'.asr.json',JSON.stringify([...raw.slice(0,-1),{...raw.at(-1)!,end:137.39}]));
  const aligned=await alignAlex2Pcm(overflow,texts,pcm,AbortSignal.timeout(10000),nativePrefix);
  assert.throws(()=>assembleAlex2Take([{sentences:fixture.sentences,pcm,...aligned}],'2026-11-06'),/non allineato/,'the final production check retains its 20 ms PCM bound');
 }finally{globalThis.fetch=fetcher;await rm(directory,{recursive:true,force:true});}
});

test('alignment still rejects beyond four minutes before ASR and never accepts missing words or overflow',async()=>{
 const directory=await mkdtemp(path.join(os.tmpdir(),'daily-alignment-bounds-')),fetcher=globalThis.fetch,key=process.env.OPENAI_API_KEY;
 let calls=0;process.env.OPENAI_API_KEY='synthetic';
 globalThis.fetch=async()=>{calls++;return Response.json({words:[{word:'Ciao',start:0,end:4.2}]});};
 try{
  await assert.rejects(alignAlex2Pcm(path.join(directory,'oversize'),['Ciao'],Buffer.alloc(240*48000+2),AbortSignal.timeout(10000)),/oltre il limite/);
  assert.equal(calls,0);assert.deepEqual(await readdir(directory),[]);
  await assert.rejects(alignAlex2Pcm(path.join(directory,'overflow'),['Ciao'],Buffer.alloc(4*48000),AbortSignal.timeout(10000)),/ASR anchors/);
  globalThis.fetch=async()=>{calls++;return Response.json({words:[{word:'Ciao',start:0,end:1}]});};
  await assert.rejects(alignAlex2Pcm(path.join(directory,'missing'),['Ciao Daily'],Buffer.alloc(4*48000),AbortSignal.timeout(10000)),/complete transcript/);
  await assert.rejects(alignAlex2Pcm(path.join(directory,'missing'),['Ciao Daily'],Buffer.alloc(4*48000),AbortSignal.timeout(10000)),/complete transcript/);
  assert.equal(calls,2,'invalid measured transcripts remain cached, never automatically requested twice');
 }finally{globalThis.fetch=fetcher;if(key===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=key;await rm(directory,{recursive:true,force:true});}
});
test('the recorder retries explicit ASR throttling on the same take and preserves uncertain requests',async()=>{
 const directory=await mkdtemp(path.join(os.tmpdir(),'daily-aligned-')),fetcher=globalThis.fetch;
 const values={TG_ARTIFACT_DIR:directory,ELEVENLABS_API_KEY:'synthetic',OPENAI_API_KEY:'synthetic',TG_IT_ELEVENLABS_VOICE_ID:'synthetic-voice',TG_ELEVENLABS_MODEL_ID:'eleven_v4'};
 const previous=Object.fromEntries(Object.keys(values).map(k=>[k,process.env[k]]));Object.assign(process.env,values);
 let speech=0,asr=0,fail=false,refusal:string|undefined;
 globalThis.fetch=async(url,init)=>{
  if(String(url).includes('/voices/'))return Response.json({voice_id:values.TG_IT_ELEVENLABS_VOICE_ID,name:'Alex 2 - daily'});
  if(String(url).includes('/audio/transcriptions')){
   asr++;if(fail)throw Error('uncertain');
   if(refusal)return Response.json({error:{code:refusal,message:'private diagnostic'}},{status:429,headers:{'Retry-After':'600'}});
   return Response.json({words:['Ciao,','oggi','è','il','26','ottobre.'].map((word,i)=>({word,start:i*.3,end:word==='è'?i*.3:i*.3+.25}))});
  }
  assert.equal(init?.method,'POST');speech++;
  const text=JSON.parse(String(init?.body)).text as string,characters=[...text],pcm=Buffer.alloc(4*48000);
  for(let i=0;i<pcm.length/2;i++)pcm.writeInt16LE(Math.round(Math.sin(i*.2)*4000),i*2);
  return Response.json({audio_base64:pcm.toString('base64'),alignment:{characters,character_start_times_seconds:characters.map((_,i)=>i*.02),character_end_times_seconds:characters.map(()=>-1)}});
 };
 try{
  const lines=[{text:'Ciao, oggi è il ventisei ottobre.',storyId:'intro',speaker:0 as const,mood:'attention' as const,intensity:.5,sourceIds:[]}];
  const record=(id:string)=>recordAlex2Passages(id.repeat(24),lines,AbortSignal.timeout(10000),{retryRefusedVoice:true});
  const first=await record('1');
  assert.equal(first[0].timingSource,'whisper-1-verified-anchors');assert.ok(first[0].words.some(w=>w.text.includes('ventisei')));
  const again=await record('1');
  assert.deepEqual(again[0].pcm,first[0].pcm);assert.equal(speech,1);assert.equal(asr,1);
  assert.ok((await readdir(path.join(directory,'1'.repeat(24),'.speech/alex2'))).some(n=>n.endsWith('.response.json')));
  fail=true;await assert.rejects(record('2'),/HTTP non ricevuto, fase timing, adapter 503/);
  await assert.rejects(record('2'),/esito incerto/);
  assert.equal(speech,2);assert.equal(asr,2,'uncertain transcript requests are not automatically rebilled');
  fail=false;refusal='rate_limit_exceeded';
  const now=new Date('2026-12-05T05:30:00Z');
  await assert.rejects(record('3'),error=>{
   const decision=technicalRetryDecision(error,6,now,true);
   assert.equal(decision.failure.kind,'rate_limit');
   assert.equal(decision.nextProductionAttemptAt,'2026-12-05T05:40:00.000Z');
   assert.doesNotMatch((error as Error).message,/private diagnostic/u);
   return true;
  });
  refusal=undefined;assert.deepEqual((await record('3'))[0].words,first[0].words);
  assert.equal(speech,3,'the retry only requests ASR');assert.equal(asr,4);
  refusal='insufficient_quota';
  await assert.rejects(record('4'),error=>{
   const decision=technicalRetryDecision(error,1,now,true);
   assert.equal(decision.failure.kind,'credits_exhausted');assert.equal(decision.retry,false);
   return true;
  });
  refusal=undefined;await record('4');
  assert.equal(speech,4,'a resumed quota refusal also uses the saved take');assert.equal(asr,6);
 }finally{globalThis.fetch=fetcher;for(const [k,v] of Object.entries(previous)){if(v===undefined)delete process.env[k];else process.env[k]=v;}await rm(directory,{recursive:true,force:true});}
});

test('real day-5 Istat tail retains the longest compatible native prefix and an exact measured ASR suffix, despite unrelated ASR percent omissions',async()=>{
 const f=JSON.parse(await readFile(new URL('./fixtures/alex2-word-suffix-real-20261106.json',import.meta.url),'utf8'));
 const dir=await mkdtemp(path.join(os.tmpdir(),'daily-word-suffix-')),fetcher=globalThis.fetch;
 globalThis.fetch=async()=>assert.fail('No new speech or ASR request');
 try{
  const file=path.join(dir,'saved');await writeFile(file+'.asr.json',JSON.stringify(f.asrWords));
  const repaired=await alignAlex2Pcm(file,f.texts,Buffer.alloc(f.pcmBytes),AbortSignal.timeout(10000),f.nativePrefix);
  const retained=repaired.words.findIndex((w:SpeechWord,i:number)=>i>=f.nativePrefix.length||JSON.stringify(w)!==JSON.stringify(f.nativePrefix[i]));
  assert.equal(retained,f.nativePrefix.length-3,'only the three overlapping native tail words must yield to the measured ASR suffix');
  assert.deepEqual(repaired.words.slice(0,retained),f.nativePrefix.slice(0,retained));
  assert.equal(repaired.words.length,f.nativePrefix.length+1);
  assert.equal(repaired.words.at(-1)!.text,'vendute.');
  assert.equal(repaired.words.at(-1)!.start,f.asrWords.at(-1).start);
  assert.equal(repaired.words.at(-1)!.end,f.asrWords.at(-1).end);
 }finally{globalThis.fetch=fetcher;await rm(dir,{recursive:true,force:true});}
});

test('real 7 November empty ASR token no longer discards a valid measured tail, and the raw response is reusable without another call',async()=>{
 const f=JSON.parse(await readFile(new URL('./fixtures/alex2-empty-token-real-20261107.json',import.meta.url),'utf8'));
 const dir=await mkdtemp(path.join(os.tmpdir(),'daily-real-empty-asr-')),fetcher=globalThis.fetch,key=process.env.OPENAI_API_KEY;
 process.env.OPENAI_API_KEY='synthetic';let calls=0;
 globalThis.fetch=async()=>{calls++;assert.fail('Saved response must be reused');};
 try{
  const file=path.join(dir,'take');await writeFile(file+'.asr-response.json',JSON.stringify(f.response));await writeFile(file+'.asr-attempt.json','{"startedAt":"original-attempt"}');
  const repaired=await alignAlex2Pcm(file,[f.text],Buffer.alloc(f.seconds*48000),AbortSignal.timeout(10000),f.nativePrefix);
  assert.equal(repaired.words.length,256);assert.equal(repaired.words.at(-1)!.text,'necessaria.');
  assert.equal(repaired.words.at(-1)!.end,102.91999816894531);assert.ok(repaired.words.at(-1)!.end<f.seconds);
  assert.equal(repaired.timingSource,'elevenlabs-native-characters+whisper-1-verified-anchors');
  assert.equal(calls,0);assert.equal(await readFile(file+'.asr-attempt.json','utf8'),'{"startedAt":"original-attempt"}');
  assert.deepEqual(await alignAlex2Pcm(file,[f.text],Buffer.alloc(f.seconds*48000),AbortSignal.timeout(10000),f.nativePrefix),repaired);
  const bad=path.join(dir,'bad');await writeFile(bad+'.asr-response.json',JSON.stringify({...f.response,words:f.response.words.slice(0,-1)}));
  await assert.rejects(alignAlex2Pcm(bad,[f.text],Buffer.alloc(f.seconds*48000),AbortSignal.timeout(10000),f.nativePrefix),/completo e univoco/);
  assert.equal(calls,0,'a missing spoken word must never be invented or retried');
 }finally{globalThis.fetch=fetcher;if(key===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=key;await rm(dir,{recursive:true,force:true});}
});

test('real 7 November percent-token overflow is recovered from the original receipt, without manual derived timings or provider calls',async()=>{
 const f=JSON.parse(await readFile(new URL('./fixtures/alex2-percent-token-real-20261107.json',import.meta.url),'utf8'));
 const dir=await mkdtemp(path.join(os.tmpdir(),'daily-real-percent-asr-')),fetcher=globalThis.fetch,key=process.env.OPENAI_API_KEY;
 process.env.OPENAI_API_KEY='synthetic';let calls=0;
 globalThis.fetch=async()=>{calls++;assert.fail('Original paid receipts must be reused');};
 try{
  const file=path.join(dir,'take'),response=JSON.stringify(f.response),marker='{"startedAt":"original-attempt"}';
  await writeFile(file+'.asr-response.json',response);await writeFile(file+'.asr-attempt.json',marker);
  // Reproduce the old parser's lossy cache too: it must not mask the raw receipt.
  const lossy=f.response.words.filter((w:{word:string})=>w.word.trim()).map((w:{word:string;start:number;end:number})=>({text:w.word,start:w.start,end:w.end}));
  await writeFile(file+'.asr.json',JSON.stringify(lossy));
  const repaired=await alignAlex2Pcm(file,f.texts,Buffer.alloc(Math.round(f.seconds*48000)),AbortSignal.timeout(10000),f.nativePrefix);
  assert.equal(repaired.timingSource,'elevenlabs-native-characters+whisper-1-verified-anchors');
  assert.deepEqual(repaired.words.slice(0,266),f.nativePrefix.slice(0,266));
  const empty=f.response.words.find((w:{word:string})=>!w.word.trim());
  assert.deepEqual(repaired.words.find(w=>w.text==='per cento'),{text:'per cento',start:empty.start,end:empty.end});
  assert.equal(repaired.words.at(-1)!.text,'mondiale.');assert.equal(repaired.words.at(-1)!.end,119.13999938964844);
  assert.equal(repaired.words.map(w=>w.text).join(' '),f.texts.join(' '));
  assert.ok(repaired.words.every((w,i)=>w.end<=f.seconds+.02&&(!i||w.start>=repaired.words[i-1].end-.03)));
  assert.equal(await readFile(file+'.asr-response.json','utf8'),response);assert.equal(await readFile(file+'.asr-attempt.json','utf8'),marker);
  assert.deepEqual(await alignAlex2Pcm(file,f.texts,Buffer.alloc(Math.round(f.seconds*48000)),AbortSignal.timeout(10000),f.nativePrefix),repaired);
  assert.equal(calls,0);
 }finally{globalThis.fetch=fetcher;if(key===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=key;await rm(dir,{recursive:true,force:true});}
});

test('percent-token recovery never approves absent ASR text, a different amount, ambiguous blanks or a missing word',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'daily-percent-negatives-')),fetcher=globalThis.fetch,key=process.env.OPENAI_API_KEY;
 process.env.OPENAI_API_KEY='synthetic';globalThis.fetch=async()=>assert.fail('No new provider request');
 try{
  const words=[{word:'6',start:0,end:.3},{word:'',start:.3,end:.8},{word:'del',start:.8,end:1}];
  const cases=[{words},{text:'6 del',words},{text:'7% del',words},
   {text:'7% del',words:[{...words[0],word:'7'},words[1],words[2]]},
   {text:'6% del',words:[words[0],{...words[1],end:.5},{...words[1],start:.5},words[2]]},
   {text:'6% del',words:words.slice(0,-1)}];
  for(const [i,response] of cases.entries()){
   const file=path.join(dir,'bad-'+i);await writeFile(file+'.asr-response.json',JSON.stringify(response));
   await assert.rejects(alignAlex2Pcm(file,['6 per cento del'],Buffer.alloc(48000),AbortSignal.timeout(10000)),/copione|complete transcript/);
  }
 }finally{globalThis.fetch=fetcher;if(key===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=key;await rm(dir,{recursive:true,force:true});}
});

test('ASR response is saved before validation and failures retain HTTP and adapter details without rebilling or secrets',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'daily-asr-diagnostic-')),fetcher=globalThis.fetch,key=process.env.OPENAI_API_KEY;
 process.env.OPENAI_API_KEY='synthetic';let calls=0;
 globalThis.fetch=async()=>{calls++;return Response.json({words:[{word:'Ciao',start:-1,end:1}]});};
 try{
  const file=path.join(dir,'take'),signal=AbortSignal.timeout(10000),pcm=Buffer.alloc(48000);
  await assert.rejects(alignAlex2Pcm(file,['Ciao'],pcm,signal),/HTTP 200, fase timing, adapter 502; risposta conservata/);
  assert.ok(JSON.parse(await readFile(file+'.asr-response.json','utf8')).words.length);
  await assert.rejects(alignAlex2Pcm(file,['Ciao'],pcm,signal),/HTTP 200, fase timing, adapter 502/);assert.equal(calls,1);
  globalThis.fetch=async()=>{calls++;return new Response('secret provider detail',{status:429});};
  const unknown=()=>alignAlex2Pcm(path.join(dir,'rate'),['Ciao'],pcm,signal,[],undefined,true,true);
  await assert.rejects(unknown(),error=>{
   assert.match((error as Error).message,/HTTP 429, fase timing, adapter 429; risposta non disponibile/);assert.doesNotMatch((error as Error).message,/secret/);return true;
  });
  await assert.rejects(unknown(),/esito incerto/);assert.equal(calls,2);
 }finally{globalThis.fetch=fetcher;if(key===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=key;await rm(dir,{recursive:true,force:true});}
});
