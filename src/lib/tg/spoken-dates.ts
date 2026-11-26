import {italianIntegerWords} from '@conclavia/avatar-kit/speech';
import {publicSourceUrl} from './sources';
import type {TgAuditEvidence} from './evidence-cache';
import type {TgAuditCheck,TgResearch,TgScript} from './types';

export const SPOKEN_DATE_PROOF_MISSING='Data senza riscontro per l’evento';
const italianMonths='gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre'.split(' ');
const englishMonths='january february march april may june july august september october november december'.split(' ');
const weekdays=['domenica|sunday','lunedi|monday','martedi|tuesday','mercoledi|wednesday','giovedi|thursday','venerdi|friday','sabato|saturday'];
const normalize=(text:string)=>text.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[’‘]/gu,"'").replace(/\s+/gu,' ').trim();
const days=new Map(Array.from({length:31},(_,i)=>[normalize(italianIntegerWords(i+1)),i+1] as const));
days.set('primo',1);
const day=String.raw`(?:[0-3]?\d|${[...days.keys()].join('|')})`;
const month=[...italianMonths,...englishMonths].join('|');
const dayFirst=new RegExp(String.raw`\b(${day})[°º]?\s+(?:di\s+)?(${month})(?:[ ,]+(\d{4}))?\b`,'gu');
const monthFirst=new RegExp(String.raw`\b(${englishMonths.join('|')})\s+([0-3]?\d)(?:st|nd|rd|th)?(?:[ ,]+(\d{4}))?\b`,'gu');
function calendarDates(text:string){
 const date=(label:string,index:number,d:string,m:string,y?:string)=>({
  label,index,day:days.get(d)??Number(d),month:(italianMonths.includes(m)?italianMonths:englishMonths).indexOf(m)+1,year:y?Number(y):undefined,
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

// A weekday can support a date in a retrospective account with a known dateline.
function supportsDay(date:DateTarget['dates'][number],quote:string,publishedAt?:string){
 const publication=publishedAt?Date.parse(publishedAt.slice(0,10)+'T00:00:00Z'):NaN;
 const year=Number.isFinite(publication)?new Date(publication).getUTCFullYear():undefined;
 const explicit=calendarDates(quote);
 if(explicit.length)return explicit.some(d=>d.day===date.day&&d.month===date.month&&(!date.year||(d.year??year)===date.year));
 if(year===undefined)return false;
 const event=new Date(Date.UTC(date.year??year,date.month-1,date.day));
 const elapsed=publication-event.getTime();
 return event.getUTCDate()===date.day&&elapsed>=0&&elapsed<7*86400000
  &&new RegExp(String.raw`\b(?:${weekdays[event.getUTCDay()]})\b`,'u').test(quote)
  &&!/\b(?:next|prossim[oa]|successiv[oa])\b/u.test(quote);
}

export function unprovenSpokenDates(target:DateTarget,check:Pick<TgAuditCheck,'evidence'|'sourceUrls'>,research:TgResearch,searched:TgAuditEvidence){
 const citations=new Set(check.sourceUrls.map(publicSourceUrl));
 const sources=[...research.sources,...searched.data.filter(s=>s.storyId===target.storyId).flatMap(s=>s.sources)]
  .filter(s=>citations.has(publicSourceUrl(s.url)));
 // Accept an original passage from a cited source. Do not use URL dates,
 // publication metadata, or the generated research brief as quoted evidence.
 const quotes=check.evidence.split('\n').map(normalize)
  .filter(q=>q.split(/\s+/u).length>=5&&!/^(?:pubblicat[oa]|aggiornat[oa]|published|updated|[^,!?:;]+, \d{1,2}\s+)/u.test(q));
 return target.dates.filter(date=>!quotes.some(quote=>sources.some(source=>
  [source.title,source.evidence].some(passage=>passage?.split(/\n|(?<=[.!?])\s+/u).some(line=>normalize(line).includes(quote)))
  &&supportsDay(date,quote,source.publishedAt))));
}

export function isBackgroundDate(target:DateTarget,dates:DateTarget['dates']){
 return dates.every(date=>/\b(?:dopo|in seguito a|a seguito di)\s+[^.!?;,:]{1,80}\s+del\s+$/u.test(target.text.slice(0,date.index)));
}
