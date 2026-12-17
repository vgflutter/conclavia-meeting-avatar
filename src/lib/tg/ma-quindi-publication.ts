import {createHash} from 'node:crypto';
import {scriptDigest} from './editorial';
import {maQuindiDisclosure} from './site-contract';
import {publicSourceUrl} from './sources';
import type {MaQuindiDraft} from './ma-quindi-editorial';

export type MaQuindiCopy = {title:string;description:string;clipDescription:string;disclosure:string};
export type MaQuindiCopyVerdict = {passed:boolean;issues:string[];model:string};
export type MaQuindiCopyReview = MaQuindiCopyVerdict & {inputSha256:string;copy:MaQuindiCopy};

function credits(draft:MaQuindiDraft,through:number){
 const ids=new Set(draft.script.sentences.slice(0,through).flatMap(sentence=>sentence.sourceIds));
 const sources=new Map<string,string>();
 for(const source of draft.research.sources){
  if(!ids.has(source.id))continue;
  const url=publicSourceUrl(source.url),publisher=source.publisher.trim().replace(/\s+/gu,' ');
  if(url&&publisher)sources.set(url,publisher);
 }
 return [...sources].map(([url,publisher])=>publisher+': '+url);
}

/** Recovery uses complete sentences from the approved answer and its close. */
export function maQuindiCopy(draft:MaQuindiDraft,extractAnswer=false):MaQuindiCopy{
 const sentences=draft.script.sentences;
 const clip=sentences.slice(0,draft.clipThrough+1);
 const summary=extractAnswer
  ? [...new Set([...clip.slice(1).map(item=>item.text),sentences.at(-1)?.text??''])].filter(Boolean).join(' ')
  : draft.script.description.trim();
 const append=(body:string,through:number)=>{
  const sources=credits(draft,through);
  if(!body||!sources.length)throw Error('Descrizione o attribuzioni della rubrica mancanti');
  return body+'\n\nFonti:\n'+sources.join('\n');
 };
 return {title:draft.question,description:append(summary,sentences.length),
  clipDescription:append(clip.map(item=>item.text).join(' '),clip.length),disclosure:maQuindiDisclosure};
}

export function maQuindiCopyInputDigest(draft:MaQuindiDraft,copy:MaQuindiCopy){
 return createHash('sha256').update(JSON.stringify({version:1,scriptSha256:scriptDigest(draft.script),
  source:draft.source,clipThrough:draft.clipThrough,copy})).digest('hex');
}

export function maQuindiCopyIsApproved(draft:MaQuindiDraft,review:MaQuindiCopyReview){
 return review.passed===true&&review.issues.length===0
  &&review.inputSha256===maQuindiCopyInputDigest(draft,review.copy);
}
