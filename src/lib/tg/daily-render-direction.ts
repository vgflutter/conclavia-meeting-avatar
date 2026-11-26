import type {TgPromoDirection,TgPromoInsert} from '@conclavia/avatar-kit/formats/tg';
import {italianCardinalValue,type SpeechWord} from '@conclavia/avatar-kit/speech';
import type {TgCue,TgManifest,TgStory} from './types';

/** Direction on the existing speech clock. Compact card metrics and labels
 * come only from approved speech/headlines; original copy remains traceable. */
export function dailyRenderDirection(manifest:TgManifest,story:TgStory,cues:TgCue[],words:SpeechWord[],end:number):TgPromoDirection|undefined{
 const first=cues[0];if(!first)return;
 const titleEnd=Math.min(first.end,first.start+Math.max(5,Math.min(7,story.headline.length/13+1.2)));
 const inserts:TgPromoInsert[]=[];
 const candidates:{card:TgPromoInsert;priority:number}[]=[];
 const numberWords='(?:zero|uno|due|tr[eé]|quattro|cinque|sei|sette|otto|nove|dieci|undici|dodici|tredici|quattordici|quindici|sedici|diciassette|diciotto|diciannove|mille|mila|cento?|venti?|trenta?|quaranta?|cinquanta?|sessanta?|settanta?|ottanta?|novanta?)+';
 const count='(?:\\d+(?:[.,]\\d+)*|'+numberWords+')';
 const unit='(?:per cento|%|anni|milioni(?: di euro)?|miliardi(?: di euro)?|morti|feriti|vittime|persone|città|esuberi|uscite|casi|lavoratori|seggi)';
 const metric=new RegExp('\\b'+count+'\\s*'+unit+'(?:\\s+20\\d\\d)?','iu');
 const compactMetric=new RegExp('(?:\\b(?:almeno|oltre|circa|più di|fino a|massimo(?: di)?|minimo(?: di)?|rettificato a|stimato a|previsto per)\\s+)?'+metric.source,'giu');
 const normalize=(text:string)=>text.toLocaleLowerCase('it').replace(/[^\p{L}\p{N},]+/gu,' ').trim();
 for(const cue of cues){
  const sources=manifest.sources.filter(s=>cue.sourceIds.includes(s.id)&&story.sourceIds.includes(s.id));
  if(!sources.length)continue;
  const spoken=words.filter(w=>w.start>=cue.start-.001&&w.end<=cue.end+.001);
  for(const sentence of cue.text.trim().split(/(?<=[.!?])\s+/u)){
   const match=metric.exec(sentence);if(!match)continue;
   // A bounded figure can have an explicit scope clarification after a colon.
   // Retain that scope; a contrasting denominator is not a denial of the figure.
   const scope=/^(.+?):\s*è (?:il|un) (?:(?:massimo|minimo) indicato per (.+?)|([^,;:.!?]+?)),\s*non (?:è )?il numero\b/iu.exec(sentence);
   // Do not turn a negated/conditional claim into an affirmative numeric card.
   if(/\b(?:non|forse|potrebbe|potrebbero|potrà|potranno|dovrebbe|dovrebbero|sarebbe|sarebbero)\b/iu.test(scope?scope[1]:sentence))continue;
   const numeral=(word:string)=>{const n=italianCardinalValue(word);return n===undefined?word:String(n).replace(/\B(?=(\d{3})+$)/gu,'.');};
   const format=(text:string)=>text.replace(new RegExp(count+'(?=\\s*'+unit+')','iu'),numeral).replace(/\s*per cento/giu,'%');
   let value=[...sentence.matchAll(new RegExp(compactMetric))].map(m=>format(m[0])).join(' · ');
   const place=story.headline.includes(',')?story.headline.split(',')[0]:'';
   const subject=sentence.split(/\s+ha\s+/u)[0];
   let label=place.length<=24&&place?place:subject!==sentence&&subject.length<=32?subject:'';
   let priority:number;
   // Only explicit grammatical comparisons are shortened. Both quantities,
   // their units and the original qualifications remain visible.
   const comparison=/^Da(?:i|gli|lle|lla|llo)?\s+(.+?)\s+si passa a\s+(.+?)[.!?]?$/iu.exec(sentence);
   if(comparison){
    const left=metric.exec(comparison[1]),right=metric.exec(comparison[2]);
    if(!left||!right)continue;
    const qualification=comparison[2].slice(0,right.index).trim().replace(/^un\s+/iu,'');
    if(qualification&&!/^(?:massimo|minimo|almeno|oltre|circa)(?:\s+di)?$/iu.test(qualification))continue;
    const leftScope=comparison[1].slice(left.index+left[0].length).trim();
    const rightScope=comparison[2].slice(right.index+right[0].length).replace(/^[,\s]+|[.!?]+$/gu,'').trim();
    value=format(left[0])+' → '+(qualification?qualification.replace(/\s+di$/iu,'')+' ':'')+format(right[0]);
    label=[label,[leftScope,rightScope].filter(Boolean).join(' → ')].filter(Boolean).join(' · ');
    priority=3;
   }else if(/per cento|%/iu.test(match[0])){
    // An explicit noun phrase supplies the meaning of a percentage or sum;
    // the topic alone (e.g. a disease name) does not describe its denominator.
    const prefix=sentence.slice(0,match.index);
    const measure=/(?:\b(?:una?|il|la|lo)\s+)([^,;:.!?]{3,64}?)\s+(?:dell[’']|del|di|al)\s*$/iu.exec(prefix);
    if(!measure)continue;
    label=[label,measure[1].trim()].filter(Boolean).join(' · ');priority=2;
   }else{
    const tail=sentence.slice(match.index+match[0].length);
    // Coordinated quantities share the explicitly stated unit, not a guessed
    // topic or origin. Keep both beneficiaries in the same order as the values.
    const allocation=new RegExp('^\\s+(?:a|ai|agli|alle|alla|allo)\\s+(.+?)\\s+e\\s+('+count+')\\s+(?:a|ai|agli|alle|alla|allo)\\s+([^.!?]+)[.!?]?$','iu').exec(tail);
    if(allocation){
     const noun=match[0].replace(new RegExp('^'+count+'\\s*','iu'),'');
     value=format(match[0])+' / '+numeral(allocation[2])+' '+noun;
     label=allocation[1]+' / '+allocation[3];priority=3;
    }else if(scope&&/\b(?:fino a|(?:un )?(?:massimo|minimo)(?: di)?)\s*$/iu.test(sentence.slice(0,match.index))){
     // The request/ceiling remains a request/ceiling, never actual job losses.
     const subject=/^(?:Il|La|Lo|I|Le|Gli)\s+(.+?)\s+(?:riguarda|prevede|interessa|coinvolge)\s+/u.exec(scope[1]);
     if(!subject)continue;
     // A short explicit reference (e.g. «in cassa») can retain its full
     // noun phrase only when it occurs uniquely earlier in the SAME cue.
     const reference=/\bin ([\p{L}]+)[.!?]?$/iu.exec(sentence);
     const context=reference?[...cue.text.slice(0,cue.text.indexOf(sentence)).matchAll(new RegExp('\\b(?:sul|sulla|sullo|sulle|sugli)\\s+('+reference[1]+'[^,;:.!?]{0,60}?)\\s+(?:è|era|sono|erano)(?=\\s|$)','giu'))]:[];
     label=scope[2]?scope[2].replace(/^(?:il|la|lo|i|le|gli|l[’'])\s*/iu,'')+' · '+subject[1]:[context.length===1?context[0][1]:'',scope[3]].filter(Boolean).join(' · ');priority=2;
    }else continue;
   }
   if(!label||value.length>48||label.length>112)continue;
   // Retain attribution and qualifications in the complete sentence. Locate
   // its exact words to avoid anchoring a repeated figure to another clause.
   const transcript=spoken.map(w=>normalize(w.text)).join(' '),fragment=normalize(sentence),at=transcript.indexOf(fragment);
   if(at<0||transcript.indexOf(fragment,at+1)>=0)continue;
   const prefix=normalize(sentence.slice(0,match.index)),offset=at+prefix.length+(prefix?1:0);
   // The number can share a timed word with its elision (e.g. dell’84,45).
   let position=0;const anchor=spoken.find(w=>{const finish=position+normalize(w.text).length;const found=position<=offset&&offset<finish;position=finish+1;return found;});
   if(!anchor)continue;
   const start=Math.max(anchor.start,titleEnd+.8),finish=Math.min(end,start+7.5);
   if(finish-start<4)continue;
   candidates.push({priority,card:{start,end:finish,value,text:sentence,displayText:label,source:[...new Set(sources.map(s=>s.publisher))].slice(0,2).join(' · ')}});
  }
 }
 // Compare useful candidates before spacing them: an early calendar date must
 // not reserve the slot needed by a later, more informative quantity.
 for(const {card} of candidates.sort((a,b)=>b.priority-a.priority||a.card.start-b.card.start)){
  if(inserts.length===2)break;
  if(inserts.some(i=>i.value===card.value||card.start<i.end+10&&card.end+10>i.start))continue;
  inserts.push(card);
 }
 const cards=inserts.sort((a,b)=>a.start-b.start);
 // Reuse the two finite close-shot windows. Enter on measured words and
 // hold; leave information cards in the uncluttered medium composition.
 const close:{start:number;end:number}[]=[];
 for(const cue of [first,...cues.slice(1).reverse()]){
  if(close.length===2)break;
  const after=Math.max(cue.start,titleEnd+.8,close.at(-1)?close.at(-1)!.end+8:0);
  const anchor=words.find(w=>w.start>=after&&w.end<=cue.end-6&&!cards.some(c=>w.start<c.end+.8&&w.start+6>c.start-.8));
  if(!anchor)continue;
  const nextCard=cards.find(c=>c.start>anchor.start);
  const finish=Math.min(cue.end,anchor.start+14,nextCard?nextCard.start-.8:end);
  if(finish-anchor.start>=6)close.push({start:anchor.start,end:finish});
 }
 return {titleEnd,...(close.length?{close}:{}),...(cards.length?{inserts:cards}:{})};
}
