import assert from 'node:assert/strict';
import { test } from 'node:test';
import {readFileSync} from 'node:fs';
import { reviewFixture } from './fixtures';
import { freshnessFixture } from './freshness-fixture';
import { freshnessIsCurrent, freshnessSchema, requireFreshCandidates, validateFreshness, historyDigest, researchDigest } from '../../src/lib/tg/freshness';
import { publishedHistory } from '../../src/lib/tg/history';
import { auditIsCurrent, auditIsBound } from '../../src/lib/tg/review';
import { auditTargets } from '../../src/lib/tg/editorial';
import { produceTg } from '../../src/lib/tg/pipeline';
import {unavailableSourceFindings} from '../../src/lib/tg/editorial-recovery';
import type { TgFreshnessCheck,TgResearch,TgScript,TgJob, TgPublishedEdition, TgState } from '../../src/lib/tg/types';
const now=new Date('2026-10-21T16:00:00Z');
function context(){
 const job=reviewFixture(now),r=job.research!,s=job.script!;
 const web=Object.fromEntries(r.stories.map(story=>[story.id,r.sources.filter(source=>story.sourceIds.includes(source.id)).map(source=>source.url)]));
 const checks=Object.fromEntries(job.audit!.freshness!.checks.map(({storyId,...check})=>[storyId,check]));
 const history:TgPublishedEdition[]=[{id:'b'.repeat(24),edition:'it',date:'2026-10-20',publishedAt:'2026-10-20T18:00:00Z',stories:[{key:'previous:transport',headline:'Vertice sui trasporti',claims:['Ieri è stato convocato un vertice sul trasporto locale.'],development:'Convocato ieri un vertice sul trasporto locale.'}]}];
 return {job,r,s,web,checks,history};
}
test('freshness structured output requires a distinct-origin pair and preserves legacy array verdicts',()=>{
 const {r,s,web,checks,history}=context(),schema=freshnessSchema(r,history,web);
 for(const story of r.stories){
  const pair=schema.properties.checks.properties[story.id].properties.sourcePair;
  for(const option of pair.anyOf){
   const first=option.properties.first.enum[0],group=r.sources.find(source=>source.id===first)!.independentGroup;
   assert.ok(option.properties.second.enum.every(id=>r.sources.find(source=>source.id===id)!.independentGroup!==group));
  }
 }
 const paired=Object.fromEntries(Object.entries(checks).map(([id,c])=>[id,{...c,sourceIds:[],sourcePair:{first:c.sourceIds[0],second:c.sourceIds[1]}}]));
 assert.equal(validateFreshness({checks:paired},r,s,history,web,now).passed,true);
 assert.equal(validateFreshness({checks},r,s,history,web,now).passed,true);
});
test('fresh sources cannot override stale, unverifiable or invalid chronology verdicts',()=>{
 const {r,s,web,checks,history}=context();
 for(const patch of [{status:'duplicate',evidence:'Due servizi della stessa edizione ripetono lo stesso fatto.'},{status:'stale',eventDate:'2026-10-16'},{status:'unverifiable',eventDate:'2026-10-22',evidence:'Un evento ancora previsto è presentato come già concluso nel copione.'},{status:'new',eventDate:''},{status:'new',eventDate:'2026-02-31'},{status:'unverifiable'}]){
  const copy=structuredClone(checks);Object.assign(copy['story-0'],patch);
  assert.equal(validateFreshness({checks:copy},r,s,history,web,now).passed,false);
 }
});
test('a documentary renewal needs the original verified evidence and rejects a superseding update',()=>{
 const {job,r,s,web,checks,history}=context();
 const baseline={...structuredClone(job.audit!),checks:auditTargets(s).map(target=>({key:target.key,status:'supported' as const,
  evidence:'Riscontro sintetico verificato.',sourceUrls:[r.sources[0].url]}))};
 const retrieved=Object.fromEntries(r.stories.map(story=>[story.id,now.toISOString()]));
 const first=checks[r.stories[0].id];
 first.latest!.status='documented';
 const check=(prior?:typeof baseline)=>validateFreshness({checks},r,s,history,web,now,now.toISOString(),retrieved,prior);
 assert.equal(check(baseline).passed,true);
 assert.equal(check().passed,false);
 first.latest!.status='superseded';
 first.latest!.supersededText='Il valore originariamente comunicato.';
 first.latest!.replacementText='Il valore corretto nel nuovo comunicato.';
 assert.equal(check(baseline).passed,false);
});
test('a corroborated previous-afternoon event needs no invented exact clock time; source recency and negative verdicts remain binding',()=>{
 const morning=new Date('2026-10-21T08:00:00Z');
 const {r,s,web,checks}=context();
 r.sources.forEach(source=>{source.publishedAt='2026-10-21T07:00:00Z';});
 Object.assign(checks['story-0'],{
  eventDate:'2026-10-20',
  development:'Il congresso si è concluso nel pomeriggio del 20 ottobre con la riconferma del segretario.',
  evidence:'Due origini indipendenti collocano il risultato nel pomeriggio del 20 ottobre; non è indicato il minuto del voto.',
 });
 const admitted=validateFreshness({checks:structuredClone(checks)},r,s,[],web,morning);
 assert.equal(admitted.passed,true);
 assert.equal(admitted.windowStart,'2026-10-18T08:00:00.000Z');
 assert.equal(admitted.checks[0].eventDate,'2026-10-20');
 for(const patch of [{status:'unverifiable',evidence:'La cronologia potrebbe precedere il limite della finestra e non è risolta.'},{status:'stale'}]){
  const rejected=structuredClone(checks);Object.assign(rejected['story-0'],patch);
  assert.equal(validateFreshness({checks:rejected},r,s,[],web,morning).passed,false);
 }
});
test('the same ongoing state may return without a new development or links to previous broadcasts',()=>{
 const {r,s,web,checks,history}=context(),story=r.stories[0];
 history[0].stories[0].claims=story.facts.map(f=>f.text);
 history[0].stories[0].development=checks[story.id].development;
 Object.assign(checks[story.id],{status:'update',eventDate:'2026-10-19',previousStoryKeys:[]});
 assert.doesNotThrow(()=>requireFreshCandidates(r,now,history));
 const result=validateFreshness({checks},r,s,history,web,now);
 assert.equal(result.passed,true);assert.equal(result.checks[0].eventDate,'2026-10-19');
 assert.equal(result.checks[0].development,history[0].stories[0].development);
 // An older event is not automatically stale; a substantive stale judgement still blocks.
 checks[story.id].status='stale';
 assert.equal(validateFreshness({checks},r,s,history,web,now).passed,false);
});
test('freshness schema and checks do not depend on a published archive, even for ongoing events',()=>{
 const {r,s,web,checks,history}=context(),story=r.stories[0];
 assert.deepEqual(freshnessSchema(r,[],web),freshnessSchema(r,history,web));
 const fields=freshnessSchema(r,history,web).properties.checks.properties[story.id].properties;
 assert.ok(fields.status.enum.includes('update'));assert.equal(fields.previousStoryKeys.maxItems,0);
 checks[story.id].status='update';checks[story.id].previousStoryKeys=[];
 assert.equal(validateFreshness({checks},r,s,[],web,now).passed,true);
});
test('prior broadcasts cannot truncate the source window; old sources still fail',()=>{
 const {r,history}=context();
 history[0].stories[0].claims=[r.stories[0].facts[0].text.toUpperCase()+'!'];
 assert.doesNotThrow(()=>requireFreshCandidates(r,now,history));
 for(const hours of [73,96]){
  const copy=structuredClone(r);for(const source of copy.sources)source.publishedAt=new Date(now.getTime()-hours*3600000).toISOString();
  assert.throws(()=>requireFreshCandidates(copy,now,[]),/fonte recente|riscontri attuali/);
 }
 const latest=structuredClone(r);latest.sources.forEach(source=>{source.publishedAt='2026-10-21T15:00:00Z';});
 const late=structuredClone(history);late[0].publishedAt='2026-10-21T15:30:00Z';
 assert.doesNotThrow(()=>requireFreshCandidates(latest,now,late));
});
test('real 5 November evidence and judgement survive prior-coverage counterfactuals, not stale evidence or negative judgements',()=>{
 const f=JSON.parse(readFileSync(new URL('./fixtures/standalone-edition-real-20261105.json',import.meta.url),'utf8')) as {research:TgResearch;script:TgScript;check:TgFreshnessCheck;evidenceCheckedAt:string;provenance:{checkedAt:string}};
 const r=f.research,s=f.script,at=new Date(f.provenance.checkedAt),id=r.stories[0].id;
 const web={[id]:[...new Set([...f.check.webUrls,...f.check.latest!.webUrls])]},checks={[id]:f.check};
 // Explicit counterfactual archive: the original job/clock/evidence/verdict stay untouched.
 const history:TgPublishedEdition[]=[{id:'e'.repeat(24),edition:'it',date:'2026-11-04',publishedAt:new Date(at.getTime()-1).toISOString(),stories:[{key:'prior-same-state',headline:r.stories[0].headline,claims:r.stories[0].facts.map(f=>f.text),development:f.check.development}]}];
 const original=JSON.stringify(f),validate=(research=r,check=f.check)=>validateFreshness({checks:{[id]:check}},research,s,history,web,at,f.evidenceCheckedAt,{[id]:f.evidenceCheckedAt});
 assert.doesNotThrow(()=>requireFreshCandidates(r,at,history));
 assert.deepEqual(unavailableSourceFindings(r,at,history),[]);
 assert.equal(validate().passed,true);
 assert.deepEqual(validate().issues,validateFreshness({checks},r,s,[],web,at,f.evidenceCheckedAt,{[id]:f.evidenceCheckedAt}).issues);
 const sameOrigin=structuredClone(r);sameOrigin.sources.forEach(v=>v.independentGroup=sameOrigin.sources[0].independentGroup);
 assert.equal(validate(sameOrigin).passed,false);
 for(const status of ['stale','unverifiable','duplicate'] as const)assert.equal(validate(r,{...f.check,status}).passed,false);
 assert.equal(validateFreshness({checks},r,s,history,web,at,new Date(at.getTime()-6*60000).toISOString()).passed,false);
 assert.equal(JSON.stringify(f),original,'No historic fact, timestamp or model verdict is rewritten');
});
test('uncorroborated updates, invented URLs, omitted stories and copied publisher groups cannot pass',()=>{
 const {r,s,web,checks,history}=context();
 const missing=structuredClone(checks);delete missing['story-1'];assert.throws(()=>validateFreshness({checks:missing},r,s,history,web,now),/incompleta/);
 const invented=structuredClone(checks);invented['story-0'].webUrls=['https://www.ansa.it/not-retrieved'];assert.throws(()=>validateFreshness({checks:invented},r,s,history,web,now));
 const one=structuredClone(checks);one['story-0'].sourceIds=['source-0'];one['story-0'].webUrls=[r.sources.find(s=>s.id==='source-0')!.url];assert.equal(validateFreshness({checks:one},r,s,history,web,now).passed,false);
 const syndicated=structuredClone(r);syndicated.sources.forEach(source=>{source.independentGroup='same-original-wire';});
 assert.equal(validateFreshness({checks},syndicated,s,history,web,now).passed,false);
});
test('saved freshness expires and is bound to actual research and script, independently of the archive',()=>{
 const {job,r,s,web,checks,history}=context();job.audit!.freshness=validateFreshness({checks},r,s,history,web,now);
 assert.equal(freshnessIsCurrent(job,now,history),true);assert.equal(auditIsCurrent(job,now),true);
 assert.equal(freshnessIsCurrent(job,new Date(now.getTime()+3600000),history),false);
 const changed=structuredClone(job);changed.research!.sources[0].publishedAt='2026-10-21T01:00:00Z';assert.equal(freshnessIsCurrent(changed,now,history),false);
 const script=structuredClone(job);script.script!.sentences[0].text='Un testo cambiato.';assert.equal(freshnessIsCurrent(script,now,history),false);
 const archive=structuredClone(history);archive[0].stories[0].claims.push('Un altro fatto effettivamente trasmesso.');
 assert.notEqual(historyDigest(history),historyDigest(archive));assert.equal(freshnessIsCurrent(job,now,archive),true);
 const legacy=structuredClone(job);delete legacy.audit!.freshness;assert.equal(auditIsCurrent(legacy,now),false);
 const malformed=structuredClone(job);malformed.audit!.freshness!.checks[0].sourceIds=undefined as unknown as string[];assert.equal(auditIsCurrent(malformed,now),false);
});
test('source windows are rechecked at release even when the one-hour report has not yet expired',()=>{
 const {job}=context();job.research!.sources.forEach(source=>{source.publishedAt=new Date(now.getTime()-71.5*3600000).toISOString();});
 job.audit!.freshness=freshnessFixture(job.research!,job.script!,now);
 assert.equal(freshnessIsCurrent(job,now),true);
 assert.equal(freshnessIsCurrent(job,new Date(now.getTime()+31*60000)),false);
});
test('published memory excludes research drafts and failed runs, but includes a confirmed partial social release',()=>{
 const {job}=context(),draft=structuredClone(job),failed=structuredClone(job),partial=structuredClone(job);
 draft.state='needs_review';failed.state='failed';partial.id='c'.repeat(24);partial.state='publishing';
 partial.research!.stories[0].facts[0].text='Questo fatto è solo nella ricerca e non è andato in onda.';
 const archive=publishedHistory([draft,failed,partial],[{jobId:partial.id,state:'published',updatedAt:now}],now);
 assert.equal(archive.length,1);assert.equal(archive[0].id,partial.id);
 assert.deepEqual(archive[0].stories[0].claims,partial.script!.sentences.filter(s=>s.storyId==='story-0').map(s=>s.text));
 assert.ok(!JSON.stringify(archive).includes('solo nella ricerca'));
 assert.throws(()=>publishedHistory([{...partial,script:undefined}],[{jobId:partial.id,state:'published',updatedAt:now}],now),/senza copione/);
});
test('stale cached research and duplicate AI verdicts stop before paid speech or rendering',async()=>{
 for(const stale of [true,false]){
  const {job}=context(),states:TgState[]=[],saved:Partial<TgJob>[]=[],calls:string[]=[];
  if(stale)job.research!.sources.forEach(source=>{source.publishedAt='2026-10-19T12:00:00Z';});
  else {job.audit!.freshness!.checks[0].status='duplicate';job.audit!.freshness!.passed=false;job.audit!.freshness!.issues=['Due servizi duplicano il medesimo evento in questa edizione.'];}
  await produceTg({...job,state:'queued'},'[]',{now:()=>now,research:async()=>job.research!,write:async()=>{calls.push('write');return job.script!;},reviewScript:async()=>{throw new Error('No second review of duplicate news');},audit:async()=>{calls.push('audit');return job.audit!;},voice:async()=>{throw Error('Speech must not be called');},render:async()=>{throw Error('Render must not be called');},checkpoint:async(state,data)=>{states.push(state);saved.push(data);}});
  assert.equal(states.at(-1),'blocked');assert.equal(calls.includes('write'),false);assert.deepEqual(saved.at(-1)?.assets,[]);
 }
});

