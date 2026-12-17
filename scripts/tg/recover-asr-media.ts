/** Offline receipt repair plus an explicit, single-use media grant.
 * Never starts production, calls providers, creates jobs or approves media. */
import {readFile,readdir,writeFile,rename} from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import mongoose from 'mongoose';
import {connectToDatabase} from '../../src/lib/mongodb';
import {TgRunModel} from '../../src/models/tg/TgRun';
import {serializeJob,authorizeMediaRecovery} from '../../src/lib/tg/store';
import {canAuthorizeMediaRecovery,ASR_PREFIX_RECOVERY_DEFECT,type MediaRecoveryConfirmation} from '../../src/lib/tg/media-recovery';
import {scriptDigest} from '../../src/lib/tg/editorial';
import {jobDirectory} from '../../src/lib/tg/artifacts';
import {alex2Passages} from '../../src/lib/tg/alex2-speech';
import {alignAlex2Pcm} from '../../src/lib/tg/alex2-alignment';
import {dailyBookendCopy,hasDailyFixedBookends} from '../../src/lib/tg/narrative-policy';
import {dailyBookendRevision} from '../../src/lib/tg/bookend-revision';
import {elevenLabsSpeechPcm,ElevenLabsSpeechError} from '@conclavia/avatar-kit/speech/server';
import type {SpeechWord} from '@conclavia/avatar-kit/speech';

