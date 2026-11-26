import assert from 'node:assert/strict';
import {test,type TestContext} from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {dailySummaryIssues,dailyFormIssues,validateScript,scriptDigest,auditTargets,validateAudit,EDITORIAL_POLICY} from '../../src/lib/tg/editorial';
import {patchRequestTargets,applyEditorialPatch} from '../../src/lib/tg/editorial-patch';
import {classifyEditorialFindings} from '../../src/lib/tg/editorial-recovery';
import {produceTg,type TgProductionPorts} from '../../src/lib/tg/pipeline';
import {retrieveAuditEvidence} from '../../src/lib/tg/agents';
import {verificationEvidenceIsCurrent} from '../../src/lib/tg/evidence-cache';
import {DAILY_CONTINUITY_POLICY,DAILY_TIMELINE_POLICY,validateFreshness} from '../../src/lib/tg/freshness';
import {AUDIT_SOURCE_POLICY} from '../../src/lib/tg/evidence-relevance';
import {editorialConsumptionGuard} from '../../src/lib/tg/consumption';
import {observeProvider,withProviderTelemetry,type ProviderObservation} from '../../src/lib/podcast/provider-telemetry';
import {freshnessFixture} from './freshness-fixture';
import {scriptReviewFixture} from './fixtures';
import type {TgJob,TgScript} from '../../src/lib/tg/types';

