import assert from 'node:assert/strict';
import {test} from 'node:test';
import {emptyCoverageRecovery,recoverDailyCoverage,mergeCoverageCandidates,type CoverageRecoveryState,type CoverageRecoveryPorts} from '../../src/lib/tg/coverage-recovery';
import {balancedSourceLedger} from '../../src/lib/tg/sources';
import {EditorialBudgetError} from '../../src/lib/tg/consumption';
import {selectionReportFiles} from '../../src/lib/tg/edition-text-files';
import {editorialFixture} from './editorial-fixture';
import type {TgResearch} from '../../src/lib/tg/types';
import type {SourceEditorCheck} from '../../src/lib/tg/selection-review';
const now=new Date('2026-10-26T06:35:00Z'),product={...editorialFixture(now).product,editorialProfile:'italia-morning-v2' as const};
const pool=(ids:string[]):TgResearch=>({sources:editorialFixture(now).research!.sources,stories:ids.map((id,i)=>({...editorialFixture(now).research!.stories[0],id,headline:`Fatto indipendente ${id}`,changedSinceYesterday:`Sviluppo specifico ${id}`,importance:90-i})),collectedAt:now.toISOString(),searchCalls:0,warnings:[]});
const check:SourceEditorCheck={coreSupported:true,coherentSources:true,fresh:true,italyFocus:true,scope:'italy',reason:'Fatto nuovo corroborato da due origini realmente distinte e pertinente al pubblico italiano.',sourceUrls:['https://www.ansa.it/a','https://www.rainews.it/b']};
const verify=async(p:TgResearch)=>({checks:Object.fromEntries(p.stories.map(s=>[s.id,check])),context:p.stories.map(s=>({storyId:s.id,brief:'Contesto realmente verificato per il writer.',sourceUrls:check.sourceUrls}))});
const signal=()=>new AbortController().signal;
const siteProduct={...product,editorialProfile:'italia-events-v3' as const,siteFirst:true};

test('source gaps get one targeted check before further selection, with all exclusions recorded even without a script',async()=>{
 const doc='https://www.arera.it/atti-e-provvedimenti/dettaglio/26/58-26';
 const incomplete={...check,decisionReason:'corroboration',coherentSources:false,reason:'La fonte primaria manca dal dossier.'};
 const sequence:string[]=[];
 let saved:CoverageRecoveryState|undefined,interrupted:CoverageRecoveryState|undefined;
 const ports:CoverageRecoveryPorts={
  supplementSparseRundown:true,now:()=>now,signal:signal(),
  find:async({round})=>{sequence.push(`selection ${round}`);return pool(round===1?['good','missing','unresolved','duplicate']:['another']);},
  verify:async p=>{
   sequence.push('initial check');const result=await verify(p);
   for(const story of p.stories){
    if(/missing|unresolved/u.test(story.headline))result.checks[story.id]=incomplete;
    if(story.headline.endsWith('duplicate'))result.checks[story.id]={...check,scope:'exclude',decisionReason:'duplicate',reason:'Lo stesso evento è nella scaletta.'};
   }
   return result;
  },
  verifyRejected:async p=>{
   sequence.push('targeted check');
   assert.deepEqual(p.stories.map(s=>s.headline),['Fatto indipendente missing','Fatto indipendente unresolved']);
   const result=await verify(p);
   const unresolved=p.stories[1].id;
   result.checks[unresolved]={...incomplete,reason:'Il secondo riscontro non documenta la decorrenza.'};
   return {...result,consultedUrls:Object.fromEntries(p.stories.map(s=>[s.id,[doc]]))};
  },
  save:async state=>{saved=state;if(state.rounds.at(-1)?.followUp?.status==='started')interrupted=state;},
 };
 const result=await recoverDailyCoverage(siteProduct,ports);
 assert.deepEqual(sequence,['selection 1','initial check','targeted check','selection 2','initial check']);
 assert.deepEqual(result.stories.map(s=>s.headline).sort(),['Fatto indipendente another','Fatto indipendente good','Fatto indipendente missing']);
 const report=selectionReportFiles({...editorialFixture(now),coverageRecovery:saved,script:undefined,state:'failed'});
 assert.match(report['selection-report.md'],/Fatto indipendente missing.*Fonti del riscontro: https:\/\/www.arera.it.*Esito: selected/u);
 assert.match(report['selection-report.md'],/Fatto indipendente unresolved.*Esito: excluded — Il secondo riscontro non documenta la decorrenza/u);
 assert.match(report['selection-report.md'],/Fatto indipendente duplicate.*excluded/u);
 const resumed=await recoverDailyCoverage(siteProduct,{...ports,initial:interrupted,verifyRejected:async()=>assert.fail('No second paid follow-up')});
 assert.ok(!resumed.stories.some(s=>s.headline.endsWith('missing')));
 assert.match(saved?.rounds[0].followUp?.issue??'',/interrotto/u);
});

