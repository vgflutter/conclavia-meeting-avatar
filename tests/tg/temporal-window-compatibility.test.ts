import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {buildSelectionRequest} from '../../src/lib/tg/selection-request';
import {corroborateResearch} from '../../src/lib/tg/agents';
import {sourceReviewContract,type SourceEditorCheck} from '../../src/lib/tg/selection-review';
import {requireFreshCandidates,validateFreshness,VERIFICATION_EVIDENCE_MAX_AGE_MS,STATIC_EVIDENCE_MAX_AGE_MS,NEWS_WINDOW_MS,freshnessIsCurrent} from '../../src/lib/tg/freshness';
import {usableReserves,recoveryState} from '../../src/lib/tg/editorial-recovery';
import {scriptReviewFixture} from './fixtures';
import {writingEvidence} from '../../src/lib/tg/narrative-policy';
import {produceTg} from '../../src/lib/tg/pipeline';
import {requireDailyCoverage,catalogResearchSchema,validateResearch,requireSourcePair,scriptDigest} from '../../src/lib/tg/editorial';
import type {TgJob,TgProduct,TgResearch,TgScript,TgFreshnessCheck,TgPublishedEdition} from '../../src/lib/tg/types';
const now=new Date('2026-11-08T20:35:40.000Z'),hour=3600000;
const product:TgProduct={edition:'it',name:'Fixture Daily',language:'it',seconds:300,presenters:1,editorialProfile:'italia-events-v3',textReviewMode:'manual',productionMode:'full',productionStandard:'cdaily-v1',productionTime:'06:45',publishTime:'08:15',timezone:'Europe/Rome',enabled:true,automatic:true,platforms:[]};
const source=(id:string,domain:string,age:number)=>({id,publisher:domain,url:`https://${domain}/${id}`,title:'Titolo sintetico completo e verificabile',evidence:'Passaggio sintetico che attesta esplicitamente il fatto centrale di questa prova.',publishedAt:new Date(now.getTime()-age*hour).toISOString(),independentGroup:domain});
const script:TgScript={title:'Copione',description:'',sentences:[]};
function fixture(ages=[1,1]):TgResearch{
 return {collectedAt:now.toISOString(),stories:[{id:'news',headline:'Notizia sintetica',importance:90,category:'world',changedSinceYesterday:'Stato attuale sintetico documentato.',whyItMatters:'Conseguenze sintetiche esplicite.',uncertainty:'',sourceIds:['a','b'],facts:[{text:'Fatto sintetico documentato dalle fonti.',sourceIds:['a','b']}]}],sources:[source('a','ansa.it',ages[0]),source('b','rainews.it',ages[1])],searchCalls:0,warnings:[]};
}
const checks=(r:TgResearch):Record<string,SourceEditorCheck>=>Object.fromEntries(r.stories.map(s=>[s.id,{coreSupported:true,coherentSources:true,fresh:true,italyFocus:false,scope:'major-world',decisionReason:'admitted',reason:'',sourceUrls:r.sources.filter(x=>s.sourceIds.includes(x.id)).map(x=>x.url),sources:r.sources.filter(x=>s.sourceIds.includes(x.id))}]));
function decision(r:TgResearch){const c=sourceReviewContract(r,{data:[],sources:[],webByStory:{}},now);return c.validate({checks:Object.fromEntries(r.stories.map(s=>[s.id,{decision:'admit',scope:'major-world',reason:'',evidenceRefs:c.material.candidates.find(v=>v.id===s.id)!.refs}]))}).checks;}
function fresh(r:TgResearch,latest:NonNullable<TgFreshnessCheck['latest']>['status']='current',receipt=now.toISOString()){
 const web=Object.fromEntries(r.stories.map(s=>[s.id,r.sources.filter(x=>s.sourceIds.includes(x.id)).map(x=>x.url)]));
 const c=Object.fromEntries(r.stories.map(s=>[s.id,{status:'new',development:'Stato sintetico del fatto ancora attuale.',eventDate:'2026-11-07',evidence:'Passaggi sintetici attestano lo stato attuale del fatto.',sourceIds:s.sourceIds,webUrls:web[s.id],previousStoryKeys:[],latest:{status:latest,evidence:'Confronto sintetico con gli aggiornamenti realmente recuperati.',webUrls:web[s.id],supersededText:latest==='superseded'?'Fatto sintetico ormai superato.':'',replacementText:latest==='superseded'?'Nuovo fatto sintetico aggiornato.':''}}]));
 return validateFreshness({checks:c},r,script,[],web,now,receipt);
}
const real=JSON.parse(readFileSync(new URL('./fixtures/temporal-tajani-20261108.json',import.meta.url),'utf8')) as {research:TgResearch};
test('real Tajani: original publication dates now satisfy one coherent admission/gate contract',()=>{
 assert.equal(decision(real.research)['tajani-dati'].coherentSources,true);assert.doesNotThrow(()=>requireFreshCandidates(real.research,now,[]));
});
for(const age of [25,48,72])test(`two independent origins at ${age} hours: admission and final source eligibility`,()=>{
 const r=fixture([age,age]);assert.equal(decision(r).news.coherentSources,true);assert.doesNotThrow(()=>requireFreshCandidates(r,now,[]));assert.equal(fresh(r).passed,true);
});
for(const mode of ['expired','future','one-origin','syndicated','unknown-reference'])test(`negative evidence remains rejected: ${mode}`,()=>{
 const r=fixture();
 if(mode==='expired')r.sources[1].publishedAt=new Date(now.getTime()-72*hour-1).toISOString();
 if(mode==='future')r.sources[1].publishedAt=new Date(now.getTime()+hour).toISOString();
 if(mode==='one-origin')r.sources.pop();
 if(mode==='syndicated')r.sources[1].independentGroup=r.sources[0].independentGroup;
 if(mode==='unknown-reference')r.stories[0].sourceIds=['a','unknown'];
 assert.throws(()=>requireFreshCandidates(r,now,[]));assert.throws(()=>requireSourcePair({first:'a',second:mode==='unknown-reference'?'unknown':'b'},r.sources,now,r.stories[0].facts));
});
test('old background neither supplies the second central origin nor invalidates a supported event',()=>{
 const r=fixture();r.sources.push(source('context','quotidiano.net',120));r.stories[0].sourceIds.push('context');assert.doesNotThrow(()=>requireFreshCandidates(r,now,[]));r.sources=r.sources.filter(s=>s.id!=='b');assert.throws(()=>requireFreshCandidates(r,now,[]));
});
test('receipt TTLs and latest-update findings remain strict',()=>{
 assert.equal(VERIFICATION_EVIDENCE_MAX_AGE_MS,300000);assert.equal(STATIC_EVIDENCE_MAX_AGE_MS,1800000);const r=fixture();assert.equal(fresh(r).passed,true);assert.equal(fresh(r,'unverifiable').passed,false);assert.equal(fresh(r,'superseded').passed,false);assert.equal(fresh(r,'current',new Date(now.getTime()-360000).toISOString()).passed,false);
});
test('previous broadcast does not change eligibility; changed copy invalidates the bound result',()=>{
 const r=fixture(),history:TgPublishedEdition[]=[{id:'previous',edition:'it',date:'2026-11-07',publishedAt:'2026-11-07T07:00:00Z',stories:[]}];
 assert.doesNotThrow(()=>requireFreshCandidates(r,now,history));const f=fresh(r),job={research:r,script,audit:{freshness:f}} as Pick<TgJob,'research'|'script'|'audit'>;assert.equal(freshnessIsCurrent(job,now),true);job.script={...script,title:'Copione modificato'};assert.notEqual(scriptDigest(job.script),f.scriptSha256);assert.equal(freshnessIsCurrent(job,now),false);
});
function many(count:number):TgResearch{
 const r=fixture();r.stories=[];r.sources=[];
 for(let i=0;i<count;i++){
  const x=fixture([48,48]),id='item'+i;x.sources.forEach(s=>{s.id=id+s.id;s.url+=id;});
  const story=x.stories[0];story.id=id;story.sourceIds=x.sources.map(s=>s.id);story.facts[0].sourceIds=story.sourceIds;story.facts[0].text+=' '+id;story.changedSinceYesterday+=' '+id;r.stories.push(story);r.sources.push(...x.sources);
 }
 const c=checks(r);for(const v of Object.values(c)){v.italyFocus=true;v.scope='italy';}
 r.selectionReport={version:1,availableEventGroups:count,proposed:[],unassessedReason:'',candidates:r.stories.map(s=>({...s,check:c[s.id],decision:'selected',kind:'editorial',rules:[],reason:''}))};return r;
}
function pool(){const r=many(2);r.sources.filter(s=>r.stories[1].sourceIds.includes(s.id)).forEach(s=>s.publishedAt=new Date(now.getTime()-73*hour).toISOString());return r;}
function reserve(r:TgResearch){
 const extra=many(1),story=extra.stories[0];story.id='reserve';story.changedSinceYesterday='Different reserve current state';story.facts[0].text='Different reserve supported fact';extra.sources.forEach(s=>{s.id='reserve'+s.id;s.url+='reserve';});story.sourceIds=extra.sources.map(s=>s.id);story.facts[0].sourceIds=story.sourceIds;
 const c=checks(extra).reserve;Object.assign(c,{scope:'italy',italyFocus:true});
 const context={storyId:'reserve',brief:'Exact original dated reserve context',sourceUrls:extra.sources.map(s=>s.url)};
 r.reservePool=[{story,sources:extra.sources,check:c,checkedAt:now.toISOString(),context}];return context;
}
async function prewriter(r:TgResearch,options:{product?:TgProduct;recovery?:boolean;finishWriting?:boolean}={}){
 let reached:TgResearch|undefined,called=0;
 const job:TgJob={id:'a'.repeat(24),date:'2026-11-08',edition:'it',product:options.product??product,research:r,state:'writing',assets:[],issues:[],events:[],deliveries:[],attempts:1,revision:0,createdAt:now.toISOString(),updatedAt:now.toISOString()};
 class Reached extends Error{};const forbidden=async():Promise<never>=>{throw Error('Unexpected provider/media operation');};
 try{await produceTg(structuredClone(job),'[]',{now:()=>now,editorialOnly:true,editorialRecovery:options.recovery??true,research:forbidden,verifyPair:options.finishWriting?async(r,s)=>({audit:{passed:false,issues:['Provider simulation: unsupported global factual claim'],scriptSha256:scriptDigest(s),checkedAt:now.toISOString(),checkedFacts:s.sentences.length,evidence:'Synthetic negative factual verdict for checkpoint regression.',sources:[]},scriptReview:scriptReviewFixture(options.product??product,'2026-11-08',r,s,now)}):undefined,write:async v=>{called++;reached=v;if(options.finishWriting)return {...script,sentences:Array.from({length:3},(_,i)=>({text:'Fatto sintetico completo e documentato numero '+i+'.',speaker:0 as const,mood:'attention' as const,intensity:.3,storyId:v.stories[0].id,sourceIds:v.stories[0].sourceIds}))};throw new Reached();},audit:forbidden,reviewScript:forbidden,voice:forbidden,render:forbidden,checkpoint:async(state,data)=>{Object.assign(job,data,{state});}});}catch(e){if(!(e instanceof Reached))throw e;}
 return {job,reached,called};
}
test('before writer: unusable story excluded locally; valid stories preserved',async()=>{
 const x=await prewriter(pool());assert.equal(x.called,1);assert.deepEqual(x.reached!.stories.map(s=>s.id),['item0']);assert.equal(x.job.research!.selectionReport!.candidates.find(s=>s.id==='item1')!.kind,'temporal');assert.deepEqual(x.job.editorialRecovery!.excludedStoryIds,['item1']);
});
test('before writer: previously corroborated eligible reserve promoted without a paid replacement',async()=>{
 const r=pool();reserve(r);const v=await prewriter(r);assert.equal(v.called,1);assert.deepEqual(new Set(v.reached!.stories.map(s=>s.id)),new Set(['item0','reserve']));
});
test('before writer: no usable material stays blocked; no approval manufactured',async()=>{
 const r=pool();r.stories=r.stories.slice(1);const v=await prewriter(r);assert.equal(v.called,0);assert.equal(v.job.state,'blocked');assert.equal(v.job.audit,undefined);assert.equal(v.job.scriptReview,undefined);assert.equal(v.job.textApproval,undefined);
});
test('global duplicate registry and missing admission provenance not silently repaired',async()=>{
 for(const mode of ['duplicate','missing-check']){const r=pool();if(mode==='duplicate')r.stories=[r.stories[0],structuredClone(r.stories[0])];else r.selectionReport!.candidates=[];const v=await prewriter(r);assert.equal(v.called,0);assert.equal(v.job.state,'blocked');}
});
test('canonical publication window is 72 hours',()=>assert.equal(NEWS_WINDOW_MS,72*hour));
test('actual request builders render the same publication window without literal placeholders',async t=>{
 const r=fixture([48,48]),selector=buildSelectionRequest(product,now,'[]',undefined,r.sources);assert.match(selector.input,/72-hour publication window/);assert.ok(!selector.input.includes('${CENTRAL_EVIDENCE_HOURS}'));
 const prior={TG_AI_ENABLED:process.env.TG_AI_ENABLED,PODCAST_AI_ENABLED:process.env.PODCAST_AI_ENABLED,OPENAI_API_KEY:process.env.OPENAI_API_KEY,TG_RESEARCH_TRACE_DIR:process.env.TG_RESEARCH_TRACE_DIR};Object.assign(process.env,{TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-offline-only'});delete process.env.TG_RESEARCH_TRACE_DIR;t.after(()=>{for(const[k,v]of Object.entries(prior))if(v===undefined)delete process.env[k];else process.env[k]=v;});
 let calls=0;t.mock.method(globalThis,'fetch',async(_url:Parameters<typeof fetch>[0],init?:RequestInit)=>{calls++;const q=JSON.parse(String(init?.body)) as {input:string};assert.match(q.input,/same 72-hour window/);assert.ok(!q.input.includes('(36h)'));return Response.json({status:'completed',model:'gpt-5.4-mini',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({checks:{news:{decision:'admit',scope:'major-world',reason:'',evidenceRefs:[0,1]}}})}]}]});});
 const v=await corroborateResearch(r,{data:[],sources:[],webByStory:{}},new AbortController().signal,now,product);assert.equal(calls,1);assert.equal(v.research.stories.length,1);assert.doesNotThrow(()=>requireFreshCandidates(v.research,now,[]));
});
test('general provider failure propagates, without local eligibility or approval',async()=>{
 const failure=new Error('Synthetic provider unavailable'),job:TgJob={id:'b'.repeat(24),date:'2026-11-08',edition:'it',product,state:'queued',assets:[],issues:[],events:[],deliveries:[],attempts:1,revision:0,createdAt:now.toISOString(),updatedAt:now.toISOString()};let writes=0;const forbidden=async():Promise<never>=>{throw Error('Unexpected operation');};
 await assert.rejects(produceTg(job,'[]',{now:()=>now,editorialOnly:true,editorialRecovery:true,research:async()=>{throw failure;},write:async()=>{writes++;throw Error('Unexpected writer');},audit:forbidden,reviewScript:forbidden,voice:forbidden,render:forbidden,checkpoint:async(state,data)=>{Object.assign(job,data,{state});}}),failure);assert.equal(writes,0);assert.equal(job.textApproval,undefined);assert.notEqual(job.state,'editorial_ready');
});
const profiles:{name:string;product:TgProduct;minimum:number}[]=[
 {name:'legacy-short',product:{...product,seconds:180,productionStandard:undefined,editorialProfile:undefined},minimum:3},
 {name:'legacy-240',product:{...product,seconds:240,productionStandard:undefined,editorialProfile:undefined},minimum:4},
 {name:'legacy-300',product:{...product,productionStandard:undefined,editorialProfile:undefined},minimum:5},
 {name:'cdaily-v1-original',product:{...product,editorialProfile:undefined},minimum:5},
 {name:'italia-morning-v2',product:{...product,editorialProfile:'italia-morning-v2'},minimum:3},
 {name:'italia-events-v3',product,minimum:1},
];
for(const profile of profiles)test(profile.name+': 72h sources work without changing legacy coverage',async()=>{
 const r=many(profile.minimum);assert.doesNotThrow(()=>requireFreshCandidates(r,now,[]));assert.doesNotThrow(()=>requireDailyCoverage(profile.product,r));
 if(profile.name==='legacy-short')assert.doesNotThrow(()=>requireDailyCoverage(profile.product,{stories:[]}));else assert.throws(()=>requireDailyCoverage(profile.product,{stories:r.stories.slice(1)}));
 assert.doesNotThrow(()=>validateResearch(r,new Set(r.sources.map(s=>s.url)),now,undefined,{candidatePool:true,allowPartial:true}));assert.doesNotThrow(()=>catalogResearchSchema(r.sources,now));assert.equal(fresh(r).passed,true);const v=await prewriter(r,{product:profile.product});assert.equal(v.called,1);
});
test('legacy strict source pair preserves the 72h boundary and provenance',()=>{
 const r=fixture([72,72]);assert.deepEqual(requireSourcePair({first:'a',second:'b'},r.sources,now,r.stories[0].facts),['a','b']);r.sources[1].publishedAt=new Date(now.getTime()-72*hour-1).toISOString();assert.throws(()=>requireSourcePair({first:'a',second:'b'},r.sources,now,r.stories[0].facts));
});
test('legacy recovery preserves domestic composition and the original reserve context',async()=>{
 const r=pool(),context=reserve(r),x=await prewriter(r,{product:{...profiles[4].product,editorialProfile:'italia-events-v3'}});assert.equal(x.called,1);assert.deepEqual(writingEvidence(x.reached!).retrievedContext,[context]);
 const domestic=many(3);domestic.sources.filter(s=>domestic.stories[0].sourceIds.includes(s.id)).forEach(s=>s.publishedAt=new Date(now.getTime()-73*hour).toISOString());reserve(domestic);const legacy=await prewriter(domestic,{product:profiles[4].product});assert.equal(legacy.called,1);assert.equal(legacy.reached!.stories.length,3);
});
test('legacy workshop without recovery retains its explicit stop',async()=>{
 const v=await prewriter(pool(),{recovery:false});assert.equal(v.called,0);assert.equal(v.job.state,'blocked');
});
test('duplicate IDs stay global even when both duplicate rows are expired',async()=>{
 const r=pool();r.stories=[r.stories[1],structuredClone(r.stories[1])];const x=await prewriter(r);assert.equal(x.called,0);assert.equal(x.job.state,'blocked');
});
test('expired reserve judgment is not extended by the publication window',()=>{
 const r=many(1);reserve(r);r.reservePool![0].checkedAt=new Date(now.getTime()-31*60000).toISOString();assert.deepEqual(usableReserves(r,recoveryState({} as TgJob),now),[]);
});
test('saved negative, unbound and expired legacy verdicts cannot become positive',()=>{
 const r=fixture(),review=fresh(r),base={research:r,script,audit:{freshness:review}} as Pick<TgJob,'research'|'script'|'audit'>;
 for(const mutate of [(j:typeof base)=>{j.audit!.freshness!.passed=false;},(j:typeof base)=>{j.audit!.freshness!.issues=['Original negative'];},(j:typeof base)=>{j.audit!.freshness!.scriptSha256='';},(j:typeof base)=>{j.audit!.freshness!.checkedAt=new Date(now.getTime()-hour).toISOString();}]){const j=structuredClone(base);mutate(j);assert.equal(freshnessIsCurrent(j,now),false);}
});

test('real checkpoint semantics preserve local exclusions through the following blocked script phase',async()=>{
 const v=await prewriter(pool(),{finishWriting:true});assert.equal(v.called,1);assert.equal(v.job.state,'blocked');assert.deepEqual(v.job.editorialRecovery!.excludedStoryIds,['item1']);assert.ok(v.job.editorialRecovery!.decisions.some(d=>d.action==='story-excluded'&&d.storyId==='item1'));
});
test('promoting a reserve cannot silently overwrite a different registered source with the same ID',async()=>{
 const r=pool();reserve(r);const q=r.reservePool![0],oldId=q.sources[0].id,collisionId=r.sources[0].id;
 q.sources[0].id=collisionId;q.story.sourceIds=q.story.sourceIds.map(id=>id===oldId?collisionId:id);q.story.facts.forEach(f=>f.sourceIds=f.sourceIds.map(id=>id===oldId?collisionId:id));
 await assert.rejects(prewriter(r),/Collisione fra ID/);
});
