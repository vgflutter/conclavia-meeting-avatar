import {test} from 'node:test';
import assert from 'node:assert/strict';
import {afterDaily,queueDailyShorts,queueDailyCovers} from '../../scripts/tg/mac-after-daily.mjs';

const published={state:'website-published',date:'2026-12-03',publicationKey:'a'.repeat(64),distributionEligible:true};

test('Short failures and a never-completing worker cannot delay or change the published Daily',async()=>{
 let starts=0;
 for(const launch of [()=>{starts++;throw Error('Shorts failed');},()=>{starts++;return new Promise(()=>{});}])assert.equal(queueDailyShorts(published,launch),published);
 queueDailyShorts({...published,state:'queued'},()=>{throw Error('Not yet published');});
 queueDailyShorts({...published,distributionEligible:false},()=>{throw Error('Not eligible');});
 await new Promise(resolve=>setImmediate(resolve));assert.equal(starts,2);
});

test('cover failures and a never-completing worker cannot delay or change the public Daily receipt',async()=>{
 let starts=0;
 for(const launch of [()=>{starts++;throw Error('Cover failed');},()=>{starts++;return new Promise(()=>{});}])assert.equal(queueDailyCovers(published,launch),published);
 queueDailyCovers({...published,state:'website-verification-pending'},()=>{throw Error('Unconfirmed Daily');});
 queueDailyCovers({...published,distributionEligible:false},()=>{throw Error('Ineligible Daily');});
 await new Promise(resolve=>setImmediate(resolve));assert.equal(starts,2);
});

test('the original programme starts only after the eligible public Daily',async()=>{
 let starts=0;
 const produce=async input=>{starts++;assert.deepEqual(input,{date:published.date,publicationKey:published.publicationKey});return {state:'ready'};};
 for(const daily of [{...published,state:'queued'},{...published,state:'website-verification-pending'},{...published,distributionEligible:false}]){
  assert.equal(await afterDaily(daily,produce),daily);
 }
 assert.equal(await afterDaily(published),published);
 assert.deepEqual(await afterDaily(published,produce),{...published,maQuindi:{state:'ready'}});
 assert.equal(starts,1);
});

test('a skip or an interruption in the original programme preserves the Daily receipt',async()=>{
 assert.deepEqual(await afterDaily(published,async()=>({state:'absent'})),{...published,maQuindi:{state:'absent'}});
 const failed=await afterDaily(published,async()=>{throw Error('programme failed');});
 assert.deepEqual({...failed,maQuindi:undefined},{...published,maQuindi:undefined});
 assert.equal(failed.maQuindi.state,'preparing');
});