test('fresh events cannot pass if figures or statuses were superseded, and old research cannot masquerade as a new lookup',()=>{
 const {r,s,web,checks}=context();
 const newer=structuredClone(checks);
 newer['story-0'].latest={status:'superseded',evidence:'Il bollettino ufficiale aggiornato sostituisce i dati delle prime proiezioni.',webUrls:web['story-0'],supersededText:'Le prime proiezioni indicano 138.',replacementText:'Il dato più recente verificato è 140, ancora provvisorio.'};
 const result=validateFreshness({checks:newer},r,s,[],web,now);
 assert.equal(result.passed,false);assert.ok(result.issues.some(x=>x.includes('superseded')));
 assert.equal(validateFreshness({checks:structuredClone(checks)},r,s,[],web,now,new Date(now.getTime()-6*60000).toISOString()).passed,false);
 const missing=structuredClone(checks);delete missing['story-0'].latest;
 assert.throws(()=>validateFreshness({checks:missing},r,s,[],web,now),/aggiornamenti incompleto/);
});

test('BSON null for absent retrievedContext preserves the original research digest only',()=>{
 const r=context().r,original=structuredClone(r);delete original.retrievedContext;
 const bson={...original,retrievedContext:null} as unknown as typeof r;
 const digest=researchDigest(original);
 assert.equal(researchDigest(bson),digest);assert.equal(researchDigest({...original,retrievedContext:undefined}),digest);
 assert.equal(bson.retrievedContext,null,'hashing must not mutate stored material');
 const meaningful={...original,retrievedContext:[{storyId:r.stories[0].id,brief:'A documented extra passage',sourceUrls:[r.sources[0].url]}]};
 assert.notEqual(researchDigest(meaningful),digest);
 assert.notEqual(researchDigest({...original,retrievedContext:[]}),digest);
 const changed=structuredClone(bson);changed.sources[0].evidence+=' A changed factual passage.';
 assert.notEqual(researchDigest(changed),digest);
 const undated=structuredClone(bson);undated.sources[0].publishedAt='2026-10-01T00:00:00Z';
 assert.notEqual(researchDigest(undated),digest);
});

test('persisted empty context preserves both original A/B bindings without accepting changed context',()=>{
 const job=reviewFixture(now);const r=job.research!;assert.equal(auditIsBound(job,now),true);
 r.retrievedContext=null as unknown as typeof r.retrievedContext;
 assert.equal(auditIsBound(job,now),true);
 r.retrievedContext=[{storyId:r.stories[0].id,brief:'A materially different passage',sourceUrls:[r.sources[0].url]}];
 assert.equal(auditIsBound(job,now),false);
});
