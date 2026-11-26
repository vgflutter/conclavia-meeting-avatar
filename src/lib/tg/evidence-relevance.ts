import {publicSourceUrl} from './sources';

export interface EvidenceLink {url:string;title:string}
/** The existing retrieval returns its brief and source metadata in one response.
 * Missing publication/byline evidence stays empty, never retrieval time. */
const object=(properties:Record<string,unknown>)=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
export const WEB_EVIDENCE_SCHEMA=object({brief:{type:'string'},sources:{type:'array',maxItems:4,items:object({
 url:{type:'string'},title:{type:'string'},publisher:{type:'string'},
 publishedAt:{type:'string',description:'Publication date actually displayed on this article, ISO 8601 with original timezone/precision; empty if unknown. Never access/update time, event date, guessed midnight, URL date or search time.'},
 independentGroup:{type:'string',description:'HTTPS homepage URL of the ORIGINAL reporting publisher/agency, including for syndicated copies. Empty if original authorship is not established. Not an arbitrary label.'},
 evidence:{type:'string',maxLength:1600,description:'Actual pertinent excerpt, with the visible publication/byline or agency-credit evidence that establishes the metadata. Preserve qualifications. Empty if inaccessible; no invented quotation.'},
})}});
export const AUDIT_SOURCE_POLICY='Cite only evidence that directly supports or contradicts the specific assertion being checked. Sharing a topic, person, publisher or institution is insufficient. Navigation, related-story links and incidental mentions are not corroboration. Distinguish evidence for background from evidence for the current event or state. Explain the actual evidentiary connection in the existing evidence field; when it is missing, use unsupported or unverifiable rather than padding sourceUrls with marginal links. Preserve relevant contrary evidence and material uncertainty.';

const identity=(value:string)=>publicSourceUrl(value);
/** A discovered search hit is not yet evidence. Keep links actually cited in
 * the brief/annotations; never invent a URL merely mentioned by the model. */
export function citedEvidenceSources(brief:unknown,discovered:EvidenceLink[],annotations:EvidenceLink[]=[]){
 const used=new Set(annotations.map(s=>identity(s.url)).filter(Boolean));
 if(typeof brief==='string')for(const match of brief.matchAll(/https?:\/\/[^\s<>"'\\`]+/gu)){
  let url=match[0].replace(/[.,;!?:]+$/u,'');
  while(url.endsWith(')')&&(url.match(/\)/gu)?.length??0)>(url.match(/\(/gu)?.length??0))url=url.slice(0,-1);
  const key=identity(url);if(key)used.add(key);
 }
 return discovered.filter(s=>used.has(identity(s.url))).filter((s,i,all)=>all.findIndex(x=>identity(x.url)===identity(s.url))===i);
}

/** Provider-observed links only; an output claim cannot invent a consultation. */
export function observedEvidenceLinks(output:unknown[],declared:EvidenceLink[]=[]){
 const sources:EvidenceLink[]=[],citations:EvidenceLink[]=[];
 const add=(value:unknown,title:unknown)=>{const url=publicSourceUrl(value);if(url&&!sources.some(s=>s.url===url))sources.push({url,title:typeof title==='string'?title.slice(0,240):url});};
 type Observed={action?:{type?:string;url?:unknown;sources?:EvidenceLink[]};content?:{annotations?:{type?:string;url?:unknown;title?:string}[]}[]};
 const items=output as Observed[];
 // Preserve the established source/reference order of searchJson.
 for(const item of items)for(const source of item.action?.sources??[])add(source.url,source.title);
 for(const item of items)for(const part of item.content??[])for(const citation of part.annotations??[])if(citation.type==='url_citation'){
  add(citation.url,citation.title);const url=publicSourceUrl(citation.url);if(url)citations.push({url,title:citation.title??url});
 }
 for(const item of items)if(['open_page','find_in_page'].includes(item.action?.type??''))add(item.action?.url,declared.find(s=>publicSourceUrl(s.url)===publicSourceUrl(item.action?.url))?.title);
 return {sources,citations};
}
