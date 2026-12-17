import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtemp,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {parseAgentSchedule} from '../../src/lib/tg/agent-schedule';
import {checkedDailyFixture} from './editorial-fixture';
import {selectionConfigurationDigest,selectionProductDigest,SELECTION_SNAPSHOT_TTL_MS,type SelectionSnapshot} from '../../src/lib/tg/selection-snapshot';
import {emptyCoverageRecovery,recoverDailyCoverage,type CoverageRecoveryContext,type CoverageRecoveryState} from '../../src/lib/tg/coverage-recovery';
import {selectionIncomingCache,SelectionIncomingCacheError} from '../../src/lib/tg/selection-incoming-cache';
import {recordProductionFailure} from '../../src/lib/tg/production-runner';
import type {TgJob} from '../../src/lib/tg/types';

const at=new Date('2026-12-12T07:00:00Z'),product=parseAgentSchedule(JSON.parse(readFileSync(new URL('../../config/tg/daily-agent.json',import.meta.url),'utf8'))).product;
const stop=new Error('Offline stop before compulsory independent corroboration');
const fixture=()=>{
 const job=checkedDailyFixture(at,product);job.state='researching';delete job.manifest;job.assets=[];delete job.finalReview;delete job.approvedAt;delete job.review;
 const incoming=structuredClone(job.research!);delete job.research;
 const snapshot:SelectionSnapshot={version:1,at:at.toISOString(),expiresAt:new Date(+at+SELECTION_SNAPSHOT_TTL_MS).toISOString(),productSha256:selectionProductDigest(product),configurationSha256:selectionConfigurationDigest(product),round:1,target:14,allowPartial:true,previous:'[]',feedback:'Synthetic frozen feedback',ledger:incoming.sources,warnings:[],collection:{collectedAt:at.toISOString(),articles:incoming.sources.length,origins:2,within24Hours:incoming.sources.length,feeds:[]}};
 const context:CoverageRecoveryContext={round:1,missing:1,signal:new AbortController().signal,selection:snapshot,retained:emptyCoverageRecovery(at).retained,rejectedKeys:[],feedback:'Synthetic frozen feedback'};
 return{job,incoming,snapshot,context};
};
async function directory(t:{after:(callback:()=>Promise<void>)=>void}){
 const dir=await mkdtemp(path.join(tmpdir(),'daily-incoming-'));t.after(()=>rm(dir,{recursive:true,force:true}));return dir;
}

test('a successful two-call selection survives a Mongo candidate checkpoint failure and resumes with zero new calls',async t=>{
 const dir=await directory(t),{job,incoming,snapshot}=fixture();let clock=at,saved:CoverageRecoveryState|undefined,finds=0,simulatedProviderCalls=0,reuses=0;
 const cache=selectionIncomingCache(job,dir,{now:()=>clock,onReuse:async()=>{reuses++;}})!;
 const ports={now:()=>clock,signal:new AbortController().signal,prepare:async()=>structuredClone(snapshot),...cache,
  find:async()=>{finds++;simulatedProviderCalls+=2;return structuredClone(incoming);},verify:async()=>{throw stop;},
  save:async(state:CoverageRecoveryState)=>{if(state.rounds[0]?.incoming)throw Error('Synthetic Mongo socket timeout after both completed calls');saved=structuredClone(state);}};
 await assert.rejects(recoverDailyCoverage(product,ports),/Synthetic Mongo socket timeout/u);
 assert.equal(finds,1);assert.equal(simulatedProviderCalls,2);assert.equal(saved!.rounds[0].incoming,undefined);
 assert.equal((await readdir(dir)).length,1,'a complete private receipt precedes the failed Mongo write');
 clock=new Date(+at+60_000);let verified=0,restored:CoverageRecoveryState|undefined;
 await assert.rejects(recoverDailyCoverage(product,{...ports,initial:saved,find:async()=>assert.fail('No repeated selector or enrichment'),prepare:async()=>assert.fail('No refreshed catalog'),
  verify:async pool=>{verified++;assert.deepEqual(pool.sources,incoming.sources);throw stop;},save:async state=>{restored=structuredClone(state);}}),error=>error===stop);
 assert.equal(verified,1);assert.equal(reuses,1);assert.equal(simulatedProviderCalls,2);
 assert.equal(restored!.rounds[0].incoming!.collectedAt,incoming.collectedAt);assert.equal(restored!.rounds[0].incomingAt,at.toISOString());
 assert.equal(restored!.rounds[0].restoredAt,clock.toISOString());assert.equal(restored!.rounds[0].status,'started');
 assert.equal(job.approvedAt,undefined);assert.equal(job.assets.length,0);
});

