import {italianIntegerWords} from '@conclavia/avatar-kit/speech';
import {publicSourceUrl} from './sources';
import type {TgAuditEvidence} from './evidence-cache';
import type {TgAuditCheck,TgResearch,TgScript} from './types';

export const SPOKEN_DATE_PROOF_MISSING='Data senza riscontro per l’evento';
const italianMonths='gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre'.split(' ');
const englishMonths='january february march april may june july august september october november december'.split(' ');
const spanishMonths='enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' ');
const monthNumbers=new Map([italianMonths,englishMonths,spanishMonths].flatMap(months=>months.map((name,index)=>[name,index+1] as const)));
const weekdays=['domenica|sunday','lunedi|monday','martedi|tuesday','mercoledi|wednesday','giovedi|thursday','venerdi|friday','sabato|saturday'];
const normalize=(text:string)=>text.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[’‘]/gu,"'").replace(/\s+/gu,' ').trim();
const days=new Map(Array.from({length:31},(_,i)=>[normalize(italianIntegerWords(i+1)),i+1] as const));
days.set('primo',1);
const day=String.raw`(?:[0-3]?\d|${[...days.keys()].join('|')})`;
const month=[...monthNumbers.keys()].join('|');
const dayFirst=new RegExp(String.raw`\b(${day})[°º]?\s+(?:(?:di|de)\s+)?(${month})(?:[ ,]+(?:de\s+)?(\d{4}))?\b`,'gu');
const monthFirst=new RegExp(String.raw`\b(${englishMonths.join('|')})\s+([0-3]?\d)(?:st|nd|rd|th)?(?:[ ,]+(\d{4}))?\b`,'gu');
export function calendarDates(text:string){
 const date=(label:string,index:number,d:string,m:string,y?:string)=>({
  label,index,day:days.get(d)??Number(d),month:monthNumbers.get(m)!,year:y?Number(y):undefined,
 });
 return [
  ...Array.from(normalize(text).matchAll(dayFirst),m=>date(m[0],m.index,m[1],m[2],m[3])),
  ...Array.from(normalize(text).matchAll(monthFirst),m=>date(m[0],m.index,m[2],m[1],m[3])),
 ].filter(d=>d.day>=1&&d.day<=31);
}

type DateTarget={storyId:string;dates:ReturnType<typeof calendarDates>;text:string};
export function spokenDateTargets(script:TgScript){
 return new Map<string,DateTarget>(script.sentences.flatMap((s,i)=>{
  if(['intro','outro'].includes(s.storyId))return [];
  const dates=calendarDates(s.text);
  return dates.length?[[`sentence_${i}`,{storyId:s.storyId,dates,text:normalize(s.text)}] as const]:[];
 }));
}

// Relative wording must refer to the publication date of the quoted source.
function supportsDay(date:DateTarget['dates'][number],quote:string,publishedAt?:string){
 const publication=publishedAt?Date.parse(publishedAt.slice(0,10)+'T00:00:00Z'):NaN;
 const year=Number.isFinite(publication)?new Date(publication).getUTCFullYear():undefined;
 const explicit=calendarDates(quote);
 if(explicit.length)return explicit.some(d=>d.day===date.day&&d.month===date.month&&(!date.year||(d.year??year)===date.year));
 if(year===undefined)return false;
 const event=new Date(Date.UTC(date.year??year,date.month-1,date.day));
 if(event.getUTCDate()!==date.day)return false;
 const elapsed=publication-event.getTime();
 if(elapsed===0&&/\b(?:today|this morning|oggi|questa mattina|stamattina)\b/u.test(quote))return true;
 return elapsed>=0&&elapsed<7*86400000
  &&new RegExp(String.raw`\b(?:${weekdays[event.getUTCDay()]})\b`,'u').test(quote)
  &&!/\b(?:next|prossim[oa]|successiv[oa])\b/u.test(quote);
}

const publicationLabel=/^(?:pubblicat[oa]|aggiornat[oa]|published|updated|(?:[\p{L}.'-]+\s+){0,2}[\p{L}.'-]+,\s+\d{1,2}\s+)/u;
const shortWeekdayPassage=new RegExp(String.raw`^(?:${weekdays.join('|')})'s(?: \p{L}+){2,}$`,'u');

export function unprovenSpokenDates(target:DateTarget,check:Pick<TgAuditCheck,'evidence'|'sourceUrls'>,research:TgResearch,searched:TgAuditEvidence){
 const citations=new Set(check.sourceUrls.map(publicSourceUrl));
 const sources=[...research.sources,...searched.data.filter(s=>s.storyId===target.storyId).flatMap(s=>[...s.sources,...(s.priorSources??[])])]
  .filter(s=>citations.has(publicSourceUrl(s.url)));
 // Accept an original passage from a cited source. Do not use URL dates,
 // publication metadata, or the generated research brief as quoted evidence.
 const quotes=check.evidence.split('\n').flatMap(line=>{
  const value=normalize(line).replace(/^e\d+:\s*/u,'');
  const quoted=Array.from(value.matchAll(/«([^»]+)»|“([^”]+)”|"([^"]+)"/gu),match=>match[1]??match[2]??match[3]);
  return [value,...quoted];
 })
  .map(quote=>quote.replace(/\.$/u,'').trim())
 .filter(q=>!publicationLabel.test(q)&&(q.split(/\s+/u).length>=5||shortWeekdayPassage.test(q)));
 return target.dates.filter(date=>!quotes.some(quote=>sources.some(source=>
  [source.title,source.evidence].some(passage=>passage?.split(/\n|(?<=[.!?])\s+/u).some(line=>normalize(line).includes(quote)))
  &&supportsDay(date,quote,source.publishedAt))));
}

const accessoryDatePrefix=/\b(?:(?:dopo|in seguito a|a seguito di)\s+[^.!?;,:]{1,80}\s+del|(?:rilevazione|sondaggio)(?:\s+(?:del|dell')\s*[\p{L}]+)?\s+del|secondo quanto (?:riportato|pubblicato|diffuso)\s+il)\s+$/u;
const reportingDatePrefix=/,\s+(?:riportat[oa]|pubblicat[oa]|diffus[oa])\s+il\s+$/u;

export function isBackgroundDate(target:DateTarget,dates:DateTarget['dates']){
 return dates.every(date=>{
  const before=target.text.slice(0,date.index);
  return accessoryDatePrefix.test(before)||(reportingDatePrefix.test(before)&&target.text.charAt(date.index+date.label.length)===',');
 });
}

/** Remove only the exact calendar modifier. Independent A/B check the result. */
export function removeBackgroundDates(text:string,target:DateTarget,dates:DateTarget['dates']){
 if(!isBackgroundDate(target,dates)||text.length!==target.text.length)return undefined;
 let result=text;
 for(const date of [...dates].sort((a,b)=>b.index-a.index)){
  const prefix=/\s+(?:del|il)\s+$/iu.exec(text.slice(0,date.index));
  const end=date.index+date.label.length;
  if(!prefix||normalize(text.slice(date.index,end))!==date.label||!/[\s.,;:!?)]|^$/u.test(text.charAt(end)))return undefined;
  // Ranges and alternative dates require an editorial decision.
  if(/^\s*(?:e|o|al|fino)\s+(?:\d|[a-z]+\s+(?:[a-z]+\s+)?(?:gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)\b)/iu.test(text.slice(end)))return undefined;
  const reporting=text.charAt(end)===','?reportingDatePrefix.exec(target.text.slice(0,date.index)):null;
  result=reporting?result.slice(0,reporting.index)+result.slice(end+1):result.slice(0,prefix.index)+result.slice(end);
 }
 return result;
}
