import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {classifyEditorialFindings,composeStoryRecovery,recoveryState,usableReserves} from '../../src/lib/tg/editorial-recovery';
import {validateFreshness} from '../../src/lib/tg/freshness';
import {scriptDigest,auditTargets} from '../../src/lib/tg/editorial';
import {produceTg,type TgProductionPorts} from '../../src/lib/tg/pipeline';
import {writeEdition} from '../../src/lib/tg/agents';
import {scriptReviewFixture} from './fixtures';
import type {TgJob,TgResearch,TgScript} from '../../src/lib/tg/types';

const captured=JSON.parse(readFileSync(new URL('./fixtures/editorial-completion-20261101.json',import.meta.url),'utf8')) as {job:TgJob};
const fresh=()=>structuredClone(captured.job),now=new Date(captured.job.audit!.freshness!.checkedAt),originalJson=JSON.stringify(captured);
const roma='c_99770c07f0aafb69b1af7273',bosnia='c_20107e3eccd70748e269f3d5';
const forbidden=async():Promise<never>=>{throw Error('No provider, RSS, research, complete rewrite or media in offline replay');};
function check(research:TgResearch,script:TgScript,checks=captured.job.audit!.freshness!.checks){
 const retained=checks.filter(c=>research.stories.some(s=>s.id===c.storyId));
 const web=Object.fromEntries(retained.map(c=>[c.storyId,[...new Set([...c.webUrls,...(c.latest?.webUrls??[])])]]));
 return validateFreshness({checks:Object.fromEntries(retained.map(({storyId,...c})=>[storyId,structuredClone(c)]))},research,script,[],web,now);
}
test('actual November 1 negatives are scoped to their exact stories, not a global failure',()=>{
 const job=fresh(),findings=classifyEditorialFindings(job);
 assert.deepEqual(findings.map(f=>f.storyIds[0]).sort(),[roma,bosnia].sort());assert.ok(findings.every(f=>f.kind==='unusable-story'));
 const review=check(job.research!,job.script!);
 assert.equal(review.passed,false);assert.equal(review.issues.length,1);assert.ok(review.issues[0].startsWith(roma+':'));
 assert.equal(job.audit!.checks!.every(c=>c.status==='supported'),true);assert.equal(job.scriptReview!.passed,true);
 const scoped=classifyEditorialFindings({...job,audit:{...job.audit!,freshness:review,issues:review.issues}});
 assert.deepEqual(scoped.map(f=>f.storyIds),[[roma]]);
 assert.equal(JSON.stringify(captured),originalJson);
});

test('Bosnia uses the explicitly cited, corroborated dated web source; no automatic source admission',()=>{
 const job=fresh(),research=job.research!,script=job.script!,checks=structuredClone(job.audit!.freshness!.checks),c=checks.find(c=>c.storyId===bosnia)!;
 const article=research.sources.find(s=>s.id==='web_343210d98cc47bf889bbcaf0')!;
 assert.ok(c.webUrls.includes(article.url));assert.ok(!c.sourceIds.includes(article.id));
 assert.ok(!check(research,script,checks).issues.some(s=>s.startsWith(bosnia+':')));
 const withoutCitation=structuredClone(checks);withoutCitation.find(c=>c.storyId===bosnia)!.webUrls=c.webUrls.filter(url=>url!==article.url);
 assert.ok(!check(research,script,withoutCitation).issues.some(s=>s.startsWith(bosnia+':')),'The two explicitly cited RSS originals now fit 72h without the web citation');
 const unpaired=structuredClone(withoutCitation);Object.assign(unpaired.find(c=>c.storyId===bosnia)!,{sourceIds:[c.sourceIds[0]],webUrls:[],sourcePair:undefined});
 assert.ok(check(research,script,unpaired).issues.some(s=>s.startsWith(bosnia+':')),'Uncited dossier membership still cannot supply the second origin');
 const webOnly=structuredClone(checks);Object.assign(webOnly.find(c=>c.storyId===bosnia)!,{sourceIds:[c.sourceIds[0]],sourcePair:undefined});
 const old=structuredClone(research);old.sources.find(s=>s.id===article.id)!.publishedAt='2026-10-28T12:00:00Z';
 assert.ok(check(old,script,webOnly).issues.some(s=>s.startsWith(bosnia+':')),'Publication clock, not retrieval time');
 const wire=structuredClone(research);wire.sources.find(s=>s.id===article.id)!.independentGroup='mediaset.it';
 assert.ok(check(wire,script,webOnly).issues.some(s=>s.startsWith(bosnia+':')),'Same original origin is not independent');
 const otherStory=structuredClone(research);otherStory.stories.find(s=>s.id===bosnia)!.sourceIds=otherStory.stories.find(s=>s.id===bosnia)!.sourceIds.filter(id=>id!==article.id);
 assert.ok(check(otherStory,script,webOnly).issues.some(s=>s.startsWith(bosnia+':')),'An URL outside the story registry is insufficient');
 assert.deepEqual(checks,job.audit!.freshness!.checks);
});

test('an unscoped temporal failure remains global alongside a real local failure',()=>{
 const job=fresh();job.audit!.freshness!.issues.push('Il controllo di attualità non copre tutte le storie');
 assert.ok(classifyEditorialFindings(job).some(f=>f.kind==='global'));
 const different=fresh();different.script!.title+=' · nuova versione';assert.deepEqual(classifyEditorialFindings(different),[],'No findings inherited across hashes');
});

