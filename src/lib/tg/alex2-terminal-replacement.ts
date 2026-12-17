import 'server-only';
import {connectAlex2} from './alex2-connection';
import {createHash} from 'node:crypto';
import {readFile,writeFile,rename,unlink} from 'node:fs/promises';
import {elevenLabsSpeechPcm,ElevenLabsSpeechError} from '@conclavia/avatar-kit/speech/server';
import {nativeAlex2Take,recoverAlex2Terminal} from './alex2-alignment';
import {TgEditorialError} from './editorial';
import {ProviderHttpError} from '../podcast/provider-failure';

const hash=(value:string)=>createHash('sha256').update(value).digest('hex');
const refusals=new Set(['too_many_concurrent_requests','concurrent_limit_exceeded','rate_limit_exceeded','system_busy']);

/** Last resort for the automatic producer: one identically configured take,
 * only after a definitive unusable terminal measurement. All attempts/receipts
 * are durable; an uncertain charge can never start another replacement. */
export async function replaceAlex2Terminal(file:string,requestSha256:string,originalResponse:string,
 request:Parameters<typeof elevenLabsSpeechPcm>[0],apiKey:string,texts:string[],measureTerminal=false){
 const target=file+'.terminal-replacement-v1',attemptFile=target+'.attempt.json',responseFile=target+'.response.json';
 const binding=hash(JSON.stringify({version:1,requestSha256,originalResponseSha256:hash(originalResponse)}));
 let body:string|undefined,refusal:ProviderHttpError|undefined;
 const saved=await readFile(responseFile,'utf8').catch(error=>{if(error.code!=='ENOENT')throw error;});
 if(saved){
  const receipt=JSON.parse(saved);
  if(receipt.binding!==binding||typeof receipt.body!=='string')throw new TgEditorialError('Risposta sostitutiva non corrispondente al take originale');
  body=receipt.body;
 }else{
  request.signal.throwIfAborted();
  try{await writeFile(attemptFile,JSON.stringify({version:1,binding,requestSha256,originalResponseSha256:hash(originalResponse),startedAt:new Date().toISOString()}),{flag:'wx',mode:0o600});}
  catch(error){if((error as NodeJS.ErrnoException).code==='EEXIST')throw new TgEditorialError('Registrazione sostitutiva già richiesta con esito incerto: nessun secondo addebito');throw error;}
 }
 let take;
 try{
  try{
   const recorded=await elevenLabsSpeechPcm(request,{apiKey,measureTerminal,fetcher:async(input,init)=>{
    if(body)return new Response(body,{headers:{'Content-Type':'application/json'}});
    const response=await connectAlex2(input,init,true);
    if(response.status===429){
     const error=await response.json().catch(()=>undefined),code=error?.detail?.code??error?.detail?.status;
     if(typeof code==='string'&&refusals.has(code))refusal=new ProviderHttpError('ElevenLabs',429,{error:{code}},response.headers.get('retry-after'));
     return new Response(null,{status:429});
    }
    if(!response.ok)return response;
    if(!response.body)throw new Error('Missing replacement response');
    const reader=response.body.getReader(),chunks:Uint8Array[]=[];let bytes=0;
    try{for(;;){const next=await reader.read();if(next.done)break;bytes+=next.value.length;if(bytes>17000000)throw new Error('Oversized replacement response');chunks.push(next.value);}}
    finally{await reader.cancel().catch(()=>undefined);reader.releaseLock();}
    body=Buffer.concat(chunks).toString();
    await writeFile(responseFile+'.partial',JSON.stringify({binding,body}),{mode:0o600});await rename(responseFile+'.partial',responseFile);
    return new Response(body,{headers:{'Content-Type':'application/json'}});
   }});
   take=nativeAlex2Take(recorded);
  }catch(error){
   if(!(error instanceof ElevenLabsSpeechError)||error.stage!=='timing'||!body||!error.alignedPrefix||!error.unalignedWordStart)throw error;
   const pcm=Buffer.from(JSON.parse(body).audio_base64,'base64');
   take=await recoverAlex2Terminal(target,texts,pcm,request.signal,error.alignedPrefix,error.unalignedWordStart);
  }
 }catch(error){
  if(refusal&&error instanceof ElevenLabsSpeechError&&error.status===429){await unlink(attemptFile);throw refusal;}
  if(error instanceof TgEditorialError||error instanceof ProviderHttpError)throw error;
  throw new TgEditorialError('Registrazione sostitutiva non completata: ricevute e tentativi conservati, nessuna ulteriore sintesi automatica');
 }
 return {...take,recovery:{replacement:{version:1,binding,requestSha256,originalResponseSha256:hash(originalResponse),responseSha256:hash(body!)},terminal:'recovery'in take?take.recovery:undefined}};
}
