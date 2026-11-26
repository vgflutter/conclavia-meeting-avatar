import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test,type TestContext} from 'node:test';
import {judgeEdition} from '../../src/lib/tg/agents';
import {auditReferenceContract} from '../../src/lib/tg/audit-context';
import {scriptDigest} from '../../src/lib/tg/editorial';
import {classifyEditorialFindings} from '../../src/lib/tg/editorial-recovery';
import {freshnessSchema,researchDigest,validateFreshness} from '../../src/lib/tg/freshness';
import {auditIsCurrent,auditIsBound} from '../../src/lib/tg/review';
import type {TgAuditEvidence} from '../../src/lib/tg/evidence-cache';
import type {TgResearch,TgScript,TgProduct,TgAudit,TgScriptReview,TgJob} from '../../src/lib/tg/types';

const f=JSON.parse(readFileSync(new URL('./fixtures/future-announcement-real-20261106.json',import.meta.url),'utf8')) as {
 provenance:{jobId:string;checkedAt:string};product:TgProduct;research:TgResearch;script:TgScript;
 audit:TgAudit;scriptReview:TgScriptReview;evidence:TgAuditEvidence;evidenceReferences:unknown;
 providerResponse:{status:string;model:string;output:{content:{type:string;text:string}[]}[]};
};
const now=new Date(f.provenance.checkedAt),futureIds=['c_fe443efbb932d6fdbbc41ee4','c_b20e67d30edb69181b4eae34'];
function offline(t:TestContext){
 t.mock.timers.enable({apis:['Date'],now:now.getTime()});
 const env={TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'offline-not-a-key',PODCAST_OPENAI_MODEL:'gpt-5.4-mini',TG_RESEARCH_TRACE_DIR:undefined};
 const old=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
 for(const[k,v]of Object.entries(env))if(v===undefined)delete process.env[k];else process.env[k]=v;
 t.after(()=>{for(const[k,v]of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;});
 let calls=0;
 const replay=async(research=f.research,script=f.script,response=f.providerResponse)=>{
  const evidence={...structuredClone(f.evidence),verification:{version:1 as const,checkedAt:f.audit.freshness!.evidenceCheckedAt!,researchSha256:researchDigest(research),scriptSha256:scriptDigest(script)}};
  t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
   calls++;assert.equal(String(url),'https://api.openai.com/v1/responses');
   const body=JSON.parse(String(init?.body));assert.equal(body.text.format.name,'tg_freshness_audit','No new research, writer, patch or media');assert.equal(body.model,'gpt-5.4');
   assert.match(body.instructions,/Never present an old event as happening today or a future action as completed/u);
   return Response.json(response);
  });
  return judgeEdition(f.product,research,script,evidence,new AbortController().signal,[],now);
 };
 return {replay,calls:()=>calls};
}

test('original failure is a future-date veto on two explicitly pending reports, with all factual targets supported',()=>{
 assert.equal(f.provenance.jobId,'307bd4c795d7009369b18cdf');
 assert.deepEqual(f.audit.freshness!.issues,futureIds.map(id=>`${id}: data del fatto futura o non verificabile`));
 assert.ok(f.audit.checks!.every(c=>c.status==='supported'));
 assert.deepEqual(f.audit.freshness!.checks.filter(c=>futureIds.includes(c.storyId)).map(c=>c.eventDate),['2026-11-10','2026-11-08']);
 assert.match(f.script.sentences.filter(s=>s.storyId===futureIds[0]).map(s=>s.text).join(' '),/sono previsti colloqui/u);
 assert.match(f.script.sentences.filter(s=>s.storyId===futureIds[1]).map(s=>s.text).join(' '),/annuncerà domenica/u);
 assert.deepEqual(auditReferenceContract(f.research,f.script,f.evidence).references,f.evidenceReferences,'Original evidence IDs retain their precise URLs and provenance');
});