test('a provider timeout during the required follow-up resumes those candidates before recording exclusions',async()=>{
 let saved:CoverageRecoveryState|undefined;
 const ports:CoverageRecoveryPorts={now:()=>now,signal:signal(),find:async()=>pool(['supported','missing']),
  verify:async p=>{
   const result=await verify(p);
   const missing=p.stories.find(story=>story.headline.endsWith('missing'))!;
   result.checks[missing.id]={...check,decisionReason:'corroboration',coherentSources:false,reason:'La fonte primaria manca dal dossier.'};
   return result;
  },
  verifyRejected:async()=>{throw new DOMException('Provider timeout','TimeoutError');},
  save:async state=>{saved=state;},
 };
 await assert.rejects(recoverDailyCoverage(siteProduct,ports),{name:'TimeoutError'});
 assert.equal(saved?.rounds[0].followUp?.retryPending,true);
 assert.deepEqual(saved?.rejectedKeys,[]);
 const result=await recoverDailyCoverage(siteProduct,{...ports,initial:saved,
  find:async()=>assert.fail('Selection already saved'),verify:async()=>assert.fail('Initial verification already saved'),
  verifyRejected:async p=>{assert.deepEqual(p.stories.map(s=>s.headline),['Fatto indipendente missing']);return verify(p);},
 });
 assert.equal(result.stories.length,2);
 assert.equal(saved?.rounds[0].followUp?.status,'completed');
 assert.equal(saved?.rounds[0].followUp?.issue,undefined);
});

test('a short automatic Daily supplements the verified rundown once and keeps reserves and earlier evidence',async()=>{
 const rounds:number[]=[],reviewed:string[][]=[];
 const result=await recoverDailyCoverage(siteProduct,{supplementSparseRundown:true,now:()=>now,signal:signal(),find:async c=>{
  rounds.push(c.round);if(c.round===2){assert.equal(c.retained.stories.length,4);assert.equal(c.missing,1);}
  return pool(c.round===1?['a','b','c','d']:['e','f','g','h','i','j','unverified']);
 },verify:async p=>{
  reviewed.push(p.stories.map(s=>s.headline));const report=await verify(p);
  for(const story of p.stories.filter(s=>s.headline.endsWith('unverified')))report.checks[story.id]={...check,coherentSources:false};
  return report;
 },save:async()=>{}});
 assert.deepEqual(rounds,[1,2]);assert.deepEqual(reviewed.map(items=>items.length),[4,7]);
 assert.equal(result.stories.length,8);assert.equal(result.reservePool?.length,2);
 assert.ok(result.stories.some(story=>story.headline.endsWith('a')));
 assert.equal(result.retrievedContext?.length,8);
 assert.ok(![...result.stories,...result.reservePool!.map(r=>r.story)].some(s=>s.headline.endsWith('unverified')));
});

