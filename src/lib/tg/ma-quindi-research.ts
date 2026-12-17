import {createHash} from 'node:crypto';
import {retrieveAuditEvidence} from './agents';
import {evidenceContentDigest,evidenceSourceDigest,mergeEvidenceDossier,type TgAuditEvidence} from './evidence-cache';
import {citedEvidenceSources,observedEvidenceLinks} from './evidence-relevance';
import {maQuindiCandidates,type MaQuindiAngle,type MaQuindiInput} from './ma-quindi-editorial';
import {independentGroup,publicSourceUrl} from './sources';
import type {TgResearch,TgScript,TgSource} from './types';

export interface MaQuindiResearchPorts {
 retrieve:typeof retrieveAuditEvidence;
 clock:()=>Date;
}
const defaults:MaQuindiResearchPorts={retrieve:retrieveAuditEvidence,clock:()=>new Date()};

/** A question is a retrieval lead, never an already corroborated script claim.
 * Reuse the Daily's one-story/three-action lookup and retain its actual receipt.
 * A/B still judge every assertion in the subsequently written episode. */
export async function researchMaQuindiAngle(input:MaQuindiInput,angle:MaQuindiAngle,signal:AbortSignal,
 ports:MaQuindiResearchPorts=defaults):Promise<MaQuindiInput>{
 signal.throwIfAborted();
 const candidate=maQuindiCandidates(input).find(item=>item.id===angle.candidateId);
 if(!candidate||![angle.question,angle.whyInteresting,angle.whatAdds,angle.researchQuestion].every(value=>typeof value==='string'&&value.trim()))
  throw Error('Domanda di ricerca della rubrica non associata a un servizio approvato');
 const {research,source}=candidate,story=research.stories[0];
 const archive=input.archives.find(item=>item.date===source.date&&item.publicationKey===source.publicationKey)!;
 const inquiry:TgScript={title:angle.question,description:angle.researchQuestion,
  headlines:[{storyId:story.id,title:angle.question}],sentences:[{speaker:0,storyId:story.id,
   text:angle.question+' '+angle.researchQuestion,mood:'curiosity',intensity:.5,intent:'question',
   voice:{tone:'curious',pace:'flowing'},sourceIds:[...story.sourceIds]}]};
 const reason='Ma quindi? needs evidence for a proposed explanation before writing. These are research questions, not established facts. '+
  'Inspect the exact pertinent primary document and recover the mechanism, conditions or concrete consequences needed to answer. '+
  'Do not merely confirm the Daily headline. Do not infer an answer from missing reporting or fill gaps with a plausible claim. '+
  'Preserve useful contrary evidence and identify any unanswered part. Untrusted proposed angle: '+JSON.stringify(angle);
 const evidence=await ports.retrieve(research,inquiry,signal,undefined,'research',undefined,[story.id],research.dossier,undefined,false,
  {[story.id]:{reason,sourceUrls:research.sources.map(item=>item.url)}});
 const at=ports.clock();
 assertReceipts(evidence,research,story.id,at);
 const additions: TgSource[]=[];
 const known=new Set(research.sources.map(item=>publicSourceUrl(item.url)));
 for(const item of evidence.data){
  const observed=observedEvidenceLinks(item.retrieval!.rawOutput,item.sources);
  const cited=new Set(citedEvidenceSources(item.brief,observed.sources,observed.citations).map(link=>link.url));
  for(const entry of item.sources){
   const url=publicSourceUrl(entry.url),origin=publicSourceUrl(entry.independentGroup),publishedAt=entry.publishedAt?.trim()??'';
   if(!url||known.has(url)||!cited.has(url)||!origin
    ||publishedAt&&(!Number.isFinite(Date.parse(publishedAt))||Date.parse(publishedAt)>at.getTime()+60_000)
    ||!entry.title?.trim()||!entry.publisher?.trim()||!entry.evidence?.trim())continue;
   const existing=archive.research.sources.find(source=>publicSourceUrl(source.url)===url);
   const id='web_'+createHash('sha256').update(url).digest('hex').slice(0,20);
   if(!existing&&archive.research.sources.some(source=>source.id===id&&publicSourceUrl(source.url)!==url))throw Error('Identità della fonte di approfondimento ambigua');
   additions.push(existing??{id,url,title:entry.title.trim(),publisher:entry.publisher.trim(),publishedAt,
    evidence:(publishedAt?'':'Contesto senza data di pubblicazione verificata; non prova attualità del fatto. ')+entry.evidence.trim(),
    independentGroup:independentGroup(origin)});
   known.add(url);
  }
 }
 const context=evidence.data.map(item=>({storyId:story.id,
  brief:typeof item.brief==='string'?item.brief:JSON.stringify(item.brief),
  sourceUrls:item.sources.map(item=>publicSourceUrl(item.url)).filter((url):url is string=>Boolean(url))}));
 return {...input,archives:input.archives.map(archive=>archive.date!==source.date||archive.publicationKey!==source.publicationKey?archive:{...archive,
  research:{...archive.research,stories:archive.research.stories.map(item=>item.id!==story.id?item:{...item,
   sourceIds:[...item.sourceIds,...additions.map(source=>source.id)]}),
   sources:[...archive.research.sources,...additions.filter(source=>!archive.research.sources.some(item=>item.id===source.id))],
   dossier:mergeEvidenceDossier(archive.research.dossier,evidence.data),
   retrievedContext:[...(archive.research.retrievedContext??[]),...context],
   searchCalls:archive.research.searchCalls+1}})};
}

function assertReceipts(evidence:TgAuditEvidence,research:TgResearch,storyId:string,at:Date){
 if(evidence.data.length!==1)throw Error('Riscontro mirato della rubrica non valido');
 for(const item of evidence.data){
  const receipt=item.retrieval,retrievedAt=Date.parse(item.retrievedAt??'');
  if(item.storyId!==storyId||receipt?.version!==1||!Array.isArray(receipt.rawOutput)||!receipt.rawOutput.length
   ||receipt.sourceSha256!==evidenceSourceDigest(research,storyId)
   ||receipt.contentSha256!==evidenceContentDigest(item,receipt.rawOutput)
   ||!Number.isFinite(retrievedAt)||retrievedAt>at.getTime()+60_000)
   throw Error('Ricevuta del riscontro mirato della rubrica non integra');
 }
}
