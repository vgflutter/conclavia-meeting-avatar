import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test,type TestContext} from 'node:test';
import {reviewFixture} from './fixtures';
import {retrieveAuditEvidence,corroborateResearch,judgeEdition,reviewEditionScript} from '../../src/lib/tg/agents';
import {sourceReviewContract,applySourceEditorReview} from '../../src/lib/tg/selection-review';
import {candidateKey,mergeCoverageCandidates} from '../../src/lib/tg/coverage-recovery';
import {dossierStory} from '../../src/lib/tg/evidence-cache';
import {requireFreshCandidates,researchDigest,freshnessIsCurrent} from '../../src/lib/tg/freshness';
import {scriptDigest} from '../../src/lib/tg/editorial';
import {produceTg} from '../../src/lib/tg/pipeline';
import {verifyEditorialPair} from '../../src/lib/tg/verification-pair';
import {independentGroup,independentOrigins,publicSourceUrl} from '../../src/lib/tg/sources';
import type {TgResearch,TgJob,TgScript} from '../../src/lib/tg/types';
import type {TgAuditEvidence} from '../../src/lib/tg/evidence-cache';

const now=new Date('2026-10-31T08:00:00.000Z'),published='2026-10-31T07:20:00.000Z';
test('the official PNE report and the AGENAS site share a reporting origin',()=>{
 const report='https://pne.agenas.it/assets/documentation/report/agenas_pne_report_2026.pdf';
 const agency='https://www.agenas.gov.it/aree-tematiche/comunicazione/comunicati-stampa';
 assert.equal(publicSourceUrl(report),report);
 assert.equal(independentGroup(report),independentGroup(agency));
 assert.equal(independentOrigins({url:report,independentGroup:'report'},{url:agency,independentGroup:'website'}),false);
});
type Mode='rss'|'web'|'wire'|'syndicated-rss';
function setup(t:TestContext,mode:Mode){
 t.mock.timers.enable({apis:['Date'],now:now.getTime()});
 const env={TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-never-sent',PODCAST_OPENAI_MODEL:'gpt-5.4-mini',TG_RESEARCH_MODEL:'gpt-5.4-mini',TG_RESEARCH_TRACE_DIR:undefined};
 const old=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
 for(const[k,v]of Object.entries(env))if(v===undefined)delete process.env[k];else process.env[k]=v;
 t.after(()=>{for(const[k,v]of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;});
 const job=reviewFixture(now);job.product={...job.product,editorialProfile:'italia-events-v3',productionStandard:'cdaily-v1',seconds:300,textReviewMode:'manual',productionMode:'editorial'};
 job.state='researching';job.assets=[];delete job.audit;delete job.scriptReview;
 const research=structuredClone(job.research!),script=structuredClone(job.script!);delete job.research;delete job.script;
 for(const story of research.stories){
  story.facts=script.sentences.filter(s=>s.storyId===story.id).map(s=>({text:s.text,sourceIds:[...story.sourceIds]}));
  for(const id of story.sourceIds){const s=research.sources.find(s=>s.id===id)!;s.publishedAt=published;s.evidence=`Published ${published}. Original reporting ${s.independentGroup}. ${story.facts.map(f=>f.text).join(' ')}`;}
 }
 const body=research.sources.find(s=>s.id==='source-3')!.evidence;
 const web={url:'https://www.bbc.com/news/source-contract',title:'Articolo indipendente di prova',publisher:'BBC',publishedAt:published,independentGroup:mode==='wire'?'https://www.ansa.it/':'https://www.bbc.com/',evidence:body.replace('Original reporting bbc.',`Original reporting ${mode==='wire'?'ANSA (syndicated copy)':'BBC, independent report'}.`)};
 if(mode!=='rss'){
  research.sources=research.sources.filter(s=>s.id!=='source-3');research.stories[0].sourceIds=['source-0'];research.stories[0].facts.forEach(f=>f.sourceIds=['source-0']);
  script.sentences.filter(s=>s.storyId==='story-0').forEach(s=>s.sourceIds=['source-0']);
 }
 if(mode==='syndicated-rss'){
  research.sources[0].url='https://www.rainews.it/source-contract-copy';research.sources[0].independentGroup='rai';
 }
 let webCalls=0,corroborations=0,aCalls=0,bCalls=0;let altered=false;
 t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
  assert.equal(String(url),'https://api.openai.com/v1/responses','No other provider or real network destination');
  const q=JSON.parse(String(init?.body));
  const response=(data:unknown)=>Response.json({status:'completed',model:q.model,output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(data)}]}]});
  if(q.tools){
   assert.equal(q.model,'gpt-5.4-mini');
   webCalls++;const id=research.stories.find(s=>q.input.includes(`"storyId":"${s.id}"`))!.id;
   assert.equal(q.text?.format?.name,'conclavia_tg');
   const rss=research.sources.filter(s=>research.stories.find(v=>v.id===id)!.sourceIds.includes(s.id));
   const sources=id==='story-0'&&mode!=='rss'?[...rss,web]:rss;
   const links=sources.map(({url,title})=>({url,title})),brief=sources.map(s=>`${s.evidence} [Source](${s.url})`).join('\n');
   const metadata=id==='story-0'&&mode!=='rss'?[...(mode==='syndicated-rss'?[{...rss[0],independentGroup:'https://www.ansa.it/'}]:[]),web]:[];
   return Response.json({status:'completed',model:q.model,output:[{type:'web_search_call',action:{sources:links}},{type:'message',content:[{type:'output_text',text:JSON.stringify({brief,sources:metadata}),annotations:links.map(s=>({type:'url_citation',...s}))}]}]});
  }
  if(q.text.format.name==='tg_research_corroboration'){
   corroborations++;assert.match(q.instructions,/Build each Daily as a standalone edition/u);
   assert.match(q.input,/ongoing consequential event need not have changed since yesterday/u);
   assert.doesNotMatch(q.input,/concrete development in the last 24h|Old dates are background only/u);
   const m=JSON.parse(q.input.split('<untrusted_evidence>')[1].split('</untrusted_evidence>')[0]);
   return response({checks:Object.fromEntries(m.candidates.map((s:{id:string;refs:number[];evidence:{refs:number[]}[]})=>{
    const refs=[...new Set([...s.refs,...s.evidence.flatMap(d=>d.refs)])];
    // Adversarial admit in wire mode: the actual local origin check must reject it.
    return [s.id,{decision:'admit',scope:'italy',reason:s.id==='story-0'?'Contesto da qualificare.':'',evidenceRefs:refs.slice(0,2)}];
   }))});
  }
  if(q.text.format.name==='tg_script_review_b'){
   assert.equal(q.model,'gpt-6.1-sol');assert.equal(q.reasoning.effort,'low');
   bCalls++;assert.ok(!q.input.includes('corroboratedSources'),'B receives no source-editor/A verdict');
   const s=JSON.parse(q.input).script;
   return response({reviewedSentenceCount:s.sentences.length,summary:'Controlled fixture: all clauses are clear and impartial.',findings:[]});
  }
  assert.equal(q.text.format.name,'tg_freshness_audit');assert.equal(q.model,'gpt-5.4');aCalls++;
  assert.match(q.instructions,/RSS or explicitly corroborated web articles/u);
  const material=JSON.parse(q.input.split('<untrusted_current_material>')[1].split('</untrusted_current_material>')[0]),r=material.research as TgResearch,s=material.script as TgScript;
  const refs=material.evidenceReferences as Record<string,{url:string;webFor:string[]}>;
  if(mode!=='rss'){
   const webId=r.sources.find(v=>v.id.startsWith('web_'))!.id;
   assert.ok(JSON.stringify(q.text.format.schema.properties.freshness.properties.checks.properties['story-0'].properties.sourcePair).includes(webId),'Actual A schema accepts the corroborated web ID');
  }
  const checks=Object.fromEntries(Object.keys(q.text.format.schema.properties.checks.properties).map(key=>{
   const sentence=key.startsWith('sentence_')?s.sentences[Number(key.slice(9))]:undefined,id=sentence?.storyId??r.stories[0].id;
   const sources=r.sources.filter(source=>r.stories.find(v=>v.id===id)!.sourceIds.includes(source.id));
   const supported=!sentence||sources.filter(source=>source.evidence.includes(sentence.text)).some(a=>sources.some(b=>b.evidence.includes(sentence.text)&&independentOrigins(a,b)));
   if(!supported)altered=true;
   const evidenceIds=Object.entries(refs).filter(([,v])=>v.webFor.includes(id)).slice(0,2).map(([id])=>id);
   return [key,{status:supported?'supported':'unsupported',evidence:supported?'':`«${sentence!.text}» is absent from the actual controlled source passages.`,evidenceIds}];
  }));
  const freshness=Object.fromEntries(r.stories.map(story=>{
   const eligible=r.sources.filter(v=>story.sourceIds.includes(v.id)),a=eligible[0],b=eligible.find(v=>independentOrigins(a,v))!;assert.ok(b);
   const webUrls=Object.entries(refs).filter(([,v])=>v.webFor.includes(story.id)).map(([id])=>id);
   return [story.id,{status:'new',eventDate:'2026-10-31',development:story.changedSinceYesterday,evidence:'Controlled dated original passages establish the development and its chronology.',sourcePair:{first:a.id,second:b.id},sourceIds:[a.id,b.id],webUrls,previousStoryKeys:[],latest:{status:'current',evidence:'The current controlled evidence retains the same facts and no superseding development.',webUrls,supersededText:'',replacementText:''}}];
  }));
  return response({checks,issues:[],freshness:{checks:freshness},researchRequired:[]});
 });
 return {job,research,script,web,counts:()=>({webCalls,corroborations,aCalls,bCalls,altered})};
}