test('five verified stories satisfy the Daily target without a supplementary search',async()=>{
 const rounds:number[]=[];
 const result=await recoverDailyCoverage(siteProduct,{supplementSparseRundown:true,now:()=>now,signal:signal(),
  find:async({round})=>{rounds.push(round);return pool(['a','b','c','d','e']);},
  verify,save:async()=>{},
 });
 assert.deepEqual(rounds,[1]);
 assert.equal(result.stories.length,5);
});

test('an unavailable optional search keeps the already verified Daily through a restart',async t=>{
 let saved:CoverageRecoveryState|undefined;let calls=0;
 const timeout=new AbortController(),source=signal();
 t.mock.method(AbortSignal,'timeout',(ms:number)=>{assert.equal(ms,4*60_000);return timeout.signal;});
 const ports={supplementSparseRundown:true,now:()=>now,signal:source,find:async()=>{calls++;return pool(['a','b']);},verify:async(p:TgResearch,roundSignal:AbortSignal)=>{
  if(calls===2){
   timeout.abort(new DOMException('lookup unavailable','TimeoutError'));
   assert.equal(roundSignal.aborted,true);assert.equal(source.aborted,false);
  }
  return verify(p);
 },save:async(s:CoverageRecoveryState)=>{saved=s;}};
 const first=await recoverDailyCoverage(siteProduct,{...ports,find:async c=>{
  calls++;
  return c.round===1?pool(['a','b']):pool(['c']);
 }});
 assert.equal(first.stories.length,2);assert.equal(saved?.rounds.at(-1)?.status,'invalid');
 const replayed=await recoverDailyCoverage(siteProduct,{...ports,initial:saved});
 assert.deepEqual(replayed,first);assert.equal(calls,2);
});

test('an optional search sends the decisions and keeps verified stories if its request exceeds the budget',async()=>{
 const first=pool(['a','b','c','d']);
 const archivedCatalog='catalogue marker '.repeat(50_000);
 first.selectionReport={version:1,availableEventGroups:null,proposed:[],candidates:[],unassessedReason:archivedCatalog};
 let saved:CoverageRecoveryState|undefined;
 const result=await recoverDailyCoverage(siteProduct,{supplementSparseRundown:true,now:()=>now,signal:signal(),
  find:async({round,feedback})=>{
   if(round===1)return first;
   assert.ok(feedback.length<10_000);
   assert.match(feedback,/Fatto indipendente a.*"decision":"selected"/u);
   assert.equal(saved?.rounds[0].selectionReport?.unassessedReason,archivedCatalog);
   throw new EditorialBudgetError('Stima del giro supplementare oltre il budget residuo');
  },verify,save:async state=>{saved=state;},
 });
 assert.equal(result.stories.length,4);
 assert.equal(saved?.rounds[1].status,'invalid');
 assert.match(saved?.rounds[1].reason??'',/budget residuo/u);
});

