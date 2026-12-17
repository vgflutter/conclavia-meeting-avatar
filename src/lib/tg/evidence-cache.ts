import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile,rename} from 'node:fs/promises';
import path from 'node:path';
import {scriptDigest} from './editorial';
import {researchDigest,verificationEvidenceMaxAge,VERIFICATION_EVIDENCE_MAX_AGE_MS,STATIC_EVIDENCE_MAX_AGE_MS} from './freshness';
import {independentGroup,publicSourceUrl} from './sources';
import type {TgResearch,TgScript,TgStory} from './types';
import {observedEvidenceLinks} from './evidence-relevance';
import {acquiredArticleIsIntact,type ArticleAcquisition} from './article-retrieval';

export interface TgEvidenceStory {
 /** Separate HTTP provenance; never a hosted-tool receipt or live verdict. */
 acquisition?:ArticleAcquisition;
 storyId:string;brief:unknown;sources:({url:string;title:string}&Partial<Pick<TgResearch['sources'][number],'publisher'|'publishedAt'|'evidence'|'independentGroup'>>)[];
 /** Source wording from intact receipts combined into this view. */
 priorSources?:TgEvidenceStory['sources'];
 /** On incremental retrieval, only these freshly consulted URLs can establish
  * latest/freshness. Other sources remain eligible for dated factual context. */
 latestSourceUrls?:string[];
 /** Original retrieval time, retained on a cache hit. Absent on legacy files. */
 retrievedAt?:string;
 /** Exact spoken-claim/source query; absent on legacy evidence (not reusable). */
 querySha256?:string;
 /** Complete retrieval receipt, not a factual approval. Original RSS excerpts
  * and provider output are retained, never shortened into the writing view. */
 retrieval?:{version:1;id:string;query:string;model:string;policySha256:string;sourceSha256:string;sourceCandidates:TgResearch['sources'];contentSha256:string;rawOutput:unknown[]};
}
export function evidenceContentDigest(item:Pick<TgEvidenceStory,'brief'|'sources'|'latestSourceUrls'>,rawOutput:unknown[]){return createHash('sha256').update(JSON.stringify({brief:item.brief,sources:item.sources,rawOutput,...(item.latestSourceUrls?{latestSourceUrls:item.latestSourceUrls}:{})})).digest('hex');}
export function evidenceSourceDigest(research:TgResearch,storyId:string){
 const original=research.stories.find(s=>s.id===storyId);
 // A downstream source-editor plan is not a new event or newly fetched
 // evidence. Preserve the existing receipt identity and retrieval timestamps.
 let story:Omit<TgStory,'contentPlan'|'evidenceAssessment'>|undefined;
 if(original){const {contentPlan,evidenceAssessment,...sourceStory}=original;void contentPlan;void evidenceAssessment;story=sourceStory;}
 return createHash('sha256').update(JSON.stringify({story,sources:research.sources.filter(s=>story?.sourceIds.includes(s.id)).sort((a,b)=>a.id.localeCompare(b.id))})).digest('hex');
}
export function dossierStory(dossier:TgEvidenceStory[]|undefined,research:TgResearch,storyId:string,policySha256:string,model:string,now:Date,maximumAge=VERIFICATION_EVIDENCE_MAX_AGE_MS){
 return dossier?.filter(d=>{
  const receipt=d.retrieval,at=Date.parse(d.retrievedAt??'');
  const story=research.stories.find(v=>v.id===storyId),current=research.sources.filter(s=>story?.sourceIds.includes(s.id));
  const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
  let bound=receipt?.sourceSha256===evidenceSourceDigest(research,storyId)&&Array.isArray(receipt.sourceCandidates)&&same([...receipt.sourceCandidates].sort((a,b)=>a.id.localeCompare(b.id)),[...current].sort((a,b)=>a.id.localeCompare(b.id)));
  // Promoting explicitly corroborated metadata from THIS receipt does not
  // invalidate its original claims or renew its clock. All other changes miss.
  if(!bound&&story&&Array.isArray(receipt?.sourceCandidates)){
   const originals=receipt.sourceCandidates,check=research.selectionReport?.candidates.find(c=>c.id===storyId)?.check;
   const approved=check?.coreSupported&&check.coherentSources&&check.fresh?check.sources??[]:[];
   const compatible=current.every(s=>{
    const old=originals.find(v=>v.id===s.id);
    if(old&&same(old,s))return true;
    if(!approved.some(v=>same(v,s)))return false;
    if(old)return same({...old,independentGroup:s.independentGroup},s)&&d.sources.some(v=>v.url===s.url&&publicSourceUrl(v.independentGroup)&&independentGroup(v.independentGroup!)===s.independentGroup);
    return s.id.startsWith('web_')&&d.sources.some(v=>v.url===s.url&&v.publishedAt===s.publishedAt&&v.evidence===s.evidence&&v.publisher===s.publisher&&publicSourceUrl(v.independentGroup)&&independentGroup(v.independentGroup!)===s.independentGroup);
   });
   const originalStory={...story,sourceIds:story.sourceIds.filter(id=>originals.some(s=>s.id===id))};
   bound=compatible&&originals.every(s=>current.some(v=>v.id===s.id))&&receipt.sourceSha256===evidenceSourceDigest({...research,stories:[originalStory],sources:originals},storyId);
  }
  return d.storyId===storyId&&receipt?.version===1&&receipt.policySha256===policySha256&&receipt.model===model&&bound&&typeof receipt.query==='string'&&receipt.query.length>0&&Array.isArray(receipt.sourceCandidates)&&Array.isArray(receipt.rawOutput)&&receipt.rawOutput.length>0&&receipt.contentSha256===evidenceContentDigest(d,receipt.rawOutput)&&d.sources.length>0&&Number.isFinite(at)&&at<=now.getTime()+60_000&&now.getTime()-at<=maximumAge;
 }).sort((a,b)=>Date.parse(b.retrievedAt!)-Date.parse(a.retrievedAt!))[0];
}
export function mergeEvidenceDossier(...parts:(TgEvidenceStory[]|undefined)[]){
 return [...new Map(parts.flatMap(p=>p??[]).map(d=>[JSON.stringify([d.storyId,d.querySha256,d.retrievedAt,d.retrieval?.sourceSha256,d.retrieval?.id,d.acquisition?.id]),d])).values()];
}
/** Readers receive complete pertinent briefs, not raw duplicate provider output.
 * Provenance remains in the stored dossier and source catalogs. */
