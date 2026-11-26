import {auditTargets,auditSchema,TgEditorialError} from './editorial';
import type {TgResearch,TgScript} from './types';
import type {TgEvidenceStory} from './evidence-cache';
import {evidenceView} from './evidence-cache';
import {reviewEvidence} from './narrative-policy';
type EvidenceInput={data:unknown;sources:{url:string;title:string}[];webByStory?:Record<string,string[]>};
export function targetStoryId(script:TgScript,key:string){
 const match=key.match(/^(sentence|headline|context|change)_(\d+)$/u);
 const id=match?.[1]==='sentence'?script.sentences[Number(match[2])]?.storyId
  :match?.[1]==='headline'?script.headlines?.[Number(match[2])]?.storyId
  :match?script.cards?.[Number(match[2])]?.storyId:undefined;
 return id&&!['intro','outro'].includes(id)?id:undefined;
}

/** Validate the passage quoted by a negative spoken finding before using its key. */
export function mismatchedAuditQuotes(script:TgScript,checks?:Record<string,{status:string;evidence:string}>){
 const normalize=(text:string)=>text.normalize('NFC').replace(/[’‘]/gu,"'").replace(/\s+/gu,' ').trim();
 const passages=script.sentences.map(s=>normalize(s.text));
 return passages.flatMap((passage,i)=>{
  const key=`sentence_${i}`,check=checks?.[key];
  if(!check||!['unsupported','unverifiable'].includes(check.status)||typeof check.evidence!=='string')return [];
  const quote=check.evidence.trim().match(/«([^»]{8,})»|“([^”]{8,})”|"([^"\n]{8,})"/u);
  if(!quote)return [];
  const text=normalize(quote[1]??quote[2]??quote[3]);
  if(!text||passage.includes(text))return [];
  const other=passages.findIndex(candidate=>candidate.includes(text));
  // A later quotation can be a source passage. An actual excerpt assigned to
  // another sentence, or an opening quotation of absent text, is a mismatch.
  return other>=0?[`${key} (quotation belongs to sentence_${other})`]:quote.index===0?[key]:[];
 });
}

/** Transport projection only. Original keys, exact text, acting, source IDs and
 * complete relevant briefs remain available once, without unrelated narration. */
export function factBatchPayload(context:ReturnType<typeof factBatchContext>){
 const wanted=new Set(context.storyIds),script=context.script;
 return {searched:{data:Array.isArray(context.searched.data)?evidenceView(context.searched.data as TgEvidenceStory[]):context.searched.data},material:{research:context.research,
  script:{sentences:script.sentences.flatMap((s,i)=>wanted.has(s.storyId)?[{key:`sentence_${i}`,...s}]:[]),
   headlines:(script.headlines??[]).flatMap((h,i)=>wanted.has(h.storyId)?[{key:`headline_${i}`,...h}]:[]),
   cards:(script.cards??[]).flatMap((c,i)=>wanted.has(c.storyId)?[{contextKey:`context_${i}`,changeKey:`change_${i}`,...c}]:[])},
  targets:context.targets.map(({key,factual})=>({key,factual}))}};
}

export type FactResult={issues:string[];checks:Record<string,{status:'supported'|'unsupported'|'unverifiable';evidence:string;sourceUrls:string[]}>};
/** Global consistency checks consume A's results, never writer assurances or B.
 * Refuse missing/malformed proofs. A new global claim has no support merely
 * because it appeared in the research dossier: it must match checked copy. */
