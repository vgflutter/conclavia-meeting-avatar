import assert from 'node:assert/strict';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {chromium} from '@playwright/test';
const {bitcoinPodcastTemplate}=createRequire(import.meta.url)('../../src/lib/podcast/bitcoin-template.ts');

// All API requests are browser fixtures. Run the host with every AI/speech flag
// disabled and MONGODB_URI pointing at the unused isolated27018, never customerDB.
const base=process.env.PODCAST_STUDIO_TEST_URL??'http://127.0.0.1:3101';
assert.equal(new URL(base).hostname,'127.0.0.1');
const output=path.resolve(process.cwd(),'.local/podcast-studio-av/20261210');
await mkdir(output,{recursive:true});
const talkId='aaaaaaaaaaaaaaaaaaaaaaaa',runId='bbbbbbbbbbbbbbbbbbbbbbbb';
const input=bitcoinPodcastTemplate();
const talk={...input,id:talkId,settings:{...input.settings,maxTurns:3,targetDurationMinutes:1,allowInterruptions:false},createdAt:'2026-12-10T12:00:00.000Z',updatedAt:'2026-12-10T12:00:00.000Z'};
let run={id:runId,talkId,status:'active',participantTurnCount:0,maxTurns:3,estimatedAirtimeSeconds:0,messages:[],talkSnapshot:talk,createdAt:talk.createdAt,updatedAt:talk.updatedAt};
const requests={speech:[],generation:0,unexpected:[]};
const seconds=2.4,sampleRate=24000;
const texts=['Questa è la prima voce della prova.','La seconda voce risponde alla domanda.','La terza voce conclude questo confronto.'];
const samples=Array.from({length:3},(_,speaker)=>{
 const pcm=Buffer.alloc(Math.round(seconds*sampleRate)*2);
 for(let index=0;index<pcm.length/2;index++){
  const time=index/sampleRate,block=Math.floor(time/.12);
  const envelope=time<.14||time>seconds-.14?0:(.35+.6*((block*7+speaker*3)%11)/10)*Math.min(1,(time-.14)/.025,(seconds-.14-time)/.025);
  const frequency=[227,349,463][speaker];
  const value=envelope*(Math.sin(2*Math.PI*frequency*time)+.22*Math.sin(2*Math.PI*(frequency*1.51)*time));
  pcm.writeInt16LE(Math.round(7000*value),index*2);
 }
 return pcm;
});
for(let i=0;i<3;i++)await writeFile(path.join(output,`source-${i+1}.pcm`),samples[i]);
function speech(index){
 const tokens=texts[index].split(/\s+/u),start=.14,end=seconds-.14;
 const words=tokens.map((text,i)=>({text,start:start+i*(end-start)/tokens.length,end:start+(i+1)*(end-start)/tokens.length}));
 const frames=[{words,cues:[{index:0,start:0,end:seconds}],phones:[{start:.14,end:seconds-.14,viseme:'a'}]}];
 for(let at=0;at<samples[index].length;at+=24000)frames.push({audio:samples[index].subarray(at,at+24000).toString('base64')});
 frames.push({done:true});return frames.map(frame=>JSON.stringify(frame)+'\n').join('');
}
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--autoplay-policy=no-user-gesture-required']});
const page=await browser.newPage({viewport:{width:1440,height:1100},acceptDownloads:true});
const errors=[];page.on('pageerror',error=>errors.push(error.message));
await page.addInitScript(({bodies,runId})=>{
 window.__STUDIO_CAPTURE_TEST__={microphone:0,contexts:[],recorders:[],captureTracks:[],streaming:{active:0,maxActive:0,rejected429:0,sequences:[],events:[],generation:0}};
 const evidence=window.__STUDIO_CAPTURE_TEST__,NativeContext=window.AudioContext,NativeRecorder=window.MediaRecorder;
 window.AudioContext=class extends NativeContext{
  constructor(...args){super(...args);evidence.contexts.push(this);}
  createMediaStreamDestination(){const node=super.createMediaStreamDestination();evidence.captureTracks.push(...node.stream.getTracks());return node;}
 };
 window.MediaRecorder=class extends NativeRecorder{
  constructor(stream,...args){super(stream,...args);evidence.recorders.push({stream,recorder:this,kinds:stream.getTracks().map(track=>track.kind),mime:this.mimeType});}
 };
 if(navigator.mediaDevices)navigator.mediaDevices.getUserMedia=async()=>{evidence.microphone++;throw Error('Microphone forbidden in offline studio recording test');};
 const originalFetch=window.fetch.bind(window),network=evidence.streaming;
 window.fetch=async(input,options)=>{
  const url=new URL(typeof input==='string'?input:input.url??input.href,location.href);
  if(url.pathname===`/api/podcast/runs/${runId}/next/stream`){network.generation++;network.events.push({type:'generation',sequence:network.generation,at:performance.now()});}
  if(url.pathname!==`/api/podcast/runs/${runId}/speech`)return originalFetch(input,options);
  const {sequence}=JSON.parse(options.body);network.sequences.push(sequence);
  network.events.push({type:'speech-request',sequence,at:performance.now()});
  if(network.active){network.rejected429++;return new Response('{"error":"Offline fixture: speech already in flight"}',{status:429});}
  network.active++;network.maxActive=Math.max(network.maxActive,network.active);
  const encoder=new TextEncoder(),lines=bodies[sequence-1].trimEnd().split('\n');
  let finished=false,timer,streamController;
  const finish=type=>{
   if(finished)return;finished=true;clearTimeout(timer);network.active--;
   network.events.push({type,sequence,at:performance.now()});
  };
  const abort=()=>{if(!finished){finish('body-aborted');streamController.error(new DOMException('Offline operator stop','AbortError'));}};
  options.signal?.addEventListener('abort',abort,{once:true});
  return new Response(new ReadableStream({
   start(controller){
    streamController=controller;
    // Metadata + first half-second arrive immediately: playback starts while the
    // transport remains live, and early next-turn generation must still work.
    controller.enqueue(encoder.encode(lines.slice(0,2).join('\n')+'\n'));
    let index=2;
    const send=()=>{
     if(finished)return;
     controller.enqueue(encoder.encode(lines[index++]+'\n'));
     if(index===lines.length){finish('body-complete');options.signal?.removeEventListener('abort',abort);controller.close();}
     else timer=setTimeout(send,180);
    };
    timer=setTimeout(send,180);
   },
   cancel(){finish('body-cancelled');options.signal?.removeEventListener('abort',abort);},
  }),{headers:{'Content-Type':'application/x-ndjson'}});
 };
},{bodies:samples.map((_,index)=>speech(index)),runId});
await page.route('**/api/**',async route=>{
 const request=route.request(),url=new URL(request.url()),pathname=url.pathname;
 const json=data=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
 if(pathname==='/api/podcast/config')return json({ai:{enabled:true,ready:true,providers:{openai:true,claude:true,gemini:true}},speech:{enabled:true,ready:true,providers:{elevenlabs:true,inworld:false,kokoro:false},models:{elevenlabs:'eleven_v4'}}});
 if(pathname==='/api/podcast/talks'&&request.method()==='GET')return json({talks:[]});
 if(pathname===`/api/podcast/talks/${talkId}`)return json({talk});
 if(pathname===`/api/podcast/talks/${talkId}/runs`)return json({run,runs:[run]});
 if(pathname===`/api/podcast/runs/${runId}`)return json({run});
 if(pathname===`/api/podcast/runs/${runId}/next/stream`&&request.method()==='POST'){
  const index=requests.generation++;assert.ok(index<3,'no extra lookahead');
  const message={sequence:index+1,origin:'ai',speakerType:'participant',participantIndex:index,speakerName:talk.participants[index].name,provider:['openai','claude','gemini'][index],content:texts[index],intent:index===2?'closing':'question',estimatedAirtimeSeconds:seconds,createdAt:talk.createdAt,
   performance:{version:1,source:'ai',sentences:[{text:texts[index],mood:'curiosity',intensity:.65,listenerMood:'attention',listenerIntensity:.35}]}};
  run={...run,messages:[...run.messages,message],participantTurnCount:index+1,estimatedAirtimeSeconds:(index+1)*seconds,status:index===2?'completed':'active'};
  return route.fulfill({status:200,contentType:'text/event-stream',body:[{type:'speech_stored',run},{type:'complete',run}].map(event=>`data: ${JSON.stringify(event)}\n\n`).join('')});
 }
 if(pathname===`/api/podcast/runs/${runId}/speech`&&request.method()==='POST'){
  const {sequence}=request.postDataJSON();assert.ok(sequence>=1&&sequence<=3);requests.speech.push(sequence);
  return route.fulfill({status:200,contentType:'application/x-ndjson',body:speech(sequence-1)});
 }
 requests.unexpected.push({path:pathname,method:request.method()});return route.fulfill({status:451,body:'Offline fixture: unexpected API blocked'});
});
let filename;
try{
 await page.goto(`${base}/podcast/${talkId}/studio`,{waitUntil:'networkidle'});
 await page.getByTestId('podcast-conversation').waitFor();
 await page.getByTestId('podcast-record').click();
 await page.getByTestId('podcast-record').filter({hasText:'Ferma registrazione'}).waitFor();
 assert.equal(requests.generation,0);assert.equal(requests.speech.length,0,'REC must not start synthesis');
 assert.equal(await page.evaluate(()=>window.__STUDIO_CAPTURE_TEST__.streaming.sequences.length),0,'REC must not start a streamed speech request');
 await page.waitForTimeout(300);
 await page.getByTestId('podcast-conversation').click();
 await page.getByTestId('podcast-conversation').filter({hasText:'Ferma conversazione'}).waitFor();
 assert.equal(await page.getByTestId('podcast-voice-play').isDisabled(),true);
 await page.getByTestId('podcast-conversation').filter({hasText:'Avvia conversazione'}).waitFor({timeout:30000});
 const streaming=await page.evaluate(()=>window.__STUDIO_CAPTURE_TEST__.streaming);
 requests.speech.push(...streaming.sequences);
 assert.deepEqual(requests.speech,[1,2,3]);assert.equal(requests.generation,3);
 assert.equal(streaming.rejected429,0);assert.equal(streaming.maxActive,1);assert.equal(streaming.active,0);
 const event=(type,sequence)=>streaming.events.find(entry=>entry.type===type&&entry.sequence===sequence);
 assert.ok(event('generation',2).at<event('body-complete',1).at,'next LLM generation remains early');
 for(let sequence=2;sequence<=3;sequence++)assert.ok(event('speech-request',sequence).at>=event('body-complete',sequence-1).at,'next speech waits for previous HTTP body completion');
 await page.screenshot({path:path.join(output,'studio-finished.png'),fullPage:true});
 await page.waitForTimeout(250);
 await page.getByTestId('podcast-record').click();
 const download=page.waitForEvent('download');
 await page.getByTestId('podcast-record-download').click();
 const file=await download;filename=path.join(output,file.suggestedFilename());await file.saveAs(filename);
 const capture=await page.evaluate(()=>{
  const e=window.__STUDIO_CAPTURE_TEST__;return {microphone:e.microphone,recorders:e.recorders.map(r=>({kinds:r.kinds,mime:r.mime,state:r.recorder.state,tracks:r.stream.getTracks().map(t=>({kind:t.kind,state:t.readyState}))})),captureTracks:e.captureTracks.map(t=>t.readyState)};
 });
 assert.equal(capture.microphone,0);assert.equal(capture.recorders.length,1);
 assert.deepEqual(capture.recorders[0].kinds.sort(),['audio','video']);
 assert.ok(capture.recorders[0].tracks.every(track=>track.state==='ended'));assert.ok(capture.captureTracks.every(state=>state==='ended'));
 await page.getByRole('link',{name:'Tutti i podcast',exact:false}).click();
 await page.waitForURL(`${base}/podcast`);
 await page.waitForFunction(()=>window.__STUDIO_CAPTURE_TEST__.contexts.length===1&&window.__STUDIO_CAPTURE_TEST__.contexts.every(context=>context.state==='closed'));
 const closed=await page.evaluate(()=>window.__STUDIO_CAPTURE_TEST__.contexts.map(context=>context.state));
 assert.ok(closed.length===1&&closed.every(state=>state==='closed'));
 assert.deepEqual(errors,[]);assert.deepEqual(requests.unexpected,[]);
 const metadata=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','stream=codec_type,codec_name,width,height,sample_rate,channels:format=duration,size','-of','json',filename],{encoding:'utf8'}));
 assert.equal(metadata.streams.filter(stream=>stream.codec_type==='audio').length,1);
 assert.equal(metadata.streams.filter(stream=>stream.codec_type==='video').length,1);
 const decoded=path.join(output,'recorded-audio.pcm');
 execFileSync('ffmpeg',['-v','error','-y','-i',filename,'-vn','-ac','1','-ar',String(sampleRate),'-f','s16le',decoded]);
 const pcm=await readFile(decoded),recorded=Array.from({length:pcm.length/2},(_,i)=>pcm.readInt16LE(i*2));
 function correlation(source,offset,stride=12){let xy=0,xx=0,yy=0;for(let i=3600;i<source.length-3600;i+=stride){const x=source[i],y=recorded[offset+i]??0;xy+=x*y;xx+=x*x;yy+=y*y;}return xy/Math.sqrt(xx*yy||1);}
 const correlations=samples.map((bytes,index)=>{
  const source=Array.from({length:bytes.length/2},(_,i)=>bytes.readInt16LE(i*2));let best={correlation:-1,offset:0};
  for(let at=0;at<=recorded.length-source.length;at+=120){const value=correlation(source,at);if(value>best.correlation)best={correlation:value,offset:at};}
  const center=best.offset;for(let at=Math.max(0,center-130);at<=center+130&&at+source.length<=recorded.length;at++){const value=correlation(source,at,8);if(value>best.correlation)best={correlation:value,offset:at};}
  assert.ok(best.correlation>.85,`voice${index+1} exact PCM correlation ${best.correlation}`);return {speaker:index+1,correlation:best.correlation,start:best.offset/sampleRate};
 });
 assert.ok(correlations.every((entry,index)=>index===0||entry.start>correlations[index-1].start));
 const proof={schema:1,fixture:'original-studio-three-ai-synthetic-pcm-streamed-http-gate',providerCalls:0,filename,requests,streaming,capture,closedAudioContexts:closed,errors,metadata,correlations};
 await writeFile(path.join(output,'verification.json'),JSON.stringify(proof,null,2)+'\n');
 console.log(JSON.stringify({output,filename,providerCalls:0,streams:metadata.streams,correlations,streaming,cleanup:true}));
}finally{await browser.close();}