test('two valid items trigger bounded supplementation to three and retain reviewed evidence and context',async()=>{
 const saved:CoverageRecoveryState[]=[],requested:number[]=[];
 const result=await recoverDailyCoverage(product,{now:()=>now,signal:signal(),find:async c=>{requested.push(c.missing);if(c.round===2){assert.equal(c.retained.stories.length,2);assert.match(c.feedback,/missing/u);}return c.round===1?pool(['a','b']):pool(['c']);},verify,save:async s=>{saved.push(s);}});
 assert.deepEqual(requested,[3,1]);assert.equal(result.stories.length,3);assert.equal(result.retrievedContext?.length,3);
 assert.deepEqual(saved.filter(s=>s.rounds.at(-1)?.status==='completed').map(s=>s.retained.stories.length),[2,3]);
 assert.equal(new Set(result.stories.map(s=>s.id)).size,3);assert.equal(saved.find(s=>s.rounds[0]?.status==='completed')!.retained.stories.length,2);
});
test('unchanged rejected candidates are not rerolled, and a second deficit automatically uses the third round',async()=>{
 const seen:string[][]=[],states:CoverageRecoveryState[]=[];
 const result=await recoverDailyCoverage(product,{now:()=>now,signal:signal(),find:async c=>c.round===1?pool(['a','bad']):c.round===2?pool(['bad','b']):pool(['c']),verify:async p=>{seen.push(p.stories.map(s=>s.headline));return {checks:Object.fromEntries(p.stories.map(s=>[s.id,s.headline.endsWith('bad')?{...check,fresh:false,reason:'Evento precedente alla finestra temporale: non è una notizia nuova.'}:check]))};},save:async s=>{states.push(s);}});
 assert.equal(result.stories.length,3);assert.equal(seen.length,3);
 assert.ok(!seen[1].some(s=>s.endsWith('bad')));assert.equal(states.at(-1)!.rounds.length,3);
 assert.equal(states.at(-1)!.rounds[0].checks&&Object.values(states.at(-1)!.rounds[0].checks!).filter(c=>!c.fresh).length,1);
});
test('a restart resumes the saved counter and valid stories instead of restarting a paid cycle',async()=>{
 let initial:CoverageRecoveryState|undefined;
 const interrupted=new Error('Provider quota unavailable');
 await assert.rejects(recoverDailyCoverage(product,{now:()=>now,signal:signal(),find:async c=>{if(c.round===2)throw interrupted;return pool(['a','b']);},verify,save:async s=>{initial=s;}}),/quota/u);
 assert.equal(initial!.rounds.length,2);assert.equal(initial!.retained.stories.length,2);
 const rounds:number[]=[];
 const result=await recoverDailyCoverage(product,{initial,now:()=>now,signal:signal(),find:async c=>{rounds.push(c.round);return pool(['c']);},verify,save:async()=>{}});
 assert.deepEqual(rounds,[2]);assert.equal(result.stories.length,3);
});
test('restored same-day candidates retain original source dates and require a new corroboration',async()=>{
 const incoming=pool(['a','b','c']);
 incoming.collectedAt=new Date(now.getTime()-2*60*60_000).toISOString();
 const initial=emptyCoverageRecovery(now);
 initial.rounds.push({round:1,status:'started',at:incoming.collectedAt,incoming,incomingAt:incoming.collectedAt,restoredAt:now.toISOString()});
 const originalDates=new Map(incoming.sources.map(s=>[s.id,s.publishedAt]));
 let checked=0;
 const result=await recoverDailyCoverage(product,{initial,now:()=>now,signal:signal(),
  prepare:async()=>assert.fail('Do not rebuild the saved selection'),
  find:async()=>assert.fail('Do not select the same candidates again'),
  verify:async current=>{checked++;for(const source of current.sources)assert.equal(source.publishedAt,originalDates.get(source.id));return verify(current);},
  save:async current=>{if(current.rounds[0].status==='completed')assert.equal(current.rounds[0].restoredAt,undefined);},
 });
 assert.equal(checked,1);
 assert.equal(result.stories.length,3);
});
test('failed supplementation stays explicit after three rounds, and service failures never become positive checks',async()=>{
 let calls=0,last:CoverageRecoveryState|undefined;
 await assert.rejects(recoverDailyCoverage(product,{now:()=>now,signal:signal(),find:async()=>{calls++;return pool(['a','b']);},verify,save:async s=>{last=s;}}),/3 giri: 2\/3/u);
 assert.equal(calls,3);assert.equal(last!.rounds.length,3);
 calls=0;await assert.rejects(recoverDailyCoverage(product,{now:()=>now,signal:signal(),find:async()=>{calls++;throw Error('OpenAI API 429 credits exhausted');},verify:async()=>{assert.fail('No source review');},save:async()=>{}}),/429/u);assert.equal(calls,1);
});
test('the recovery respects cancellation, deadline and unchanged source snapshots',async()=>{
 let calls=0;const ports:CoverageRecoveryPorts={now:()=>now,deadline:new Date(now),signal:signal(),find:async()=>{calls++;return pool(['a']);},verify,save:async()=>{}};
 await assert.rejects(recoverDailyCoverage(product,ports),/Finestra/u);assert.equal(calls,0);
 const ctrl=new AbortController();ctrl.abort();await assert.rejects(recoverDailyCoverage(product,{...ports,deadline:undefined,signal:ctrl.signal}),/abort/iu);
 const a=pool(['a']),b=pool(['b']);b.sources=structuredClone(b.sources);b.sources[0].evidence+=' Changed';
 assert.throws(()=>mergeCoverageCandidates(a,b,[],now),/Fonte modificata/u);
 let at=now;const deadline=new Date(now.getTime()+1000);
 await assert.rejects(recoverDailyCoverage(product,{now:()=>at,deadline,signal:signal(),find:async()=>{at=deadline;return pool(['a','b','c','d','e','f']);},verify:async()=>{assert.fail('No late web verification');},save:async()=>{}}),/Finestra/u);
});
test('expanded rounds expose more feed articles without counting the same publisher as a new origin',()=>{
 const source=pool(['a']).sources[0],sources=Array.from({length:80},(_,i)=>({...source,id:`s${i}`,url:`https://www.ansa.it/${i}`,feedId:'section',publisher:'ANSA'}));
 const first=balancedSourceLedger(sources,now),second=balancedSourceLedger(sources,now,480,48),third=balancedSourceLedger(sources,now,720,72);
 assert.equal(first.length,24);assert.equal(second.length,48);assert.equal(third.length,72);
 assert.equal(new Set(third.map(s=>s.independentGroup)).size,1);
});

