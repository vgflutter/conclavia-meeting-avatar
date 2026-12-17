import {CENTRAL_EVIDENCE_WINDOW_MS,broadItalia,eventItalia} from './editorial-profile';
import {selectionDecisions} from './selection-report';
import {NUMERICAL_EVIDENCE_POLICY} from './narrative-policy';
import {createHash} from 'node:crypto';
import {TgEditorialError} from './editorial';
import {independentGroup,independentOrigins,publicSourceUrl} from './sources';
import type {TgProduct,TgResearch,TgStory,TgSource,TgScript} from './types';
import {completeAuditEvidence,mergeEvidenceDossier,type TgAuditEvidence} from './evidence-cache';
import {acquiredArticleIsIntact} from './article-retrieval';

export interface SourceEditorCheck {
 coreSupported:boolean;coherentSources:boolean;fresh:boolean;italyFocus:boolean;
 scope:string;decisionReason?:string;reason:string;sourceUrls:string[];
 /** Exact dated sources explicitly admitted by the source editor, not every
  * link discovered in a dossier. Historical checks may omit these records. */
 sources?:TgSource[];
 contentPlan?:TgStory['contentPlan'];
 evidenceAssessment?:TgStory['evidenceAssessment'];
}
// Activated only after the bounded real validation. No environment/scheduler flag.
export const EDITORIAL_CONTENT_FROM:string|undefined=undefined;
export function editorialContentEnabled(product:TgProduct|undefined,collectedAt:string,from=EDITORIAL_CONTENT_FROM){
 return !!from&&!!product&&eventItalia(product)&&collectedAt.slice(0,10)>=from;
}
export const EVIDENCE_CONFLICT_FROM:string|undefined='2026-11-14';
export function evidenceConflictEnabled(product:TgProduct|undefined,date:string){return !!EVIDENCE_CONFLICT_FROM&&product?.productionStandard==='cdaily-v1'&&date.slice(0,10)>=EVIDENCE_CONFLICT_FROM;}
export const EVIDENCE_CONFLICT_POLICY=`Return evidenceConflicts for every candidate, empty only after checking the supplied claims against the actual reference passages. Detect incompatible values or statuses for the SAME fact, period, population, unit and scope, including a headline disagreeing with its body or a primary note. Different periods, populations or indicators are not conflicting versions to merge. Preserve the incompatible accounts with reference keys and one contiguous verbatim excerpt per account. Do not join fragments with ellipses. Compare reporting origin, what was actually observed or announced, event/reference period, provisional status and publication/update chronology; retrieval time is not update time. Neither official status nor a later article timestamp automatically settles a conflict. Resolve only when the passages establish a pertinent correction, later revision of the same measure, or a documented provenance/content reason for preferring an account; cite preferredRefs and explain that specific reason. Otherwise return unresolved with no preferredRefs. An admitted central event does not resolve its disputed details. Keep unresolved conflicts visible in the evidence independently of admission and assess their editorial significance separately, even if a selection hypothesis or repeated reports use one value. Do not present a disputed exact value as settled or invent conflicts from different measures. Do not require research outside the supplied evidence. ${NUMERICAL_EVIDENCE_POLICY}`;
/** Returned in the existing corroboration call, not another planning stage. */
export const CONTENT_ASSESSMENT_POLICY=`Also return contentClaims for each candidate. For admitted stories, separate the supported account from the verification sources: plain claim text without a chain of publishers, kind fact/statement/reconstruction, the documented spoken attribution when necessary, essential and the exact supporting reference keys. A fact can be spoken directly only when the individual assertion is supported by an actually verified public record or pertinent independent original reporting; the central-event admission and reprints do not certify every detail. For statements, estimates, accusations and interpretations preserve the responsible documented speaker/institution. For exclusive, uncertain or single-report reconstructions without independent public verification retain the originating reporting source. Do not invent an origin, infer certainty from a publisher name or promote a declaration's substance into a verified fact. Keep conditions, negations, dates/units/comparators and uncertainty in the claim text. Essential means its omission would materially change understanding of the central development: protect decisive numerical relationships, legal/economic status, conditions and decision/proposal distinctions. Do not mark every source detail essential or inventory every accessory statistic; allow optional useful context and leave lateral details in the original evidence. Group a meaningful numerical comparison in one claim; do not invent totals or mix indicators. This is the supported content boundary for the writer, not a new rundown: preserve the candidate and its editorial priority. Rejected candidates return no contentClaims. Existing admission, independence and freshness requirements remain exhaustive.`;

