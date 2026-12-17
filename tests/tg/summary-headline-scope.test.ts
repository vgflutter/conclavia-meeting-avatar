import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {beforeEach,test} from 'node:test';
import {checkedDailyFixture} from './editorial-fixture';
import {freshnessFixture} from './freshness-fixture';
import {scriptReviewFixture} from './fixtures';
import {parseAgentSchedule} from '../../src/lib/tg/agent-schedule';
import {dailyCopyIssues,dailyFormIssues,scriptDigest} from '../../src/lib/tg/editorial';
import {dailyScriptDepthIssues} from '../../src/lib/tg/script-depth';
import {produceTg,type TgProductionPorts} from '../../src/lib/tg/pipeline';
import {publicationSummaryIsPreserved} from '../../src/lib/tg/presentation';
import {validateScriptReview} from '../../src/lib/tg/script-review';
import type {TgJob,TgScript} from '../../src/lib/tg/types';

const current=new Date('2026-12-11T07:00:00Z');
const headline='Il consiglio approva il piano per gli autobus elettrici.';
const {product}=parseAgentSchedule(JSON.parse(readFileSync(new URL('../../config/tg/daily-agent.json',import.meta.url),'utf8')));delete product.editorialMode; // Explicit legacy AI-review fixture.
beforeEach(t=>{
 assert.ok('mock' in t,'The per-test mock lifecycle is required');
 t.mock.method(globalThis,'fetch',async()=>assert.fail('Regression ports must never contact a provider'));
});

function fixture(at=current){
 const job=checkedDailyFixture(at,product),storyId=job.research!.stories[0].id;
 job.state='verifying';job.research!.stories=job.research!.stories.slice(0,1);
 job.script!.sentences=job.script!.sentences.filter(s=>['intro','outro',storyId].includes(s.storyId));
 job.script!.title=headline;job.script!.description=headline;
 job.script!.headlines=[{storyId,title:headline}];delete job.script!.cards;
 delete job.audit;delete job.scriptReview;delete job.manifest;delete job.finalReview;job.assets=[];
 return job;
}
function pair(job:TgJob,script:TgScript,at:Date,negative?:'A'|'B'){
 const checked=checkedDailyFixture(at,job.product),research=job.research!;
 const audit={...checked.audit!,scriptSha256:scriptDigest(script),freshness:freshnessFixture(research,script,at)};
 audit.freshness.evidenceRetrievedAt=Object.fromEntries(research.stories.map(s=>[s.id,at.toISOString()]));
 let scriptReview=scriptReviewFixture(job.product,job.date,research,script,at);
 if(negative==='A'){
  audit.passed=false;audit.issues=['title: La decisione è attribuita a un soggetto non sostenuto dalle prove.'];
 }
 if(negative==='B')scriptReview=validateScriptReview({
  reviewedSentenceCount:script.sentences.length,
  summary:'La verifica sintetica identifica un problema sostanziale nel riepilogo, senza un giudizio sui fatti reali.',
  findings:[],descriptionIssue:'Il riepilogo non identifica chi ha deliberato né quale decisione sia stata presa.',
  dossierChecks:Object.fromEntries(research.stories.map(s=>[s.id,{omissions:[]}]))},
 job.product,job.date,research,script,'synthetic-offline-B',at);
 return {audit,scriptReview};
}
function ports(job:TgJob,at:Date,verifyPair:NonNullable<TgProductionPorts['verifyPair']>,patch?:TgProductionPorts['patch']):TgProductionPorts{
 const forbidden=async():Promise<never>=>assert.fail('No research, rewrite, media or extra provider stage belongs to this test');
 return {now:()=>at,editorialRecovery:true,editorialOnly:true,
  editorialReady:async snapshot=>{assert.equal(snapshot.state,'editorial_ready');},
  checkpoint:async(state,data)=>{Object.assign(job,data,{state});},
  research:forbidden,write:forbidden,audit:forbidden,reviewScript:forbidden,voice:forbidden,render:forbidden,
  verifyPair,...(patch?{patch}:{})};
}

