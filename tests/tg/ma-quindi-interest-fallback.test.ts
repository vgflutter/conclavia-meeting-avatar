import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {test} from 'node:test';
import {ProviderHttpError} from '../../src/lib/podcast/provider-failure';
import {scriptDigest} from '../../src/lib/tg/editorial';
import {maQuindiProduct,type MaQuindiDraft,type MaQuindiInput,type MaQuindiReviews} from '../../src/lib/tg/ma-quindi-editorial';
import {runMaQuindi,type MaQuindiRuntime} from '../../src/lib/tg/ma-quindi';
import {freshnessFixture} from './freshness-fixture';
import {reviewFixture,scriptReviewFixture} from './fixtures';

const date='2026-12-09',now=new Date(date+'T10:00:00Z'),daily={date,publicationKey:'a'.repeat(64)};
const input:MaQuindiInput={date,now,archives:[],previous:[]};
const fixture=reviewFixture(now);
assert.ok(fixture.research&&fixture.script&&fixture.audit);
const first:MaQuindiDraft={state:'selected',question:'Perché una percentuale cambia?',topic:'Una distinzione tecnica',reason:'Una prima ipotesi da verificare.',clipThrough:1,
 source:{...daily,storyId:fixture.research.stories[0].id},research:fixture.research,
 script:{...fixture.script,title:'Perché una percentuale cambia?',sentences:[{...fixture.script.sentences[0],text:'Perché una percentuale cambia?'},...fixture.script.sentences.slice(1)]}};
const second:MaQuindiDraft={...first,question:'Perché consumo meno ma la bolletta scende poco?',topic:'Una conseguenza quotidiana',reason:'Spiega il ruolo della quota fissa.',
 source:{...daily,storyId:fixture.research.stories[1].id},script:{...first.script,title:'Perché consumo meno ma la bolletta scende poco?',
  sentences:[{...first.script.sentences[0],text:'Perché consumo meno ma la bolletta scende poco?'},...first.script.sentences.slice(1)]}};
function reviewsFor(draft:MaQuindiDraft,interesting=true,newAnswer=true,aPassed=true):MaQuindiReviews{
 const scriptSha256=scriptDigest(draft.script),reason=interesting&&newAnswer?'La domanda chiarisce una conseguenza concreta.':'Una differenza tecnica non basta a interessare il pubblico.';
 const scriptReview=scriptReviewFixture(maQuindiProduct,date,draft.research,draft.script,now);
 return {scriptSha256,audit:{...fixture.audit!,passed:aPassed,issues:aPassed?[]:['Fatto non supportato.'],scriptSha256,
  freshness:freshnessFixture(draft.research,draft.script,now)},
  scriptReview:{...scriptReview,passed:interesting&&newAnswer,issues:interesting&&newAnswer?[]:[reason]},rubric:{interesting,newAnswer,reason}};
}
const forbidden=async()=>assert.fail('An unapproved expensive stage was reached');
function runtimeFor(root:string,extra:Partial<MaQuindiRuntime>={}):MaQuindiRuntime{
 return {root,origin:'https://daily.conclavia.me',clock:()=>now,input:async()=>input,select:async()=>first,
  review:async draft=>reviewsFor(draft,false),reviewCopy:forbidden,freshen:forbidden,synthesize:forbidden,render:forbidden,inspect:forbidden,files:forbidden,
  deliver:async transfer=>transfer.status,...extra};
}
async function temporary(t:{after:(cleanup:()=>Promise<void>)=>unknown}){
 const root=await mkdtemp(path.join(tmpdir(),'ma-interest-fallback-'));t.after(()=>rm(root,{recursive:true,force:true}));return root;
}

