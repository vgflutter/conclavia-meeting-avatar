import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {citedEvidenceSources,WEB_EVIDENCE_SCHEMA} from '../../src/lib/tg/evidence-relevance';
import {searchJson} from '../../src/lib/tg/agents';
import {auditCitationScopes} from '../../src/lib/tg/audit-context';
import {auditSchema,auditTargets,validateAudit} from '../../src/lib/tg/editorial';
import {reviewFixture} from './fixtures';
import {withProviderTelemetry,type ProviderObservation} from '../../src/lib/podcast/provider-telemetry';
import {editorialConsumptionGuard} from '../../src/lib/tg/consumption';
const links=[{url:'https://www.ansa.it/event?item=1',title:'Event report'},
 {url:'https://www.ansa.it/event-extra?item=1',title:'Different event'},
 {url:'https://www.rainews.it/context',title:'Relevant background'},
 {url:'https://www.ansa.it/navigation',title:'Navigation'}];
test('actual single Comasco probe: specific supplied article opened first; only observed citations survive, no editorial verdict inferred',async t=>{
 const fixture=JSON.parse(readFileSync(new URL('./fixtures/search-strategy-live-20261101.json',import.meta.url),'utf8'));
 const old={TG_AI_ENABLED:process.env.TG_AI_ENABLED,OPENAI_API_KEY:process.env.OPENAI_API_KEY,TG_RESEARCH_TRACE_DIR:process.env.TG_RESEARCH_TRACE_DIR};
 Object.assign(process.env,{TG_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-never-sent'});delete process.env.TG_RESEARCH_TRACE_DIR;
 t.after(()=>{for(const[k,v]of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;});
 const actions=fixture.payload.output.filter((x:{type:string})=>x.type==='web_search_call');assert.equal(actions.length,2);assert.equal(actions[0].action.type,'open_page');assert.ok(fixture.originalSourceCandidates.some((s:{url:string})=>s.url===actions[0].action.url));assert.equal(actions[1].action.type,'search');
 let calls=0;const result=await searchJson(WEB_EVIDENCE_SCHEMA,'Offline replay of the actual saved response',new AbortController().signal,async()=>{calls++;return Response.json(fixture.payload);},3,1,'cited');
 assert.equal(calls,1);assert.deepEqual(result.sources.map(s=>s.url),fixture.acceptedSourceUrls);assert.equal(result.sources.length,1);
 const message=fixture.payload.output.find((x:{type:string})=>x.type==='message');const declared=JSON.parse(message.content[0].text);
 assert.equal(declared.sources.length,4,'Three declared URLs without provider references are NOT promoted automatically');
 assert.ok(declared.sources[0].evidence.includes('ordinanza di custodia cautelare'));
 const retained=result.sources[0] as {evidence?:string;publishedAt?:string};
 assert.deepEqual(retained.evidence,declared.sources[0].evidence);assert.equal(retained.publishedAt,declared.sources[0].publishedAt,'No invented timestamp repair or new freshness approval');
});
test('only actually cited retrieved URLs survive, including contrary evidence and precise tracking aliases',()=>{
 const brief='Reported fact [report](https://www.ansa.it/event?item=1&utm_source=search). Conflicting background: https://www.rainews.it/context.';
 assert.deepEqual(citedEvidenceSources(brief,links),[links[0],links[2]]);
 assert.deepEqual(citedEvidenceSources('No URL in text',links,[links[2]]),[links[2]]);
 assert.deepEqual(citedEvidenceSources('`https://www.rainews.it/context`',links),[links[2]]);
 assert.deepEqual(citedEvidenceSources('https://www.ansa.it/event?item=2 https://www.ansa.it/not-retrieved',links),[]);
 assert.deepEqual(citedEvidenceSources('https://www.ansa.it/event-extra?item=1',links),[links[1]],'Prefix matching must not associate different articles');
});
test('real search adapter excludes unused search hits and fails when none were cited; original discovery mode remains available',async()=>{
 const saved={TG_AI_ENABLED:process.env.TG_AI_ENABLED,OPENAI_API_KEY:process.env.OPENAI_API_KEY};Object.assign(process.env,{TG_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-only'});
 let text='Evidence [source](https://www.ansa.it/event?item=1)';
 const fetcher=async()=>Response.json({status:'completed',output:[{type:'web_search_call',action:{sources:links}},{type:'message',content:[{type:'output_text',text}]}]});
 try{
  const result=await searchJson(undefined,'Synthetic lookup',new AbortController().signal,fetcher,3,1,'cited');assert.deepEqual(result.sources,[links[0]]);
  text='No actual citation';await assert.rejects(searchJson(undefined,'Synthetic lookup',new AbortController().signal,fetcher,3,1,'cited'),/priva di fonti/);
  assert.deepEqual((await searchJson(undefined,'Synthetic lookup',new AbortController().signal,fetcher)).sources,links);
 }finally{for(const k of Object.keys(saved) as (keyof typeof saved)[]){if(saved[k]===undefined)delete process.env[k];else process.env[k]=saved[k];}}
});
for(const mode of ['structured','unretrieved','brief','annotation','opened','opened-uncited','opened-other','found','found-uncited','found-other'] as const)test(`structured search citations: ${mode}`,async t=>{
 const keys=['TG_AI_ENABLED','OPENAI_API_KEY','TG_RESEARCH_TRACE_DIR'] as const,old=keys.map(k=>process.env[k]);
 Object.assign(process.env,{TG_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-only'});delete process.env.TG_RESEARCH_TRACE_DIR;
 t.after(()=>keys.forEach((k,i)=>old[i]===undefined?delete process.env[k]:process.env[k]=old[i]));
 const metadata={...links[0],publisher:'ANSA',publishedAt:'2026-10-31T07:00:00Z',independentGroup:'https://www.ansa.it/',evidence:'Synthetic pertinent passage with original publication and reporting attribution.'};
 const unknown={...metadata,url:'https://www.ansa.it/not-returned-by-provider'};
 const data={brief:mode==='brief'?`Evidence [source](${links[0].url})`:'Evidence without inline URLs.',sources:mode==='structured'?[metadata,unknown]:mode==='unretrieved'?[unknown]:mode==='opened'||mode==='opened-other'||mode==='found'||mode==='found-other'?[metadata]:[]};
 let calls=0;
 const fetcher=async()=>{calls++;return Response.json({status:'completed',output:[
  {type:'web_search_call',action:mode.startsWith('opened')||mode.startsWith('found')?{type:mode.startsWith('found')?'find_in_page':'open_page',url:mode.endsWith('-other')?links[1].url:links[0].url}:{sources:mode==='annotation'?[links[1]]:links}},
  {type:'message',content:[{type:'output_text',text:JSON.stringify(data),annotations:mode==='annotation'?[{type:'url_citation',...links[0]}]:[]}]},
 ]});};
 const run=()=>searchJson(WEB_EVIDENCE_SCHEMA,'Synthetic lookup',new AbortController().signal,fetcher,3,1,'cited');
 if(mode==='unretrieved'||mode.endsWith('-uncited')||mode.endsWith('-other'))await assert.rejects(run(),/priva di fonti/,'Consulting a page alone or declaring an unobserved URL cannot qualify');
 else{
  const result=await run();assert.equal(result.data,data.brief);
  assert.deepEqual(result.sources,mode==='structured'||mode==='opened'||mode==='found'?[metadata]:[links[0]],'Keep only explicitly cited provider URLs, preserving structured metadata');
 }
 assert.equal(calls,1,'No retry or additional provider operation');
});
test('insufficient citations still fail after reported web usage releases the prudent reservation',async t=>{
 const keys=['TG_AI_ENABLED','OPENAI_API_KEY','TG_RESEARCH_TRACE_DIR'] as const,old=keys.map(k=>process.env[k]);
 Object.assign(process.env,{TG_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-only'});delete process.env.TG_RESEARCH_TRACE_DIR;
 t.after(()=>keys.forEach((k,i)=>old[i]===undefined?delete process.env[k]:process.env[k]=old[i]));
 const guard=editorialConsumptionGuard([]),events:ProviderObservation[]=[];let calls=0;
 const fetcher=async()=>{calls++;assert.ok(guard.snapshot().pendingInputReservation>128000);return Response.json({status:'completed',model:'gpt-5.4-mini',usage:{input_tokens:12345,output_tokens:500,input_tokens_details:{cached_tokens:4000}},output:[{type:'web_search_call',action:{sources:[links[0]]}},{type:'message',content:[{type:'output_text',text:'Only one cited source https://www.ansa.it/event?item=1'}]}]});};
 await assert.rejects(withProviderTelemetry(async e=>{events.push(e);guard.record(e);},()=>searchJson(undefined,'Synthetic lookup',new AbortController().signal,fetcher,3,2,'cited'),guard.before),/priva di fonti/);
 assert.equal(calls,1);assert.equal(events.length,1);assert.equal(events[0].inputTokens,12345);assert.equal(events[0].cachedInputTokens,4000);assert.equal(events[0].webSearchCalls,1);
 const accounting=guard.snapshot();assert.equal(accounting.requests,1);assert.equal(accounting.knownInputTokens,12345);assert.equal(accounting.knownOutputTokens,500);
 assert.equal(accounting.pendingInputReservation,0);assert.equal(accounting.pendingOutputReservation,0);assert.equal(accounting.unknownInputReservation,0);assert.equal(accounting.unknownOutputReservation,0);
 const resumed=editorialConsumptionGuard(events.map(e=>({kind:'provider',...e}))).snapshot();assert.equal(resumed.knownInputTokens,12345);assert.equal(resumed.unknownInputReservation,0);
});
test('a citation for another story cannot support a target even when it was actually retrieved',()=>{
 const j=reviewFixture(),r=j.research!,s=j.script!,citations=r.sources.map(({url,title})=>({url,title}));
 const webByStory=Object.fromEntries(r.stories.map(story=>[story.id,r.sources.filter(x=>story.sourceIds.includes(x.id)).map(x=>x.url)]));
 const scope=auditCitationScopes(r,s,{data:[],sources:citations,webByStory});
 const schema=auditSchema(s,citations.map(c=>c.url),undefined,webByStory,scope);
 const properties=schema.properties.checks as {properties:Record<string,{properties:{sourceUrls:{items:{$ref:string}}}}>};
 const name=properties.properties.sentence_0.properties.sourceUrls.items.$ref.split('/').at(-1)!;
 assert.deepEqual((schema.$defs![name] as {enum:string[]}).enum,scope.sentence_0);
 const checks=Object.fromEntries(auditTargets(s).map(target=>[target.key,{status:'supported',evidence:'Riscontro pertinente nel documento associato alla stessa notizia.',sourceUrls:[scope[target.key][0]]}]));
 assert.equal(validateAudit({issues:[],checks},s,citations,new Date(),scope).passed,true);
 checks.sentence_0.sourceUrls.push(r.sources[1].url);
 const result=validateAudit({issues:[],checks},s,citations,new Date(),scope);
 assert.equal(result.passed,false);assert.equal(result.checks?.find(c=>c.key==='sentence_0')?.status,'unverifiable');
 assert.ok(!result.checks?.find(c=>c.key==='sentence_0')?.sourceUrls.includes(r.sources[1].url));
});
test('the report catalog contains only sources attached to actual checked claims, including negative checks',()=>{
 const j=reviewFixture(),s=j.script!,citations=j.research!.sources.map(({url,title})=>({url,title}));
 const checks=Object.fromEntries(auditTargets(s).map(t=>[t.key,{status:'supported',evidence:'Riscontro presente nel testo della fonte effettivamente pertinente.',sourceUrls:[citations[0].url]}]));
 checks.sentence_1={status:'unsupported',evidence:'Il documento contraddice esplicitamente il dato dichiarato.',sourceUrls:[citations[1].url]};
 const audit=validateAudit({issues:[],checks},s,citations,new Date());
 assert.deepEqual(audit.sources,citations.slice(0,2));
 assert.ok(audit.checks!.find(c=>c.key==='sentence_1')!.sourceUrls.every(url=>citations.some(c=>c.url===url)));
});

test('registered calls to action need no news citation; an explicitly sourced factual outro still does',()=>{
 const j=reviewFixture(),s=j.script!;
 s.sentences.push({text:'Segui Conclavia Daily.',storyId:'outro',sourceIds:[],speaker:0,mood:'agreement',intensity:.3});
 s.sentences.push({...s.sentences[0],storyId:'outro'});
 const normal=`sentence_${s.sentences.length-2}`,factual=`sentence_${s.sentences.length-1}`;
 assert.equal(auditTargets(s).find(t=>t.key===normal)!.factual,false);
 assert.equal(auditTargets(s).find(t=>t.key===factual)!.factual,true);
 const citations=j.research!.sources.map(({url,title})=>({url,title}));
 const checks=Object.fromEntries(auditTargets(s).map(t=>[t.key,{status:'supported',evidence:'',sourceUrls:t.factual?[citations[0].url]:[]}]));
 assert.equal(validateAudit({checks,issues:[]},s,citations,new Date()).passed,true);
 checks[factual].sourceUrls=[];
 const rejected=validateAudit({checks,issues:[]},s,citations,new Date());
 assert.equal(rejected.checks!.find(c=>c.key===normal)!.status,'supported');
 assert.equal(rejected.checks!.find(c=>c.key===factual)!.status,'unverifiable');
});
