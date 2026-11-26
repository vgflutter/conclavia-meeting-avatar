/** Private experiment helpers. Not imported by the Daily worker or selector. */
import Ajv from 'ajv';
import {buildSelectionRequest} from '../../../src/lib/tg/selection-request';
import {openAiJsonPayload} from '../../../src/lib/podcast/request-metrics';
import {decodeCatalog,encodeCatalog,digest} from '../../../src/lib/tg/shadow/compact';
import {requireSourcePair} from '../../../src/lib/tg/editorial';
import type {TgProduct,TgSource} from '../../../src/lib/tg/types';

export const codecLegend='Catalog representation only: columns names the original fields. Each rows entry starts with a shapes index; the corresponding shapes entry lists column indices for the remaining row values, in order. For a column listed in dictionaries, its row value is an index into that dictionary. All other values are literal original JSON values. Decode the rows as the immutable source ledger; original source IDs, editorial criteria and output schema are unchanged. The sha256 is an integrity checksum, not evidence of corroboration.';
export type WireRequest=ReturnType<typeof openAiJsonPayload>;
export type Arm='current'|'compact';
export const pricing={checkedAt:'2026-10-27',source:'https://developers.openai.com/api/docs/models/gpt-5.4',model:'gpt-5.4',contextWindow:1_050_000,shortInput:2.5,shortCached:0.25,shortOutput:15,longThreshold:272_000,longInput:5,longCached:0.5,longOutput:22.5};

export function preparePair(product:TgProduct,ledger:TgSource[],now:Date,previous:string,feedback:string|undefined,model:string,target:number){
 if(model!==pricing.model)throw Error('Model differs from the priced Daily configuration; prepare a new estimate');
 const request=buildSelectionRequest(product,now,previous,feedback,ledger,{target,allowPartial:true});
 const current=openAiJsonPayload(request,model);
 const start='<untrusted_source_ledger>',end='</untrusted_source_ledger>';
 const at=current.input.indexOf(start),until=current.input.lastIndexOf(end);
 if(at<0||until<=at)throw Error('Missing source ledger');
 const view=JSON.parse(current.input.slice(at+start.length,until)) as TgSource[];
 const packed=encodeCatalog(view);
 if(JSON.stringify(decodeCatalog(packed))!==JSON.stringify(view))throw Error('Non-lossless request encoding');
 const compact={...current,input:current.input.slice(0,at)+codecLegend+'\n'+start+JSON.stringify(packed)+end+current.input.slice(until+end.length)};
 const requests={current,compact};
 return {requests,view,manifest:{version:1,model,effort:current.reasoning.effort,maxOutputTokens:current.max_output_tokens,at:now.toISOString(),articles:ledger.length,catalogSha256:digest(ledger),selectionViewSha256:digest(view),policySha256:digest(request.instructions),schemaSha256:digest(request.schema),formatLegendSha256:digest(codecLegend),roundtrip:true,requests:Object.fromEntries(Object.entries(requests).map(([arm,body])=>[arm,{sha256:digest(body),wireBytes:Buffer.byteLength(JSON.stringify(body))}])),callOrder:['current','compact'],maxProviderCalls:2,retries:0,timeoutMs:120_000,pricing,
 // Conservative upper bound: full model context for EACH call, no cache,
 // all requested output at the higher long-context rate. Not a token estimate.
 maximumEstimatedUsd:2*(pricing.contextWindow*pricing.longInput+current.max_output_tokens*pricing.longOutput)/1e6,
 actualTokens:null,actualCostUsd:null,publicationEligible:false}};
}

export function usageCost(usage:Record<string,unknown>|undefined,model:unknown,tier:unknown){
 if(!usage||typeof model!=='string'||!/^gpt-5\.4(?:-2026-03-05)?$/u.test(model)||tier!==undefined&&tier!==null&&tier!=='default')return {usd:null,reason:'Usage/model/service tier not covered by frozen standard pricing'};
 const input=usage.input_tokens,output=usage.output_tokens,details=usage.input_tokens_details as {cached_tokens?:unknown}|undefined,cached=details?.cached_tokens;
 if(![input,output,cached].every(v=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0)||(cached as number)>(input as number))return {usd:null,reason:'Missing or invalid token usage; never assumed zero'};
 const long=(input as number)>pricing.longThreshold;
 return {usd:(((input as number)-(cached as number))*(long?pricing.longInput:pricing.shortInput)+(cached as number)*(long?pricing.longCached:pricing.shortCached)+(output as number)*(long?pricing.longOutput:pricing.shortOutput))/1e6,basis:'Provider usage × published standard rates; not an account invoice',longContext:long};
}

interface Candidate {id:string;headline:string;category:string;importance:number;sourcePair:{first:string;second:string};facts:{text:string;sourceIds:string[]}[]}
export function inspectSelection(data:unknown,body:WireRequest,view:TgSource[],original:TgSource[],at:Date){
 const ajv=new Ajv({allErrors:true});
 const validate=ajv.compile(body.text.format.schema),valid=!!validate(data);
 if(!valid)return {structuredValid:false,errors:structuredClone(validate.errors),candidates:[]};
 const candidates=(data as {stories:Candidate[]}).stories.map((candidate,index)=>{
  const issues:string[]=[];
  try{requireSourcePair(candidate.sourcePair,view,at,candidate.facts);}catch(error){issues.push(error instanceof Error?error.message:'Invalid source pair');}
  const handles=[...new Set([candidate.sourcePair.first,candidate.sourcePair.second,...candidate.facts.flatMap(f=>f.sourceIds)])];
  const sourceReferences=handles.map(handle=>{
   const row=view.findIndex(s=>s.id===handle),source=original[row];
   if(row<0||!source){issues.push('Unknown source reference: '+handle);return {handle,known:false};}
   return {handle,known:true,articleRow:row,originalId:source.id,url:source.url,publisher:source.publisher,independentGroup:source.independentGroup,publishedAt:source.publishedAt,title:source.title,suppliedEvidence:view[row].evidence,originalEvidence:source.evidence};
  });
  return {rank:index+1,...candidate,referenceIssues:issues,sourceReferences,contentSupportVerified:false};
 });
 return {structuredValid:true,errors:null,candidates};
}

/** One transport call, no SDK retry. Network implementation is injected in tests. */
export async function singleCall(body:WireRequest,key:string,transport:typeof fetch){
 const started=Date.now();
 const response=await transport('https://api.openai.com/v1/responses',{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(120_000)});
 const raw=await response.json() as Record<string,unknown>;
 return {response,raw,startedAt:new Date(started).toISOString(),finishedAt:new Date().toISOString(),durationMs:Date.now()-started};
}