for(const mode of ['rss','web','syndicated-rss'] as const)test(`${mode}: actual source adapter, independent A/B and runner reach the manual gate on the same hash`,async t=>{
 const f=setup(t,mode),signal=new AbortController().signal,original=JSON.stringify(f.research);
 const evidence=await retrieveAuditEvidence(f.research,f.script,signal);
 const review=await corroborateResearch(f.research,evidence,signal,now,f.job.product);
 const accepted=review.research,first=accepted.stories[0],web=accepted.sources.find(s=>s.id.startsWith('web_'));
 assert.equal(review.review.checks['story-0'].reason,'Contesto da qualificare.','A short admission note is not a coverage failure');
 assert.equal(JSON.stringify(f.research),original,'No mutation of the input catalog');
 if(mode!=='rss'){
  assert.ok(web);assert.equal(web.publishedAt,published);assert.notEqual(web.publishedAt,evidence.data[0].retrievedAt);
  assert.equal(web.independentGroup,'bbc');assert.equal(web.url,f.web.url);
  assert.equal(first.facts[0].sourceIds.length,1,'Do not automatically attach a web source to every proposed assertion');
 }else assert.equal(web,undefined);
 assert.equal(candidateKey(first),candidateKey(f.research.stories[0]));
 const merged=mergeCoverageCandidates(accepted,{...f.research,stories:[],sources:[]},[],now);
 assert.equal(merged.stories[0].id,`c_${candidateKey(first).slice(0,24)}`);
 if(mode==='syndicated-rss'){
  assert.equal(accepted.sources.find(s=>s.id==='source-0')!.independentGroup,'ansa');
  const repeated=mergeCoverageCandidates(accepted,{...f.research,stories:[]},[],now);
  assert.equal(repeated.sources.find(s=>s.id==='source-0')!.independentGroup,'ansa');
 }
 requireFreshCandidates(accepted,now,[]);
 const receipt=evidence.data[0].retrieval!;
 assert.equal(dossierStory(accepted.dossier,accepted,first.id,receipt.policySha256,receipt.model,now),evidence.data[0],'Reuse exact original receipt after metadata promotion');
 const stale=new Date(now.getTime()+6*60_000);
 assert.equal(dossierStory(accepted.dossier,accepted,first.id,receipt.policySha256,receipt.model,stale),undefined);
 const corrupt=structuredClone(accepted);corrupt.sources[0].evidence+=' Unrecorded assertion.';
 assert.equal(dossierStory(corrupt.dossier,corrupt,first.id,receipt.policySha256,receipt.model,now),undefined);
 const forgedReceipt=structuredClone(accepted);forgedReceipt.dossier![0].retrieval!.sourceCandidates[0].evidence+=' Unrecorded input.';
 assert.equal(dossierStory(forgedReceipt.dossier,forgedReceipt,first.id,receipt.policySha256,receipt.model,now),undefined);
 let job={...f.job,research:accepted,script:f.script} as TgJob,exported=false;
 const forbidden=async():Promise<never>=>assert.fail('No reselection, writer, patch, media or publication');
 await produceTg(job,'[]',{now:()=>now,editorialOnly:true,research:forbidden,write:forbidden,audit:forbidden,reviewScript:forbidden,voice:forbidden,render:forbidden,
  verifyPair:(r,s)=>verifyEditorialPair(r,s,{evidence:(r,s)=>retrieveAuditEvidence(r,s,signal,undefined,'verification'),audit:(r,s,e)=>judgeEdition(job.product,r,s,e,signal,[],now),review:(r,s,e)=>reviewEditionScript(job.product,job.date,r,s,e,signal,now)}),
  editorialReady:async ready=>{exported=true;assert.ok(ready.audit?.passed&&ready.scriptReview?.passed);assert.equal(ready.audit.scriptSha256,ready.scriptReview.scriptSha256);},
  checkpoint:async(state,data)=>{job={...job,...data,state};},
 });
 assert.equal(job.state,'editorial_ready');assert.ok(exported);assert.equal(job.textApproval,undefined);assert.equal(job.manifest,undefined);
 assert.equal(job.audit!.scriptSha256,scriptDigest(job.script!));assert.equal(job.audit!.freshness!.researchSha256,researchDigest(job.research!));
 assert.ok(freshnessIsCurrent(job,now,[]));assert.deepEqual(f.counts(),{webCalls:3,corroborations:1,aCalls:1,bCalls:1,altered:false},'No repeated research after promotion');
 assert.equal(freshnessIsCurrent({...job,script:{...job.script!,description:'Un nuovo fatto non verificato.'}},now,[]),false);
});

