/** File-only historical media adapter. No editor, researcher, DB, scheduler or publisher. */
import {readFile,writeFile,mkdir,realpath} from 'node:fs/promises';
import {createHash,randomBytes} from 'node:crypto';
import path from 'node:path';
import {performance} from 'node:perf_hooks';
import {createHistoricalReceipt,assertHistoricalMediaPermit,validateHistoricalSource,type HistoricalMediaReceipt} from '../../src/lib/tg/historical-rehearsal';
import {synthesize,renderMedia} from '../../src/lib/tg/media';
import {inspectFinalMedia} from '../../src/lib/tg/final-review-media';
import {scriptDigest,sentenceDigest} from '../../src/lib/tg/editorial';
import {macRenderServer} from './mac-render-server.mjs';
import type {TgJob,TgManifest} from '../../src/lib/tg/types';

export async function runHistoricalMedia(args:string[]){
 const option=(key:string)=>args.find(a=>a.startsWith(`--${key}=`))?.slice(key.length+3);
 const snapshot=option('snapshot'),name=option('rehearsal'),hash=option('script-sha256'),reviewer=option('reviewer'),revision=Number(option('source-revision'));
 if(!snapshot||!name||!/^[a-z0-9][a-z0-9-]{2,47}$/u.test(name)||!hash||!reviewer||!Number.isInteger(revision)||!args.includes('--confirm-text'))throw Error('Indicare snapshot, rehearsal, revisione, hash, revisore e conferma esplicita');
 if(process.env.TG_PUBLISH_ENABLED!=='false')throw Error('Pubblicazione non disabilitata');
 const raw=JSON.parse(await readFile(snapshot,'utf8'));
 const source={...raw,id:raw.id??String(raw._id)} as TgJob;
 const verified=validateHistoricalSource(source,hash,revision);
 const root=path.resolve('.tg-artifacts/rehearsals',source.date,name),artifactDirectory=path.join(root,'artifacts');
 const schedule=await readFile('config/tg/daily-agent.json'),scheduleSha256=createHash('sha256').update(schedule).digest('hex');
 if(args.includes('--dry-run'))return console.log(JSON.stringify({mode:'historical-private',sourceJobId:source.id,sourceRevision:revision,...verified,privateDirectory:root,providerCalls:0,originalReviewsNotRenewed:true,publicationEligible:false}));
 if(process.env.PODCAST_SPEECH_ENABLED!=='true'||process.env.TG_EDITORIAL_ONLY==='true')throw Error('Sintesi non abilitata nel processo privato');
 const plan=JSON.parse(schedule.toString());if(!plan.editorialModel)throw Error('Modello Daily non configurato');
 // Mirror existing Daily runtime resolution, no persisted environment changes.
 process.env.PODCAST_OPENAI_MODEL=plan.editorialModel;
 await mkdir(root,{recursive:true,mode:0o700});await mkdir(artifactDirectory,{recursive:true,mode:0o700});
 if(await realpath(root)!==root||await realpath(artifactDirectory)!==artifactDirectory)throw Error('Percorso privato con symlink non consentito');
 const json=async<T,>(name:string)=>JSON.parse(await readFile(path.join(root,name),'utf8')) as T;
 const save=(name:string,value:unknown)=>writeFile(path.join(root,name),JSON.stringify(value,null,2)+'\n',{mode:0o600});
 let receipt:HistoricalMediaReceipt;
 try{receipt=await json<HistoricalMediaReceipt>('historical-authorization.json');}
 catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;
  receipt=createHistoricalReceipt(source,{confirmed:true,reviewer,scriptSha256:hash,revision,privateJobId:randomBytes(12).toString('hex'),artifactRoot:artifactDirectory});
  await writeFile(path.join(root,'historical-authorization.json'),JSON.stringify(receipt,null,2)+'\n',{flag:'wx',mode:0o600});
  await save('frozen-source.json',source);
 }
 process.env.TG_ARTIFACT_DIR=artifactDirectory;
 const permit={source,receipt};assertHistoricalMediaPermit(receipt.privateJobId,source.product,source.date,source.research!,source.script!,permit);
 // Single process per private run. Never clears uncertain paid attempt markers.
 await writeFile(path.join(root,'media-run.lock'),String(process.pid),{flag:'wx',mode:0o600});
 const {appendFile,unlink}=await import('node:fs/promises');
 const log=(event:object)=>appendFile(path.join(root,'production-metrics.jsonl'),JSON.stringify({at:new Date().toISOString(),...event})+'\n',{mode:0o600});
 const started=performance.now(),fetcher=globalThis.fetch;let phase='initializing',renderer:Awaited<ReturnType<typeof macRenderServer>>|undefined;
 const timed=async<T,>(operation:string,work:()=>Promise<T>)=>{phase=operation;const at=performance.now();let ok=false;await log({kind:'phase-start',operation});try{const value=await work();ok=true;return value;}finally{await log({kind:'phase',operation,durationMs:performance.now()-at,ok});}};
 globalThis.fetch=async(input,init)=>{
  const url=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url),method=init?.method??'GET';
  const voice=url.hostname==='api.elevenlabs.io'&&(method==='GET'&&/^\/v1\/voices\//u.test(url.pathname)||method==='POST'&&/^\/v1\/text-to-speech\//u.test(url.pathname));
  const alignment=url.hostname==='api.openai.com'&&method==='POST'&&url.pathname==='/v1/audio/transcriptions';
  if(!voice&&!alignment)throw Error('La prova storica consente solo voce e allineamento: ricerca, LLM editoriale e distribuzione vietati');
  const at=performance.now();let textCharacters:number|undefined;
  if(voice&&method==='POST'&&typeof init?.body==='string'){try{textCharacters=JSON.parse(init.body).text.length;}catch{/* count unavailable */}}
  try{const response=await fetcher(input,init);await log({kind:'provider',provider:alignment?'openai-alignment':'elevenlabs',operation:alignment?'alignment':method==='GET'?'voice-identity':'speech',status:response.status,headersDurationMs:performance.now()-at,requestedTextCharacters:textCharacters,chargedCharacters:response.headers.get('x-character-count'),requestId:response.headers.get('request-id')??response.headers.get('x-request-id'),costUsd:null});return response;}
  catch(error){await log({kind:'provider',provider:alignment?'openai-alignment':'elevenlabs',operation:alignment?'alignment':'speech',headersDurationMs:performance.now()-at,ok:false,costUsd:null});throw error;}
 };
 try{
  await save('isolation.json',{kind:'historical-private',publicationEligible:false,registeredInDatabase:false,sourceJobId:source.id,sourceRevision:revision,scriptSha256:hash,date:source.date,scheduleSha256,originalACheckedAt:receipt.originalACheckedAt,originalBCheckedAt:receipt.originalBCheckedAt,originalReviewsNotRenewed:true});
  const signal=AbortSignal.timeout(60*60000);
  let manifest:TgManifest|undefined;
  try{manifest=await json<TgManifest>('measured-manifest.json');assertHistoricalMediaPermit(receipt.privateJobId,manifest.product,manifest.date,source.research!,source.script!,permit);if(!manifest.historicalRehearsal||manifest.historicalRehearsal.sourceSnapshotSha256!==receipt.sourceSnapshotSha256||sentenceDigest(manifest.cues)!==sentenceDigest(source.script!.sentences))throw Error('Manifest storico non corrispondente');}
  catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;manifest=await timed('voice-and-alignment',()=>synthesize(receipt.privateJobId,source.product,source.date,source.research!,source.script!,signal,{historicalRehearsal:permit}));await save('measured-manifest.json',manifest);}
  renderer=await timed('render-host',()=>macRenderServer());process.env.TG_RENDER_ORIGIN=renderer.origin;process.env.TG_RENDER_PATH='/__cdaily-render__/';process.env.TG_CHROME_CHANNEL='chrome';
  const assets=await timed('render-both-formats',()=>renderMedia(receipt.privateJobId,manifest!,signal));
  const job={...source,id:receipt.privateJobId,manifest,assets};
  const inspected=await timed('encoded-media-inspection',()=>inspectFinalMedia(job,signal));
  if(scriptDigest(source.script!)!==hash||createHash('sha256').update(await readFile('config/tg/daily-agent.json')).digest('hex')!==scheduleSha256)throw Error('Snapshot o programmazione cambiati durante la prova');
  await save('media-inspection.json',{media:inspected.media,samples:inspected.frames.map(f=>({format:f.format,at:f.at}))});
  const samples=path.join(root,'samples');await mkdir(samples,{recursive:true,mode:0o700});for(const frame of inspected.frames)await writeFile(path.join(samples,`${frame.format}-${frame.at}.jpg`),Buffer.from(frame.data,'base64'),{mode:0o600});
  const result={mode:'historical-private',state:'complete',publicationEligible:false,originalReviewsNotRenewed:true,sourceJobId:source.id,sourceRevision:revision,scriptSha256:hash,privateJobId:receipt.privateJobId,seconds:manifest!.seconds,elapsedMs:performance.now()-started,assets:assets.map(a=>({...a,path:path.join(artifactDirectory,receipt.privateJobId,a.name)})),audioAndAlignmentShared:true,scheduleUnchanged:true};
  await save('media-result.json',result);await log({kind:'total',ok:true,durationMs:result.elapsedMs});console.log(JSON.stringify(result));
 }catch(error){await save('media-result.json',{mode:'historical-private',state:'blocked',phase,issue:error instanceof Error?error.message:'Errore media',elapsedMs:performance.now()-started,publicationEligible:false,scriptSha256:hash,originalReviewsNotRenewed:true});await log({kind:'total',ok:false,phase,durationMs:performance.now()-started});throw error;}
 finally{globalThis.fetch=fetcher;await renderer?.close();await unlink(path.join(root,'media-run.lock'));}
}
