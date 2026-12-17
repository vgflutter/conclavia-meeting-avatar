import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {parseAgentSchedule} from '../../src/lib/tg/agent-schedule';
import {produceTg,type TgProductionPorts} from '../../src/lib/tg/pipeline';
import {recordProductionFailure} from '../../src/lib/tg/production-runner';
import {approvalIsBound} from '../../src/lib/tg/review';
import {minimumDailySeconds} from '../../src/lib/tg/editorial-profile';
import {TgDurationError} from '../../src/lib/tg/media';
import {tgReadiness} from '../../src/lib/tg/readiness';
import {checkedDailyFixture} from './editorial-fixture';
import type {TgJob} from '../../src/lib/tg/types';

const at=new Date('2026-12-13T05:10:00Z');
const plan=parseAgentSchedule(JSON.parse(readFileSync(new URL('../../config/tg/daily-agent.json',import.meta.url),'utf8')));

function setup(resume=false){
  const fixture=checkedDailyFixture(at,plan.product);
  const {id,edition,date,product,manifest,script,research}=fixture;
  script!.headlines=research!.stories.map(s=>({storyId:s.id,title:s.headline}));
  script!.cards=research!.stories.map(s=>({storyId:s.id,context:'Contesto sintetico della notizia.',change:''}));
  const job:TgJob={id,edition,date,product,state:resume?'queued':'researching',assets:[],issues:[],events:[],deliveries:[],attempts:1,revision:1,createdAt:fixture.createdAt,updatedAt:fixture.updatedAt,
    ...(resume?{research,script,manifest}:{})};
  const json=JSON.stringify(manifest);
  const assets=fixture.assets.map(asset=>asset.name==='manifest.json'
    ?{...asset,sha256:createHash('sha256').update(json).digest('hex'),bytes:Buffer.byteLength(json)}
    :asset);
  const calls:string[]=[];
  const rejectReview=async()=>{throw Error('Il percorso da fonti ha invocato un revisore');};
  const ports:TgProductionPorts={
    now:()=>at,
    research:async()=>{calls.push('research');return research!;},
    write:async(r)=>{assert.equal(r,job.research);calls.push('write');return script!;},
    voice:async(r,s)=>{assert.equal(r,job.research);assert.equal(s,job.script);calls.push('voice');return manifest!;},
    render:async(m)=>{assert.equal(m,job.manifest);calls.push('render');return assets;},
    audit:rejectReview,reviewScript:rejectReview,finalReview:rejectReview,releaseAudit:rejectReview,
    verifyPair:rejectReview,patch:rejectReview,reviseNarrative:rejectReview,
    checkpoint:async(state,data)=>{Object.assign(job,data,{state});},
  };
  return {job,calls,ports,assets};
}

test('06:00 source-based Daily uses the normal producer without editorial or final reviewers',async()=>{
  assert.equal(plan.product.productionTime,'06:00');
  assert.equal(plan.product.editorialMode,'source-based');
  assert.equal(minimumDailySeconds(plan.product),0);
  const readiness=tgReadiness(plan.product,{OPENAI_API_KEY:'test'});
  assert.equal(readiness.reviewMode,'source-based');
  assert.equal(readiness.reviewRequired,false);
  assert.equal(readiness.checks.some(check=>check.id==='final-review'),false);
  const {job,calls,ports}=setup();
  await produceTg(job,'[]',ports);
  assert.deepEqual(calls,['research','write','voice','render']);
  assert.equal(job.state,'ready');
  assert.equal(job.review?.mode,'source-based');
  assert.equal(job.audit,undefined);
  assert.equal(job.finalReview,undefined);
  assert.ok(approvalIsBound(job,{},at));
});

test('retry after render interruption preserves the source package and measured master',async()=>{
  const {job,calls,ports}=setup(true);
  await produceTg(job,'[]',ports);
  assert.deepEqual(calls,['render']);
  assert.equal(job.state,'ready');
  assert.ok(approvalIsBound(job,{},at));
});