export function evidenceView(data:TgEvidenceStory[]){
 return data.map(({storyId,brief,sources,retrievedAt,latestSourceUrls,retrieval,acquisition})=>({storyId,brief,sources,...(retrieval||acquisition?{receiptId:retrieval?.id??acquisition?.id}:{}),...(retrievedAt?{retrievedAt}:{}),...(latestSourceUrls?{latestSourceUrls}:{})}));
}
export interface TgAuditEvidence {
 data:TgEvidenceStory[];sources:{url:string;title:string}[];webByStory:Record<string,string[]>;
 verification?:{version:1;checkedAt:string;researchSha256:string;scriptSha256:string};
}

/** Retain the original cited passages and, when their quote field is empty,
 * one intact dated retrieval brief. Neither can satisfy the live check. */
export function retainReleaseCitations(current:TgAuditEvidence,dossier:TgEvidenceStory[],citationUrls:ReadonlyMap<string,Set<string>>,checkedAt:number,research?:TgResearch):TgAuditEvidence{
 if(!Number.isFinite(checkedAt))return current;
 const data=current.data.map(item=>{
  const urls=citationUrls.get(item.storyId);
  if(!urls?.size)return item;
  const cited=new Set<string>();
  let priorBrief:{brief:unknown;retrievedAt:string;receiptId:string;receiptSha256:string;sourceUrls:string[];
   verbatim:false;freshnessEvidence:false;independentConfirmation:false}|undefined;
  let priorBriefSources:TgEvidenceStory['sources']=[];
  const sources=dossier.flatMap(entry=>{
   const receipt=entry.retrieval,at=Date.parse(entry.retrievedAt??'');
   if(entry.storyId!==item.storyId||!Number.isFinite(at)||at>checkedAt)return [];
   const intact=receipt?.version===1&&typeof receipt.id==='string'&&!!receipt.id.trim()&&Array.isArray(receipt.rawOutput)
    &&receipt.rawOutput.length>0&&receipt.contentSha256===evidenceContentDigest(entry,receipt.rawOutput);
   const observed=intact
    ?new Set(observedEvidenceLinks(receipt.rawOutput,entry.sources).sources.map(source=>source.url))
    :new Set(research&&acquiredArticleIsIntact(entry,research,new Date(checkedAt))?entry.sources.map(source=>source.url):[]);
   const withoutQuote=entry.sources.filter(source=>!source.evidence?.trim()&&urls.has(source.url)&&observed.has(publicSourceUrl(source.url)??''));
   if(intact&&withoutQuote.length&&typeof entry.brief==='string'&&entry.brief.trim()
    &&(!priorBrief||at>Date.parse(priorBrief.retrievedAt))){
    priorBrief={brief:entry.brief,retrievedAt:entry.retrievedAt!,receiptId:receipt.id,receiptSha256:receipt.contentSha256,
     sourceUrls:[...new Set(withoutQuote.map(source=>source.url))],verbatim:false,freshnessEvidence:false,independentConfirmation:false};
    priorBriefSources=withoutQuote;
   }
   return entry.sources.filter(source=>{
    if(!source.evidence?.trim()||!urls.has(source.url)||cited.has(source.url)||!observed.has(publicSourceUrl(source.url)??''))return false;
    cited.add(source.url);return true;
   }).map(source=>({source,retrievedAt:entry.retrievedAt,receiptId:receipt?.id??entry.acquisition?.id}));
  });
  if(!sources.length&&!priorBrief)return item;
  const latestSourceUrls=item.latestSourceUrls??item.sources.map(s=>s.url);
  return {...item,latestSourceUrls,brief:{currentCheck:item.brief,...(sources.length?{priorCitedPassages:sources}:{}),...(priorBrief?{priorCitedBriefs:[priorBrief]}:{})},
   sources:[...new Map([...sources.map(s=>s.source),...priorBriefSources,...item.sources].map(s=>[s.url,s])).values()]};
 });
 return {...current,data,sources:[...new Map(data.flatMap(item=>item.sources).map(s=>[s.url,{url:s.url,title:s.title}])).values()]};
}
/** Read-only combined evidence, never a new provider receipt or approval.
 * A later inconclusive lookup does not erase intact, still-valid passages.
 * Every original receipt stays in the dossier; the derived clock is the oldest
 * contributor, so no old passage can borrow the newest lookup's validity. */
