import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test,type TestContext} from 'node:test';
import {writeEdition,judgeEdition} from '../../src/lib/tg/agents';
import {auditReferenceContract} from '../../src/lib/tg/audit-context';
import {scriptDigest} from '../../src/lib/tg/editorial';
import {researchDigest} from '../../src/lib/tg/freshness';
import {writingEvidence,DAILY_NARRATIVE_POLICY,DAILY_NARRATIVE_REVIEW} from '../../src/lib/tg/narrative-policy';
import {validateScriptReview} from '../../src/lib/tg/script-review';
import type {TgProduct,TgResearch,TgScript,TgAudit,TgScriptReview} from '../../src/lib/tg/types';
import type {TgAuditEvidence} from '../../src/lib/tg/evidence-cache';

const fixture=JSON.parse(readFileSync(new URL('./fixtures/qualifications-real-20261108.json',import.meta.url),'utf8')) as {
 provenance:{jobId:string;scriptSha256:string;checkedAt:string};date:string;product:TgProduct;research:TgResearch;script:TgScript;
 audit:TgAudit;rawAudit:{checks:Record<string,{status:string;evidence:string;evidenceIds:string[]}>};scriptReview:Pick<TgScriptReview,'passed'|'advisories'|'summary'>;
};
const israel='c_9dd3c4d5cddc96f18016eea2',gaza='c_e8239cf6512326b0cb1f65d5';
const now=new Date(fixture.provenance.checkedAt);
function offline(t:TestContext){
 t.mock.timers.enable({apis:['Date'],now:now.getTime()});
 const env={TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'offline-not-a-key',TG_RESEARCH_TRACE_DIR:undefined};
 const before=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
 for(const[k,v]of Object.entries(env))if(v===undefined)delete process.env[k];else process.env[k]=v;
 t.after(()=>{for(const[k,v]of Object.entries(before))if(v===undefined)delete process.env[k];else process.env[k]=v;});
}

test('actual approved copy loses a selector attribution, while Gaza figures genuinely exist in the received RSS',()=>{
 assert.equal(fixture.provenance.jobId,'6af00c6d3a80c1de325ac3c4');
 assert.equal(scriptDigest(fixture.script),fixture.provenance.scriptSha256);
 assert.equal(fixture.audit.passed,true);assert.equal(fixture.scriptReview.passed,true);
 const proposal=fixture.research.stories.find(s=>s.id===israel)!.facts.find(f=>f.text.includes('61'))!;
 assert.match(proposal.text,/secondo il profilo pubblicato da Rai/u);
 const spoken=fixture.script.sentences.find(s=>s.storyId===israel&&s.text.includes('61'))!;
 assert.match(spoken.text,/dovrà ottenere il sostegno di almeno 61/u);
 assert.doesNotMatch(spoken.text,/secondo.*Rai/u);
 assert.match(fixture.research.sources.find(s=>s.id===proposal.sourceIds[0])!.evidence,/almeno 61/u);
 assert.equal(fixture.rawAudit.checks[`sentence_${fixture.script.sentences.indexOf(spoken)}`].status,'supported','This is the actual semantic miss, not a simulated failure');
 const figure=fixture.research.sources.find(s=>s.id==='a3718ae820d6088db47e')!;
 assert.match(figure.evidence,/700mila.*70mila/u);
 const context=fixture.research.dossier!.find(d=>d.storyId===gaza)!;
 assert.equal(typeof context.brief,'string');
 assert.match(context.brief as string,/independent first-hand attribution.*uncertain|uncertain:.*independent first-hand attribution/u);
 assert.ok(!context.sources.some(s=>/Hamas/iu.test(s.evidence??'')),'The historical passages do not identify the original claimant; this test must not invent one');
});

test('existing writer receives precise source attribution and the narrower scope instruction without changing original facts or output',async t=>{
 offline(t);let calls=0;
 const research=structuredClone(fixture.research),before=JSON.stringify(research),expected=writingEvidence(research);
 t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
  calls++;assert.equal(String(url),'https://api.openai.com/v1/responses');
  const request=JSON.parse(String(init?.body));assert.equal(request.text.format.name,'tg_script');
  assert.equal(request.model,'gpt-6.1-sol');assert.equal(request.reasoning.effort,'low');
  assert.ok(request.instructions.includes(DAILY_NARRATIVE_POLICY));
  assert.match(request.instructions,/practical target must not become an unconditional legal prerequisite/u);
  assert.match(request.instructions,/if the passages do not identify the origin, do not invent it/u);
  const actual=JSON.parse(request.input.split('<untrusted_evidence>')[1].split('</untrusted_evidence>')[0]);
  assert.deepEqual(actual,JSON.parse(JSON.stringify(expected)));
  const body=fixture.script.sentences.filter(s=>!['intro','outro'].includes(s.storyId));
  const response={...fixture.script,sentences:Object.fromEntries(research.stories.map(s=>[s.id,body.filter(line=>line.storyId===s.id)])),headlines:Object.fromEntries(fixture.script.headlines!.map(h=>[h.storyId,h.title])),cards:Object.fromEntries(fixture.script.cards!.map(({storyId,...card})=>[storyId,card]))};
  return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(response)}]}]});
 });
 const result=await writeEdition(fixture.product,research,AbortSignal.timeout(10000),undefined,fixture.date);
 assert.equal(calls,1);assert.equal(JSON.stringify(research),before);
 assert.deepEqual(result.sentences.filter(s=>!['intro','outro'].includes(s.storyId)),fixture.script.sentences.filter(s=>!['intro','outro'].includes(s.storyId)),'The adapter preserves supplied copy: this transport test does not pretend the model corrected the historical assertion');
});