function corroborationPublicationDate(raw:string|undefined){
 const match=raw?.match(/^(\d{4}-\d{2}-\d{2})(?:T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)?)?$/u);
 if(!match)return;
 const [timestamp,day,zone]=match;
 const midnight=Date.parse(day);
 if(!Number.isFinite(midnight)||new Date(midnight).toISOString().slice(0,10)!==day)return;
 // Compare the documented day with the existing conservative cutoff when
 // the source does not establish its time zone. Do not assign it a clock.
 return zone?timestamp:day;
}
/** A small wire contract; URLs/provenance occur once in the input, never in
 * twelve repeated schema enums. References are resolved and scoped locally. */
export function sourceReviewContract(research:TgResearch,evidence:TgAuditEvidence,now=new Date(research.collectedAt),options:{contentPlan?:boolean;conflicts?:boolean}={}){
 const articles=options.conflicts||options.contentPlan?mergeEvidenceDossier(research.dossier,evidence.data).filter(item=>acquiredArticleIsIntact(item,research,now)):[];
 evidence=completeAuditEvidence(research,evidence,now);
 const references:[string,{url:string;title:string;publisherFamily:string;declaredOrigin:string;publishedAt?:string;excerpt?:string;publicationEvidence?:string;originalPublisher?:string}][]=[];
 const byUrl=new Map<string,number>();
 const dated=new Map<number,TgSource>();
 const ref=(url:string,title:string)=>{
  const existing=byUrl.get(url);if(existing!==undefined)return existing;
  const source=research.sources.find(s=>s.url===url),origin=independentGroup(url);
  const metadata=evidence.data.flatMap(d=>d.sources).find(s=>publicSourceUrl(s.url)===url&&typeof s.publishedAt==='string'&&s.publishedAt&&typeof s.evidence==='string'&&s.evidence.trim()&&typeof s.independentGroup==='string'&&s.independentGroup&&typeof s.publisher==='string'&&s.publisher.trim());
  // A bare reporting host is equivalent only to this article's publisher;
  // it cannot assert a different agency or manufacture independence.
  const bareOrigin=metadata&&/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/iu.test(metadata.independentGroup!)?publicSourceUrl(`https://${metadata.independentGroup}`):undefined;
  const original=metadata&&(publicSourceUrl(metadata.independentGroup)||bareOrigin&&independentGroup(bareOrigin)===origin&&bareOrigin),group=original?independentGroup(original):source?.independentGroup??research.sources.find(s=>independentGroup(s.url)===origin)?.independentGroup??origin;
  const id=references.length,publication=source?.publishedAt??metadata?.publishedAt,excerpt=source?.evidence??metadata?.evidence;
  // An article's publication remains distinct from the receipt clock. Unknown,
  // malformed and future dates cannot produce a dated source record.
  const publishedAt=corroborationPublicationDate(publication),date=Date.parse(publishedAt??'');
  if(publishedAt&&date<=now.getTime()&&date>=now.getTime()-CENTRAL_EVIDENCE_WINDOW_MS&&publicSourceUrl(url)&&excerpt&&excerpt.trim()&&(source?title.length+excerpt.length>=30:excerpt.length>=30)&&excerpt.length<=1600&&(source||original&&metadata?.publisher))dated.set(id,source?{...source,publishedAt,independentGroup:group}:{id:`web_${createHash('sha256').update(url).digest('hex').slice(0,24)}`,url,title,publisher:metadata!.publisher!,publishedAt,evidence:excerpt,independentGroup:group});
  byUrl.set(url,id);references.push([String(id),{url,title,publisherFamily:origin,declaredOrigin:group,...(publication?{publishedAt:publication}:{}),...(excerpt?{excerpt}:{}),...(metadata?{publicationEvidence:metadata.evidence,originalPublisher:metadata.independentGroup}:{})}]);return id;
 };
 const candidates=research.stories.map(story=>{
  const items=evidence.data.filter(d=>d.storyId===story.id),rss=research.sources.filter(s=>story.sourceIds.includes(s.id));
  const candidate={...story,contentPlan:undefined,sourceIds:undefined,facts:story.facts.map(f=>({text:f.text,refs:f.sourceIds.map(id=>{const s=rss.find(s=>s.id===id);if(!s)throw new TgEditorialError('Fonte della candidata assente');return ref(s.url,s.title);})})),
   refs:rss.map(s=>ref(s.url,s.title)),
   evidence:items.map(d=>({brief:d.brief,retrievedAt:d.retrievedAt,refs:d.sources.map(s=>ref(s.url,s.title))}))};
  const ids=[...new Set([...candidate.refs,...candidate.evidence.flatMap(e=>e.refs)])];
  // A publisher family is transport metadata, not proof of independent reporting.
  return {...candidate,publisherFamilies:Object.fromEntries([...new Set(ids.map(id=>references[id][1].publisherFamily))].map(group=>[group,ids.filter(id=>references[id][1].publisherFamily===group)]))};
 });
 // The combined evidence sent to the reviewer nests article snapshots in its brief.
 // Match against the original verified paragraphs for the exact story and URL.
 const referencePassages=(storyId:string,ref:number)=>{
  const reference=references[ref][1],passages=[reference.excerpt,reference.publicationEvidence];
  for(const item of evidence.data.filter(d=>d.storyId===storyId))passages.push(...item.sources.filter(s=>publicSourceUrl(s.url)===reference.url).map(s=>s.evidence));
  for(const item of articles.filter(d=>d.storyId===storyId&&d.acquisition?.canonicalUrl===reference.url)){
   if(typeof item.brief==='string')try{
    const doc=JSON.parse(item.brief).document;
    if(publicSourceUrl(doc?.canonicalUrl)===reference.url&&Array.isArray(doc.passages))passages.push(...doc.passages.map((p:{text?:string})=>p.text));
   }catch{/* The other cited excerpts remain available. */}
  }
  return passages;
 };
 const object=(properties:Record<string,unknown>)=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
 const claim=object({text:{type:'string',minLength:10,maxLength:500},kind:{type:'string',enum:['fact','statement','reconstruction']},attribution:{type:'string',maxLength:160},essential:{type:'boolean'},refs:{type:'array',minItems:1,items:{type:'integer',minimum:0,maximum:Math.max(0,references.length-1)}}});
 const conflict=object({fact:{type:'string',minLength:10,maxLength:400},accounts:{type:'array',minItems:2,maxItems:6,items:object({quote:{type:'string',minLength:3,maxLength:500},ref:{type:'integer',minimum:0,maximum:Math.max(0,references.length-1)}})},resolution:{type:'string',enum:['resolved','unresolved']},preferredRefs:{type:'array',maxItems:4,items:{type:'integer',minimum:0,maximum:Math.max(0,references.length-1)}},reason:{type:'string',minLength:20,maxLength:600}});
 const check=object({...(options.conflicts?{evidenceConflicts:{type:'array',maxItems:8,items:conflict}}:{}),decision:{type:'string',enum:['admit','unsupported','sources','stale','duplicate','out-of-scope']},scope:{type:'string',enum:['italy','italy-impact','major-world','shared-knowledge','exclude']},reason:{type:'string',maxLength:240},evidenceRefs:{type:'array',description:'For admit, cite only evidence establishing the SAME central fact and its independent reporting origins; related background and uncertainty alone cannot supply the second origin.',maxItems:4,items:{type:'integer',minimum:0,maximum:Math.max(0,references.length-1)}},...(options.contentPlan?{contentClaims:{type:'array',items:claim}}:{})});
 const schema={...object({checks:object(Object.fromEntries(research.stories.map(s=>[s.id,{$ref:'#/$defs/decision'}])))}),$defs:{decision:check}};
 return {schema,material:{candidates,references:Object.fromEntries(references)},validate(value:unknown):{checks:Record<string,SourceEditorCheck>}{
  const checks=(value as {checks?:Record<string,{decision:string;scope:string;reason:string;evidenceRefs:number[];evidenceConflicts?:{fact:string;accounts:{quote:string;ref:number}[];resolution:'resolved'|'unresolved';preferredRefs:number[];reason:string}[];contentClaims?:{text:string;kind:'fact'|'statement'|'reconstruction';attribution:string;essential:boolean;refs:number[]}[]}>})?.checks;
  if(!checks||typeof checks!=='object'||Array.isArray(checks)||Object.keys(checks).length!==research.stories.length||Object.keys(checks).some(id=>!research.stories.some(s=>s.id===id)))throw new TgEditorialError('Corroborazione incompleta o ID sconosciuto');
  return {checks:Object.fromEntries(research.stories.map(story=>{
   const c=checks[story.id],candidate=candidates.find(s=>s.id===story.id)!;
   const allowed=new Set([...candidate.refs,...candidate.evidence.flatMap(d=>d.refs)]);
   if(!c||!['admit','unsupported','sources','stale','duplicate','out-of-scope'].includes(c.decision)||!['italy','italy-impact','major-world','shared-knowledge','exclude'].includes(c.scope)||typeof c.reason!=='string'||c.reason.length>240||!Array.isArray(c.evidenceRefs)||c.evidenceRefs.length>4||c.evidenceRefs.some(n=>!Number.isInteger(n)))throw new TgEditorialError('Struttura della decisione di corroborazione non valida');
   const cited=[...new Set(c.evidenceRefs)].filter(n=>allowed.has(n)).map(n=>references[n][1]);
   const sources=[...new Set(c.evidenceRefs)].filter(n=>allowed.has(n)&&dated.has(n)).map(n=>dated.get(n)!);
   const origins=new Set(sources.map(s=>s.independentGroup));
   // A content/citation failure belongs to this candidate, not to the API or
   // its siblings. Never fabricate a second citation from unassessed material.
   const citationIssue=c.evidenceRefs.some(n=>!allowed.has(n))?'Riferimenti restituiti non pertinenti alla candidata.':
    c.decision==='admit'&&c.scope==='exclude'?'Decisione incoerente: ammissione con ambito di esclusione; candidata non ammessa senza un giudizio coerente.':
    c.decision==='admit'&&(origins.size<2||!sources.some(a=>sources.some(b=>independentOrigins(a,b))))?`Ammissione non validabile: ${origins.size} origini citate con pubblicazione verificabile (${[...origins].join(', ')}), ${Object.keys(candidate.publisherFamilies).length} famiglie editoriali disponibili, non conferme indipendenti. Citazioni insufficienti, non prova di falsità; nessuna fonte aggiunta automaticamente.`:
    c.decision!=='admit'&&c.reason.trim().length<30?'Esclusione priva di una motivazione utilizzabile; candidata non ammessa senza un giudizio valido.':undefined;
   if(citationIssue)return [story.id,{coreSupported:false,coherentSources:false,fresh:c.decision!=='stale',italyFocus:['italy','italy-impact'].includes(c.scope),scope:c.scope,decisionReason:'corroboration',reason:citationIssue,sourceUrls:cited.map(s=>s.url)}];
   let evidenceAssessment:TgStory['evidenceAssessment'];
   if(options.conflicts){
    try{
    if(!Array.isArray(c.evidenceConflicts)||c.evidenceConflicts.length>8)throw new TgEditorialError('Confronto delle evidenze discordanti incompleto');
    const normalize=(text:string)=>text.normalize('NFC').replace(/\s+/gu,' ').trim();
    const conflicts=c.evidenceConflicts.map(conflict=>{
     if(typeof conflict.fact!=='string'||conflict.fact.length<10||conflict.fact.length>400||!['resolved','unresolved'].includes(conflict.resolution)||typeof conflict.reason!=='string'||conflict.reason.length<20||conflict.reason.length>600||!Array.isArray(conflict.accounts)||conflict.accounts.length<2||conflict.accounts.length>6||!Array.isArray(conflict.preferredRefs)||conflict.preferredRefs.length>4)throw new TgEditorialError('Conflitto delle evidenze non valido');
     const accounts=conflict.accounts.map(a=>{
      if(!Number.isInteger(a.ref)||!allowed.has(a.ref)||typeof a.quote!=='string'||a.quote.trim().length<3||a.quote.length>500)throw new TgEditorialError('Versione discordante senza fonte pertinente');
      const reference=references[a.ref][1],passages=[reference.title,...referencePassages(story.id,a.ref)];
      if(!passages.some(p=>p&&normalize(p).includes(normalize(a.quote))))throw new TgEditorialError('Citazione del conflitto assente dalla fonte indicata');
      return {text:a.quote.trim(),sourceUrls:[reference.url]};
     });
     if(new Set(accounts.map(a=>JSON.stringify(a))).size<2||conflict.preferredRefs.some(n=>!Number.isInteger(n)||!conflict.accounts.some(a=>a.ref===n))||conflict.resolution==='resolved'&&!conflict.preferredRefs.length||conflict.resolution==='unresolved'&&conflict.preferredRefs.length)throw new TgEditorialError('Risoluzione del conflitto non attestata');
     return {fact:conflict.fact,accounts,resolution:conflict.resolution,preferredSourceUrls:[...new Set(conflict.preferredRefs.map(n=>references[n][1].url))],reason:conflict.reason};
    });
    evidenceAssessment={version:1,conflicts};
    }catch(error){
     if(!(error instanceof TgEditorialError))throw error;
     // One malformed conflict cannot certify its candidate or suppress the
     // independently corroborated siblings. Use the existing local recovery.
     return [story.id,{coreSupported:false,coherentSources:false,fresh:c.decision!=='stale',italyFocus:['italy','italy-impact'].includes(c.scope),scope:c.scope,decisionReason:'corroboration',reason:`Conflitto non validabile: ${error.message}`,sourceUrls:cited.map(s=>s.url)}];
    }
   }
   let contentPlan:TgStory['contentPlan'];
   if(options.contentPlan){
    if(!Array.isArray(c.contentClaims)||c.decision==='admit'&&!c.contentClaims.some(claim=>claim.essential))throw new TgEditorialError('Contratto informativo della corroborazione incompleto');
    const claims=c.contentClaims.map(claim=>{
     if(typeof claim.text!=='string'||claim.text.trim().length<10||claim.text.length>500||!['fact','statement','reconstruction'].includes(claim.kind)||typeof claim.attribution!=='string'||claim.attribution.length>160||typeof claim.essential!=='boolean'||!Array.isArray(claim.refs)||!claim.refs.length||claim.refs.some(n=>!Number.isInteger(n)||!allowed.has(n))||claim.kind!=='fact'&&!claim.attribution.trim())throw new TgEditorialError('Contenuto o provenienza del contratto informativo non validi');
     const sourceUrls=[...new Set(claim.refs.map(n=>references[n][1].url))];
     const item={text:claim.text.trim(),kind:claim.kind,attribution:claim.attribution.trim(),essential:claim.essential,sourceUrls};
     return {id:`claim_${createHash('sha256').update(JSON.stringify([story.id,item])).digest('hex').slice(0,20)}`,...item};
    });
    if(new Set(claims.map(claim=>claim.id)).size!==claims.length||c.decision!=='admit'&&claims.length)throw new TgEditorialError('Contratto informativo duplicato o associato a una candidata respinta');
    if(c.decision==='admit')contentPlan={version:1,claims,references:[...new Set(c.contentClaims.flatMap(claim=>claim.refs))].map(n=>{
     const reference=references[n][1],passages=referencePassages(story.id,n);
     return {url:reference.url,title:reference.title,passages:[...new Set(passages.filter((text):text is string=>typeof text==='string'&&!!text.trim()))]};
    })};
   }
   return [story.id,{coreSupported:c.decision!=='unsupported',coherentSources:c.decision!=='sources',fresh:c.decision!=='stale',italyFocus:['italy','italy-impact'].includes(c.scope),scope:['duplicate','out-of-scope'].includes(c.decision)?'exclude':c.scope,
    decisionReason:({admit:'admitted',unsupported:'corroboration',sources:'corroboration',stale:'freshness',duplicate:'duplicate','out-of-scope':'relevance'} as const)[c.decision as 'admit'],
    reason:c.reason.trim(),sourceUrls:cited.map(s=>s.url),...(c.decision==='admit'?{sources}:{}),...(contentPlan?{contentPlan}:{}),...(evidenceAssessment?{evidenceAssessment}:{})}];
  }))};
 }};
}
/** Evidence failures stay failures. Coverage/balance only chooses among
 * positively corroborated candidates, and records valid reserves separately. */