const sha=(v:string|Buffer)=>createHash('sha256').update(v).digest('hex');
async function atomic(file:string,value:string|Buffer){await writeFile(file+'.partial',value,{mode:0o600});await rename(file+'.partial',file);}
async function main(){
 const id=process.argv.find(a=>a.startsWith('--job='))?.slice(6),confirm=process.argv.includes('--confirm'),websiteOnly=process.argv.includes('--site');
 const take=process.argv.find(a=>a.startsWith('--take='))?.slice(7);
 if(!id||!/^[a-f0-9]{24}$/u.test(id)||process.env.TG_PUBLISH_ENABLED!=='false'||process.env.TG_MEDIA_REVIEW_MODE!==(websiteOnly?'ai':'manual')
  ||(websiteOnly&&!/^[a-f0-9]{64}$/u.test(take??'')))throw Error('Explicit job, approved media mode and target take required');
 await connectToDatabase();const record=await TgRunModel.findById(id).lean().orFail(),job=serializeJob(record);
 const reason=websiteOnly?'Ripresa richiesta dall’utente dopo il disallineamento ASR. Stesso copione e audio verificato, un solo tentativo media, controlli ordinari per il sito.':'Autorizzazione esplicita dell’utente del 14 novembre 2026: unico tentativo tecnico aggiuntivo per il difetto ASR corretto; consumi, budget e cronologia invariati; approvazione manuale e pubblicazione disabilitata';
 const changes=['../conclavia-avatar-kit/src/features/speech/server/openai.ts','src/lib/tg/alex2-alignment.ts','src/lib/tg/media-recovery.ts','src/lib/tg/store.ts','src/models/tg/TgRun.ts','scripts/tg/worker.ts'];
 const fixSha256=sha((await Promise.all(changes.map(async f=>f+'\0'+await readFile(f,'utf8')))).join('\0'));
 const preliminary:MediaRecoveryConfirmation={confirmed:true,publicationDisabled:true,reason,evidenceSha256:'0'.repeat(64),fixSha256,
  ...(websiteOnly?{manualMediaReview:false,websiteOnly:true}:{manualMediaReview:true})};
 if(!canAuthorizeMediaRecovery(job,preliminary))throw Error('Checkpoint not eligible for the one authorized recovery');
 const directory=jobDirectory(id),speech=path.join(directory,'.speech/alex2'),names=await readdir(speech);
 const revision=job.manifest?.bookends?.revision??dailyBookendRevision(job.date,job.product),{opening,closing}=dailyBookendCopy(revision);
 const groups=alex2Passages(hasDailyFixedBookends(job.script!.sentences,revision)?job.script!.sentences.slice(opening.length,-closing.length):job.script!.sentences);
 const evidence=[];
 const network=globalThis.fetch;globalThis.fetch=async()=>{throw Error('Network forbidden during offline recovery');};
 try{
  for(const name of names.filter(f=>websiteOnly?f===take+'.asr-response.json':f.endsWith('.asr-response.json'))){
   const file=path.join(speech,name.slice(0,-'.asr-response.json'.length));
   const speechRaw=await readFile(file+'.response.json','utf8'),asrRaw=await readFile(file+'.asr-response.json','utf8'),receipt=JSON.parse(speechRaw),attempt=JSON.parse(await readFile(file+'.attempt.json','utf8'));
   const spoken=receipt.alignment.characters.join('').replace(/\[[a-z, -]+\] /gu,'');
   const group=groups.find(g=>g.map(s=>s.text).join(' ')===spoken);if(!group)throw Error('Receipt does not match a complete current speech passage');
   const pcm=Buffer.from(receipt.audio_base64,'base64');let prefix:SpeechWord[]|undefined,wordStart:{text:string;start:number}|undefined;
   try{await elevenLabsSpeechPcm({text:spoken,voiceId:'offline-synthetic',model:'eleven_v4',language:'it',audioTags:attempt.audioTags,signal:AbortSignal.timeout(10000)},
    {apiKey:'offline-only',fetcher:async()=>new Response(speechRaw,{headers:{'Content-Type':'application/json'}})});throw Error('No native timing defect found');}
   catch(e){if(!(e instanceof ElevenLabsSpeechError)||e.stage!=='timing'||!e.alignedPrefix?.length)throw e;prefix=e.alignedPrefix;wordStart=e.unalignedWordStart;}
   const fixed=await alignAlex2Pcm(file,group.map(s=>s.text),pcm,AbortSignal.timeout(10000),prefix,wordStart,websiteOnly);
   if(fixed.words.map(w=>w.text).join(' ')!==spoken||JSON.stringify(fixed.words.slice(0,prefix.length))!==JSON.stringify(prefix))throw Error('Native words changed during recovery');
   if(fixed.words.some((w,i)=>w.end<=w.start||w.end>pcm.length/48000+.02||i>0&&w.start<fixed.words[i-1].end-.03))throw Error('Recovered clock invalid');
   if(await readFile(file+'.response.json','utf8')!==speechRaw||await readFile(file+'.asr-response.json','utf8')!==asrRaw)throw Error('Provider receipt changed');
   const metadata={version:1,pcmSha256:sha(pcm),words:fixed.words,timingSource:fixed.timingSource};
   // A paid valid cache is immutable; only fill a previously incomplete take.
   if(names.includes(path.basename(file)+'.json')){
    const old=JSON.parse(await readFile(file+'.json','utf8'));
    if(JSON.stringify(old)!==JSON.stringify(metadata)||sha(await readFile(file+'.pcm'))!==sha(pcm))throw Error('Existing complete cache differs; no overwrite');
   }else{await atomic(file+'.pcm',pcm);await atomic(file+'.json',JSON.stringify(metadata));}
   evidence.push({key:path.basename(file),pcmSeconds:pcm.length/48000,pcmSha256:sha(pcm),speechResponseSha256:sha(speechRaw),asrResponseSha256:sha(asrRaw),nativeWordsRetained:prefix.length,totalWords:fixed.words.length,
    nativeIncompleteWord:wordStart,recoveredWords:fixed.words.slice(prefix.length),timingSource:fixed.timingSource});
  }
 }finally{globalThis.fetch=network;}
 if(!evidence.length)throw Error('No saved ASR receipt to verify');
 const proof={version:1,defect:ASR_PREFIX_RECOVERY_DEFECT,jobId:id,date:job.date,scriptSha256:scriptDigest(job.script!),fixSha256,evidence,newProviderRequests:0};
 const proofText=JSON.stringify(proof,null,2)+'\n',evidenceSha256=sha(proofText),proofFile=path.join(directory,'asr-prefix-recovery-proof.json');
 await atomic(proofFile,proofText);
 const grant=confirm?await authorizeMediaRecovery(id,{...preliminary,evidenceSha256}):undefined;
 console.log(JSON.stringify({job:id,offlineRecoveryVerified:true,evidenceSha256,fixSha256,proofFile,evidence,grantApplied:!!grant,attemptsBeforeClaim:job.attempts,newProviderRequests:0},null,2));
}
main().catch(e=>{console.error(e instanceof Error?e.message:'ASR recovery failed');process.exitCode=1;}).finally(()=>mongoose.disconnect());
