import {localEditionDate} from './schedule';
import {calendarDates} from './spoken-dates';
import type {TgSource,TgStory} from './types';

/** Calendar arithmetic on local day labels. The gap between two midnights
 * on the actual Rome clock need not be a multiple of 24 hours. */
const dayMs=86_400_000;
const weekdays=['domenica','lunedi','martedi','mercoledi','giovedi','venerdi','sabato'];
const numericDate=/\b(?:(\d{4})-(\d{1,2})-(\d{1,2})|(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}|\d{2}))?)\b/gu;
const plan=/\b(?:previst[oaie]|in programma|fissat[oaie]|convocat[oaie]|attes[oaie]|programmat[oaie]|si terra|si svolgera|si vota|scad(?:e|ono|enza|enze)|termine|entro|ultima giornata|ultimo giorno|al via|in vigore|sciopero|voto|elezioni|udienza|vertice|riunione|referendum|apertura|chiusura)\b/u;
const deadline=/\b(scadra(?:nno)?|dovr(?:a|anno) pervenire)\b/u;
const conflicting=/\b(?:scors[ao]|passat[ao]|precedente|settimana prossima|prossima settimana|annullat[oaie]|revocat[oaie]|sospes[oaie]|smentit[oaie]|rinviat[oaie]|posticipat[oaie]|prorogat[oaie]|non (?:si terra|e previst[oa]|ci sara|scadra(?:nno)?|dovr(?:a|anno) pervenire)|si e svolta|gia avvenut[oa])\b/u;

// Only an unqualified, immediately following withdrawal with the same
// subject (or an agreeing omitted subject) cancels the preceding plan.
const endings:Record<string,string>={sciopero:'o',voto:'o',referendum:'o',vertice:'o',bando:'o',termine:'o',
 elezioni:'e',udienza:'a',riunione:'a',scadenza:'a',apertura:'a',chiusura:'a'};
const subjects=Object.keys(endings).join('|');
const subjectPattern=new RegExp(`\\b(?:${subjects})\\b`,'gu');
const withdrawal=new RegExp(`^(?:(?:il |lo |la |le |l['’])?(${subjects}) )?(?:(?:e|sono) (?:stat[oaie] )?)?(?:annullat|revocat|rinviat|posticipat)([oaie])(?: a data da destinarsi)?[.!;]*$`,'u');
function withdrawn(clause:string,next?:string){
 const match=next&&withdrawal.exec(next);
 if(!match)return false;
 const names=clause.match(subjectPattern);
 return names?.length===1&&(!match[1]||match[1]===names[0])&&match[2]===endings[names[0]];
}

function datedPlan(text:string,edition:Date,gap:number){
 const year=edition.getUTCFullYear(),month=edition.getUTCMonth()+1,day=edition.getUTCDate();
 const weekday=new RegExp('\\b'+weekdays[edition.getUTCDay()]+'\\b(?:\\s+(\\d{1,2})\\b)?','u');
 const normalized=text.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/\s+/gu,' ');
 const clauses=(normalized.match(/[^.!?;]+[.!?;]*/gu)??[]).map(c=>c.trim()).filter(Boolean);
 return clauses.some((clause,i)=>{
  if(!(plan.test(clause)||deadline.test(clause))||conflicting.test(clause)||withdrawn(clause,clauses[i+1]))return false;
  const dates=calendarDates(clause);
  for(const m of clause.matchAll(numericDate)){
   const y=m[1]??m[6];
   dates.push({label:m[0],index:m.index,day:Number(m[3]??m[4]),month:Number(m[2]??m[5]),
    year:y?Number(y)+(y.length===2?2000:0):undefined});
  }
  // A weekday must never override a different explicit day or year.
  if(dates.length)return dates.some(d=>d.day===day&&d.month===month&&(!d.year||d.year===year));
  if(/\bdopodomani\b/u.test(clause))return gap===2;
  if(/\bdomani\b/u.test(clause))return gap===1;
  if(/\b(?:oggi|ieri|l'altro ieri)\b/u.test(clause))return false;
  const named=weekday.exec(clause);
  return gap>0&&gap<7&&!!named&&(!named[1]||Number(named[1])===day);
 });
}

/** Exception only for an announced event on the edition day. The selector
 * must identify it in a fact citing the very passage that supports the date.
 * No dates from URLs, other stories, collection time or unseen page bodies. */
export function announcedForEdition(story:TgStory,sources:ReadonlyMap<string,TgSource>,editionDate:string,timezone:string){
 const edition=new Date(editionDate+'T00:00:00Z');
 for(const fact of story.facts)for(const id of fact.sourceIds){
  const source=sources.get(id);
  if(!source||!Number.isFinite(Date.parse(source.publishedAt)))continue;
  const published=localEditionDate(new Date(source.publishedAt),timezone);
  const gap=(edition.getTime()-Date.parse(published+'T00:00:00Z'))/dayMs;
  if(!(gap>=0&&gap<=7)||!datedPlan(fact.text,edition,gap))continue;
  // Preserve the title/excerpt boundary while allowing a withdrawal directly
  // below the headline. A date alone in a separate sentence still cannot qualify.
  if(datedPlan(source.title+'. '+source.evidence.slice(0,550),edition,gap))return id;
 }
}