export function globalFactPayload(research:TgResearch,script:TgScript,searched:EvidenceInput,keys:string[],results:FactResult[]){
 const context=factBatchContext(research,script,searched,keys),scopes=context.citationScopes;
 if(keys.some(key=>targetStoryId(script,key)))throw Error('Story target in global audit');
 const checks=Object.assign({},...results.map(r=>r.checks)) as FactResult['checks'];
 const proofs=auditTargets(script).filter(t=>targetStoryId(script,t.key)).map(target=>{
  const c=checks[target.key];
  if(!c||!['supported','unsupported','unverifiable'].includes(c.status)||typeof c.evidence!=='string'||c.evidence.length<10||!Array.isArray(c.sourceUrls)||c.sourceUrls.some(u=>typeof u!=='string'))throw Error(`Incomplete story proof: ${target.key}`);
  const eligible=scopes[target.key]??[],headline=target.key.startsWith('headline_')?searched.webByStory?.[targetStoryId(script,target.key)!]:undefined;
  const valid=c.sourceUrls.length>0&&c.sourceUrls.every(u=>eligible.includes(u))&&(!headline?.length||c.sourceUrls.every(u=>headline.includes(u)));
  const status=c.status==='supported'&&!valid?'unverifiable' as const:c.status;
  // Successful explanations repeat the already checked text. Keep the exact
  // status/citations here; negative reasons remain necessary global context.
  // Full original explanations are retained in the final A report.
  return {key:target.key,storyId:targetStoryId(script,target.key),status,sourceUrls:c.sourceUrls,...(status!=='supported'?{evidence:c.evidence}:{})};
 });
 const urls=[...new Set(proofs.filter(p=>p.status==='supported').flatMap(p=>p.sourceUrls))];
 // Empty eligibility is represented by a string schema, then enforced locally
 // by the unchanged final validator (a factual success still needs evidence).
 const globalScopes=Object.fromEntries(keys.map(key=>[key,urls]));
 return {context,urls,citationScopes:globalScopes,material:{script,
  targets:context.targets.map(({key,factual})=>({key,factual})),checkedStoryClaims:proofs,
  consultedSourceCatalog:context.consultedSourceCatalog.filter(s=>urls.includes(s.url))}};
}
/** URL eligibility follows the actual story, independently of batch layout. */
export function auditCitationScopes(research:TgResearch,script:TgScript,searched:EvidenceInput){
 const global=[...new Set([...research.sources.map(s=>s.url),...searched.sources.map(s=>s.url)])];
 return Object.fromEntries(auditTargets(script).map(target=>{
  const id=targetStoryId(script,target.key);if(!id)return [target.key,global];
  const ids=new Set([...(research.stories.find(s=>s.id===id)?.sourceIds??[]),...script.sentences.filter(s=>s.storyId===id).flatMap(s=>s.sourceIds)]);
  const web=[...(searched.webByStory?.[id]??[]),...(Array.isArray(searched.data)?(searched.data as TgEvidenceStory[]).filter(d=>d.storyId===id).flatMap(d=>d.sources.map(s=>s.url)):[])];
  return [target.key,[...new Set([...research.sources.filter(s=>ids.has(s.id)).map(s=>s.url),...web])]];
 }));
}
/** Only the wire format changes. The original URL/claim eligibility and all
 * existing final validators remain authoritative after local ID resolution. */
export function auditReferenceContract(research:TgResearch,script:TgScript,searched:EvidenceInput,datedTargets?:ReadonlySet<string>){
 const scopes=auditCitationScopes(research,script,searched);
 const consulted=[...new Map([...research.sources,...searched.sources].map(s=>[s.url,{url:s.url,title:s.title}])).values()].sort((a,b)=>a.url<b.url?-1:a.url>b.url?1:0);
 const references=Object.fromEntries(consulted.map((s,i)=>[`e${i}`,{...s,webFor:Object.entries(searched.webByStory??{}).flatMap(([id,urls])=>urls.includes(s.url)?[id]:[])}]));
 const ids=new Map(Object.entries(references).map(([id,s])=>[s.url,id]));
 const encode=(urls:string[])=>urls.map(url=>{const id=ids.get(url);if(!id)throw new TgEditorialError('Prova non presente nel catalogo A');return id;});
 const mappedScopes=Object.fromEntries(Object.entries(scopes).map(([k,v])=>[k,encode(v)]));
 const webByStory=Object.fromEntries(Object.entries(searched.webByStory??{}).map(([k,v])=>[k,encode(v)]));
 const resolve=(value:unknown,eligible:readonly string[])=>{
  if(Array.isArray(value))value=value.map(v=>typeof v==='string'&&ids.has(v)?ids.get(v)!:v);
  if(!Array.isArray(value)||value.some(id=>typeof id!=='string'||!Object.hasOwn(references,id)||!eligible.includes(references[id].url)))throw new TgEditorialError('Riferimento A sconosciuto o non pertinente');
  return [...new Set(value.map(id=>references[id].url))];
 };
 return {references,webByStory,scopes,mappedScopes,
  schema:auditSchema(script,Object.keys(references),undefined,webByStory,mappedScopes,'evidenceIds',datedTargets),
  decode<T extends {checks:Record<string,{status:string;evidence:string;evidenceIds?:string[];sourceUrls?:string[]}>;freshness:{checks:Record<string,{webUrls:string[];latest:{webUrls:string[]}}>}}>(raw:T){
   if(!raw?.checks||!raw.freshness?.checks)throw new TgEditorialError('Verifica A incompleta');
   return {...raw,checks:Object.fromEntries(Object.entries(raw.checks).map(([key,c])=>[key,{...c,sourceUrls:resolve(c.evidenceIds??c.sourceUrls,scopes[key]??[])}])),freshness:{...raw.freshness,checks:Object.fromEntries(Object.entries(raw.freshness.checks).map(([id,c])=>[id,{...c,webUrls:resolve(c.webUrls,searched.webByStory?.[id]??[]),latest:{...c.latest,webUrls:resolve(c.latest.webUrls,searched.webByStory?.[id]??[])}}]))}};
  },encode,
 };
}
/** Group related checks so one source dossier is not resent for unrelated
 * headlines/cards. Preserve every original key, with a bounded response size. */