export function completeAuditEvidence(research:TgResearch,current:TgAuditEvidence,now=new Date()):TgAuditEvidence{
 const data=current.data.map(latest=>{
  if(!latest.retrieval||!Number.isFinite(Date.parse(latest.retrievedAt??'')))return latest; // Frozen legacy envelopes retain their contract.
  const earlier=mergeEvidenceDossier(research.dossier).filter(d=>{
   const receipt=d.retrieval,at=Date.parse(d.retrievedAt??'');
   return d.storyId===latest.storyId&&Array.isArray(d.sources)&&d.sources.every(s=>s&&typeof s.url==='string')&&receipt?.id!==latest.retrieval!.id&&receipt?.version===1&&receipt.policySha256===latest.retrieval!.policySha256&&receipt.model===latest.retrieval!.model&&Array.isArray(receipt.rawOutput)&&receipt.rawOutput.length>0&&receipt.contentSha256===evidenceContentDigest(d,receipt.rawOutput)&&Number.isFinite(at)&&at<=now.getTime()&&now.getTime()-at<=verificationEvidenceMaxAge(research,d.storyId)&&JSON.stringify([d.brief,d.sources])!==JSON.stringify([latest.brief,latest.sources]);
  }).map(d=>{const observed=new Set(observedEvidenceLinks(d.retrieval!.rawOutput,d.sources).sources.map(s=>s.url));return {...d,sources:d.sources.filter(s=>observed.has(publicSourceUrl(s.url)!))};}).filter(d=>d.sources.length);
  const acquired=mergeEvidenceDossier(research.dossier).filter(d=>d.storyId===latest.storyId&&acquiredArticleIsIntact(d,research,now));
  if(!earlier.length&&!acquired.length)return latest;
  const parts=[latest,...earlier],sources=new Map<string,TgEvidenceStory['sources'][number]>();
  for(const d of [...parts,...acquired].reverse())for(const source of d.sources)sources.set(source.url,{...sources.get(source.url),...Object.fromEntries(Object.entries(source).filter(([,v])=>v!==undefined&&v!==''))} as TgEvidenceStory['sources'][number]);
  return {storyId:latest.storyId,querySha256:latest.querySha256,
   brief:JSON.stringify({currentCheck:evidenceView([latest])[0],earlierEvidence:evidenceView(earlier),...(acquired.length?{datedAcquiredArticles:evidenceView(acquired)}:{})}),
   sources:[...sources.values()],
   priorSources:[...earlier,...acquired].flatMap(item=>item.sources),
   latestSourceUrls:[...new Set(parts.flatMap(d=>(d.latestSourceUrls??d.sources.map(s=>s.url)).filter(url=>d.sources.some(s=>s.url===url))))],
   retrievedAt:new Date(Math.min(...parts.map(d=>Date.parse(d.retrievedAt!)))).toISOString()};
 });
 if(data.every((d,i)=>d===current.data[i]))return current;
 return {...current,data,sources:[...new Map(data.flatMap(d=>d.sources).map(s=>[s.url,{url:s.url,title:s.title}])).values()],webByStory:Object.fromEntries(data.map(d=>[d.storyId,d.latestSourceUrls??d.sources.map(s=>s.url)])),...(current.verification?{verification:{...current.verification,checkedAt:new Date(Math.min(...data.map(d=>Date.parse(d.retrievedAt!)))).toISOString()}}:{})};
}
export {VERIFICATION_EVIDENCE_MAX_AGE_MS,verificationEvidenceMaxAge} from './freshness';
export function reusableVerificationStory(prior:TgAuditEvidence|undefined,storyId:string,querySha256:string,now:Date,maximumAge=VERIFICATION_EVIDENCE_MAX_AGE_MS){
 const v=prior?.verification,issued=Date.parse(v?.checkedAt??'');
 // The envelope time is the oldest item. One expired story must not invalidate
 // a different, exact-query proof retrieved recently in the same snapshot.
 // Whole-snapshot freshness is still required by verificationEvidenceIsCurrent.
 if(v?.version!==1||!Number.isFinite(issued)||issued>now.getTime()+60_000)return;
 const matches=prior!.data.filter(d=>d.storyId===storyId),item=matches[0],at=Date.parse(item?.retrievedAt??'');
 if(matches.length!==1||item.querySha256!==querySha256||!Array.isArray(item.sources)||!Number.isFinite(at)||at<issued||at>now.getTime()+60_000||now.getTime()-at>maximumAge)return;
 return item;
}
/** A current completed lookup may have no citations. This validates its
 * identity/clock, not a positive evidentiary verdict: A still checks every story. */