test('a complete current summary equal to the headline reaches independent A/B without a forced wording patch',async()=>{
 const job=fixture(),before=structuredClone(job.script),calls:string[]=[];
 assert.deepEqual([...dailyFormIssues(job.script!,true),...dailyCopyIssues(job.script!,true),...dailyScriptDepthIssues(job.product,job.script!)],[]);
 await produceTg(job,'[]',ports(job,current,async(_research,script)=>{
  calls.push('A/B');assert.equal(script.description,headline);return pair(job,script,current);
 },async()=>assert.fail('An equal complete sentence is not a reason to buy a wording patch')));
 assert.deepEqual(calls,['A/B']);assert.equal(job.state,'editorial_ready');
 assert.deepEqual(job.script,before);assert.equal(job.approvedAt,undefined,'Text acceptance does not publish or approve media');
});

test('empty current summaries are still repaired before A/B',async()=>{
 for(const description of ['', '   ']){
  const job=fixture();job.script!.description=description;let calls=0;
  const stop=Error('Synthetic stop at the existing empty-summary repair');
  await assert.rejects(produceTg(job,'[]',ports(job,current,async()=>assert.fail('Empty copy cannot reach A/B'),async(_research,_script,issues)=>{
   calls++;assert.ok(issues.some(issue=>issue.startsWith('description:')));throw stop;
  })),error=>error===stop);
  assert.equal(calls,1);assert.equal(job.approvedAt,undefined);
 }
});

test('publication copy that cannot preserve the complete summary is still repaired before A/B',async()=>{
 const job=fixture();job.script!.description=('Il consiglio ha approvato il piano per gli autobus elettrici. ').repeat(45).trim();
 assert.ok(job.script!.description.length<3500);
 assert.equal(publicationSummaryIsPreserved(job),false);
 const stop=Error('Synthetic stop at incomplete channel-copy repair');let calls=0;
 await assert.rejects(produceTg(job,'[]',ports(job,current,async()=>assert.fail('Incomplete channel copy cannot reach A/B'),async(_research,_script,issues)=>{
  calls++;assert.ok(issues.some(issue=>issue.includes('non entra nella copia di pubblicazione')));throw stop;
 })),error=>error===stop);
 assert.equal(calls,1);assert.equal(job.approvedAt,undefined);
});

test('an equal complete summary still stops on a factual A rejection',async()=>{
 const job=fixture();let calls=0;
 await produceTg(job,'[]',ports(job,current,async(_research,script)=>{calls++;return pair(job,script,current,'A');}));
 assert.equal(calls,1);assert.equal(job.state,'blocked');assert.equal(job.audit!.passed,false);
 assert.ok(job.issues.some(issue=>issue.startsWith('title:')));assert.equal(job.approvedAt,undefined);
});

test('substantively incomplete summary text still stops on the independent B judgement',async()=>{
 const job=fixture();job.script!.description='Approvato.';let calls=0;
 await produceTg(job,'[]',ports(job,current,async(_research,script)=>{calls++;return pair(job,script,current,'B');}));
 assert.equal(calls,1);assert.equal(job.state,'blocked');assert.equal(job.scriptReview!.passed,false);
 assert.ok(job.issues.some(issue=>issue.startsWith('description:')));assert.equal(job.approvedAt,undefined);
});

test('the same equality in a legacy edition retains its previous pre-A/B repair',async()=>{
 const at=new Date('2026-12-03T07:00:00Z'),job=fixture(at);let calls=0;
 const stop=Error('Synthetic stop at legacy summary repair');
 await assert.rejects(produceTg(job,'[]',ports(job,at,async()=>assert.fail('Legacy policy is preserved'),async(_research,_script,issues)=>{
  calls++;assert.ok(issues.some(issue=>issue.startsWith('description:')));throw stop;
 })),error=>error===stop);
 assert.equal(calls,1);assert.equal(job.approvedAt,undefined);
});