test('a resumed rundown puts the spoken lead first without regenerating audio',async()=>{
  const {job,calls,ports}=setup(true);
  job.script!.headlines!.reverse();
  job.script!.cards!.reverse();
  await produceTg(job,'[]',ports);
  const expected=job.research!.stories.map(s=>s.id);
  assert.deepEqual(job.script!.headlines!.map(h=>h.storyId),expected);
  assert.deepEqual(job.script!.cards!.map(c=>c.storyId),expected);
  assert.deepEqual(calls,['render']);
  assert.equal(job.state,'ready');
});

test('a damaged checkpoint cannot silently drop the lead or give it an empty chapter',async()=>{
  for(const damage of ['missing','blank','speech','card','citation']){
    const {job,calls,ports}=setup(true);
    if(damage==='missing')job.script!.headlines!.shift();
    if(damage==='blank')job.script!.headlines![0].title='   ';
    if(damage==='card')job.script!.cards!.shift();
    if(damage==='citation')job.script!.sentences.find(s=>s.storyId===job.research!.stories[0].id)!.sourceIds=['other-story'];
    if(damage==='speech')job.script!.sentences=job.script!.sentences.filter(s=>s.storyId!==job.research!.stories[0].id);
    await assert.rejects(produceTg(job,'[]',ports),/scaletta del Daily|sequenza del parlato|riferimenti fuori/u);
    assert.deepEqual(calls,[]);
    assert.equal(job.review,undefined);
  }
});

test('a measured ten-minute take cannot loop through voice retries or lose its saved script',async()=>{
  for(const seconds of [600,622.5]){
    const {job,calls,ports}=setup();
    ports.voice=async()=>{calls.push('voice');throw new TgDurationError(seconds/job.product.seconds,seconds);};
    const error=await produceTg(job,'[]',ports).then(()=>assert.fail('A long take must not reach render'),e=>e);
    const failure=await recordProductionFailure(job,error,{
      signal:new AbortController().signal,editorialOnly:false,readJob:async()=>job,checkpoint:ports.checkpoint,
    });
    assert.equal(failure.editorialStop,true);
    assert.equal(failure.retry,false);
    assert.equal(job.state,'blocked');
    assert.equal(job.nextProductionAttemptAt,undefined);
    assert.ok(job.issues[0].includes(seconds.toFixed(2)));
    assert.ok(job.script&&job.research);
    assert.deepEqual(calls,['research','write','voice']);
  }
});

test('transient speech failures remain eligible for a technical retry with the existing script',async()=>{
  const {job,calls,ports}=setup();
  const failure=Object.assign(new Error('connection reset'),{code:'ECONNRESET'});
  ports.voice=async()=>{calls.push('voice');throw failure;};
  await assert.rejects(produceTg(job,'[]',ports),error=>error===failure);
  const result=await recordProductionFailure(job,failure,{
    signal:new AbortController().signal,editorialOnly:false,readJob:async()=>job,checkpoint:ports.checkpoint,
  });
  assert.equal(result.retry,true);
  assert.equal(job.state,'queued');
  assert.ok(job.nextProductionAttemptAt&&job.script);
  assert.deepEqual(calls,['research','write','voice']);
});

test('a lost ready-checkpoint response leaves the committed package available for upload',async()=>{
  const {job,ports}=setup(true);
  await produceTg(job,'[]',ports);
  const receipt=job.review;
  const result=await recordProductionFailure(job,Error('Mongo connection closed'),{
    signal:new AbortController().signal,editorialOnly:false,readJob:async()=>job,
    checkpoint:async()=>{assert.fail('Il pacchetto pronto non deve tornare in coda');},
  });
  assert.equal(result.completionRecovered,true);
  assert.equal(job.state,'ready');
  assert.equal(job.review,receipt);
});

test('an invalid package or manual run cannot become ready through the source-based worker',async()=>{
  const {job,calls,ports,assets}=setup(true);
  assets.pop();
  await assert.rejects(produceTg(job,'[]',ports),/non integro/u);
  assert.equal(job.state,'rendering');
  assert.equal(job.review,undefined);
  assert.deepEqual(calls,['render']);
  await assert.rejects(produceTg(job,'[]',{...ports,manualMediaReview:true}),/percorso automatico/u);
  assert.deepEqual(calls,['render']);
});