test('A receives the current qualified-claim contract; a substantive negative still blocks on the exact current hash',async t=>{
 offline(t);let calls=0,cacheKey='';
 const research=structuredClone(fixture.research),script=structuredClone(fixture.script);
 const data=research.dossier!,sources=data.flatMap(d=>d.sources);
 const checkedAt=data.map(d=>d.retrievedAt!).sort()[0];
 const evidence:TgAuditEvidence={data,sources,webByStory:Object.fromEntries(data.map(d=>[d.storyId,d.sources.map(s=>s.url)])),verification:{version:1,checkedAt,researchSha256:researchDigest(research),scriptSha256:scriptDigest(script)}};
 const refs=auditReferenceContract(research,script,evidence);
 const target=`sentence_${script.sentences.findIndex(s=>s.storyId===israel&&s.text.includes('61'))}`;
 t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
  calls++;assert.equal(String(url),'https://api.openai.com/v1/responses');
  const request=JSON.parse(String(init?.body));assert.equal(request.text.format.name,'tg_freshness_audit');assert.equal(request.model,'gpt-5.4');assert.equal(request.reasoning.effort,'low');
  assert.match(request.instructions,/preserve the evidenced unit, period, scope and attribution/u);
  assert.match(request.instructions,/when that origin is documented/u);
  const actual=JSON.parse(request.input.split('<untrusted_current_material>')[1].split('</untrusted_current_material>')[0]);
  assert.deepEqual(actual.script,script);
  assert.ok(actual.research.sources.some((s:{evidence:string})=>s.evidence.includes('almeno 61')));
  // Explicit adversarial verdict, not a prediction of the real model. The
  // original A/B approved this assertion; retain that miss in the fixture.
  const checks=Object.fromEntries(Object.entries(refs.mappedScopes).map(([key,ids])=>[key,{status:key===target?'unverifiable':'supported',evidence:key===target?'La formulazione rende assoluto un requisito che il dossier riporta soltanto come obiettivo politico secondo un profilo giornalistico.':'',evidenceIds:ids.slice(0,1)}]));
  const fresh=Object.fromEntries(fixture.audit.freshness!.checks.map(({storyId,...check})=>[storyId,{...check,webUrls:refs.webByStory[storyId]??[],latest:{...check.latest,webUrls:refs.webByStory[storyId]??[]}}]));
  return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({issues:[],checks,freshness:{checks:fresh},researchRequired:[]})}]}]});
 });
 const audit=await judgeEdition(fixture.product,research,script,evidence,AbortSignal.timeout(10000),[],now,async(key,generate)=>{cacheKey=key;return generate();});
 assert.equal(calls,1);assert.match(cacheKey,/edition-complete-v9-qualified-claims/u);
 assert.equal(audit.passed,false);assert.equal(audit.checks!.find(c=>c.key===target)!.status,'unverifiable');
 assert.equal(audit.scriptSha256,scriptDigest(script));
 const changed=structuredClone(script);changed.sentences.find(s=>s.storyId===israel)!.text+=' Una nuova affermazione.';
 assert.notEqual(audit.scriptSha256,scriptDigest(changed),'No verdict is inherited by changed copy');
});

test('minor repetitive caveats remain advisory; a material comprehension problem remains blocking',()=>{
 assert.match(DAILY_NARRATIVE_REVIEW,/Ordinary stylistic preferences.*minor repetition.*advisory/u);
 const passage=fixture.script.sentences.find(s=>s.storyId===gaza)!;
 const raw={reviewedSentenceCount:fixture.script.sentences.length,summary:'Letto il parlato completo: il dato è attribuito, ma il finale ripete l’allagamento già descritto.',findings:[{severity:'advisory',criterion:'repetition',reason:'La chiusura ripete che le persone vivono nelle tende allagate, già spiegato nello stesso servizio.',passages:['Le persone già sfollate si trovano così a vivere anche con le tende allagate.']}]};
 assert.ok(passage.text.includes(raw.findings[0].passages[0]));
 const style=validateScriptReview(raw,fixture.product,fixture.date,fixture.research,fixture.script,'offline-B',now);
 assert.equal(style.passed,true);assert.equal(style.advisories!.length,1);assert.deepEqual(style.issues,[]);
 const substantial=structuredClone(raw);Object.assign(substantial.findings[0],{severity:'blocking',criterion:'comprehension',reason:'La qualificazione contraddice materialmente il soggetto indicato, rendendo incomprensibile chi sostiene la stima.'});
 assert.equal(validateScriptReview(substantial,fixture.product,fixture.date,fixture.research,fixture.script,'offline-B',now).passed,false);
});
