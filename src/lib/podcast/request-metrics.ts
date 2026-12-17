import {createHash} from 'node:crypto';
export interface JsonRequestShape {instructions:string;input:string;schemaName:string;schema:Record<string,unknown>;maxOutputTokens?:number;openai?:{reasoningEffort?:string;verbosity?:string;promptCache?:'off'}}
export function openAiJsonPayload(request:JsonRequestShape,model:string){
 // A string input has no explicit breakpoints. In explicit mode it incurs
 // neither cache reads nor writes. store:false separately controls responses.
 return {model,instructions:request.instructions,input:request.input,reasoning:{effort:request.openai?.reasoningEffort??'low'},text:{verbosity:request.openai?.verbosity??'low',format:{type:'json_schema',name:request.schemaName,schema:request.schema,strict:true}},max_output_tokens:request.maxOutputTokens??4000,store:false,
  ...(request.openai?.promptCache==='off'?{prompt_cache_options:{mode:'explicit'}}:{})};
}
const size=(text:string)=>({characters:text.length,utf8Bytes:Buffer.byteLength(text),jsonUtf8Bytes:Buffer.byteLength(JSON.stringify(text))});
/** Exact wire bytes, not token estimates. Records sizes/hashes/counts only. */
export function selectionPayloadMetrics(request:JsonRequestShape,model:string){
 const serialized=JSON.stringify(openAiJsonPayload(request,model)),schema=JSON.stringify(request.schema);
 const parts:Record<string,ReturnType<typeof size>>={};let rest=request.input;
 for(const [name,tag] of [['catalog','source_ledger'],['history','previous_week'],['feedback','previous_selection_feedback']] as const){
  const open=`<untrusted_${tag}>`,close=`</untrusted_${tag}>`,at=rest.indexOf(open),end=rest.indexOf(close,at);
  if(at>=0&&end>=at){const whole=rest.slice(at,end+close.length);parts[name]=size(whole);rest=rest.slice(0,at)+rest.slice(end+close.length);}
 }
 parts.otherInput=size(rest);
 let catalog:Record<string,unknown>[]=[],representation='article-ledger',eventBuckets:number|undefined;
 const match=request.input.match(/<untrusted_source_ledger>([\s\S]*)<\/untrusted_source_ledger>/u);
 if(match){try{const text=match[1],twoLevel=text.startsWith('{"columns":')&&text.includes('\n'),parsed=JSON.parse(twoLevel?text.slice(0,text.indexOf('\n')):text);if(Array.isArray(parsed))catalog=parsed;
  else if(Array.isArray(parsed.columns)&&Array.isArray(parsed.events)){
   representation='event-table';eventBuckets=parsed.events.length;
   catalog=parsed.events.flat().map((row:unknown[])=>Object.fromEntries(parsed.columns.map((column:string,i:number)=>[column,row[i]])));
  }else if(Array.isArray(parsed.columns)&&typeof parsed.publishedAtPrefix==='string'&&typeof parsed.encoding==='string'){
   representation='event-table';const body=text.slice(text.indexOf('\n')+1),groups=body?body.split('\n\n'):[];eventBuckets=groups.length;
   catalog=groups.flatMap(group=>group.split('\n').map(line=>{
    const row=line.split('\t').map(cell=>cell.replace(/\\([\\trn])/gu,(_,c:string)=>({'\\':'\\',t:'\t',r:'\r',n:'\n'})[c]!));
    return Object.fromEntries(parsed.columns.map((column:string,i:number)=>[column,column==='publishedAt'?parsed.publishedAtPrefix+row[i]+parsed.publishedAtSuffix:column==='originIndex'?Number(row[i]):row[i]]));
   }));
  }
 }catch{/* Diagnostics cannot turn an invalid payload into a valid one. */}}
 const fields:Record<string,{occurrences:number;valueUtf8Bytes:number}>={};
 for(const source of catalog)for(const [key,value] of Object.entries(source)){const item=fields[key]??={occurrences:0,valueUtf8Bytes:0};item.occurrences++;item.valueUtf8Bytes+=Buffer.byteLength(JSON.stringify(value));}
 const enums:unknown[]=[];let references=0;
 function inspect(value:unknown){if(!value||typeof value!=='object')return;for(const [key,child] of Object.entries(value)){if(key==='enum'&&Array.isArray(child))enums.push(...child);if(key==='$ref')references++;inspect(child);}}
 inspect(request.schema);
 return {version:1 as const,sha256:createHash('sha256').update(serialized).digest('hex'),wireUtf8Bytes:Buffer.byteLength(serialized),instructions:size(request.instructions),input:size(request.input),schema:{characters:schema.length,utf8Bytes:Buffer.byteLength(schema),enumValues:enums.length,repeatedEnumValues:enums.length-new Set(enums).size,references},envelopeUtf8Bytes:Buffer.byteLength(serialized)-Buffer.byteLength(JSON.stringify(request.instructions))-Buffer.byteLength(JSON.stringify(request.input))-Buffer.byteLength(schema),inputSections:parts,catalog:{representation,eventBuckets,articles:catalog.length,duplicateUrls:representation==='event-table'?null:catalog.length-new Set(catalog.map(s=>s.url)).size,duplicateTitles:catalog.length-new Set(catalog.map(s=>s.title)).size,duplicateEvidence:catalog.length-new Set(catalog.map(s=>s.evidence??s.excerpt)).size,evidenceContainsTitle:catalog.filter(s=>typeof s.title==='string'&&typeof (s.evidence??s.excerpt)==='string'&&String(s.evidence??s.excerpt).includes(s.title)).length,fields},tokenCount:null};
}
export type SelectionPayloadMetrics=ReturnType<typeof selectionPayloadMetrics>;
