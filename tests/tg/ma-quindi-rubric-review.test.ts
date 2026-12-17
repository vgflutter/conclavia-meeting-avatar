import assert from 'node:assert/strict';
import {test} from 'node:test';
import {reviewMaQuindi,type MaQuindiDraft,type MaQuindiInput} from '../../src/lib/tg/ma-quindi-editorial';
import {scriptDigest} from '../../src/lib/tg/editorial';
import type {TgAuditEvidence} from '../../src/lib/tg/evidence-cache';
import {reviewFixture} from './fixtures';

const date='2026-12-09',now=new Date(date+'T10:00:00Z');
const positive={interesting:true,newAnswer:true,reason:'La puntata spiega una conseguenza concreta della bolletta che il Daily non aveva chiarito.'};

function fixture(){
 const base=reviewFixture(now),story=base.research!.stories[0];
 const research={...base.research!,stories:[story],sources:base.research!.sources.filter(source=>story.sourceIds.includes(source.id))};
 const script={...base.script!,sentences:base.script!.sentences.filter(sentence=>sentence.storyId===story.id)};
 const draft:MaQuindiDraft={state:'selected',question:'Se consumo meno, perché la bolletta non scende altrettanto?',topic:'Componenti della bolletta',
  reason:'Spiega la differenza pratica tra componenti fisse e consumo.',clipThrough:1,
  source:{date,publicationKey:'a'.repeat(64),storyId:story.id},script,research};
 const input:MaQuindiInput={date,now,archives:[{date,publicationKey:'a'.repeat(64),research,script,highlights:[]}],
  previous:[{date:'2026-12-07',topic:'Bollette',question:'La benzina può finanziare lo sconto sulle bollette?',answer:'Il governo deve stabilire come finanziare il provvedimento.'}]};
 const audit={...base.audit!,scriptSha256:scriptDigest(script),issues:[],passed:true};
 const evidence:TgAuditEvidence={data:[],sources:[],webByStory:{}};
 const ordinary={reviewedSentenceCount:script.sentences.length,summary:'La spiegazione è leggibile e coerente in tutti i passaggi del copione esaminato.',findings:[] as {
  severity:string;criterion:string;reason:string;passages:string[];
 }[]};
 return {draft,input,audit,evidence,ordinary};
}

test('interest and a genuinely new answer are reviewed in the same existing B request',async()=>{
 const f=fixture();let evidenceCalls=0,auditCalls=0,bCalls=0;
 const result=await reviewMaQuindi(f.draft,f.input,new AbortController().signal,{
  async evidence(){evidenceCalls++;return f.evidence;},
  async audit(){auditCalls++;return f.audit;},
  async review(request){
   bCalls++;
   assert.equal(request.schemaName,'tg_script_review_b');
   const schema=request.schema as {required:string[];properties:{rubric:{required:string[];additionalProperties:boolean}}};
   assert.ok(schema.required.includes('rubric'));
   assert.deepEqual(schema.properties.rubric.required,['interesting','newAnswer','reason']);
   assert.equal(schema.properties.rubric.additionalProperties,false);
   assert.match(request.instructions,/Valuta il parlato completo/u);
   assert.match(request.instructions,/Un tema già usato non è un difetto/u);
   const input=JSON.parse(request.input);
   assert.equal(input.rubric.question,f.draft.question);
   assert.equal(input.rubric.reason,f.draft.reason);
   assert.deepEqual(input.rubric.coverage.previousEpisodes,f.input.previous);
   assert.deepEqual(input.rubric.clip,f.draft.script.sentences.slice(0,2).map(sentence=>sentence.text));
   return {data:{...f.ordinary,rubric:positive},generation:{model:'fixture-B'}};
  },
 });
 assert.deepEqual([evidenceCalls,auditCalls,bCalls],[1,1,1],'No separate AI gate for programme interest');
 assert.deepEqual(result.rubric,positive);
 assert.equal(result.scriptReview.passed,true);
 assert.equal(result.audit.passed,true);
 assert.equal(result.scriptSha256,scriptDigest(f.draft.script));
 assert.equal(result.scriptReview.scriptSha256,result.scriptSha256);
});

test('an uninteresting or repeated answer is a negative B result with the model reason',async t=>{
 for(const rubric of [
  {...positive,interesting:false,reason:'La puntata si limita a elencare percentuali senza chiarire una conseguenza concreta per chi ascolta.'},
  {...positive,newAnswer:false,reason:'La risposta ripete il finanziamento del provvedimento già spiegato nella puntata del sette dicembre.'},
 ])await t.test(rubric.interesting?'repeated answer':'uninteresting explanation',async()=>{
  const f=fixture();let calls=0;
  const result=await reviewMaQuindi(f.draft,f.input,new AbortController().signal,{
   evidence:async()=>f.evidence,audit:async()=>f.audit,
   async review(){calls++;return {data:{...f.ordinary,rubric},generation:{model:'fixture-B'}};},
  });
  assert.equal(calls,1);
  assert.deepEqual(result.rubric,rubric);
  assert.equal(result.scriptReview.passed,false);
  assert.ok(result.scriptReview.issues.some(issue=>issue.endsWith(rubric.reason)));
  assert.equal(result.audit.passed,true,'A factual approval is not rewritten to explain editorial interest');
  assert.ok(result.scriptReview.clauses.every(clause=>clause.content),'Do not fabricate a comprehension failure');
 });
});

test('a positive rubric cannot override an ordinary B defect or an independent A veto',async t=>{
 await t.test('ordinary B defect',async()=>{
  const f=fixture(),reason='Questo passaggio non rende comprensibile il legame tra la condizione e la conseguenza esposta.';
  const result=await reviewMaQuindi(f.draft,f.input,new AbortController().signal,{
   evidence:async()=>f.evidence,audit:async()=>f.audit,
   review:async()=>({data:{...f.ordinary,findings:[{severity:'blocking',criterion:'comprehension',reason,
    passages:[f.draft.script.sentences[1].text]}],rubric:positive},generation:{model:'fixture-B'}}),
  });
  assert.equal(result.scriptReview.passed,false);
  assert.ok(result.scriptReview.issues.some(issue=>issue.includes(reason)));
  assert.deepEqual(result.rubric,positive);
 });
 await t.test('independent A veto',async()=>{
  const f=fixture(),audit={...f.audit,passed:false,issues:['sentence_1: la fonte non documenta il dato affermato.']};
  const result=await reviewMaQuindi(f.draft,f.input,new AbortController().signal,{
   evidence:async()=>f.evidence,audit:async()=>audit,
   review:async()=>({data:{...f.ordinary,rubric:positive},generation:{model:'fixture-B'}}),
  });
  assert.deepEqual(result.audit,audit);
  assert.equal(result.scriptReview.passed,true);
  assert.deepEqual(result.rubric,positive);
 });
});

test('missing or malformed new rubric metadata is not silently treated as positive',async t=>{
 for(const rubric of [undefined,{...positive,interesting:'yes'},{...positive,newAnswer:null},{...positive,reason:'Troppo breve.'}]){
  await t.test(JSON.stringify(rubric)??'missing',async()=>{
   const f=fixture();let calls=0;
   await assert.rejects(reviewMaQuindi(f.draft,f.input,new AbortController().signal,{
    evidence:async()=>f.evidence,audit:async()=>f.audit,
    async review(){calls++;return {data:{...f.ordinary,...(rubric?{rubric}:{})},generation:{model:'fixture-B'}};},
   }),/giudizio su interesse e nuova risposta/u);
   assert.equal(calls,1,'No additional attempt to manufacture a positive judgement');
  });
 }
});