export function verificationEvidenceStatus(value:unknown,research:TgResearch,script:TgScript,now:Date){
 const e=value as TgAuditEvidence,v=e?.verification,at=Date.parse(v?.checkedAt??'');
 if(!v||v.version!==1||!Number.isFinite(at)||at>now.getTime()+60_000||v.researchSha256!==researchDigest(research)||v.scriptSha256!==scriptDigest(script)||!Array.isArray(e.data)||e.data.length!==research.stories.length||Math.min(...e.data.map(item=>Date.parse(item?.retrievedAt??'')))!==at)return 'invalid';
 let expired=false;
 for(const story of research.stories){
  const matches=e.data.filter(d=>d?.storyId===story.id),item=matches[0],t=Date.parse(item?.retrievedAt??'');
  if(matches.length!==1||!Number.isFinite(t)||t<at||t>now.getTime()+60_000||!Array.isArray(item.sources))return 'invalid';
  if(now.getTime()-t>verificationEvidenceMaxAge(research,story.id))expired=true;
 }
 return expired?'expired':'current';
}
export function verificationEvidenceIsCurrent(value:unknown,research:TgResearch,script:TgScript,now:Date){
 return verificationEvidenceStatus(value,research,script,now)==='current';
}
export type EvidenceLookup=(key:string,generate:()=>Promise<TgEvidenceStory>)=>Promise<TgEvidenceStory>;
export const EVIDENCE_CACHE_WINDOW_MS=STATIC_EVIDENCE_MAX_AGE_MS;

/** One story's exact query, model and policies; no unrelated stories or clock
 * seconds in the key. Bucket boundaries conservatively refresh within 30 min. */
export function evidenceLookupKey(input:{model:string;policy:string;domains:readonly string[];query:string},now:Date){
 if(!Number.isFinite(now.getTime()))throw Error('Invalid evidence cache date');
 return createHash('sha256').update(JSON.stringify({version:1,...input,domains:[...input.domains].sort(),window:Math.floor(now.getTime()/EVIDENCE_CACHE_WINDOW_MS)})).digest('hex');
}
/** Per-job sharing, including in-flight work. A failed request is not silently
 * retried; the normal bounded production/review policy remains responsible. */
export function evidenceMemo(directory?:string):EvidenceLookup {
 const values=new Map<string,Promise<TgEvidenceStory>>();
 return (key,generate)=>{
  if(!values.has(key)){
   if(values.size>=256)throw Error('Evidence memo budget exceeded');
   values.set(key,(async()=>{
    const file=directory?path.join(directory,`evidence-story-${createHash('sha256').update(key).digest('hex')}.json`):undefined;
    if(file){
     const stored=await readFile(file,'utf8').catch(error=>{if(error.code==='ENOENT')return undefined;throw error;});
     if(stored){
      const saved=JSON.parse(stored) as {key:string;sha256:string;value:TgEvidenceStory},v=saved.value,at=Date.parse(v?.retrievedAt??'');
      if(saved.key!==key||saved.sha256!==createHash('sha256').update(JSON.stringify(v)).digest('hex')||!v.retrieval||v.retrieval.contentSha256!==evidenceContentDigest(v,v.retrieval.rawOutput))throw Error('Ricevuta di ricerca conservata non integra');
      if(Number.isFinite(at)&&at<=Date.now()+60_000&&Date.now()-at<=EVIDENCE_CACHE_WINDOW_MS)return v;
     }
    }
    const value=await generate();
    if(file){
     await mkdir(directory!,{recursive:true,mode:0o700});
     await writeFile(file+'.partial',JSON.stringify({key,sha256:createHash('sha256').update(JSON.stringify(value)).digest('hex'),value}),{mode:0o600});await rename(file+'.partial',file);
    }
    return value;
   })());
  }
  return values.get(key)!;
 };
}
