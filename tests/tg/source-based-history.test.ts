import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test,type TestContext} from 'node:test';
import {parseAgentSchedule} from '../../src/lib/tg/agent-schedule';
import {loadPublishedHistory,loadWorkerHistory} from '../../src/lib/tg/history';
import {TgRunModel} from '../../src/models/tg/TgRun';
import {TgDeliveryModel} from '../../src/models/tg/TgDelivery';

const {product}=parseAgentSchedule(JSON.parse(readFileSync(new URL('../../config/tg/daily-agent.json',import.meta.url),'utf8')));
const now=new Date('2027-01-01T05:00:00Z');
const job={product,edition:'it' as const,date:'2027-01-01'};
const publishedAt='2026-12-31T06:00:00Z';
const stories=[{key:'yesterday:1',headline:'Titolo pubblicato',claims:['Il voto è previsto per domani.']}];
const record={
  _id:'yesterday',edition:'it',date:'2026-12-31',state:'ready',
  script:{sentences:[{storyId:'1',text:'Bozza successiva privata'}]},
  sitePublication:{stories,publishedAt},
};

function archive(t:TestContext){
  const reads:{filter:unknown;limit?:number}[]=[],receipts:unknown[]=[],warnings:unknown[][]=[];
  const fixture={rows:[record] as unknown[],broken:''};
  t.mock.method(console,'warn',(...args:unknown[])=>warnings.push(args));
  t.mock.method(TgRunModel,'find',(filter:unknown)=>{
    const read={filter,limit:0};
    reads.push(read);
    return {
      select(){return this;},sort(){return this;},limit(count:number){read.limit=count;return this;},
      async lean(){if(fixture.broken==='runs')throw Error('Private database error');return fixture.rows;},
    };
  });
  t.mock.method(TgDeliveryModel,'find',(filter:unknown)=>{
    receipts.push(filter);
    return {select(){return this;},async lean(){if(fixture.broken==='receipts')throw Error('Private receipt error');return [];}};
  });
  return {fixture,reads,receipts,warnings};
}

test('the brief Daily reads one week of published speech in the same two archive queries across a calendar boundary',async t=>{
  const {reads,receipts,warnings,fixture}=archive(t);
  const first={...record,_id:'first',date:'2026-12-25',sitePublication:{stories,publishedAt:'2026-12-25T07:00:00Z'}};
  fixture.rows=[record,first];
  const result=await loadWorkerHistory(job,now);
  assert.deepEqual(reads,[{filter:{edition:'it',date:{$lt:job.date,$gte:first.date}},limit:7}]);
  assert.deepEqual(receipts,[{jobId:{$in:['yesterday','first']},state:'published'}]);
  assert.deepEqual(result,[record,first].map(r=>({id:r._id,date:r.date,edition:'it',publishedAt:new Date(r.sitePublication.publishedAt).toISOString(),stories})));
  fixture.rows=[{...record,sitePublication:undefined}];
  assert.deepEqual(await loadWorkerHistory(job,now),[],'an unpublished draft is not a fallback');
  fixture.rows=[];
  assert.deepEqual(await loadWorkerHistory(job,now),[]);
  assert.equal(receipts.length,2);
  assert.deepEqual(warnings,[]);
});

test('one broken receipt only excludes that day from ranking, strict review still rejects the archive',async t=>{
  const {fixture,warnings}=archive(t);
  const earlier={...record,_id:'earlier',date:'2026-12-29'};
  for(const sitePublication of [{publishedAt,stories:[]},{publishedAt,stories:[{claims:['  ']}]}]){
    fixture.rows=[record,{...record,_id:'broken',date:'2026-12-30',sitePublication},earlier];
    assert.deepEqual((await loadWorkerHistory(job,now)).map(day=>day.id),['yesterday','earlier']);
  }
  assert.equal(warnings.length,2);
  fixture.rows=[record,{...earlier,sitePublication:{publishedAt,stories:[]}}];
  await assert.rejects(loadPublishedHistory('it',job.date,now),/senza snapshot/u);
});

test('earlier source-based editions still request yesterday alone',async t=>{
  const {reads,fixture}=archive(t);
  fixture.rows=[];
  await loadWorkerHistory({...job,date:'2026-12-13'},new Date('2026-12-13T05:00Z'));
  assert.deepEqual(reads,[{filter:{edition:'it',date:'2026-12-12'},limit:1}]);
});

test('a saved selection or script skips both archive queries without modifying the checkpoint',async t=>{
  const {reads,receipts,warnings}=archive(t);
  const research={sources:[],stories:[],warnings:[],searchCalls:0,collectedAt:now.toISOString()};
  const script={title:'Titolo',description:'Descrizione',sentences:[]};
  for(const saved of [{research},{script},{research,script}]){
    const run={...job,...saved},before=structuredClone(run);
    assert.deepEqual(await loadWorkerHistory(run,now),[]);
    assert.deepEqual(run,before);
  }
  assert.deepEqual({reads,receipts,warnings},{reads:[],receipts:[],warnings:[]});
});

test('an unreadable comparison is omitted without leaking a receipt or storage error',async t=>{
  const {fixture,warnings}=archive(t);
  for(const broken of ['runs','receipts']){
    fixture.broken=broken;
    assert.deepEqual(await loadWorkerHistory(job,now),[]);
  }
  fixture.broken='';
  for(const sitePublication of [{publishedAt,stories:[]},{publishedAt:job.date+'T08:00:00Z',stories},
    {publishedAt,stories:[{claims:['Private receipt text','  ']}]}]){
    fixture.rows=[{...record,sitePublication}];
    assert.deepEqual(await loadWorkerHistory(job,now),[]);
  }
  assert.deepEqual(warnings,Array.from({length:5},()=>[JSON.stringify({event:'tg_previous_broadcast_unavailable'})]));
});

test('legacy, private and manual jobs retain strict seven-day history even when text is saved',async t=>{
  const {reads,fixture,warnings}=archive(t);
  fixture.rows=[{...record,sitePublication:{publishedAt,stories:[]}}];
  for(const other of [
    {...job,product:{...product,editorialMode:undefined}},
    {...job,product:{...product,textReviewMode:'manual' as const}},
    {...job,privateEditorial:{kind:'private-editorial' as const,publicationEligible:false as const,startedAt:publishedAt,deadline:now.toISOString()}},
  ]){
    await assert.rejects(loadWorkerHistory({...other,script:{title:'Titolo',description:'Descrizione',sentences:[]}},now),/senza snapshot/u);
  }
  await assert.rejects(loadPublishedHistory('it',job.date,now),/senza snapshot/u);
  assert.deepEqual(reads,Array.from({length:4},()=>({filter:{edition:'it',date:{$lt:job.date,$gte:'2026-12-25'}},limit:7})));
  assert.deepEqual(warnings,[]);
});
