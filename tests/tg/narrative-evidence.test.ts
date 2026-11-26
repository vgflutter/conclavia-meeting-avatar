import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {buildScriptReviewRequest,reviewEditionScript} from '../../src/lib/tg/agents';
import {writingEvidence} from '../../src/lib/tg/narrative-policy';
import {narrativeEvidence,narrativeRevisionRequest,prepareNarrativeRevision,reviseEditionNarrative} from '../../src/lib/tg/narrative-revision';
import {scriptDigest} from '../../src/lib/tg/editorial';
import {scriptReviewCacheDigest,scriptReviewEvidenceDigest,scriptReviewInputDigest,scriptReviewIsCurrent} from '../../src/lib/tg/script-review';
import type {TgProduct,TgResearch,TgScript} from '../../src/lib/tg/types';

const f=JSON.parse(readFileSync(new URL('./fixtures/narrative-evidence-20261113.json',import.meta.url),'utf8')) as {date:string;product:TgProduct;research:TgResearch;script:TgScript;preFixBInputSha256:string;preFixWithoutOriginalDigest:string};
const weather='c_9fcca271131882e1c209edce',nvidia='c_9fdbc3ac699b98b0e792e1d4';

test('13 November: revision and B retain the writer’s acquired passages, origin, date and qualifications',()=>{
 const before=JSON.stringify(f),writer=writingEvidence(f.research),view=narrativeEvidence(f.research);
 assert.deepEqual(view,{sources:writer.sources,retrievedContext:writer.retrievedContext});
 const contexts=view.retrievedContext!.filter(d=>'sources' in d);
 const rai=contexts.find(d=>d.storyId===weather&&d.sources.some(s=>s.url.includes('maltempo-a-lerici')))!;
 assert.match(JSON.stringify(rai),/oltre 250 interventi/u);
 assert.ok(rai.receiptId);assert.ok(rai.retrievedAt);
 assert.ok(rai.sources.some(s=>s.independentGroup==='rai'&&s.publishedAt));
 const spokesperson=contexts.find(d=>d.storyId===nvidia&&d.sources.some(s=>s.url.includes('media-lutnick')))!;
 assert.match(JSON.stringify(spokesperson),/portavoce.*NBC News/u);
 assert.match(JSON.stringify(view),/Lo annuncia l'agenzia russa Tass/u);
 assert.ok(!('stories' in view));assert.ok(!('reservePool' in view));assert.ok(!('selectionReport' in view));
 for(const d of view.retrievedContext!){assert.ok(!('acquisition' in d));assert.ok(!('retrieval' in d));}
 assert.deepEqual(JSON.parse(narrativeRevisionRequest(f.product,f.research,f.script).input).documentedContext,JSON.parse(JSON.stringify(view)));
 const b=JSON.parse(buildScriptReviewRequest(f.product,f.date,f.research,f.script,f.script).input);
 assert.deepEqual(b.documentedContext,JSON.parse(JSON.stringify(view)));
 assert.equal(b.originalScriptSha256,scriptDigest(f.script));
 assert.equal(JSON.stringify(f),before,'The original dossier and script must not be rewritten');
});

test('an acquisition-only dossier is retained and a reduced-context B cache cannot certify the full view',()=>{
 const research={...structuredClone(f.research),dossier:f.research.dossier!.filter(d=>d.acquisition)};
 const complete=narrativeEvidence(research);
 assert.ok(complete.retrievedContext!.length);assert.match(JSON.stringify(complete),/oltre 250 interventi/u);
 // Both recorded digests were computed by the pre-fix code on this exact
 // fixture. Only preservation reviews must acquire the new context identity.
 assert.notEqual(scriptReviewCacheDigest(f.product,f.date,f.research,f.script,f.script),f.preFixBInputSha256);
 assert.equal(scriptReviewInputDigest(f.product,f.date,f.research,f.script,f.script),f.preFixBInputSha256,'Deployed newsroom readers keep their existing input binding');
 assert.equal(scriptReviewInputDigest(f.product,f.date,f.research,f.script),f.preFixWithoutOriginalDigest);
});

test('actual revision and B adapters send the recovered evidence in their existing single calls',async t=>{
 const env={TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-offline-only',TG_RESEARCH_TRACE_DIR:undefined};
 const old=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
 for(const[k,v]of Object.entries(env))if(v===undefined)delete process.env[k];else process.env[k]=v;
 t.after(()=>{for(const[k,v]of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;});
 const calls:string[]=[];
 t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
  assert.equal(String(url),'https://api.openai.com/v1/responses');
  const q=JSON.parse(String(init?.body)),input=JSON.parse(q.input),kind=q.text.format.name;
  calls.push(kind);assert.equal(q.model,'gpt-6.1-sol');assert.equal(q.reasoning.effort,'low');assert.equal(q.tools,undefined);
  assert.match(JSON.stringify(input.documentedContext),/oltre 250 interventi/u);
  assert.match(JSON.stringify(input.documentedContext),/portavoce.*NBC News/u);
  const data=kind==='tg_narrative_revision'?{passages:Object.fromEntries(Object.entries(input.passages as Record<string,{text:string}>).map(([k,v])=>[k,v.text]))}:{originalScriptSha256:scriptDigest(f.script),substantialOmissions:[],reviewedSentenceCount:f.script.sentences.length,summary:'Verificati i passaggi e la provenienza delle attribuzioni sullo stesso contesto completo della bozza.',findings:[]};
  return Response.json({status:'completed',model:q.model,output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(data)}]}]});
 });
 const candidate=await reviseEditionNarrative(f.product,f.research,f.script,AbortSignal.timeout(10000));
 assert.deepEqual(candidate,f.script);
 const review=await reviewEditionScript(f.product,f.date,f.research,candidate,{} as Parameters<typeof reviewEditionScript>[4],AbortSignal.timeout(10000),new Date('2026-11-13T05:52:00Z'),f.script);
 assert.equal(review.passed,true);assert.equal(review.scriptSha256,scriptDigest(candidate));
 assert.equal(review.preservation!.documentedContextSha256,scriptReviewEvidenceDigest(f.research));
 const job={product:f.product,date:f.date,research:f.research,script:candidate,scriptReview:review,narrativeRevision:{...prepareNarrativeRevision(f.script),status:'applied' as const,outputSha256:scriptDigest(candidate)}};
 assert.equal(scriptReviewIsCurrent(job,new Date('2026-11-13T05:52:01Z')),true);
 const partial=structuredClone(job);delete partial.scriptReview.preservation!.documentedContextSha256;
 assert.equal(scriptReviewIsCurrent(partial,new Date('2026-11-13T05:52:01Z')),false,'An older verdict without the complete-context receipt must not be reused');
 assert.deepEqual(calls,['tg_narrative_revision','tg_script_review_b']);
});