test('B can reject interest and the one alternative reaches speech only after its own positive A/B',async t=>{
 const root=await temporary(t),calls:string[]=[];
 const runtime=runtimeFor(root,{select:async()=>{calls.push('select');return first;},
  async selectAlternative(actual,rejected){calls.push('alternative');assert.equal(actual.date,date);assert.equal(rejected.code,'no-angle');
   assert.match(rejected.reason,/percentuale/u);assert.ok(JSON.parse(await readFile(path.join(root,date,'interest-rejection.json'),'utf8')));return second;},
  async review(draft){calls.push('review:'+draft.question);return reviewsFor(draft,draft.question===second.question);},
  async reviewCopy(draft){calls.push('copy');assert.equal(draft.question,second.question);return {passed:true,issues:[],model:'fixture'};},
  async synthesize(job){calls.push('speech');assert.equal(job.script?.title,second.question);assert.equal(job.audit?.passed,true);assert.equal(job.scriptReview?.passed,true);throw Error('Speech reached after final approval');},
 });
 await assert.rejects(runMaQuindi(daily,runtime),/Speech reached after final approval/u);
 assert.deepEqual(calls,['select','review:'+first.question,'alternative','review:'+second.question,'copy','speech']);
 await assert.rejects(runMaQuindi(daily,runtime),/Speech reached after final approval/u);
 assert.deepEqual(calls,['select','review:'+first.question,'alternative','review:'+second.question,'copy','speech','speech']);
 const original=JSON.parse(await readFile(path.join(root,date,'reviews.json'),'utf8'));
 const alternative=JSON.parse(await readFile(path.join(root,date,'reviews-alternative.json'),'utf8'));
 assert.equal(original.rubric.interesting,false);assert.equal(alternative.rubric.interesting,true);
 assert.deepEqual(JSON.parse(await readFile(path.join(root,date,'selection.json'),'utf8')),first);
 assert.deepEqual(JSON.parse(await readFile(path.join(root,date,'selection-alternative.json'),'utf8')),second);
});

test('a repeated answer rejected by B is passed to the alternative as already-explained',async t=>{
 const root=await temporary(t);let alternatives=0;
 const runtime=runtimeFor(root,{review:async draft=>reviewsFor(draft,true,false),async selectAlternative(actual,rejected){
  alternatives++;assert.equal(rejected.code,'already-explained');return {state:'absent',code:'no-angle',reason:'Nessuna domanda alternativa utile.'};}});
 assert.equal((await runMaQuindi(daily,runtime)).state,'absent');await runMaQuindi(daily,runtime);assert.equal(alternatives,1);
});

test('an alternative also rejected by B ends the bounded search without speech or another selection',async t=>{
 const root=await temporary(t);let alternatives=0,reviews=0;
 const runtime=runtimeFor(root,{selectAlternative:async()=>{alternatives++;return second;},review:async draft=>{reviews++;return reviewsFor(draft,false);}});
 const result=await runMaQuindi(daily,runtime);assert.equal(result.state,'absent');
 assert.ok('reasonCode' in result);assert.equal(result.reasonCode,'review');
 await runMaQuindi(daily,runtime);assert.deepEqual([alternatives,reviews],[1,2]);
});

test('an A rejection or a provider credit stop cannot trigger interest fallback',async t=>{
 const root=await temporary(t);let alternatives=0;
 const runtime=runtimeFor(root,{selectAlternative:async()=>{alternatives++;return second;},review:async draft=>reviewsFor(draft,false,true,false)});
 assert.equal((await runMaQuindi(daily,runtime)).state,'absent');assert.equal(alternatives,0);
 await assert.rejects(readFile(path.join(root,date,'interest-rejection.json')),{code:'ENOENT'});
 const quotaRoot=await temporary(t);
 await assert.rejects(runMaQuindi(daily,runtimeFor(quotaRoot,{selectAlternative:async()=>{alternatives++;return second;},review:async()=>{
  throw new ProviderHttpError('OpenAI',429,{error:{code:'insufficient_quota',message:'Synthetic quota stop'}});
 }})),ProviderHttpError);
 assert.equal(alternatives,0);
});

test('interest fallback reuses the existing two-attempt technical request receipt',async t=>{
 const root=await temporary(t);let alternatives=0,initialReviews=0;
 const runtime=runtimeFor(root,{review:async draft=>{initialReviews++;return reviewsFor(draft,false);},
  async selectAlternative(){alternatives++;throw TypeError('fetch failed');}});
 await assert.rejects(runMaQuindi(daily,runtime),/fetch failed/u);
 await assert.rejects(runMaQuindi(daily,runtime),/fetch failed/u);
 assert.equal((await runMaQuindi(daily,runtime)).state,'absent');await runMaQuindi(daily,runtime);
 assert.deepEqual([alternatives,initialReviews],[2,1]);
 assert.equal(JSON.parse(await readFile(path.join(root,date,'selection-alternative-retry.json'),'utf8')).uncertainCharge,true);
});

test('a previously delivered absence and legacy B without rubric metadata remain terminal',async t=>{
 const root=await temporary(t);await runMaQuindi(daily,runtimeFor(root));let alternatives=0;
 await runMaQuindi(daily,runtimeFor(root,{selectAlternative:async()=>{alternatives++;return second;}}));assert.equal(alternatives,0);
 const legacyRoot=await temporary(t);
 await runMaQuindi(daily,runtimeFor(legacyRoot,{selectAlternative:async()=>{alternatives++;return second;},review:async draft=>{
  const reviewed=reviewsFor(draft,false);delete reviewed.rubric;return reviewed;
 }}));assert.equal(alternatives,0);
});