test('actual copy is recoverable offline: exclude only the stale item, keep the supported ones and verify the final hash',async()=>{
 const job=fresh(),before=structuredClone(job),updated=check(job.research!,job.script!);
 job.audit={...job.audit!,freshness:updated,issues:updated.issues};
 const expected=composeStoryRecovery(job.product,job.research!,job.script!,roma);
 assert.equal(usableReserves(job.research!,recoveryState(job),now).length,0,'The real job has no verified reserve; rejected candidates are not promoted');
 let calls=0;
 const ports:TgProductionPorts={editorialRecovery:true,maximumEditorialRepairs:3,editorialOnly:true,now:()=>now,research:forbidden,write:forbidden,audit:forbidden,reviewScript:forbidden,patch:forbidden,writeReplacement:forbidden,voice:forbidden,render:forbidden,editorialReady:async()=>{},checkpoint:async(state,data)=>{Object.assign(job,structuredClone(data),{state});},verifyPair:async(r,s)=>{
  calls++;assert.deepEqual(s,expected.script);assert.deepEqual(r.stories,expected.research.stories);assert.deepEqual(r.sources,expected.research.sources);assert.deepEqual(r.dossier,expected.research.dossier);
  const removed=r.selectionReport!.candidates.find(c=>c.id===roma)!;assert.equal(removed.decision,'excluded');assert.equal(removed.reason,updated.issues[0]);
  // Controlled verifier output exercises orchestration, NOT a real new AI verdict.
  // The actual historical failures above remain the starting point of this replay.
  const freshness=check(r,s);assert.equal(freshness.passed,true);
  const audit={...structuredClone(before.audit!),passed:true,issues:[],checkedAt:now.toISOString(),scriptSha256:scriptDigest(s),freshness,checks:auditTargets(s).map(t=>({key:t.key,status:'supported' as const,evidence:'Offline controlled verifier; not a paid factual judgment',sourceUrls:[]}))};
  return {audit,scriptReview:scriptReviewFixture(job.product,job.date,r,s,now)};
 }};
 await produceTg(job,'[]',ports);
 assert.equal(calls,1);assert.equal(job.state,'editorial_ready');assert.equal(job.editorialRepairs,1);assert.equal(job.attempts,before.attempts);
 assert.equal(job.research!.stories.length,7);assert.ok(job.research!.stories.some(s=>s.id===bosnia));
 assert.deepEqual(job.script!.sentences,before.script!.sentences.filter(s=>s.storyId!==roma));
 assert.equal(job.audit!.scriptSha256,scriptDigest(job.script!));assert.equal(job.scriptReview!.scriptSha256,scriptDigest(job.script!));assert.equal(job.textApproval,undefined);assert.deepEqual(job.assets,[]);
 assert.equal(JSON.stringify(captured),originalJson,'The real blocked job and counters are unchanged');
});

test('the last permitted recovery still needs final A/B and preserves a draft if A rejects',async()=>{
 const job=fresh(),updated=check(job.research!,job.script!);job.audit={...job.audit!,freshness:updated,issues:updated.issues};job.editorialRepairs=2;
 let calls=0;await produceTg(job,'[]',{editorialRecovery:true,maximumEditorialRepairs:3,editorialOnly:true,now:()=>now,research:forbidden,write:forbidden,audit:forbidden,reviewScript:forbidden,patch:forbidden,voice:forbidden,render:forbidden,checkpoint:async(state,data)=>{Object.assign(job,structuredClone(data),{state});},verifyPair:async(r,s)=>{
  calls++;return {audit:{...fresh().audit!,passed:false,issues:['sentence_1: dettaglio tuttora non verificabile'],freshness:check(r,s),scriptSha256:scriptDigest(s),checks:[{key:'sentence_1',status:'unsupported',evidence:'Controlled substantive negative; not a stylistic preference',sourceUrls:[]}]},scriptReview:scriptReviewFixture(job.product,job.date,r,s,now)};
 }});
 assert.equal(calls,1);assert.equal(job.state,'blocked');assert.equal(job.editorialRepairs,3);assert.ok(job.script!.sentences.length);assert.equal(job.audit!.passed,false);assert.equal(job.textApproval,undefined);
});

test('the real writer contract develops the selected stories without a word target, with the same dossier and output budget',async t=>{
 const job=fresh(),keys=['TG_AI_ENABLED','PODCAST_AI_ENABLED','OPENAI_API_KEY','TG_RESEARCH_TRACE_DIR'],previous=keys.map(k=>process.env[k]);
 Object.assign(process.env,{TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'offline-only'});delete process.env.TG_RESEARCH_TRACE_DIR;
 t.after(()=>keys.forEach((k,i)=>previous[i]===undefined?delete process.env[k]:process.env[k]=previous[i]));
 let calls=0,preserved=0;t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{calls++;const q=JSON.parse(String(init?.body));assert.equal(q.max_output_tokens,20000);assert.match(q.input,/No total word target/u);assert.doesNotMatch(q.input,/650–720 spoken words|BODY target around/u);assert.equal(q.tools,undefined);
  return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({title:job.script!.title,description:job.script!.description,headlines:Object.fromEntries(job.script!.headlines!.map(h=>[h.storyId,h.title])),cards:Object.fromEntries(job.script!.cards!.map(c=>[c.storyId,{context:c.context,change:c.change}])),sentences:Object.fromEntries(job.research!.stories.map(s=>[s.id,job.script!.sentences.filter(v=>v.storyId===s.id)]))})}]}]});
 });
 await writeEdition(job.product,job.research!,new AbortController().signal,undefined,job.date,async()=>{preserved++;});
 assert.equal(calls,1);assert.equal(preserved,1,'A complete writer draft remains available before any negative A/B');
});
