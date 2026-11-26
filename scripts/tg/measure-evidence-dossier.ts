/** Offline request capture. Fetch is replaced before either adapter can run. */
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {judgeEdition} from '../../src/lib/tg/agents';
import {auditTargets,scriptDigest} from '../../src/lib/tg/editorial';
import {writingEvidence,reviewEvidence} from '../../src/lib/tg/narrative-policy';
import {researchDigest} from '../../src/lib/tg/freshness';
import type {TgJob} from '../../src/lib/tg/types';
async function main(){
 const fixture=JSON.parse(await readFile('tests/tg/fixtures/audit-budget-private-20261028.json','utf8')) as {job:TgJob;provenance:unknown};
 const j=fixture.job,r=j.research!,s=j.script!,now=new Date(j.updatedAt);
 const data=r.retrievedContext!.map(d=>({storyId:d.storyId,brief:d.brief,sources:d.sourceUrls.map(url=>({url,title:url})),retrievedAt:now.toISOString()}));
 const e={data,sources:data.flatMap(d=>d.sources),webByStory:Object.fromEntries(data.map(d=>[d.storyId,d.sources.map(s=>s.url)])),verification:{version:1 as const,checkedAt:now.toISOString(),researchSha256:researchDigest(r),scriptSha256:scriptDigest(s)}};
 const fresh={checks:Object.fromEntries(r.stories.map(story=>[story.id,{status:'new',eventDate:now.toISOString().slice(0,10),development:`Synthetic transport fixture for ${story.headline}`,evidence:'Synthetic chronology checks used only for measuring requests.',sourceIds:story.sourceIds,webUrls:e.webByStory[story.id].slice(0,2),previousStoryKeys:[],latest:{status:'current',evidence:'Synthetic current data, not a journalistic verdict.',webUrls:e.webByStory[story.id].slice(0,2),supersededText:'',replacementText:''}}]))};
 const original=globalThis.fetch;const env=['PODCAST_AI_ENABLED','OPENAI_API_KEY','PODCAST_OPENAI_MODEL'] as const,prior=env.map(k=>process.env[k]);
 Object.assign(process.env,{PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-only',PODCAST_OPENAI_MODEL:'gpt-5.4'});
 const capture=async(adapter:typeof judgeEdition)=>{
  const rows:{operation:string;effort:string;model:string;inputBytes:number;schemaBytes:number;instructionBytes:number;wireBytes:number;targetKeys:string[];freshnessStories:number}[]=[];
  globalThis.fetch=async(_url,init)=>{
   const q=JSON.parse(String(init?.body)),schema=q.text.format.schema,global=Boolean(schema.properties.freshness),freshOnly=q.text.format.name==='tg_freshness_audit'&&!global;
   rows.push({operation:q.text.format.name,effort:q.reasoning.effort,model:q.model,inputBytes:Buffer.byteLength(q.input),schemaBytes:Buffer.byteLength(JSON.stringify(schema)),instructionBytes:Buffer.byteLength(q.instructions),wireBytes:Buffer.byteLength(String(init?.body)),targetKeys:freshOnly?[]:Object.keys(schema.properties.checks.properties),freshnessStories:global?Object.keys(schema.properties.freshness.properties.checks.properties).length:freshOnly?r.stories.length:0});
   const checks=freshOnly?{}:Object.fromEntries(Object.entries(schema.properties.checks.properties).map(([key,value])=>{
    const p=(value as {properties:{sourceUrls:{maxItems:number;items:{$ref?:string;enum?:string[]}}}}).properties.sourceUrls,items=p.items,urls=items.$ref?schema.$defs[items.$ref.split('/').at(-1)!].enum:items.enum??[];
    return [key,{status:'supported',evidence:'Synthetic transport finding; never an approval of the real Daily.',sourceUrls:p.maxItems===0?[]:urls.slice(0,key==='description'?8:1)}];
   }));
   const result=freshOnly?fresh:{issues:[],checks,...(global?{freshness:fresh,researchRequired:[]}: {})};
   return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify(result)}]}]});
  };
  const verdict=await adapter(j.product,structuredClone(r),structuredClone(s),structuredClone(e),new AbortController().signal,[],now);
  if(verdict.checks?.length!==auditTargets(s).length||verdict.freshness?.checks.length!==8||!verdict.passed)throw Error('Incomplete synthetic comparison');
  const sum=(key:'inputBytes'|'schemaBytes'|'instructionBytes'|'wireBytes')=>rows.reduce((n,r)=>n+r[key],0);
  return {rows,calls:rows.length,targets:verdict.checks.length,freshnessChecks:verdict.freshness.checks.length,bytes:{input:sum('inputBytes'),schema:sum('schemaBytes'),instructions:sum('instructionBytes'),wire:sum('wireBytes')},modelEfforts:rows.map(r=>[r.model,r.effort])};
 };
 try{
  const before=JSON.parse(await readFile('tests/tg/fixtures/dossier-a-before-20261028.json','utf8'));
  const after=await capture(judgeEdition);
  const sourceFiles=Object.fromEntries(await Promise.all(Object.entries(before.sourceFiles??{}).map(async([file,raw])=>{const b=raw as {lines:number;bytes:number;sha256:string},text=await readFile('src/lib/tg/'+file,'utf8');return [file,{beforeLines:b.lines,afterLines:text.split('\n').length-1,beforeBytes:b.bytes,afterBytes:Buffer.byteLength(text),beforeSha256:b.sha256,afterSha256:createHash('sha256').update(text).digest('hex')}] as const;})));
  const complexity={sourceFiles,productionModulesAdded:0,statesAdded:0,recoveryLoopsAdded:0,productionLineDelta:Object.values(sourceFiles).reduce((n,v)=>n+v.afterLines-v.beforeLines,0),notes:'Provenance and persistence add lines; standalone freshness request and duplicate audit wiring removed; unused legacy rebind helper removed.'};
  const size=(value:unknown)=>Buffer.byteLength(JSON.stringify(value)),sources=reviewEvidence(r),view={data:e.data.map(({storyId,brief,sources,retrievedAt})=>({storyId,brief,sources,retrievedAt}))};
  const beforeWriter={sources:r.sources,retrievedContext:r.retrievedContext,stories:r.stories.map(({id,headline,category,importance,sourceIds,facts,changedSinceYesterday,uncertainty})=>({id,headline,category,importance,sourceIds,facts,changedSinceYesterday,uncertainty}))};
  const componentMaterialBytes={basis:'JSON material only on the same eight preserved briefs, not full HTTP bodies; unpreserved text beyond the old 8000-character cut is not reconstructed.',writer:{before:size(beforeWriter),after:size(writingEvidence({...r,dossier:e.data}))},corroboration:{before:size({research:sources,liveEvidence:e}),after:size({research:sources,liveEvidence:view})},B:{before:size({research:sources,script:s,liveEvidence:e}),after:size({research:sources,script:s,liveEvidence:view})}};
  const report={componentMaterialBytes,complexity,version:1,fixture:fixture.provenance,basis:'Offline actual request-body capture on the same preserved briefs, source excerpts and script. Synthetic provider verdicts only; not real token usage, latency, editorial approval or monetary savings. Baseline captured from the pre-edit source snapshot; no legacy pipeline is shipped.',before,after,reductionPercent:{calls:100*(1-after.calls/before.calls),input:100*(1-after.bytes.input/before.bytes.input),wire:100*(1-after.bytes.wire/before.bytes.wire)},tokens:null,paidCalls:0};
  await writeFile('docs/tg/cdaily-evidence-dossier-measurements-20261028.json',JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({before:{calls:before.calls,bytes:before.bytes},after:{calls:after.calls,bytes:after.bytes},reductionPercent:report.reductionPercent},null,2));
 }finally{globalThis.fetch=original;env.forEach((k,i)=>prior[i]===undefined?delete process.env[k]:process.env[k]=prior[i]);}
}
void main().catch(error=>{console.error(error);process.exitCode=1;});
