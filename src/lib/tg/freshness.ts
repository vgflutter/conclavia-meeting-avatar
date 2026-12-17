import {CENTRAL_EVIDENCE_WINDOW_MS} from './editorial-profile';
import { createHash } from 'node:crypto';
import { auditTargets,scriptDigest,TgEditorialError } from './editorial';
import {dailySiteProduct} from './schedule';
import {independentOrigins} from './sources';
import type { TgAudit,TgFreshnessCheck,TgFreshnessReview,TgJob,TgProduct,TgPublishedEdition,TgResearch,TgScript } from './types';
import {ProviderResponseError} from '../podcast/provider-failure';

export const STATIC_EVIDENCE_MAX_AGE_MS=30*60_000;
export const VERIFICATION_EVIDENCE_MAX_AGE_MS=5*60_000;
export function verificationEvidenceExpired(message:string){
 const code='daily_verification_evidence_expired';
 return new ProviderResponseError(message,{},code,{kind:'transient',retryable:true,code});
}
/** Reuse retrieval, never a reviewer verdict or an unbound research brief. */
/** Only explicitly dated, non-provisional statistical releases may retain
 * their original receipt for 30 minutes. Unknown/live events keep five minutes. */
export function verificationEvidenceMaxAge(research:TgResearch,storyId:string){
 const story=research.stories.find(s=>s.id===storyId),text=[story?.uncertainty,...story?.facts.map(f=>f.text)??[],...research.sources.filter(s=>story?.sourceIds.includes(s.id)).map(s=>s.title+' '+s.evidence)].join(' ');
 const official=(research.sources.filter(s=>story?.sourceIds.includes(s.id)).map(s=>s.url));
 const fixed=official.some(url=>{try{const u=new URL(url);return /(^|\.)istat\.it$/u.test(u.hostname)||u.hostname==='ec.europa.eu'&&u.pathname.includes('/eurostat/');}catch{return false;}})
  &&/\b20\d{2}\b/u.test(text)&&!/provvisor|proiezion|in corso|in evoluzione|preliminar|atteso|attesa|prevision|estimate|provisional|projection|forecast/iu.test(text);
 return fixed?STATIC_EVIDENCE_MAX_AGE_MS:VERIFICATION_EVIDENCE_MAX_AGE_MS;
}