test('an expired same-day snapshot restores dated candidates only for compulsory fresh corroboration',async t=>{
 const dir=await directory(t),{job,incoming,snapshot}=fixture();let clock=at,saved:CoverageRecoveryState|undefined;
 const cache=selectionIncomingCache(job,dir,{now:()=>clock})!;
 await assert.rejects(recoverDailyCoverage(product,{now:()=>clock,signal:new AbortController().signal,prepare:async()=>snapshot,...cache,find:async()=>incoming,verify:async()=>{throw stop;},save:async state=>{
  if(state.rounds[0].incoming)throw Error('Synthetic Mongo unavailable');saved=structuredClone(state);
 }}),/Synthetic Mongo/u);
 clock=new Date(+at+2*SELECTION_SNAPSHOT_TTL_MS);let verifications=0;
 await assert.rejects(recoverDailyCoverage(product,{initial:saved,now:()=>clock,signal:new AbortController().signal,...cache,
  prepare:async()=>assert.fail('Do not relabel old acquisition as new'),find:async()=>assert.fail('No paid regeneration'),
  verify:async pool=>{verifications++;assert.deepEqual(pool.sources.map(s=>s.publishedAt),incoming.sources.map(s=>s.publishedAt));throw stop;},save:async()=>{}}),error=>error===stop);
 assert.equal(verifications,1);assert.equal(incoming.collectedAt,at.toISOString());
});

test('cache binding rejects changed configuration, round, snapshot, prior decisions and date',async t=>{
 const dir=await directory(t),{job,incoming,context}=fixture();let clock=at;const cache=selectionIncomingCache(job,dir,{now:()=>clock})!;
 await cache.saveIncoming!(context,incoming,at.toISOString());assert.ok(await cache.readIncoming!(context));
 const changes=[
  (c:CoverageRecoveryContext)=>{c.selection!.configurationSha256='f'.repeat(64);},
  (c:CoverageRecoveryContext)=>{c.selection!.productSha256='f'.repeat(64);},
  (c:CoverageRecoveryContext)=>{c.round=2;},
  (c:CoverageRecoveryContext)=>{c.selection!.ledger[0].title+=' changed';},
  (c:CoverageRecoveryContext)=>{c.rejectedKeys.push('new negative verdict');},
  (c:CoverageRecoveryContext)=>{c.feedback+=' new decision';},
  (c:CoverageRecoveryContext)=>{c.retained.stories=incoming.stories.slice(0,1);},
 ];
 for(const change of changes){const c={...context,selection:structuredClone(context.selection),retained:structuredClone(context.retained),rejectedKeys:[...context.rejectedKeys]};change(c);assert.equal(await cache.readIncoming!(c),undefined);}
 clock=new Date('2026-12-13T07:00:00Z');assert.equal(await cache.readIncoming!(context),undefined);
});

test('manual, historical, private, other-programme and completed jobs never receive cache ports',async t=>{
 const dir=await directory(t),base=fixture().job;
 const mutations=[
  (j:TgJob)=>{j.product.textReviewMode='manual';},
  (j:TgJob)=>{j.product.productionMode='editorial';},
  (j:TgJob)=>{j.product.programme='ma-quindi';},
  (j:TgJob)=>{j.product.automatic=false;},
  (j:TgJob)=>{j.product.siteFirst=false;},
  (j:TgJob)=>{j.privateEditorial={kind:'private-editorial',publicationEligible:false,startedAt:at.toISOString(),deadline:new Date(+at+3600000).toISOString()};},
  (j:TgJob)=>{j.state='blocked';},
  (j:TgJob)=>{j.state='ready';},
  (j:TgJob)=>{j.date='2026-12-11';},
 ];
 for(const mutate of mutations){const job=structuredClone(base);mutate(job);assert.equal(selectionIncomingCache(job,dir,{now:()=>at}),undefined);}
 assert.deepEqual(await readdir(dir),[]);
});

test('an existing DB incoming or verdict cannot be replaced by an older local result',async t=>{
 const dir=await directory(t),{job,incoming,context}=fixture(),cache=selectionIncomingCache(job,dir,{now:()=>at})!;
 await cache.saveIncoming!(context,incoming,at.toISOString());
 const initial=emptyCoverageRecovery(at);initial.rounds.push({round:1,status:'started',at:at.toISOString(),selection:context.selection,incoming:structuredClone(incoming),incomingAt:at.toISOString()});
 initial.rounds[0].incoming!.stories[0].headline='Current DB candidate retained';let reads=0;
 await assert.rejects(recoverDailyCoverage(product,{initial,now:()=>at,signal:new AbortController().signal,...cache,
  readIncoming:async()=>{reads++;assert.fail('Do not replace current DB candidates');},find:async()=>assert.fail('No repeated selection'),
  verify:async pool=>{assert.equal(pool.stories[0].headline,'Current DB candidate retained');throw stop;},save:async()=>{}}),error=>error===stop);
 assert.equal(reads,0);
 delete initial.rounds[0].incoming;initial.rounds[0].checks={};initial.rounds[0].reason='Existing completed substantive finding';
 await assert.rejects(recoverDailyCoverage(product,{initial,now:()=>at,signal:new AbortController().signal,...cache,
  readIncoming:async()=>assert.fail('Never restore over existing verdicts'),find:async()=>{throw stop;},verify:async()=>assert.fail('No invented positive verdict'),save:async()=>{}}),error=>error===stop);
});