test('two publishers repeating the same agency remain one origin, even with an adversarial admit',async t=>{
 const f=setup(t,'wire'),evidence=await retrieveAuditEvidence(f.research,f.script,new AbortController().signal),before=JSON.stringify(f.research);
 const checked=await corroborateResearch(f.research,evidence,new AbortController().signal,now,f.job.product);
 assert.equal(checked.review.checks['story-0'].coherentSources,false);assert.match(checked.review.checks['story-0'].reason,/1 origini/u);
 assert.ok(!checked.research.stories.some(s=>s.id==='story-0'));assert.ok(!checked.research.sources.some(s=>s.id.startsWith('web_')));
 assert.equal(checked.research.stories.length,2,'Other supported stories are retained');assert.equal(JSON.stringify(f.research),before);
 assert.equal(f.counts().aCalls,0);assert.equal(f.counts().bCalls,0);
 const split=structuredClone(f.research),a=split.sources.find(s=>s.id==='source-0')!;
 split.sources.push({...a,id:'fake-origin',url:a.url+'?copy=2',independentGroup:'bbc'});
 split.stories[0].sourceIds.push('fake-origin');
 assert.throws(()=>requireFreshCandidates(split,now,[]),/indipendenti/u,'Two labels on one publisher do not establish independence');
});