const capture=JSON.parse(readFileSync(new URL('./fixtures/private-local-recovery-20261028.json',import.meta.url),'utf8')) as {job:TgJob;providerCalls:ProviderObservation[]};
const now=new Date('2026-10-28T16:56:28.832Z');
const description=`Oggi in Italia, economia, sanità e cronaca.
- Manovra 2027 approvata dal Cdm: circa 26 miliardi, con modifiche all’Irpef; rinviato il decreto bollette.
- Siher torna libero: scontro tra governo e magistratura.
- La Camera approva il ddl sulle professioni sanitarie, con la controversa reiscrizione dei sanitari radiati.
- Mattarella interviene su vaccini, disinformazione e accesso alle cure.
- A Torino uno studente aggredisce un docente.
- Il gas europeo supera i cento euro per megawattora.
- Taglio temporaneo delle accise sul diesel fino al 7 novembre.
- Inchiesta sulla morte di Sabrina Gigliotti: il morso di ragno resta presunto.`;
function patch(s:TgScript){return {baseSha256:scriptDigest(s),changes:[
  {target:'sentence_4',before:s.sentences[4].text,after:'Il provvedimento sulle bollette era nell’ordine del giorno insieme alla manovra: il rinvio è emerso con le informazioni diffuse dopo il Consiglio dei ministri.'},
]};}
function mockKeys(t:TestContext){
 const names=['TG_AI_ENABLED','PODCAST_AI_ENABLED','OPENAI_API_KEY','PODCAST_OPENAI_MODEL','TG_RESEARCH_MODEL'] as const,old=names.map(k=>process.env[k]);
 Object.assign(process.env,{TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-only',PODCAST_OPENAI_MODEL:'gpt-5.4',TG_RESEARCH_MODEL:'gpt-5.4'});
 t.after(()=>names.forEach((k,i)=>old[i]===undefined?delete process.env[k]:process.env[k]=old[i]));
}
test('real 179-word summary remains valid under advisory length; formal repair deferral never permits broken source bindings',()=>{
 const j=structuredClone(capture.job),s=j.script!;
 assert.deepEqual(dailySummaryIssues(s),[]);
 const over=structuredClone(s);over.headlines![0].title='x'.repeat(83);
 assert.ok(dailyFormIssues(over).some(i=>i.startsWith('headline_0:')));
 assert.throws(()=>validateScript(over,j.product,j.research!),/82 caratteri/);
 assert.doesNotThrow(()=>validateScript(over,j.product,j.research!,{deferFormRepair:true}));
 over.sentences[4].sourceIds=['invented-source'];
 assert.throws(()=>validateScript(over,j.product,j.research!,{deferFormRepair:true}),/non attribuita/);
 assert.deepEqual(dailySummaryIssues({description}),[]);
 assert.ok(patchRequestTargets(s,['description: oltre 130 parole']).every(t=>t.target==='description'));
 const formal=structuredClone(s);formal.headlines![0].title='x'.repeat(83);
 const repaired=applyEditorialPatch(formal,{baseSha256:scriptDigest(formal),changes:[{target:'headline_0',before:formal.headlines![0].title,after:s.headlines![0].title}]},j.product,j.research!,patchRequestTargets(formal,dailyFormIssues(formal)).map(t=>t.target));
 assert.deepEqual(dailyFormIssues(repaired),[]);assert.deepEqual(repaired.sentences,s.sentences);assert.deepEqual(repaired.headlines,s.headlines);
});
test('actual A sentence is locally repairable while summary length is advisory; truly unscoped or mixed global failures still block',()=>{
 const j=structuredClone(capture.job);j.scriptReview=scriptReviewFixture(j.product,j.date,j.research!,j.script!,now);const before=JSON.stringify(j),findings=classifyEditorialFindings(j);
 assert.ok(findings.some(f=>f.kind==='local-text'&&f.targets.includes('sentence_4')));
 assert.ok(findings.every(f=>f.kind!=='global'));
 const allowed=patchRequestTargets(j.script!,findings.map(f=>`${f.targets.join(', ')}: ${f.reason}`)).map(t=>t.target);
 assert.deepEqual(allowed.sort(),['sentence_4']);
 const final=applyEditorialPatch(j.script!,patch(j.script!),j.product,j.research!,allowed);
 assert.deepEqual(dailyFormIssues(final),[]);
 assert.deepEqual(final.sentences.filter((_,i)=>i!==4),j.script!.sentences.filter((_,i)=>i!==4));
 assert.deepEqual(final.headlines,j.script!.headlines);assert.deepEqual(final.cards,j.script!.cards);
 assert.deepEqual(final.sentences.map(c=>({...c,text:undefined})),j.script!.sentences.map(c=>({...c,text:undefined})));
 assert.equal(JSON.stringify(j),before);
 for(const issue of ['Manca una relazione essenziale tra due eventi','script.description omette una delle otto notizie','The summary is too long and omits an important event']){
  const global=structuredClone(j);global.scriptReview!.passed=false;global.scriptReview!.issues.push(issue);
  assert.ok(classifyEditorialFindings(global).some(f=>f.kind==='global'));
 }
 assert.equal(final.description,j.script!.description,'Length alone does not rewrite the reviewed summary');
});
async function exercise(t:TestContext,failFinal=false){
 const j=structuredClone(capture.job),original=JSON.stringify(capture.job);j.scriptReview=scriptReviewFixture(j.product,j.date,j.research!,j.script!,now);let patches=0,pairs=0;
 const ports:TgProductionPorts={
  now:()=>now,privateEditorial:j.privateEditorial,editorialOnly:true,editorialRecovery:true,maximumEditorialRepairs:failFinal?2:3,
  editorialReady:async ready=>{assert.equal(ready.audit!.passed,true);assert.equal(ready.scriptReview!.passed,true);},
  checkpoint:async(state,data)=>{Object.assign(j,data,{state});},
  research:async()=>assert.fail('No new selection'),write:async()=>assert.fail('No whole-script rewrite'),
  voice:async()=>assert.fail('No speech'),render:async()=>assert.fail('No rendering'),audit:async()=>assert.fail('Use independent pair'),reviewScript:async()=>assert.fail('Use independent pair'),
  patch:async(r,s,issues)=>{patches++;assert.ok(issues.some(i=>i.includes('sentence_4')));assert.ok(!issues.some(i=>i.includes('description')));return applyEditorialPatch(s,patch(s),j.product,r,patchRequestTargets(s,issues).map(t=>t.target));},
  verifyPair:async(r,s)=>{
   pairs++;assert.deepEqual(dailyFormIssues(s),[],'Formal validation and local patch precede any costly A/B');assert.notEqual(s.sentences[4].text,capture.job.script!.sentences[4].text);
   // Simulated independent judgements exercise contracts, not real news approval.
   const checks=Object.fromEntries(auditTargets(s).map(target=>[target.key,{status:failFinal&&target.key==='sentence_4'?'unverifiable':'supported',evidence:'Synthetic offline evidence check, not a factual approval of real reporting.',sourceUrls:[r.sources[0].url]}]));
   const audit=validateAudit({issues:[],checks},s,r.sources.map(v=>({url:v.url,title:v.title})),now);audit.freshness=freshnessFixture(r,s,now);
   const scriptReview=scriptReviewFixture(j.product,j.date,r,s,now);
   assert.equal(audit.checks!.length,58);assert.equal(scriptReview.clauses.length,32);
   return {audit,scriptReview};
  },
 };
 await produceTg(j,'[]',ports);
 assert.equal(patches,failFinal?3:1);assert.equal(pairs,1);assert.equal(j.editorialRepairs,2);assert.equal(j.editorialRecovery!.patchRequests,failFinal?4:2);
 assert.equal(j.attempts,capture.job.attempts);assert.equal(j.audit!.scriptSha256,j.scriptReview!.scriptSha256);
 assert.equal(j.textApproval,undefined);assert.deepEqual(j.assets,[]);assert.equal(JSON.stringify(capture.job),original);
 assert.equal(j.state,failFinal?'blocked':'editorial_ready');
 t.assert.ok(true);
}
test('existing runner corrects the factual sentence with one bounded patch, preserving the summary, then complete A/B and manual stop',t=>exercise(t));
test('the same recovery cannot approve a final A failure; repeated null patches remain bounded',t=>exercise(t,true));

test('real post-patch clock: all eight freshness receipts expired; update-only searches retain original background and real dates',async t=>{
 mockKeys(t);const at=new Date('2026-10-28T16:52:13.198Z');t.mock.timers.enable({apis:['Date'],now:at.getTime()});
 const j=structuredClone(capture.job),r=j.research!;
 // Offline receipt fixture uses the current policy; no real receipt is rewritten.
 for(const d of r.dossier??[])if(d.retrieval)d.retrieval.policySha256=createHash('sha256').update([EDITORIAL_POLICY,DAILY_CONTINUITY_POLICY,DAILY_TIMELINE_POLICY].join(' ')+AUDIT_SOURCE_POLICY).digest('hex');
 const before=JSON.stringify(r.dossier),requests:{input:string}[]=[];const fullExpected=new Set<string>();
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{
  const q=JSON.parse(String(init?.body));requests.push(q);
  const story=r.stories.find(s=>q.input.includes(`"storyId":"${s.id}"`))!;assert.ok(story);
  if(fullExpected.has(story.id))assert.match(q.input,/Retrieve authoritative primary background/);
  else{assert.match(q.input,/LIVE latest-update check/);assert.doesNotMatch(q.input,/Retrieve authoritative primary background/);}
  const urls=r.sources.filter(s=>story.sourceIds.includes(s.id)).slice(0,2);
  return Response.json({status:'completed',model:'gpt-5.4',usage:{input_tokens:10,output_tokens:5},output:[{type:'web_search_call',action:{sources:urls}},{type:'message',content:[{type:'output_text',text:'Synthetic current update comparison; no journalistic assertion. '+urls.map(s=>s.url).join(' '),annotations:urls.map(s=>({type:'url_citation',url:s.url,title:s.title}))}]}]});
 });
 const e=await retrieveAuditEvidence(r,j.script!,new AbortController().signal,undefined,'verification');
 assert.equal(requests.length,8,'All expired latest checks still require real provider retrieval; no fabricated freshness');
 assert.equal(JSON.stringify(r.dossier),before);
 for(const d of e.data){const old=r.dossier!.find(v=>v.storyId===d.storyId)!,story=r.stories.find(s=>s.id===d.storyId)!;assert.ok(String(d.brief).includes(String(old.brief)));assert.ok(String(d.brief).includes(old.retrievedAt!));assert.equal(d.retrievedAt,at.toISOString());assert.deepEqual(e.webByStory[d.storyId],r.sources.filter(s=>story.sourceIds.includes(s.id)).slice(0,2).map(s=>s.url));assert.deepEqual(d.latestSourceUrls,e.webByStory[d.storyId]);}
 assert.ok(verificationEvidenceIsCurrent(e,r,j.script!,at));
 const fresh=freshnessFixture(r,j.script!,at),verdict={checks:Object.fromEntries(fresh.checks.map(({storyId,...check})=>[storyId,{...check,webUrls:e.webByStory[storyId],latest:{...check.latest!,webUrls:e.webByStory[storyId]}}]))};
 assert.equal(validateFreshness(verdict,r,j.script!,[],e.webByStory,at).passed,true);
 const retained=e.data.find(d=>d.sources.some(s=>!e.webByStory[d.storyId].includes(s.url)))!;assert.ok(retained);
 const oldUrl=retained.sources.find(s=>!e.webByStory[retained.storyId].includes(s.url))!.url;
 verdict.checks[retained.storyId].latest.webUrls=[oldUrl];
 assert.throws(()=>validateFreshness(verdict,r,j.script!,[],e.webByStory,at),/Confronto con gli aggiornamenti incompleto/,'Historical-only citations cannot be promoted to current evidence');
 const n=requests.length;await retrieveAuditEvidence(r,j.script!,new AbortController().signal,undefined,'verification',e);assert.equal(requests.length,n,'Current pertinent receipts are not renewed');
 const changed=structuredClone(r);changed.dossier=structuredClone(e.data);changed.dossier![0].brief='Tampered';fullExpected.add(changed.dossier[0].storyId);
 await retrieveAuditEvidence(changed,j.script!,new AbortController().signal,undefined,'verification');
 assert.equal(requests.length,n+1,'A recent but corrupt receipt requires full research of that story, not an update-only reuse');
 fullExpected.add(r.stories[1].id);
 await retrieveAuditEvidence({...r,dossier:e.data},j.script!,new AbortController().signal,undefined,'verification',undefined,[r.stories[1].id]);
 assert.equal(requests.length,n+2,'A requested missing-proof search is never downgraded to an update-only check');
 fullExpected.clear();r.stories.forEach(s=>fullExpected.add(s.id));
 const start=requests.length;
 await retrieveAuditEvidence({...r,dossier:undefined},j.script!,new AbortController().signal,undefined,'verification');
 const fullBytes=requests.slice(start).reduce((sum,q)=>sum+Buffer.byteLength(q.input),0),updateBytes=requests.slice(0,8).reduce((sum,q)=>sum+Buffer.byteLength(q.input),0);
 assert.ok(updateBytes<fullBytes);t.diagnostic(`Same real eight-story fixture: full retrieval input ${fullBytes} bytes; update-only ${updateBytes} bytes (${((1-updateBytes/fullBytes)*100).toFixed(1)}% less). No measured provider tokens/cost.`);
 t.mock.timers.tick(31*60_000);const previous=requests.length;
 await retrieveAuditEvidence(r,j.script!,new AbortController().signal,undefined,'verification');assert.equal(requests.length,previous+8,'Old background beyond the existing 30-minute cache horizon requires full research');
 assert.equal(createHash('sha256').update(JSON.stringify(r.dossier)).digest('hex'),createHash('sha256').update(before).digest('hex'));
});

test('concurrent calls reserve input/output before send, reconcile by identity, preserve unknown usage across resume',async()=>{
 const guard=editorialConsumptionGuard([],{requests:80,inputTokens:6500,outputTokens:100}),events:ProviderObservation[]=[];let sent=0,release!:()=>void;
 const barrier=new Promise<void>(r=>{release=r;});
 const results=withProviderTelemetry(async e=>{guard.record(e);events.push(e);},()=>Promise.allSettled([1,2,3].map(()=>observeProvider({operation:'tg_script',model:'fixture',requestBytes:{instructions:100,input:100,schema:100},maxOutputTokens:30},async()=>{sent++;await barrier;return true;},()=>({inputTokens:1000,outputTokens:10})))),guard.before);
 await new Promise<void>(r=>setImmediate(r));assert.equal(sent,2,'Third call waits: it cannot spend tokens already reserved by the first two');release();
 const settled=await results;assert.equal(settled.filter(x=>x.status==='rejected').length,0);assert.equal(events.length,3);assert.notEqual(events[0].callId,events[1].callId);
 guard.before({operation:'tg_script',callId:'next',requestBytes:{instructions:100,input:100,schema:100},maxOutputTokens:30});
 const resumed=editorialConsumptionGuard([{kind:'provider',...events[0],inputTokens:undefined,outputTokens:undefined}],{requests:80,inputTokens:4000,outputTokens:100});
 assert.throws(()=>resumed.before({operation:'tg_script',requestBytes:{instructions:100,input:100,schema:100}}),/Budget tecnico/);
 const output=editorialConsumptionGuard([],{requests:80,inputTokens:100000,outputTokens:50});
 output.before({operation:'tg_script',callId:'pending',maxOutputTokens:30});const waiting=output.before({operation:'tg_script',callId:'another',maxOutputTokens:30});
 assert.ok(waiting instanceof Promise);
 output.record({...events[0],callId:'pending',outputTokens:30,inputTokens:10});await assert.rejects(waiting,/Budget tecnico/);
});
test('actual final overshoot is denied before sending: pending B and the last A cannot spend the same remaining tokens',()=>{
 const last=capture.providerCalls.at(-1)!,pending=capture.providerCalls.find(x=>x.operation==='tg_script_review_b'&&x.finishedAt>last.startedAt)!;
 const completed=capture.providerCalls.filter(x=>x.finishedAt<last.startedAt).map(x=>({kind:'provider',...x}));
 assert.equal(completed.reduce((n,x)=>n+(x.inputTokens??0),0),752910);
 const guard=editorialConsumptionGuard(completed,{requests:80,inputTokens:800000,outputTokens:150000});
 // Even without the pending B, this conservative reservation rejects the last A.
 assert.throws(()=>guard.before({...last,callId:'last-A'}),/Budget tecnico/);
 assert.ok(pending);assert.equal(capture.job.editorialRepairs,1);
});