export function factAuditBatches(script:TgScript,maximum=12){
 if(!Number.isInteger(maximum)||maximum<1||maximum>12)throw Error('Invalid fact-check batch size');
 const groups=new Map<string,string[]>(),global:string[]=[];
 for(const target of auditTargets(script)){
  const id=targetStoryId(script,target.key);if(!id){global.push(target.key);continue;}
  if(!groups.has(id))groups.set(id,[]);groups.get(id)!.push(target.key);
 }
 const batches:string[][]=[];let pending:string[]=[],stories=0;
 for(const keys of groups.values()){
  if(pending.length&&(stories===2||pending.length+keys.length>maximum)){batches.push(pending);pending=[];stories=0;}
  for(let i=0;i<keys.length;i+=maximum){const part=keys.slice(i,i+maximum);if(part.length===maximum){batches.push(part);}else{pending.push(...part);stories++;}}
 }
 if(pending.length)batches.push(pending);
 // All global targets belong to the single edition/freshness judgement.
 if(global.length)batches.push(global);
 return batches;
}

/** Scope evidence, never the spoken context or the required check keys. The
 * global summary/title and bookends retain the entire edition. No brief or
 * source excerpt is shortened; all clauses of a relevant story stay visible. */
export function factBatchContext(research:TgResearch,script:TgScript,searched:EvidenceInput,keys:string[]){
 const all=auditTargets(script),allowed=new Set(all.map(t=>t.key));
 if(!keys.length||new Set(keys).size!==keys.length||keys.some(k=>!allowed.has(k)))throw Error('Unknown or repeated fact-check target');
 const structured=Array.isArray(searched.data)&&searched.data.every(d=>d&&typeof d.storyId==='string'&&Array.isArray(d.sources));
 const wanted=new Set<string>();let global=!structured;
 for(const key of keys){
  const storyId=targetStoryId(script,key);
  if(!storyId||!research.stories.some(s=>s.id===storyId))global=true;else wanted.add(storyId);
 }
 if(global)for(const story of research.stories)wanted.add(story.id);
 const stories=research.stories.filter(s=>wanted.has(s.id));
 const sourceIds=new Set([...stories.flatMap(s=>s.sourceIds),...script.sentences.filter(s=>wanted.has(s.storyId)).flatMap(s=>s.sourceIds)]);
 const sources=global?research.sources:research.sources.filter(s=>sourceIds.has(s.id));
 const data=structured&&!global?(searched.data as TgEvidenceStory[]).filter(d=>wanted.has(d.storyId)):searched.data;
 const webByStory=global?searched.webByStory??{}:Object.fromEntries(Object.entries(searched.webByStory??{}).filter(([id])=>wanted.has(id)));
 const webUrls=new Set([...(structured?(data as TgEvidenceStory[]).flatMap(d=>d.sources.map(s=>s.url)):[]),...Object.values(webByStory).flat()]);
 const webSources=global?searched.sources:searched.sources.filter(s=>webUrls.has(s.url));
 const consulted=[...new Map([...sources.map(s=>({url:s.url,title:s.title})),...webSources].map(s=>[s.url,s])).values()];
 const scopedResearch=reviewEvidence({...research,stories,sources});
 return {research:scopedResearch,script,targets:all.filter(t=>keys.includes(t.key)),consultedSourceCatalog:consulted,citationScopes:auditCitationScopes(research,script,searched),
  searched:{data,sources:webSources,webByStory},storyIds:stories.map(s=>s.id)};
}
