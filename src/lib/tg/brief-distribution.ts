import {usesBriefDaily} from './source-based-brief';
import type {TgManifest,TgScript} from './types';

/** The edition and its cover use the same complete title. The app owns the
 * date. Never truncate a claim, or turn the opening Short into the edition. */
export function briefEditionTitle(edition:Pick<TgManifest,'date'|'product'>,script:Partial<Pick<TgScript,'title'|'headlines'>>){
 if(!usesBriefDaily(edition.product,edition.date))return;
 const title=script.title?.trim().replace(/\s+/gu,' ')??'';
 const compare=(s:string)=>s.toLocaleLowerCase('it').replace(/[^\p{L}\p{N}]/gu,'');
 const displayDate=new Intl.DateTimeFormat('it-IT',{day:'numeric',month:'long',timeZone:'UTC'})
  .format(new Date(edition.date+'T12:00:00Z'));
 if(title.length>=5&&title.length<=82&&!title.includes(edition.date)&&!title.toLocaleLowerCase('it').includes(displayDate)
   &&!/(?:https?:|www\.|[<>|]|\b(?:conclavia|cdaily)\b|\b\d+\s*(?:minuti|secondi)\b)/iu.test(title)
   &&!(script.headlines??[]).some(h=>compare(h.title)===compare(title)))return title;
 const count=script.headlines?.length??0;
 return count>1?`Le ${count} notizie del giorno`:'La notizia del giorno';
}

/** This preference never decides admission to the main bulletin. Ignore
 * unfamiliar IDs and repeats without regenerating an otherwise usable draft. */
export function shortPreferences(value:unknown,ids:readonly string[]){
 if(!Array.isArray(value))return {};
 const shortStoryIds=[...new Set(value.filter((id):id is string=>typeof id==='string'&&ids.includes(id)))].slice(0,2);
 return shortStoryIds.length?{shortStoryIds}:{};
}
