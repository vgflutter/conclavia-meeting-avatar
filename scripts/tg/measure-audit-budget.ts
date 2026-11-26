/** Offline transport comparison. No environment, database, provider or news IO. */
import {readFile,writeFile} from 'node:fs/promises';
import {auditSchema,auditTargets} from '../../src/lib/tg/editorial';
import {factAuditBatches,factBatchContext,factBatchPayload,globalFactPayload,targetStoryId,type FactResult} from '../../src/lib/tg/audit-context';
import type {TgJob} from '../../src/lib/tg/types';
async function main(){
const capture=JSON.parse(await readFile('tests/tg/fixtures/audit-budget-private-20261028.json','utf8')) as {provenance:unknown;job:TgJob;provider:{operation:string;inputTokens:number;outputTokens:number;webSearchCalls?:number;requestBytes:{instructions:number;input:number;schema:number};startedAt:string;finishedAt:string}[]};
const j=capture.job,r=j.research!,s=j.script!,data=r.retrievedContext!.map(d=>({storyId:d.storyId,brief:d.brief,sources:d.sourceUrls.map(url=>({url,title:url}))}));
const e={data,sources:[...new Map(data.flatMap(d=>d.sources).map(s=>[s.url,s])).values()],webByStory:Object.fromEntries(data.map(d=>[d.storyId,d.sources.map(s=>s.url)]))};
const bytes=(x:unknown)=>Buffer.byteLength(JSON.stringify(x));
function expanded(schema:unknown,defs:Record<string,unknown>):unknown{
 if(Array.isArray(schema))return schema.map(v=>expanded(v,defs));
 if(schema&&typeof schema==='object'){
  const o=schema as Record<string,unknown>;if(typeof o.$ref==='string')return defs[o.$ref.split('/').at(-1)!];
  return Object.fromEntries(Object.entries(o).filter(([k])=>k!=='$defs').map(([k,v])=>[k,expanded(v,defs)]));
 }return schema;
}
const batches=factAuditBatches(s),proofs:FactResult[]=batches.filter(keys=>keys.every(k=>targetStoryId(s,k))).map(keys=>({issues:[],checks:Object.fromEntries(keys.map((key,i)=>{
 const c=factBatchContext(r,s,e,[key]),urls=key.startsWith('headline_')?c.searched.webByStory[c.storyIds[0]]:c.citationScopes[key];
 // Size stress fixture only: maximum 500-char explanation, two eligible URLs.
 // It is not an A verdict and cannot approve any edition.
 const rotated=[...urls.slice(i%urls.length),...urls.slice(0,i%urls.length)];
 return [key,{status:'supported' as const,evidence:'Transport-only placeholder. '.repeat(30).slice(0,500),sourceUrls:rotated.slice(0,2)}];
}))}));
const rows=batches.map((keys,index)=>{
 const c=factBatchContext(r,s,e,keys),global=keys.every(k=>!targetStoryId(s,k)),g=global?globalFactPayload(r,s,e,keys,proofs):undefined,p=g?{searched:{},material:g.material}:factBatchPayload(c);
 const oldMaterial={research:c.research,script:c.script,targets:c.targets,consultedSourceCatalog:c.consultedSourceCatalog};
 const schema=auditSchema(s,c.consultedSourceCatalog.map(s=>s.url),keys,c.searched.webByStory,c.citationScopes),oldSchema=expanded(schema,schema.$defs??{});
 const nextSchema=auditSchema(s,g?.urls??c.consultedSourceCatalog.map(s=>s.url),keys,c.searched.webByStory,g?.citationScopes??c.citationScopes);
 const before={evidence:bytes(c.searched),material:bytes(oldMaterial),schema:bytes(oldSchema)},after={evidence:bytes(p.searched),material:bytes(p.material),schema:bytes(nextSchema)};
 const sum=(v:typeof before)=>v.evidence+v.material+v.schema,oldBytes=sum(before),newBytes=sum(after);
 return {batch:index,kind:global?'global':'story',keys,before,after,oldBytes,newBytes,reductionPercent:100*(1-newBytes/oldBytes)};
});
const sum=(key:'oldBytes'|'newBytes',kind?:string)=>rows.filter(r=>!kind||r.kind===kind).reduce((n,r)=>n+r[key],0);
const actualFacts=capture.provider.filter(p=>p.operation==='tg_independent_audit');
const realPreFactsInput=capture.provider.filter(p=>p.operation!=='tg_independent_audit').reduce((n,r)=>n+r.inputTokens,0);
const ratios=actualFacts.map(p=>p.inputTokens/(p.requestBytes.input+p.requestBytes.instructions+p.requestBytes.schema));
// Projection, not tokenization: observed provider input/UTF8-byte ratios, rounded
// outward and widened. Include unchanged instructions and 4KB/batch allowance
// for fixed request wording/tags. Global wording is shorter than that allowance.
const range={low:.30,high:.42},perBatchOverhead=actualFacts[0].requestBytes.instructions+4000;
const projectedFactInput={low:Math.ceil((sum('newBytes')+rows.length*perBatchOverhead)*range.low),high:Math.ceil((sum('newBytes')+rows.length*perBatchOverhead)*range.high)};
const b=capture.provider.find(p=>p.operation==='tg_script_review_b')!,fresh=capture.provider.find(p=>p.operation==='tg_freshness_audit')!;
const finalEightSearches=capture.provider.filter(p=>p.operation==='tg_web_evidence').slice(-r.stories.length);
const facts=r.stories.flatMap(story=>story.facts.map(f=>f.text));
const spoken=s.sentences.filter(c=>!['intro','outro'].includes(c.storyId));
const result={version:1,provenance:capture.provenance,limitations:[
 'Reconstructed A evidence uses preserved prewriter briefs, not the unsaved final verification briefs. Same frozen claims/source excerpts on both sides; byte deltas are an offline structural comparison, not exact old/new provider requests.',
 'Global proof explanations are synthetic maximum-length transport placeholders. No editorial verdict is fabricated or applied.',
 'Token ranges are estimates from observed request-byte ratios, not measured usage or certified monetary savings.',
 'No new paid call. Existing first-run duration is the only real timing measurement; global checks now wait for story results, so runtime must be remeasured.'
],targets:auditTargets(s).length,batches:rows.length,rows,
 totals:{beforeBytes:sum('oldBytes'),afterBytes:sum('newBytes'),reductionPercent:100*(1-sum('newBytes')/sum('oldBytes')),storyBeforeBytes:sum('oldBytes','story'),storyAfterBytes:sum('newBytes','story'),globalBeforeBytes:sum('oldBytes','global'),globalAfterBytes:sum('newBytes','global')},
 real:{preFactInput:realPreFactsInput,executedFactInput:actualFacts.reduce((n,p)=>n+p.inputTokens,0),executedFactCalls:actualFacts.length,totalInput:capture.provider.reduce((n,p)=>n+p.inputTokens,0),webProviderCalls:capture.provider.filter(p=>p.operation==='tg_web_evidence').length,webToolInvocations:capture.provider.reduce((n,p)=>n+(p.webSearchCalls??0),0),observedFactTokenByteRatios:ratios},
 searchReuse:{selectedStories:r.stories.length,exactSpokenClausesMatchingResearchFacts:spoken.filter(c=>facts.includes(c.text)).length,spokenClauses:spoken.length,researchBriefsLackExactQueryReceipts:true,demonstrablyAvoidableWebCallsInRecordedRun:0,finalSearchInput:finalEightSearches.reduce((n,p)=>n+p.inputTokens,0),finalSearchTools:finalEightSearches.reduce((n,p)=>n+(p.webSearchCalls??0),0)},
 projection:{tokenPerByteRange:range,perBatchFixedByteAllowance:perBatchOverhead,factInput:projectedFactInput,firstCompletePassInput:{low:realPreFactsInput+projectedFactInput.low,high:realPreFactsInput+projectedFactInput.high},oneCorrectionNoNewSearchesInput:{low:realPreFactsInput+2*projectedFactInput.low+b.inputTokens+fresh.inputTokens+15000,high:realPreFactsInput+2*projectedFactInput.high+b.inputTokens+fresh.inputTokens+35000},patchInputAllowance:{low:15000,high:35000,measured:false},inputBudget:800000,requestBudget:80,modelsEffortUnchanged:true}}
await writeFile('docs/tg/cdaily-audit-budget-measurements-20261028.json',JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({totals:result.totals,real:result.real,searchReuse:result.searchReuse,projection:result.projection},null,2));

}
void main().catch(error=>{console.error(error);process.exitCode=1;});