test('unknown publication/authorship, stale/future dates and an uncited source never qualify by being in the dossier',async t=>{
 const f=setup(t,'web'),e=await retrieveAuditEvidence(f.research,f.script,new AbortController().signal);
 for(const change of [{publishedAt:''},{publishedAt:'2026-02-30T12:00:00Z'},{publishedAt:'2026-10-27T00:00:00Z'},{publishedAt:'2026-11-01T00:00:00Z'},{independentGroup:''},{evidence:''}]){
  const evidence=structuredClone(e);Object.assign(evidence.data[0].sources.find(s=>s.url===f.web.url)!,change);
  const c=sourceReviewContract(f.research,evidence,now),checks=Object.fromEntries(c.material.candidates.map(s=>[s.id,{decision:'admit',scope:'italy',reason:'',evidenceRefs:[...new Set([...s.refs,...s.evidence.flatMap(d=>d.refs)])].slice(0,2)}]));
  const result=c.validate({checks});assert.equal(result.checks['story-0'].coherentSources,false,JSON.stringify(change));
  assert.ok(!applySourceEditorReview(f.research,result.checks,f.job.product).sources.some(s=>s.id.startsWith('web_')));
 }
 const c=sourceReviewContract(f.research,e,now),checks=Object.fromEntries(c.material.candidates.map(s=>[s.id,{decision:'admit',scope:'italy',reason:'',evidenceRefs:s.refs.slice(0,2)}]));
 assert.equal(c.validate({checks}).checks['story-0'].coherentSources,false,'Metadata alone never admits an uncited web article');
});