test('one or two supplement candidates may pass their local temporal checks without lowering the final edition minimum',async()=>{
 const {NEWS_WINDOW_MS,requireFreshCandidates}=await import('../../src/lib/tg/freshness');
 const {requireDailyCoverage}=await import('../../src/lib/tg/editorial');
 const small=pool(['e','f']);
 assert.doesNotThrow(()=>requireFreshCandidates(small,now,[]),'Freshness does not impose its own story count');
 assert.doesNotThrow(()=>requireFreshCandidates(small,now,[],{allowPartial:true}));
 assert.throws(()=>requireDailyCoverage(product,small),/da 3 a 9/u);
 const dated=(age:number)=>({...small,sources:small.sources.map(source=>({...source,publishedAt:new Date(now.getTime()-age).toISOString()}))});
 assert.doesNotThrow(()=>requireFreshCandidates(dated(25*3600000),now,[],{allowPartial:true}));
 assert.throws(()=>requireFreshCandidates(dated(NEWS_WINDOW_MS+1),now,[],{allowPartial:true}),/mancano due riscontri attuali e indipendenti/u);
});

test('the existing private GUI model gains recovery fields without replacing its cached model or unrelated fields',async()=>{
 const {execFileSync}=await import('node:child_process');
 const result=execFileSync(process.execPath,['--conditions=react-server','--import','tsx','--eval',`
 const assert=require('node:assert/strict'),mongoose=require('mongoose');
 const original=mongoose.model('TgRun',new mongoose.Schema({legacy:String}),'tg_runs');
 const {TgRunModel}=require('./src/models/tg/TgRun.ts');
 assert.equal(TgRunModel,original);assert.ok(original.schema.path('legacy'));
 assert.ok(original.schema.path('coverageRecovery'));assert.ok(original.schema.path('coverageRecoveryHistory'));
 process.stdout.write('existing-model-preserved');
 `],{cwd:process.cwd(),encoding:'utf8',env:{...process.env,OPENAI_API_KEY:'',ELEVENLABS_API_KEY:'',MONGODB_URI:''},timeout:15000});
 assert.equal(result,'existing-model-preserved');
});