export const NEWS_WINDOW_MS = CENTRAL_EVIDENCE_WINDOW_MS;
export const FRESHNESS_MAX_AGE_MS = 3600000;
/** Date the event and its current state separately; a broadcast is not a news cutoff. */
export const DAILY_TIMELINE_POLICY = [
  'Preserve the actual event, announcement and publication dates separately from retrieval time. Verify the present state with recent evidence; a recent article does not make its underlying event new.',
  'Use proportionate temporal precision. A reliable dated account or sequence can establish chronology without an exact clock time. Seek more precision only when uncertainty changes the factual account, current status or validity of the evidence; missing minute-level precision alone is not a blocking defect.',
  'An ongoing consequential event or still-relevant announcement can be covered without a newly completed action or a change since yesterday. Date the original event, verify its current status and preserve pending, provisional or disputed qualifications. Never present an old event as happening today or a future action as completed.',
  'Recent pertinent sources and current update verification remain mandatory. Refreshed headlines alone do not prove current relevance, unchanged figures are not automatically current, and expired alerts or superseded facts remain insufficient.',
].join(' ');
/** Every edition stands alone; historical broadcasts are not an eligibility condition. */
export const DAILY_CONTINUITY_POLICY = [
  'Build each Daily as a standalone edition for a listener who has not watched previous editions. Assess present public relevance and the supported current state, not a mandatory difference from a previous broadcast.',
  'A consequential ongoing event may return on successive days even without a new material development, when current evidence supports the account and its continuing relevance. Explain the useful dated context; never fabricate a change to justify coverage.',
  'Do not label a story duplicate or stale solely because it was previously aired. Duplicate slots within the CURRENT edition remain redundant; unsupported, superseded or no-longer-current claims remain blocking.',
].join(' ');
export function historyDigest(history: TgPublishedEdition[]) {
  return createHash('sha256').update(JSON.stringify([...history].sort((a,b)=>a.id.localeCompare(b.id)))).digest('hex');
}
export function researchDigest(research: TgResearch) {
  // BSON may persist an absent optional context as null. It carries no extra
  // evidence; keep the original digest without normalizing any factual field.
  const material={...research};
  if(material.retrievedContext==null)delete material.retrievedContext;
  return createHash('sha256').update(JSON.stringify(material)).digest('hex');
}
export function newsWindowStart(now: Date, _history?: TgPublishedEdition[]) {
  void _history; // Preserve callers; broadcasts no longer truncate source validity.
  return now.getTime()-NEWS_WINDOW_MS;
}
function sourceIssues(research:TgResearch, now:Date,candidateOnly=false) {
  const issues:string[]=[];
  if(new Set(research.stories.map(s=>s.id)).size!==research.stories.length)issues.push('Scaletta con identificativi di notizia ripetuti');
  // Candidate references are structurally dated/validated by validateResearch.
  // Current independent evidence is established after the existing live lookup.
  if(candidateOnly)return issues;
  for(const story of research.stories){
    const sources=research.sources.filter(s=>story.sourceIds.includes(s.id));
    const current=sources.filter(s=>Date.parse(s.publishedAt)>=now.getTime()-CENTRAL_EVIDENCE_WINDOW_MS&&Date.parse(s.publishedAt)<=now.getTime());
    if(!current.some(a=>current.some(b=>independentOrigins(a,b))))issues.push(`${story.id}: mancano due riscontri attuali e indipendenti`);
  }
  return issues;
}
/** Cheap source gates; dates alone do not establish current relevance. */
export function requireFreshCandidates(research:TgResearch, now:Date, _history:TgPublishedEdition[],options:{allowPartial?:boolean;candidateOnly?:boolean}={}) {
  const issues=sourceIssues(research,now,options.candidateOnly);
  if(issues.length)throw new TgEditorialError(issues.join('; '));
}
export function documentaryReleaseEnabled(product:TgProduct,date:string){
  return product.edition==='it'&&product.automatic&&dailySiteProduct(product)&&date>='2026-12-03';
}
export function freshnessSchema(research:TgResearch,_history:TgPublishedEdition[],webByStory:Record<string,string[]>,documentaryRelease=false) {
  const str={type:'string'};
  const object=<T extends Record<string,unknown>>(properties:T)=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
  return object({checks:object(Object.fromEntries(research.stories.map(story=>[story.id,object({
    status:{type:'string',enum:['new','update','duplicate','stale','unverifiable']},
    development:{type:'string',maxLength:700},eventDate:{type:'string',maxLength:10,description:'Date of the described occurrence, YYYY-MM-DD; may be future for a verified pending event explicitly presented as such in the script. Preserve the announcement date and pending status in development/evidence. Source publication and retrieval dates remain separate.'},evidence:{type:'string',maxLength:1000},
    latest:object({status:{type:'string',enum:['current','superseded','unverifiable',...(documentaryRelease?['documented']:[])]},evidence:{type:'string',minLength:20,maxLength:1000},webUrls:{type:'array',maxItems:4,items:webByStory[story.id]?.length?{type:'string',enum:webByStory[story.id]}:str},supersededText:{type:'string',maxLength:1000},replacementText:{type:'string',maxLength:1000}}),
    sourcePair:{anyOf:story.sourceIds.flatMap(first=>{
      const a=research.sources.find(s=>s.id===first);
      const second=story.sourceIds.filter(id=>!!a&&research.sources.some(s=>s.id===id&&independentOrigins(a,s)));
      return a&&second.length?[object({first:{type:'string',enum:[first]},second:{type:'string',enum:second}})]:[];
    })},
    sourceIds:{type:'array',maxItems:6,items:{type:'string',enum:story.sourceIds}},
    webUrls:{type:'array',maxItems:4,items:webByStory[story.id]?.length?{type:'string',enum:webByStory[story.id]}:str},
    previousStoryKeys:{type:'array',maxItems:0,items:str},
  })])))});
}
function documentedStories(research:TgResearch,script:TgScript,baseline?:TgAudit){
  const prior=baseline?.freshness,checks=baseline?.checks,hash=scriptDigest(script);
  if(!baseline?.passed||baseline.issues.length||baseline.researchRequired?.length||baseline.scriptSha256!==hash
    ||!prior?.passed||prior.issues.length||prior.scriptSha256!==hash||prior.researchSha256!==researchDigest(research)||!checks)return new Set<string>();
  const byKey=new Map(checks.map(check=>[check.key,check]));
  if(checks.length!==byKey.size||checks.some(check=>check.status!=='supported')
    ||auditTargets(script).some(target=>target.factual&&!byKey.get(target.key)?.sourceUrls.length))return new Set<string>();
  return new Set(prior.checks.filter(check=>['new','update'].includes(check.status)&&check.latest?.status==='current').map(check=>check.storyId));
}
function checkIssues(checks:TgFreshnessCheck[],research:TgResearch,script:TgScript,now:Date,baseline?:TgAudit) {
  const issues:string[]=[];
  const documented=checks.some(check=>check.latest?.status==='documented')?documentedStories(research,script,baseline):undefined;
  if(checks.length!==research.stories.length||new Set(checks.map(c=>c.storyId)).size!==checks.length)issues.push('Il controllo di attualità non copre tutte le storie');
  for(const story of research.stories){
    const c=checks.find(c=>c.storyId===story.id);
    const datedFact=c?.latest?.status==='documented'&&documented?.has(story.id)
      &&c.eventDate<=now.toISOString().slice(0,10)&&!c.latest.supersededText.trim()&&!c.latest.replacementText.trim();
    if(c?.latest?.status!=='current'&&!datedFact)issues.push(`${story.id}: dati aggiornati ${c?.latest?.status??'non verificati'} — ${c?.latest?.evidence??'manca il confronto con gli aggiornamenti più recenti'}`);
    if(!c||!['new','update'].includes(c.status)){issues.push(`${story.id}: ${c?.status??'controllo mancante'} — ${c?.evidence??'attualità non provata'}`);continue;}
    // Resolve the reviewer's explicit URL citations to the same admitted,
    // story-bound originals as its IDs. Dossier membership alone is not a citation.
    const ids=c.sourceIds,sources=research.sources.filter(s=>story.sourceIds.includes(s.id)&&(ids.includes(s.id)||c.webUrls.includes(s.url)));
    if(c.development.trim().length<20||c.evidence.trim().length<20)issues.push(`${story.id}: manca la spiegazione verificata del fatto attuale`);
    // Scheduled occurrences may be future. A checks their pending/completed
    // wording; source publication and receipt clocks remain bounded separately.
    if(!/^\d{4}-\d{2}-\d{2}$/u.test(c.eventDate)||(!Number.isFinite(Date.parse(c.eventDate+'T00:00:00Z'))||new Date(c.eventDate+'T00:00:00Z').toISOString().slice(0,10)!==c.eventDate))issues.push(`${story.id}: data del fatto non verificabile`);
    if(ids.some(id=>!story.sourceIds.includes(id))||!sources.filter(s=>Date.parse(s.publishedAt)>=now.getTime()-CENTRAL_EVIDENCE_WINDOW_MS&&Date.parse(s.publishedAt)<=now.getTime()).some(a=>sources.some(b=>Date.parse(b.publishedAt)>=now.getTime()-CENTRAL_EVIDENCE_WINDOW_MS&&Date.parse(b.publishedAt)<=now.getTime()&&independentOrigins(a,b))))issues.push(`${story.id}: il fatto non ha riscontri attuali sufficienti`);
    // A's latest judgement still needs current evidence. Actually acquired RSS
    // can supply it within the SAME receipt window; an empty lookup alone cannot.
    const acquired=Date.parse(research.collectedAt),rssCurrent=Number.isFinite(acquired)&&acquired<=now.getTime()&&now.getTime()-acquired<=verificationEvidenceMaxAge(research,story.id);
    if(!datedFact&&!c.latest?.webUrls.length&&!rssCurrent)issues.push(`${story.id}: aggiornamenti senza riscontri contemporanei: ricerca vuota e acquisizione RSS scaduta`);
  }
  return issues;
}
/** Original per-story receipt times share the retrieval policy. Legacy reports
 * without these local metadata retain the strict five-minute envelope gate. */