test('a corroborating article can use its documented publication day without an exact clock',()=>{
 const checkedAt=new Date('2026-11-30T11:02:49Z');
 const research=reviewFixture(checkedAt).research!,story=research.stories[0];
 research.stories=[story];
 research.sources=research.sources.filter(source=>source.id===story.sourceIds[0]);
 research.sources[0].publishedAt='2026-11-30T06:44:25.000Z';
 story.sourceIds=research.sources.map(source=>source.id);
 for(const fact of story.facts)fact.sourceIds=story.sourceIds;
 const url='https://en.yna.co.kr/view/AEN20261130003756315';
 const title='Visita di Stato annunciata',publisher='Yonhap News Agency',independentGroup='https://en.yna.co.kr';
 for(const [raw,accepted] of [
  ['2026-11-30T16:53','2026-11-30'],
  ['2026-11-30T16:53+09:00','2026-11-30T16:53+09:00'],
  ['2026-11-30T16:53Z',undefined],
  ['2026-11-27T16:53',undefined],
  ['2026-11-31T16:53',undefined],
  ['2026-11-30T16:61',undefined],
 ] as const){
  const sources=[{url,title,publisher,independentGroup,publishedAt:raw,evidence:'La fonte riferisce l’annuncio della futura visita di Stato, senza confermare l’arrivo.'}];
  const {validate,material}=sourceReviewContract(research,{data:[{storyId:story.id,brief:'Notizia annunciata',sources}],sources,webByStory:{[story.id]:[url]}},checkedAt);
  assert.equal(material.references[1].publishedAt,raw);
  const check=validate({checks:{[story.id]:{decision:'admit',scope:'major-world',reason:'Visita annunciata',evidenceRefs:[0,1]}}}).checks[story.id];
  assert.equal(check.coherentSources,Boolean(accepted),raw);
  assert.equal(check.sources?.find(source=>source.url===url)?.publishedAt,accepted,raw);
 }
});

test('A still rejects unsupported final wording after positive source corroboration, preserving the draft',async t=>{
 const f=setup(t,'web'),signal=new AbortController().signal,e=await retrieveAuditEvidence(f.research,f.script,signal),checked=await corroborateResearch(f.research,e,signal,now,f.job.product);
 const script=structuredClone(f.script);script.sentences[0].text='Il provvedimento è già entrato in vigore e finanzia tutti i progetti.';
 let job={...f.job,research:checked.research,script,editorialRepairs:1} as TgJob;
 const forbidden=async():Promise<never>=>assert.fail('No new writer, research, patch or media');
 await produceTg(job,'[]',{now:()=>now,editorialOnly:true,research:forbidden,write:forbidden,audit:forbidden,reviewScript:forbidden,voice:forbidden,render:forbidden,
  verifyPair:(r,s)=>verifyEditorialPair(r,s,{evidence:(r,s)=>retrieveAuditEvidence(r,s,signal,undefined,'verification'),audit:(r,s,e)=>judgeEdition(job.product,r,s,e,signal,[],now),review:(r,s,e)=>reviewEditionScript(job.product,job.date,r,s,e,signal,now)}),
  editorialReady:forbidden,checkpoint:async(state,data)=>{job={...job,...data,state};},
 });
 assert.equal(job.state,'blocked');assert.equal(job.audit!.passed,false);assert.ok(job.scriptReview!.passed);assert.equal(job.audit!.scriptSha256,scriptDigest(script));assert.deepEqual(job.script,script);assert.ok(f.counts().altered);
});

const originFixture=JSON.parse(readFileSync(new URL('./fixtures/source-origin-20261103.json',import.meta.url),'utf8'));

test('3 November actual response: retain refs 6, 7 and 5 under the current 72h publication window, without changing evidence or the provider verdict',()=>{
 const f=structuredClone(originFixture),before=JSON.stringify(f),id=f.research.stories[0].id;
 const c=sourceReviewContract(f.research,f.evidence,new Date(f.provenance.clock));
 assert.deepEqual(Object.fromEntries(Object.entries(c.material.references).map(([id,{publisherFamily,declaredOrigin,...ref}])=>{void publisherFamily;return [id,{...ref,group:declaredOrigin}];})),f.references,'Exact original reference IDs, URLs, excerpts, dates and declared provenance');
 assert.deepEqual(f.response.checks[id].evidenceRefs,[6,7,5]);
 assert.equal(f.beforeCheck.coherentSources,false);assert.match(f.beforeCheck.reason,/1 origini/u);
 const check=c.validate(f.response).checks[id];
 assert.equal(check.decisionReason,'admitted');assert.equal(check.coherentSources,true);
 assert.deepEqual(check.sourceUrls,f.beforeCheck.sourceUrls,'No appended replacement citations');
 assert.deepEqual(check.sources!.map(s=>s.url),[f.references['6'].url,f.references['7'].url,f.references['5'].url]);
 assert.deepEqual(check.sources!.map(s=>s.independentGroup),['ansa','repubblica.it','ansa']);
 assert.equal(check.sources![1].publishedAt,f.references['7'].publishedAt);
 assert.equal(check.sources![1].evidence,f.references['7'].excerpt);
 assert.ok(check.sources!.some(s=>s.url===f.references['6'].url),'The 37-hour original is now eligible; agency independence still counts ANSA once');
 assert.equal(JSON.stringify(f),before,'No mutation of historical data, clocks or verdicts');
 // This is only the local citation/provenance contract, not a new semantic
 // corroboration, final A/B result or approval of the historical edition.
});