export function applySourceEditorReview(research:TgResearch,checks:Record<string,SourceEditorCheck>,product?:TgProduct,spoken?:Pick<TgScript,'sentences'>,checkedAt?:Date){
 const scopeOf=(c:SourceEditorCheck)=>c.scope==='exclude'&&c.decisionReason==='relevance'&&c.italyFocus&&c.coreSupported&&c.coherentSources&&c.fresh?'italy':c.scope;
 const broad=!!product&&broadItalia(product),reserves:string[]=[];
 const registry=new Map(research.sources.map(s=>[s.id,s]));
 const qualified=research.stories.filter(story=>{
  const c=checks[story.id];
  const shared=broad&&(!!product&&eventItalia(product)||story.category==='science')&&c?.scope==='shared-knowledge';
  const scope=c&&(scopeOf(c)==='major-world'||c.italyFocus&&['italy','italy-impact'].includes(scopeOf(c))||shared);
  return c&&scope&&c.coreSupported&&c.coherentSources&&c.fresh&&(c.decisionReason==='admitted'||c.reason.trim().length>=30)&&new Set(c.sourceUrls).size>=2;
 }).map(story=>{
  const sources=checks[story.id].sources??[];
  sources.forEach(s=>registry.set(s.id,s));
  return {...story,...(sources.length?{sourceIds:[...new Set([...story.sourceIds,...sources.map(s=>s.id)])]}:{}),...(checks[story.id].contentPlan?{contentPlan:checks[story.id].contentPlan}:{}),...(checks[story.id].evidenceAssessment?{evidenceAssessment:checks[story.id].evidenceAssessment}:{})};
 });
 let stories=qualified;
 if(product&&eventItalia(product)){
  // Establish the rundown once, before writing. Keep lower-ranked candidates
  // as verified reserves rather than letting prose generation reselect them.
  stories=[...qualified].sort((a,b)=>b.importance-a.importance||a.id.localeCompare(b.id));
  if(spoken){
   const kept=new Set(spoken.sentences.map(s=>s.storyId));
   for(const story of stories)if(!kept.has(story.id))reserves.push(`${story.id}: riserva corroborata non inclusa dal writer nel racconto; non è uno scarto fattuale`);
   stories=stories.filter(s=>kept.has(s.id));
  }else{
   // The selector already judges newsworthiness. This ceiling never asks it
   // to fill eight places, and seconds cannot displace a priority story.
   for(const story of stories.slice(8))reserves.push(`${story.id}: riserva corroborata oltre il massimo editoriale di otto notizie, dopo le candidate prioritarie; non è uno scarto fattuale`);
   stories=stories.slice(0,8);
  }
 }else if(broad){
  const order=new Map(research.stories.map((s,i)=>[s.id,i]));
  const rank=(a:TgStory,b:TgStory)=>b.importance-a.importance||order.get(a.id)!-order.get(b.id)!;
  const ranked=[...qualified].sort(rank),domestic:TgStory[]=[],exceptions:TgStory[]=[];
  let global=0,science=0;
  const reserve=(s:TgStory,why:string)=>reserves.push(`${s.id}: riserva corroborata (${why}); non è uno scarto fattuale`);
  for(const s of ranked){
   const scope=scopeOf(checks[s.id]);
   if(scope==='major-world'){if(global++<2)exceptions.push(s);else reserve(s,'massimo due eccezioni mondiali');}
   else if(scope==='shared-knowledge'){if(science++<1)exceptions.push(s);else reserve(s,'massimo una notizia scientifica senza impatto italiano specifico');}
   else domestic.push(s);
  }
  while(exceptions.length&&exceptions.length>=domestic.length)reserve(exceptions.pop()!,'il focus italiano deve restare maggioritario');
  const eligible=[...domestic,...exceptions].sort(rank);
  stories=eligible.slice(0,8);
  // Breadth is a tie-break among strong admitted stories, never a weak quota.
  for(const s of eligible.slice(8)){
   if(s.importance<50||stories.some(p=>p.category===s.category))continue;
   const replace=stories.findLastIndex(p=>stories.filter(x=>x.category===p.category).length>1&&scopeOf(checks[p.id])===scopeOf(checks[s.id])&&p.importance-s.importance<=8);
   if(replace>=0)stories[replace]=s;
  }
  const kept=new Set(stories.map(s=>s.id));
  for(const s of eligible)if(!kept.has(s.id))reserve(s,'budget e ampiezza della puntata');
  stories.sort(rank);
 }
 const used=new Set(stories.flatMap(s=>s.sourceIds));
 const registered={...research,sources:[...registry.values()],stories:research.stories.map(s=>qualified.find(v=>v.id===s.id)??s)};
 const selectionReport={...(research.selectionReport??{version:1 as const,availableEventGroups:null,proposed:research.stories.map(({id,headline,importance,category,sourceIds})=>({id,headline,importance,category,sourceIds})),unassessedReason:'Gli articoli non proposti dal selettore non hanno una valutazione individuale.'}),candidates:selectionDecisions(registered,checks,stories,reserves)};
 const previous=research.reservePool?.filter(r=>!research.stories.some(s=>s.id===r.story.id))??[];
 // Only a newly performed corroboration supplies checkedAt. Recomposition of
 // existing verdicts keeps their original date; publication/collection is intact.
 const reservePool=[...previous,...qualified.filter(s=>!stories.some(v=>v.id===s.id)&&selectionReport.candidates.some(c=>c.id===s.id&&c.decision==='reserve')).map(story=>({story:structuredClone(story),sources:registered.sources.filter(s=>story.sourceIds.includes(s.id)),check:structuredClone(checks[story.id]),checkedAt:checkedAt?.toISOString()??research.collectedAt,context:research.retrievedContext?.find(c=>c.storyId===story.id)}))];
 return {...research,selectionReport,stories,sources:registered.sources.filter(s=>used.has(s.id)),reservePool,warnings:[...research.warnings,...reserves]};
}