function evidenceTimesAreCurrent(research:TgResearch,oldest:string,now:Date,times?:Record<string,string>){
 const at=Date.parse(oldest);
 if(!Number.isFinite(at)||at>now.getTime()+60_000)return false;
 if(!times)return now.getTime()-at<=VERIFICATION_EVIDENCE_MAX_AGE_MS;
 if(Object.keys(times).length!==research.stories.length)return false;
 const values=research.stories.map(s=>Date.parse(times[s.id]));
 return Math.min(...values)===at&&research.stories.every((s,i)=>Number.isFinite(values[i])&&values[i]<=now.getTime()+60_000&&now.getTime()-values[i]<=verificationEvidenceMaxAge(research,s.id));
}
/** Model verdicts never select their own clock or source catalog. */
export function validateFreshness(value:unknown,research:TgResearch,script:TgScript,history:TgPublishedEdition[],webByStory:Record<string,string[]>,now:Date,evidenceCheckedAt=now.toISOString(),evidenceRetrievedAt?:Record<string,string>,baseline?:TgAudit):TgFreshnessReview {
  const raw=value as {checks?:Record<string,Omit<TgFreshnessCheck,'storyId'>>};
  if(!raw?.checks||typeof raw.checks!=='object'||Object.keys(raw.checks).length!==research.stories.length)throw new TgEditorialError('Verifica di attualità incompleta');
  const checks=research.stories.map(story=>{
    const c=raw.checks![story.id];
    const pair=(c as typeof c&{sourcePair?:{first:string;second:string}})?.sourcePair;
    if(pair)c.sourceIds=[...new Set([pair.first,pair.second,...(Array.isArray(c.sourceIds)?c.sourceIds:[])])];
    const latest=c?.latest;
    if(!latest||!['current','superseded','unverifiable','documented'].includes(latest.status)||typeof latest.evidence!=='string'||latest.evidence.trim().length<20||latest.evidence.length>1000||!Array.isArray(latest.webUrls)||latest.webUrls.length>4||latest.webUrls.some(url=>!webByStory[story.id]?.includes(url))||typeof latest.supersededText!=='string'||latest.supersededText.length>1000||typeof latest.replacementText!=='string'||latest.replacementText.length>1000||latest.status==='superseded'&&(!latest.supersededText.trim()||!latest.replacementText.trim()))throw new TgEditorialError(`Confronto con gli aggiornamenti incompleto: ${story.id}`);
    if(!c||!['new','update','duplicate','stale','unverifiable'].includes(c.status)||typeof c.eventDate!=='string'||typeof c.development!=='string'||typeof c.evidence!=='string'||c.development.length>700||c.evidence.length>1000||!Array.isArray(c.sourceIds)||c.sourceIds.length>8||c.sourceIds.some(id=>typeof id!=='string')||!Array.isArray(c.webUrls)||c.webUrls.length>4||c.webUrls.some(url=>!webByStory[story.id]?.includes(url))||!Array.isArray(c.previousStoryKeys)||c.previousStoryKeys.length>28||c.previousStoryKeys.some(key=>typeof key!=='string'))throw new TgEditorialError(`Verifica di attualità incompleta: ${story.id}`);
    return {...c,storyId:story.id};
  });
  const start=newsWindowStart(now);
  const issues=[...sourceIssues(research,now),...checkIssues(checks,research,script,now,evidenceRetrievedAt?baseline:undefined)];
  if(!evidenceTimesAreCurrent(research,evidenceCheckedAt,now,evidenceRetrievedAt))issues.push('Ricerca degli aggiornamenti non contemporanea alla verifica');
  return {version:1,checkedAt:now.toISOString(),evidenceCheckedAt,...(evidenceRetrievedAt?{evidenceRetrievedAt:{...evidenceRetrievedAt}}:{}),researchSha256:researchDigest(research),scriptSha256:scriptDigest(script),historySha256:historyDigest(history),windowStart:new Date(start).toISOString(),previousStoryKeys:[],checks,issues,passed:!issues.length};
}
export function freshnessIsCurrent(job:Pick<TgJob,'research'|'script'|'audit'>,now=new Date(),_history?:TgPublishedEdition[],baseline?:TgAudit) {
  void _history; // Historical fingerprints remain diagnostic, not eligibility gates.
  try {
  const f=job.audit?.freshness,at=Date.parse(f?.checkedAt??''),start=Date.parse(f?.windowStart??'');
  if(!job.research||!job.script||!f||f.version!==1||!f.passed||f.issues.length||!Number.isFinite(at)||at>now.getTime()+60000||now.getTime()-at>=FRESHNESS_MAX_AGE_MS||!Number.isFinite(start)||start<at-NEWS_WINDOW_MS||start>at||f.researchSha256!==researchDigest(job.research)||f.scriptSha256!==scriptDigest(job.script))return false;
  if(!evidenceTimesAreCurrent(job.research,f.evidenceCheckedAt??'',new Date(at),f.evidenceRetrievedAt)||f.evidenceRetrievedAt&&!evidenceTimesAreCurrent(job.research,f.evidenceCheckedAt??'',now,f.evidenceRetrievedAt))return false;
  return !sourceIssues(job.research,now).length&&!checkIssues(f.checks,job.research,job.script,now,f.evidenceRetrievedAt?baseline:undefined).length;
  } catch { return false; }
}