test('same real A response preserves both announced services and original dates without new evidence or automatic approval',async t=>{
 const h=offline(t),before=JSON.stringify(f),audit=await h.replay();
 assert.equal(h.calls(),1);assert.equal(audit.passed,true);assert.equal(audit.freshness!.passed,true);assert.deepEqual(audit.issues,[]);
 assert.deepEqual(audit.checks,f.audit.checks,'No factual verdict or citation changes');
 assert.deepEqual(audit.freshness!.checks,f.audit.freshness!.checks,'No reinterpretation of the original dates');
 const job={id:f.provenance.jobId,date:'2026-11-06',product:f.product,state:'verifying',research:f.research,script:f.script,audit,scriptReview:f.scriptReview,issues:[]} as unknown as TgJob;
 const findings=classifyEditorialFindings(job);
 assert.ok(!findings.some(c=>c.kind==='unusable-story'&&c.storyIds.some(id=>futureIds.includes(id))),'No reserve substitution solely for the scheduled date');
 assert.ok(findings.some(c=>c.kind==='local-text'),'The original B comprehension objection must still be resolved');
 assert.equal(f.scriptReview.passed,false);assert.equal(auditIsCurrent(job,now),false);assert.equal(auditIsBound(job,now),false);
 assert.equal(JSON.stringify(f),before,'The historical failed job and its judgements are not changed');
});

test('the existing schema documents scheduled dates without new fields, states or source-date exceptions',()=>{
 const fields=freshnessSchema(f.research,[],f.evidence.webByStory).properties.checks.properties[futureIds[0]].properties;
 assert.match(fields.eventDate.description,/may be future for a verified pending event/u);
 assert.match(fields.eventDate.description,/announcement date and pending status/u);
 assert.equal(fields.eventDate.maxLength,10);assert.deepEqual(fields.status.enum,['new','update','duplicate','stale','unverifiable']);
});

test('counterfactual completed wording still fails when A identifies that the evidence only supports a planned event',async t=>{
 const h=offline(t),script=structuredClone(f.script),response=structuredClone(f.providerResponse);
 const index=script.sentences.findIndex(s=>s.storyId===futureIds[0]);
 script.sentences[index].text=script.sentences[index].text.replace('sono previsti colloqui','si sono svolti colloqui');
 const content=response.output.flatMap(o=>o.content).find(c=>c.type==='output_text')!,decision=JSON.parse(content.text);
 // Explicit adversarial counterfactual: this tests propagation of a factual
 // rejection, not a claim that a simulated model has independently found it.
 decision.checks[`sentence_${index}`]={...decision.checks[`sentence_${index}`],status:'unsupported',evidence:'Il testo presenta come svolti colloqui che le prove descrivono soltanto come previsti per il 10 e 11 novembre.'};
 content.text=JSON.stringify(decision);
 const audit=await h.replay(f.research,script,response);
 assert.equal(audit.passed,false);assert.equal(audit.checks!.find(c=>c.key===`sentence_${index}`)!.status,'unsupported');
 assert.match(audit.issues.join(' '),/previsti per il 10 e 11 novembre/u);assert.notEqual(audit.scriptSha256,f.audit.scriptSha256);
});

test('future source publications, expired receipts, invalid calendar dates and negative freshness judgements remain rejected',()=>{
 const validate=(r=f.research,checks=f.audit.freshness!.checks,checkedAt=f.audit.freshness!.evidenceCheckedAt)=>validateFreshness({checks:Object.fromEntries(checks.map(({storyId,...c})=>[storyId,c]))},r,f.script,[],f.evidence.webByStory,now,checkedAt);
 const futureSources=structuredClone(f.research);
 futureSources.sources.forEach(s=>{if(futureSources.stories.find(s=>s.id===futureIds[0])!.sourceIds.includes(s.id))s.publishedAt='2026-11-07T08:00:00Z';});
 assert.equal(validate(futureSources).passed,false,'A future event does not make future publications acceptable');
 assert.equal(validate(f.research,f.audit.freshness!.checks,new Date(now.getTime()-6*60000).toISOString()).passed,false);
 for(const patch of [{eventDate:'2026-02-31'},{eventDate:''},{status:'unverifiable' as const},{status:'stale' as const}]){
  const checks=structuredClone(f.audit.freshness!.checks);Object.assign(checks.find(c=>c.storyId===futureIds[0])!,patch);
  assert.equal(validate(f.research,checks).passed,false,JSON.stringify(patch));
 }
});
