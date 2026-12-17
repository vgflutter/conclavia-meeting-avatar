import 'server-only';
import {createHash,randomUUID} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {mkdir,readFile,writeFile,copyFile,rename,chmod,lstat,rm} from 'node:fs/promises';
import path from 'node:path';
import {approvalIsBound,auditIsBound,publicationAuditIsCurrent} from './review';
import {finalReviewIsBound} from './final-review-policy';
import {scriptReviewIsCurrent} from './script-review';
import {targetStoryId} from './audit-context';
import {editionSlot,localEditionDate,slotHasClosed} from './schedule';
import {jobDirectory} from './artifacts';
import {publicationCopy} from './presentation';
import {dailyEditorialQualityEnabled} from './narrative-policy';
import {DAILY_SITE_ORIGIN,siteEditionPath} from './site-contract';
import type {TgJob,TgPublishedEdition} from './types';
import {publishedStories} from './history';
const hex=/^[a-f0-9]{64}$/u;
const sha=(value:string)=>createHash('sha256').update(value).digest('hex');
const esc=(value:unknown)=>String(value).replace(/[&<>"']/gu,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const mediaNames=['portrait.mp4','landscape.mp4','audio.mp3','captions.vtt'] as const;
type SiteIndexEntry=Pick<PublicSiteEdition,'edition'|'date'|'title'|'description'|'url'|'releaseUrl'|'publicationKey'|'publishedAt'|'seconds'>&{kind:string;coversUrl?:string};
export interface SiteRecording {
 mode:'recorded';completedAt:string;label:string;
 updates:{storyId:string;checkedAt:string;text:string;sourceUrls:string[]}[];
 checksAt:{facts:string;editorial:string;video:string};approvalAt:string;
}
type SourceBasedPublicReview={mode:'source-based';scope:'website';facts:false;editorial:false;video:false;technicalMedia:true;sourcesCollectedAt:string;
 freshnessCheckedAt?:never;reference?:never;checkedAt?:never;latestCheck?:never};
/** Explicit operator handoff of an existing edition, never a new live verdict.
 * Both positive checkpoints and the later negative audit remain immutable. */
export interface RecordedSiteRequest {
 schema:1;recorded:TgJob;approved:TgJob;expectedRevision:number;observedReviewSha256:string;
 label:string;updates:{storyId:string;factKeys:string[];quotedFindings?:Record<string,string>;text:string;sourceUrls:string[]}[];
}
export function observedSiteReviewDigest(job:TgJob){return sha(JSON.stringify({audit:job.audit,scriptReview:job.scriptReview,finalReview:job.finalReview,issues:job.issues}));}
function contentIdentity(job:TgJob){return sha(JSON.stringify({id:job.id,edition:job.edition,date:job.date,product:job.product,script:job.script,research:job.research,manifest:job.manifest,assets:job.assets}));}
export function recordedSiteContext(input:RecordedSiteRequest,current:TgJob,now:Date):SiteRecording {
 const {recorded,approved}=input,at=new Date(approved.approvedAt??''),completed=new Date(recorded.finalReview?.checkedAt??'');
 if(input.schema!==1||!Number.isFinite(at.getTime())||at>now||!Number.isFinite(completed.getTime())||completed>at
  ||input.expectedRevision!==current.revision||input.observedReviewSha256!==observedSiteReviewDigest(current)
  ||contentIdentity(recorded)!==contentIdentity(approved)||contentIdentity(approved)!==contentIdentity(current)
  ||!auditIsBound(recorded,completed)||!finalReviewIsBound(recorded,completed,Infinity)
  ||!scriptReviewIsCurrent(current,new Date(current.scriptReview?.checkedAt??''))
  ||current.finalReview&&!finalReviewIsBound(current,new Date(current.finalReview.checkedAt),Infinity)
  ||current.privateEditorial
  ||localEditionDate(completed,current.product.timezone)!==current.date
  ||typeof input.label!=='string'||input.label.trim().length<20||input.label.length>500)throw Error('Recorded edition does not match its checked checkpoints');
 // The approval is checked at its real, persisted time, never restamped now.
 assertSiteReady(approved,[],at);
 const latest=current.audit?.freshness,negative=latest?.checks.filter(c=>c.status==='stale'||c.latest?.status!=='current')??[];
 if(!latest||latest.checks.length!==current.research!.stories.length||latest.checks.some(c=>!['new','update','stale'].includes(c.status))
  ||negative.some(c=>c.status!=='stale'||c.latest?.status!=='superseded')||current.audit?.researchRequired?.length
  ||!Array.isArray(input.updates)||input.updates.length!==negative.length
  ||new Set(input.updates.map(u=>u.storyId)).size!==input.updates.length)throw Error('Only documented later developments can accompany a recorded edition');
 const failed=current.audit?.checks?.filter(c=>c.status!=='supported')??[];
 const keys=input.updates.flatMap(u=>u.factKeys);
 if(new Set(keys).size!==keys.length||keys.length!==failed.length||failed.some(c=>!keys.includes(c.key))
  ||current.audit?.issues.some(issue=>![...keys,...negative.map(c=>c.storyId)].some(key=>issue.startsWith(key+':'))))throw Error('Unaddressed factual findings prevent publication');
 const updates=input.updates.map(update=>{
  const check=negative.find(c=>c.storyId===update.storyId);
  if(!check?.latest||typeof update.text!=='string'||update.text.trim().length<30||update.text.length>1500||!update.sourceUrls.length
   ||update.sourceUrls.some(url=>!check.latest!.webUrls.includes(url)||!/^https:\/\//u.test(url)||new URL(url).username||new URL(url).password)
   ||update.factKeys.some(key=>{
    const story=targetStoryId(current.script!,key),fact=failed.find(c=>c.key===key);
    if(!fact)return true;
    if((!story||story===update.storyId)&&fact.sourceUrls.some(url=>check.latest!.webUrls.includes(url)))return false;
    // A later report may cite the right passage under a wrong field key. An
    // operator can identify that finding only through its exact, unique quote;
    // the report itself stays negative and is never rewritten or reused as A+.
    const quote=update.quotedFindings?.[key],matches=quote&&quote.length>=30?current.script!.sentences.filter(s=>s.text.includes(quote)):[];
    return !quote||!fact.evidence.includes(quote)||matches.length!==1||matches[0].storyId!==update.storyId;
   }))throw Error('Update references do not cover the recorded story');
  return {storyId:update.storyId,checkedAt:current.audit!.checkedAt,text:update.text,sourceUrls:update.sourceUrls};
 });
 return {mode:'recorded',completedAt:completed.toISOString(),label:input.label,updates,
  checksAt:{facts:recorded.audit!.checkedAt,editorial:recorded.scriptReview!.checkedAt,video:recorded.finalReview!.checkedAt},approvalAt:approved.approvedAt!};
}
export function assertSiteReady(job:TgJob,history:TgPublishedEdition[],now:Date){
 if(!job.product.siteFirst||!job.product.automatic||job.product.productionMode==='editorial'||job.review?.scope!=='website'
  ||!['ready','publishing','published'].includes(job.state)||!job.script||!job.manifest||job.manifest.demo
  ||job.review.mode!=='source-based'&&!publicationAuditIsCurrent(job,now,history)||!approvalIsBound(job,{},now)
  ||localEditionDate(now,job.product.timezone)!==job.date)throw Error('Edizione non approvata per il sito');
 const slot=editionSlot(job.product,job.date);
 if(now.getTime()<Date.parse(slot.prepareAt)||slotHasClosed(slot,now))throw Error('Finestra sito scaduta');
 if(!hex.test(job.review.bundleSha256??''))throw Error('Identità del pacchetto mancante');
}
export function publicSiteEdition(job:TgJob,publishedAt:string,recording?:SiteRecording){
 if(!job.script||!job.research||!job.manifest||!job.review?.bundleSha256)throw Error('Pacchetto incompleto');
 const key=recording?sha(JSON.stringify({version:1,approvedBundle:job.review.bundleSha256,recording})):job.review.bundleSha256;
 const base=siteEditionPath(job.edition,job.date),releasePath=base+key+'/';
 const media=Object.fromEntries(mediaNames.map(name=>{
  const asset=job.assets.find(a=>a.name===name);
  if(!asset||!hex.test(asset.sha256)||asset.bytes<=0||asset.bytes>1500000000)throw Error('Asset pubblico non verificato');
  return [name,{url:DAILY_SITE_ORIGIN+releasePath+name,sha256:asset.sha256,bytes:asset.bytes,...(asset.duration===undefined?{}:{seconds:asset.duration})}];
 }));
 const spoken=new Set(job.script.sentences.flatMap(s=>s.sourceIds));
 const sources=job.research.sources.filter(s=>spoken.has(s.id)).map(s=>{const url=new URL(s.url);if(url.protocol!=='https:'||url.username||url.password)throw Error('Fonte pubblica non valida');return{publisher:s.publisher,title:s.title,url:s.url,publishedAt:s.publishedAt};});
 const stories=job.script.headlines?.map(h=>({title:h.title,summary:job.script!.cards?.find(c=>c.storyId===h.storyId)?.context??'',at:job.manifest!.cues.find(c=>c.storyId===h.storyId)?.start??0}))??[];
 const slot=editionSlot(job.product,job.date);
 const description=recording?recording.label+' '+job.script.description:job.script.description;
 const sourceReview:SourceBasedPublicReview={mode:'source-based',scope:'website',facts:false,editorial:false,video:false,technicalMedia:true,sourcesCollectedAt:job.research.collectedAt};
 const record={schema:1,kind:'daily' as const,edition:job.edition,date:job.date,language:job.product.language,title:dailyEditorialQualityEnabled(job.product,job.date)?publicationCopy(job,'youtube').title:job.script.title,description,
  publicationKey:key,publishedAt,url:DAILY_SITE_ORIGIN+base,releaseUrl:DAILY_SITE_ORIGIN+releasePath+'release.json',seconds:job.manifest.seconds,
  distribution:{eligible:true,notBefore:job.publicationPlan!.scheduledAt,...(slot.closesAt?{notAfter:slot.closesAt}:{window:'open-ended' as const})},
  review:job.review.mode==='source-based'?sourceReview:{facts:true,editorial:true,video:true,mode:'ai' as const,scope:'website',...(job.releaseFreshness?.status==='passed'?{freshnessCheckedAt:job.releaseFreshness.audit!.checkedAt}:{}),...(recording?{reference:'recorded-inputs',checkedAt:recording.checksAt,latestCheck:{at:recording.updates[0]?.checkedAt,current:!recording.updates.length,updatesDisclosed:true}}:{})},...(recording?{recording}:{}),media,stories,sources,
  transcript:job.script.sentences.map(s=>s.text).join('\n\n'),socialPosts:Object.fromEntries(job.product.platforms.map(p=>{const copy=publicationCopy(job,p);return[p,recording?{...copy,description:[recording.label,copy.description,...recording.updates.map(u=>u.text)].join('\n\n')}:copy]}))};
 return {...record,sha256:sha(JSON.stringify(record))};
}
export type PublicSiteEdition=ReturnType<typeof publicSiteEdition>;
export function publicEditionHtml(m:Pick<PublicSiteEdition,'language'|'title'|'description'|'date'|'url'|'releaseUrl'|'media'|'seconds'|'transcript'|'stories'|'sources'|'recording'>&{kind:'daily'|'demo';review?:PublicSiteEdition['review']}){
 const it=m.language==='it',video=(name:string)=>esc(m.media[name].url),duration=`${Math.floor(m.seconds/60)}:${String(Math.floor(m.seconds%60)).padStart(2,'0')}`;
 const notice=m.recording?`<section id="aggiornamenti" aria-labelledby="edition-reference"><h2 id="edition-reference">${it?'Edizione registrata':'Recorded edition'}</h2><p>${esc(m.recording.label)}</p>${m.recording.updates.map(u=>`<p>${esc(u.text)} ${u.sourceUrls.map(url=>`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${it?'Fonte dell’aggiornamento':'Update source'}</a>`).join(' · ')}</p>`).join('')}</section>`:m.review?.mode==='source-based'?`<p class="source-note">${it?'Edizione generata dalle fonti raccolte al':'Edition generated from sources collected at'} ${esc(m.review.sourcesCollectedAt)}. ${it?'Fonti e copione sono riportati sotto; nessuna revisione AI indipendente successiva.':'Sources and transcript appear below; no subsequent independent AI review.'}</p>`:'';
 return `<!doctype html><html lang="${m.language}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(m.title)} · CDaily</title><meta name="description" content="${esc(m.description)}"><link rel="canonical" href="${esc(m.url)}"><meta property="og:title" content="${esc(m.title)}"><meta property="og:description" content="${esc(m.description)}"><meta property="og:type" content="video.other"><link rel="alternate" type="application/json" href="${esc(m.releaseUrl)}"><link rel="stylesheet" href="/assets/daily-edition.css"><script src="/assets/daily-edition.js" defer></script></head><body><header><a href="/"><img src="/assets/daily-edition-logo.svg" alt="CDaily"></a><a href="${it?'/edizioni/':'/en/editions/'}">${it?'Tutte le edizioni':'All editions'} ↗</a></header><main><p class="eyebrow">${esc(m.date)} · ${m.kind==='daily'?(it?'ITALIA':'WORLD'):'DEMO'} · ${duration}</p><h1>${esc(m.title)}</h1><p class="intro">${esc(m.description)}</p>${notice}<nav class="formats" aria-label="${it?'Formato video':'Video format'}"><button data-format="portrait">${it?'Verticale':'Portrait'} · 9:16</button><button data-format="landscape">${it?'Orizzontale':'Landscape'} · 16:9</button></nav><video controls playsinline preload="metadata" data-portrait="${video('portrait.mp4')}" data-landscape="${video('landscape.mp4')}"><source media="(max-width:700px)" src="${video('portrait.mp4')}" type="video/mp4"><source src="${video('landscape.mp4')}" type="video/mp4"><track kind="captions" srclang="${m.language}" label="${it?'Italiano':'English'}" src="${video('captions.vtt')}"></video><p class="downloads"><a data-daily-media="portrait" href="${video('portrait.mp4')}">${it?'Video verticale':'Portrait video'} · 9:16</a> · <a data-daily-media="landscape" href="${video('landscape.mp4')}">${it?'Video orizzontale':'Landscape video'} · 16:9</a></p><nav class="chapters" aria-label="${it?'Scaletta':'Rundown'}">${m.stories.map(s=>`<button data-seek="${s.at}">${esc(s.title)}</button>`).join('')}</nav><section><h2>${it?'La scaletta':'The rundown'}</h2>${m.stories.map(s=>`<article><h3>${esc(s.title)}</h3><p>${esc(s.summary)}</p></article>`).join('')}</section><section><h2>${it?'Da condividere':'Share this edition'}</h2><p>${esc(m.description)}</p></section>${m.sources.length?`<section><h2>${it?'Fonti':'Sources'}</h2><ul>${m.sources.map(s=>`<li><a href="${esc(s.url)}" rel="noopener noreferrer" target="_blank">${esc(s.publisher)} · ${esc(s.title)}</a></li>`).join('')}</ul></section>`:''}<section id="copione" aria-labelledby="copione-title"><h2 id="copione-title">${it?'Il copione integrale':'Full transcript'}</h2>${m.transcript.split('\n\n').map(t=>`<p>${esc(t)}</p>`).join('')}</section></main><footer>CDaily · by Conclavia. ${it?'Presentatore e voce AI.':'AI presenter and voice.'}</footer></body></html>\n`;
}
async function fileHash(file:string){const hash=createHash('sha256');let bytes=0;for await(const chunk of createReadStream(file)){hash.update(chunk);bytes+=chunk.length;}return{bytes,sha256:hash.digest('hex')};}
function siteReceipt(job:TgJob,data:PublicSiteEdition){return{url:data.url,releaseUrl:data.releaseUrl,bundleSha256:data.publicationKey,publishedAt:data.publishedAt,stories:publishedStories(job),...(data.recording?{mode:'recorded' as const,recordedAt:data.recording.completedAt,approvedBundleSha256:job.review!.bundleSha256}: {})};}
/** Recover a real, committed website receipt after a DB/connection interruption.
 * Expiry blocks NEW publication, never recovery of an already public snapshot. */
export async function reconcileSitePublication(job:TgJob,root:string,now=new Date()){
 const sourceBased=job.review?.mode==='source-based',approved=Date.parse(job.approvedAt??'');
 if(!job.product.siteFirst||job.review?.scope!=='website'||sourceBased&&(!Number.isFinite(approved)||approved>now.getTime())
   ||!approvalIsBound(job,{},sourceBased?new Date(approved):now))return undefined;
 let index:{schema:number;editions:SiteIndexEntry[]};
 try{index=JSON.parse(await readFile(path.join(root,'index.json'),'utf8'));}catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return undefined;throw error;}
 if(index.schema!==1||!Array.isArray(index.editions))throw Error('Invalid committed site index');
 if(!index.editions.some(e=>e.kind==='daily'&&e.edition===job.edition&&e.date===job.date&&e.publicationKey===job.review!.bundleSha256))return undefined;
 const folder=path.join(root,siteEditionPath(job.edition,job.date).replace(/^\/edizioni\//u,''),job.review!.bundleSha256!);
 const data=JSON.parse(await readFile(path.join(folder,'release.json'),'utf8')) as PublicSiteEdition;
 const published=Date.parse(data.publishedAt);
 if(!Number.isFinite(published)||published>now.getTime()||sourceBased&&(published<approved||localEditionDate(new Date(published),job.product.timezone)!==job.date))throw Error('Invalid published clock');
 const expected=publicSiteEdition(job,data.publishedAt),{sha256,...body}=data;
 if(sha(JSON.stringify(body))!==sha256||expected.sha256!==sha256)throw Error('Published receipt differs from approved snapshot');
 for(const name of mediaNames){const actual=await fileHash(path.join(folder,name));if(actual.bytes!==expected.media[name].bytes||actual.sha256!==expected.media[name].sha256)throw Error('Committed website media altered');}
 const latest=index.editions.find(e=>e.kind==='daily'&&e.edition===job.edition);
 if(latest?.publicationKey===data.publicationKey)await writeLatestSiteIndex(root,latest);
 return siteReceipt(job,expected);
}
async function atomic(file:string,data:string){const temporary=file+'.'+randomUUID()+'.partial';await writeFile(temporary,data,{mode:0o644});await rename(temporary,file);}
async function writeLatestSiteIndex(root:string,latest:SiteIndexEntry){
 const dir=path.join(root,latest.edition),file=path.join(dir,'latest.json'),data=JSON.stringify({schema:1,...latest},null,2)+'\n';
 const current=await readFile(file,'utf8').catch(error=>{if(error.code!=='ENOENT')throw error;});
 if(current===data)return;
 await mkdir(dir,{recursive:true,mode:0o755});
 await atomic(file,data);
}
export async function addSiteIndex(root:string,edition:SiteIndexEntry){
 let index:{schema:number;editions:typeof edition[]}={schema:1,editions:[]};
 try{index=JSON.parse(await readFile(path.join(root,'index.json'),'utf8'));if(index.schema!==1||!Array.isArray(index.editions))throw Error('Invalid site index');}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
 const existing=index.editions.find(e=>e.kind===edition.kind&&e.edition===edition.edition&&e.date===edition.date&&e.publicationKey===edition.publicationKey);
 index.editions=index.editions.filter(e=>!(e.kind===edition.kind&&e.edition===edition.edition&&e.date===edition.date));
 index.editions.push(existing?.coversUrl?{...edition,coversUrl:existing.coversUrl}:edition);index.editions.sort((a,b)=>b.date.localeCompare(a.date));
 if(index.editions.length>2000)throw Error('Archivio pubblico da partizionare prima di aggiungere edizioni');
 await atomic(path.join(root,'index.json'),JSON.stringify(index,null,2)+'\n');
 for(const editionId of ['it','world']){
  const latest=index.editions.find(e=>e.kind==='daily'&&e.edition===editionId);
  if(latest)await writeLatestSiteIndex(root,latest);
 }
}
/** The index is the commit marker. Only whitelisted, hash-checked public files
 * leave the private artifact tree; raw manifests/reviews/provider data do not. */
export async function publishEditionToSite(job:TgJob,root:string,history:TgPublishedEdition[],now:Date,revalidate:()=>Promise<void>){
 assertSiteReady(job,history,now);
 return commitSiteEdition(job,root,now,revalidate);
}
export async function publishRecordedEditionToSite(input:RecordedSiteRequest,current:TgJob,root:string,now:Date,revalidate:()=>Promise<void>){
 const recording=recordedSiteContext(input,current,now);
 if(current.sitePublication&&current.sitePublication.bundleSha256!==publicSiteEdition(input.approved,now.toISOString(),recording).publicationKey)throw Error('An existing website edition cannot be replaced');
 return commitSiteEdition(input.approved,root,now,revalidate,recording);
}
async function commitSiteEdition(job:TgJob,root:string,now:Date,revalidate:()=>Promise<void>,recording?:SiteRecording){
 root=path.resolve(root);await mkdir(root,{recursive:true,mode:0o755});
 const base=siteEditionPath(job.edition,job.date).replace(/^\/edizioni\//u,''),folder=path.join(root,base),out=path.join(folder,publicSiteEdition(job,now.toISOString(),recording).publicationKey);
 let publishedAt=now.toISOString();try{const old=JSON.parse(await readFile(path.join(out,'release.json'),'utf8'));if(!Number.isFinite(Date.parse(old.publishedAt))||Date.parse(old.publishedAt)>now.getTime())throw Error('Invalid stored publication');publishedAt=old.publishedAt;}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
 const data=publicSiteEdition(job,publishedAt,recording),temporary=path.join(root,'.staging-'+randomUUID());await mkdir(temporary,{mode:0o700});
 try{
  for(const name of mediaNames){const source=path.join(jobDirectory(job.id),name);if(!(await lstat(source)).isFile())throw Error('Asset non regolare');const target=path.join(temporary,name);await copyFile(source,target);const actual=await fileHash(target),expected=data.media[name];if(actual.bytes!==expected.bytes||actual.sha256!==expected.sha256)throw Error('Asset cambiato: nessuna pubblicazione');await chmod(target,0o644);}
  const json=JSON.stringify(data,null,2)+'\n',html=publicEditionHtml(data);await writeFile(path.join(temporary,'release.json'),json,{mode:0o644});await writeFile(path.join(temporary,'index.html'),html,{mode:0o644});
  await revalidate();await mkdir(folder,{recursive:true,mode:0o755});await chmod(temporary,0o755);
  try{await rename(temporary,out);}catch(error){if(!['EEXIST','ENOTEMPTY'].includes((error as NodeJS.ErrnoException).code??''))throw error;const existing=await readFile(path.join(out,'release.json'),'utf8');if(existing!==json)throw Error('Release immutabile diversa');for(const name of mediaNames){const actual=await fileHash(path.join(out,name));if(actual.sha256!==data.media[name].sha256||actual.bytes!==data.media[name].bytes)throw Error('Release pubblicata alterata');}}
  await atomic(path.join(folder,'index.html'),html);
  const entry={kind:data.kind,edition:data.edition,date:data.date,title:data.title,description:data.description,url:data.url,releaseUrl:data.releaseUrl,publicationKey:data.publicationKey,publishedAt:data.publishedAt,seconds:data.seconds};
  await addSiteIndex(root,entry);
  return siteReceipt(job,data);
 }finally{await rm(temporary,{recursive:true,force:true});}
}
