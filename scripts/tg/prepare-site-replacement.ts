import {createHash} from 'node:crypto';
import {copyFile,lstat,mkdir,readFile,readdir,realpath,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {inspectArtifact} from '../../src/lib/tg/artifacts';
import {applyEditorialPatch} from '../../src/lib/tg/editorial-patch';
import {scriptDigest} from '../../src/lib/tg/editorial';
import {FRESHNESS_MAX_AGE_MS,historyDigest,verificationEvidenceMaxAge} from '../../src/lib/tg/freshness';
import {validateHistoricalSource} from '../../src/lib/tg/historical-rehearsal';
import {createAiApproval} from '../../src/lib/tg/review';
import {localEditionDate} from '../../src/lib/tg/schedule';
import {assertSiteReady,publicEditionHtml,publicSiteEdition} from '../../src/lib/tg/site-publication';
import type {TgAsset,TgFinalReview,TgJob,TgManifest,TgPublishedEdition} from '../../src/lib/tg/types';

const publicNames=['landscape.mp4','portrait.mp4','audio.mp3','captions.vtt'] as const;
const sha=(body:string|Buffer)=>createHash('sha256').update(body).digest('hex');
async function main(){
 const arg=(name:string)=>process.argv.find(value=>value.startsWith(`--${name}=`))?.slice(name.length+3);
 const id=arg('source-job'),sourceHash=arg('script-sha256'),replaces=arg('replaces');
 if(!id||!/^[a-f0-9]{24}$/u.test(id)||!sourceHash||!/^[a-f0-9]{64}$/u.test(sourceHash)||!replaces||!/^[a-f0-9]{64}$/u.test(replaces)
  ||process.env.TG_PUBLISH_ENABLED!=='false')throw Error('Indicare il checkpoint del giorno e la chiave pubblica da sostituire');
 const now=new Date(),date=localEditionDate(now,'Europe/Rome');
 const sourceDir=path.resolve('.tg-artifacts/private-editorial',date,id);
 const mediaDir=path.resolve('.tg-artifacts/verified-daily-media',date,id,sourceHash);
 if(await realpath(sourceDir)!==sourceDir||await realpath(mediaDir)!==mediaDir)throw Error('Percorso di produzione non canonico');
 const read=async<T,>(dir:string,name:string)=>JSON.parse(await readFile(path.join(dir,name),'utf8')) as T;
 const source=await read<TgJob>(sourceDir,'session.json');
 if(source.id!==id||source.edition!=='it'||source.date!==date||source.privateEditorial?.publicationEligible!==false||!source.script||!source.research)throw Error('Checkpoint editoriale di origine non valido');
 validateHistoricalSource(source,sourceHash,source.revision??-1);
 const description=(await readFile(path.join(mediaDir,'publication-description.txt'),'utf8').catch(error=>{
  if(error.code!=='ENOENT')throw error;
  return source.script!.description;
 })).trim();
 const script=description===source.script.description?source.script:applyEditorialPatch(source.script,{baseSha256:sourceHash,changes:[{target:'description',before:source.script.description,after:description}]},source.product,source.research,['description']);
 const scriptHash=scriptDigest(script);
 const [checks,finalReview,manifest,assets]=await Promise.all([
  read<Pick<TgJob,'audit'|'scriptReview'|'research'>>(mediaDir,`description-checks-${scriptHash}.json`),
  read<TgFinalReview>(mediaDir,`final-review-${scriptHash}.json`),
  read<TgManifest>(mediaDir,'measured-manifest.json'),
  read<TgAsset[]>(mediaDir,'assets.json'),
 ]);
 const historyFiles=(await readdir(sourceDir)).filter(name=>/^isolation(?:-resume-\d+)?\.json$/u.test(name));
 const histories=await Promise.all(historyFiles.map(name=>read<{history?:TgPublishedEdition[]}>(sourceDir,name)));
 const history=histories.map(item=>item.history).find(old=>old&&historyDigest(old)===checks.audit?.freshness?.historySha256);
 if(!history)throw Error('Cronologia della verifica di rilascio non valida');
 // Create a separate website candidate. The original snapshots, media and
 // receipts are kept as recorded and are never modified by this handoff.
 const {privateEditorial,...snapshot}=source;void privateEditorial;
 const candidate:TgJob={...snapshot,...checks,research:checks.research??source.research,script,finalReview,manifest,assets,state:'ready',issues:[]};
 Object.assign(candidate,createAiApproval(candidate,now,{}));
 assertSiteReady(candidate,history,now);
 const freshness=checks.audit?.freshness,proofTimes=freshness?.evidenceRetrievedAt;
 if(!freshness||!proofTimes)throw Error('Mancano gli orari delle prove di attualità');
 const validUntil=new Date(Math.min(Date.parse(freshness.checkedAt)+FRESHNESS_MAX_AGE_MS,
  ...candidate.research!.stories.map(story=>Date.parse(proofTimes[story.id])+verificationEvidenceMaxAge(candidate.research!,story.id)))).toISOString();
 const generated=publicSiteEdition(candidate,now.toISOString()),{sha256,...body}=generated;void sha256;
 if(generated.publicationKey===replaces)throw Error('La nuova release deve avere una chiave distinta');
 const replacement={...body,replaces};
 const release={...replacement,sha256:sha(JSON.stringify(replacement))};
 const stage=path.resolve('.daily-agent/site-replacement',date,release.publicationKey);
 await mkdir(stage,{recursive:true,mode:0o700});
 if(await realpath(stage)!==stage)throw Error('Percorso di consegna non canonico');
 const root=path.join(mediaDir,'artifacts',id);
 process.env.TG_ARTIFACT_DIR=path.dirname(root);
 const files:Record<string,{bytes:number;sha256:string}>={};
 for(const name of publicNames){
  const file=path.join(root,name),asset=assets.find(item=>item.name===name),actual=await inspectArtifact(id,name);
  if(!(await lstat(file)).isFile()||!asset||actual.sha256!==asset.sha256||actual.bytes!==asset.bytes)throw Error('Asset di rilascio cambiato');
  await copyFile(file,path.join(stage,name));
  files[name]={sha256:actual.sha256,bytes:actual.bytes};
 }
 for(const [name,value] of Object.entries({'release.json':JSON.stringify(release,null,2)+'\n','index.html':publicEditionHtml(release)})){
  await writeFile(path.join(stage,name),value,{mode:0o600});
  files[name]={bytes:Buffer.byteLength(value),sha256:sha(value)};
 }
 await writeFile(path.join(stage,'cover-source.json'),JSON.stringify({id,sourceHash})+'\n',{mode:0o600});
 await writeFile(path.join(stage,'replacement.json'),JSON.stringify({schema:1,date,replaces,publicationKey:release.publicationKey,validUntil,files},null,2)+'\n',{mode:0o600});
 console.log(JSON.stringify({directory:stage,date,publicationKey:release.publicationKey,replaces,seconds:release.seconds,stories:release.stories.length}));
}
main().catch(error=>{console.error(error instanceof Error?error.message:'Pacchetto sostitutivo non generato');process.exitCode=1;});