test('bare host, www host and HTTPS homepage identify the same actual reporting publisher',()=>{
 const f=structuredClone(originFixture),id=f.research.stories[0].id;
 for(const declared of ['repubblica.it','www.repubblica.it','REPUBBLICA.IT','https://www.repubblica.it/']){
  const evidence=structuredClone(f.evidence) as TgAuditEvidence;
  evidence.data[0].sources[1].independentGroup=declared;
  const check=sourceReviewContract(f.research,evidence,new Date(f.provenance.clock)).validate(f.response).checks[id];
  assert.equal(check.coherentSources,true,declared);
  assert.deepEqual(check.sources!.map(s=>s.independentGroup),['ansa','repubblica.it','ansa']);
 }
});

test('normalization never admits stale, future, missing or mismatched reporting metadata',()=>{
 const f=structuredClone(originFixture),id=f.research.stories[0].id;
 for(const change of [
  {publishedAt:'2026-10-30T16:10:00Z'}, {publishedAt:'2026-11-04T01:00:00Z'},
  {publishedAt:''}, {evidence:''}, {publisher:''}, {independentGroup:''},
  {independentGroup:'bbc.com'}, {independentGroup:'ansa.it'}, {independentGroup:'unlisted.invalid'},
  {independentGroup:'repubblica.it/path'}, {independentGroup:'//repubblica.it'},
  {independentGroup:'repubblica.it?agency=ansa'}, {independentGroup:'user@repubblica.it'},
 ]){
  const evidence=structuredClone(f.evidence) as TgAuditEvidence;
  Object.assign(evidence.data[0].sources[1],change);
  const check=sourceReviewContract(f.research,evidence,new Date(f.provenance.clock)).validate(f.response).checks[id];
  assert.equal(check.coherentSources,false,JSON.stringify(change));
 }
});

test('absent, unknown or uncited web references cannot become a second origin',()=>{
 const f=structuredClone(originFixture),id=f.research.stories[0].id;
 const evidence=structuredClone(f.evidence) as TgAuditEvidence;evidence.data[0].sources.splice(1,1);
 const missing=sourceReviewContract(f.research,evidence,new Date(f.provenance.clock)).validate(f.response).checks[id];
 assert.equal(missing.coherentSources,false);assert.match(missing.reason,/non pertinenti/u);
 const c=sourceReviewContract(f.research,f.evidence,new Date(f.provenance.clock));
 const unknown=structuredClone(f.response);unknown.checks[id].evidenceRefs=[5,999];
 assert.equal(c.validate(unknown).checks[id].coherentSources,false);
 const uncited=structuredClone(f.response);uncited.checks[id].evidenceRefs=[6,5];
 assert.equal(c.validate(uncited).checks[id].coherentSources,false,'Available Repubblica metadata is not automatically appended');
});

test('an explicitly attributed agency copy still counts once and a negative factual verdict stays negative',()=>{
 const f=structuredClone(originFixture),id=f.research.stories[0].id;
 const evidence=structuredClone(f.evidence) as TgAuditEvidence;
 evidence.data[0].sources[1].independentGroup='https://www.ansa.it/';
 evidence.data[0].sources[1].evidence='ANSA — Ripresa della stessa agenzia, non un resoconto originale indipendente.';
 const wire=sourceReviewContract(f.research,evidence,new Date(f.provenance.clock)).validate(f.response).checks[id];
 assert.equal(wire.coherentSources,false);assert.match(wire.reason,/1 origini/u);
 const rejected=structuredClone(f.response);
 rejected.checks[id]={...rejected.checks[id],decision:'unsupported',reason:'Il fatto centrale non è sostenuto dai passaggi realmente disponibili.'};
 const negative=sourceReviewContract(f.research,f.evidence,new Date(f.provenance.clock)).validate(rejected).checks[id];
 assert.equal(negative.coreSupported,false);assert.equal(negative.decisionReason,'corroboration');
});