test('a corrupted completed receipt stops recovery before any new provider request',async t=>{
 const dir=await directory(t),{job,incoming,context}=fixture(),cache=selectionIncomingCache(job,dir,{now:()=>at})!;
 await cache.saveIncoming!(context,incoming,at.toISOString());const file=path.join(dir,(await readdir(dir))[0]);
 const receipt=JSON.parse(await readFile(file,'utf8'));receipt.incoming.stories[0].headline='Tampered';await writeFile(file,JSON.stringify(receipt));
 await assert.rejects(cache.readIncoming!(context),SelectionIncomingCacheError);
 const initial=emptyCoverageRecovery(at);initial.rounds.push({round:1,status:'started',at:at.toISOString(),selection:context.selection});
 // Match the real context feedback, rather than a separate synthetic key.
 let expectedContext:CoverageRecoveryContext|undefined;
 await assert.rejects(recoverDailyCoverage(product,{initial,now:()=>at,signal:new AbortController().signal,find:async c=>{expectedContext=c;throw stop;},verify:async()=>{throw stop;},save:async()=>{}}),error=>error===stop);
 const proper=await directory(t),scoped=selectionIncomingCache(job,proper,{now:()=>at})!;
 await scoped.saveIncoming!(expectedContext!,incoming,at.toISOString());const actual=path.join(proper,(await readdir(proper))[0]);await writeFile(actual,'{malformed');
 let requests=0;
 await assert.rejects(recoverDailyCoverage(product,{initial,now:()=>at,signal:new AbortController().signal,...scoped,
  find:async()=>{requests++;return incoming;},verify:async()=>assert.fail('No verification after corruption'),save:async()=>{}}),SelectionIncomingCacheError);
 assert.equal(requests,0);assert.equal(initial.rounds[0].status,'started');
});

test('duplicate writes retain the first receipt and a conflicting result fails closed',async t=>{
 const dir=await directory(t),{job,incoming,context}=fixture(),cache=selectionIncomingCache(job,dir,{now:()=>new Date(+at+120000)})!;
 await Promise.all([cache.saveIncoming!(context,incoming,at.toISOString()),cache.saveIncoming!(context,incoming,new Date(+at+60000).toISOString())]);
 const files=await readdir(dir);assert.equal(files.length,1);assert.ok(!files[0].endsWith('.partial'));
 const before=await readFile(path.join(dir,files[0]),'utf8');await cache.saveIncoming!(context,incoming,new Date(+at+120000).toISOString());assert.equal(await readFile(path.join(dir,files[0]),'utf8'),before);
 const changed=structuredClone(incoming);changed.stories[0].headline+=' conflicting result';
 await assert.rejects(cache.saveIncoming!(context,changed,new Date(+at+120000).toISOString()),SelectionIncomingCacheError);
 assert.equal(await readFile(path.join(dir,files[0]),'utf8'),before);
});

test('restored DB candidates cannot bypass a changed snapshot configuration or product binding',async()=>{
 for(const key of ['configurationSha256','productSha256'] as const){
  const {incoming,snapshot}=fixture(),initial=emptyCoverageRecovery(at);
  const stale=structuredClone(snapshot);stale[key]='f'.repeat(64);
  initial.rounds.push({round:1,status:'started',at:at.toISOString(),selection:stale,incoming,incomingAt:at.toISOString(),restoredAt:at.toISOString()});
  let finds=0;
  await assert.rejects(recoverDailyCoverage(product,{initial,now:()=>at,signal:new AbortController().signal,
   prepare:async()=>snapshot,find:async()=>{finds++;return incoming;},verify:async()=>{assert.equal(finds,1,'incompatible restored candidates must refresh instead of bypassing the binding');throw stop;},save:async()=>{}}),error=>error===stop);
  assert.equal(finds,1);
 }
});

test('cache corruption is a permanent technical stop without queued retries or accounting resets',async()=>{
 const {job}=fixture(),before=structuredClone(job);let state:TgJob['state']|undefined,data:Partial<TgJob>|undefined;
 const outcome=await recordProductionFailure(job,new SelectionIncomingCacheError(),{signal:new AbortController().signal,editorialOnly:false,
  readJob:async()=>job,checkpoint:async(next,patch)=>{state=next;data=patch;}});
 assert.equal(outcome.retry,false);assert.equal(state,'failed');assert.equal(data!.nextProductionAttemptAt,undefined);
 assert.equal(data!.technicalFailure!.kind,'permanent');assert.equal(data!.technicalFailure!.code,'selection_incoming_cache_invalid');
 assert.equal(data!.attempts,undefined);assert.deepEqual(job,before);
});
