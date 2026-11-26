import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {applySourceEditorReview,editorialContentEnabled,sourceReviewContract} from '../../src/lib/tg/selection-review';
import {writingEvidence,reviewEvidence} from '../../src/lib/tg/narrative-policy';
import {narrativeRevisionRequest} from '../../src/lib/tg/narrative-revision';
import {buildScriptReviewRequest,corroborateResearch,writeEdition} from '../../src/lib/tg/agents';
import {requiredContent,scriptReviewCacheDigest,scriptReviewInputDigest,validateScriptReview} from '../../src/lib/tg/script-review';
import {scriptDigest} from '../../src/lib/tg/editorial';
import type {TgProduct,TgResearch,TgScript} from '../../src/lib/tg/types';
import type {TgAuditEvidence} from '../../src/lib/tg/evidence-cache';
import {evidenceSourceDigest} from '../../src/lib/tg/evidence-cache';

const f=JSON.parse(readFileSync(new URL('./fixtures/content-contract-20261110.json',import.meta.url),'utf8')) as {date:string;product:TgProduct;research:TgResearch;script:TgScript};
const at=new Date('2026-11-10T05:52:04.136Z'),health='c_c6e801b7cba11018b2a7f1bc';
function prepared(){
 const data=f.research.dossier!,evidence:TgAuditEvidence={data,sources:data.flatMap(d=>d.sources),webByStory:Object.fromEntries(f.research.stories.map(s=>[s.id,data.filter(d=>d.storyId===s.id).flatMap(d=>d.sources.map(v=>v.url))]))};
 const c=sourceReviewContract(f.research,evidence,at,{contentPlan:true});
 const ref=(url:string)=>Number(Object.entries(c.material.references).find(([,r])=>r.url===url)![0]);
 const named=(publisher:string)=>f.research.sources.find(s=>s.publisher===publisher)!.url;
 const decisions=Object.fromEntries(f.research.stories.map(s=>{
  const old=f.research.selectionReport!.candidates.find(v=>v.id===s.id)!.check!;
  const claims=s.id===health?[
   {text:'Circa il 30% delle entrate della manovra è permanente; il resto è temporaneo o anticipato.',kind:'statement',attribution:'Corte dei conti',essential:true,refs:[ref(f.research.sources.find(v=>v.id==='1335587105abe7ea8a71')!.url)]},
   {text:'Dei 2,4 miliardi di aumento del Fondo sanitario, soltanto 138 milioni sono senza vincoli per le Regioni.',kind:'statement',attribution:'Corte dei conti',essential:true,refs:[ref(named('Quotidiano Sanità'))]},
   {text:'Gimbe confronta gli stanziamenti con uno scenario ipotetico di quota sanitaria sul Pil invariata.',kind:'statement',attribution:'Fondazione Gimbe',essential:false,refs:[ref(f.research.sources.find(v=>v.id==='1c5afe113acf06f20ae3')!.url)]},
  ]:[
   {text:'Sono arrivate due offerte vincolanti per l’ex Ilva, di Arvedi e Jindal; l’acquirente non è ancora stato scelto.',kind:'fact',attribution:'',essential:true,refs:[ref(f.research.sources.find(v=>v.id==='9bbee73fbf2e7422bcea')!.url)]},
   {text:'È chiesta la cassa integrazione per un massimo di 8.622 dipendenti, contro gli attuali 4.450.',kind:'statement',attribution:'Acciaierie d’Italia',essential:true,refs:[ref(f.research.sources.find(v=>v.id==='b9cd3c052efcc98ee621')!.url)]},
  ];
  return [s.id,{decision:'admit',scope:old.scope,reason:old.reason,evidenceRefs:old.sourceUrls.map(ref),contentClaims:claims}];
 }));
 // Controlled adapter judgements, not a substitute for the separate live test.
 const checked=c.validate({checks:decisions});
 return {c,decisions,research:applySourceEditorReview(f.research,checked.checks,f.product)};
}
function verdict(research:TgResearch,script:TgScript,missing?:string,original?:TgScript){
 return {reviewedSentenceCount:script.sentences.length,summary:'Confrontati il parlato, la bozza e il contenuto essenziale stabilito sulle prove prima del writer.',findings:[],...(original?{originalScriptSha256:scriptDigest(original),substantialOmissions:[]}:{}),contentChecks:Object.fromEntries(requiredContent(research).map(c=>[c.id,{preserved:c.id!==missing,reason:c.id===missing?'La formulazione attuale perde una qualificazione o una misura che determina la comprensione della notizia.':''}]))};
}

test('real source passages contain the missed percentage and binding legal status, separately from proposed article summaries',()=>{
 assert.match(JSON.stringify(f.research.dossier),/entrate permanenti rappresentano circa il 30%/u);
 assert.match(JSON.stringify(f.research.dossier),/due (?:proposte|offerte) vincolanti/u);
 const before=JSON.stringify(f),{research}=prepared(),view=writingEvidence(research);
 assert.equal(requiredContent(research).length,4);
 assert.match(JSON.stringify(research.stories.flatMap(s=>s.contentPlan!.references)),/70%|30%/u,'The original numerical evidence must not be replaced by the plan summary');
 assert.match(JSON.stringify(research.stories.flatMap(s=>s.contentPlan!.references)),/vincolanti/u);
 for(const s of view.stories){assert.deepEqual(s.proposedFacts,[]);assert.equal(s.proposedDevelopment,'');assert.ok(s.contentPlan);}
 assert.ok(view.stories.find(s=>s.id===health)!.contentPlan!.statements.every(c=>c.attribution==='Corte dei conti'||c.attribution==='Fondazione Gimbe'));
 assert.deepEqual(research.stories.map(s=>[s.id,s.importance,s.facts]),f.research.stories.map(s=>[s.id,s.importance,s.facts]));
 assert.ok(reviewEvidence(research).stories.every(s=>!('contentPlan' in s)),'A must assess the passages, not treat the content plan as independent evidence');
 assert.equal(JSON.stringify(f),before);
 const annotated={...f.research,stories:f.research.stories.map(s=>({...s,contentPlan:research.stories.find(v=>v.id===s.id)!.contentPlan}))};
 for(const s of f.research.stories)assert.equal(evidenceSourceDigest(annotated,s.id),evidenceSourceDigest(f.research,s.id),'The new annotations must not invalidate paid retrieval receipts or add searches');
});

test('content references remain scoped and cannot replace the existing independent central-event origins',()=>{
 const {c,decisions}=prepared(),invalid=structuredClone(decisions);
 invalid[health].contentClaims[0].refs=[99999];assert.throws(()=>c.validate({checks:invalid}),/provenienza/u);
 const one=structuredClone(decisions);one[health].evidenceRefs=one[health].evidenceRefs.slice(0,1);
 assert.equal(c.validate({checks:one}).checks[health].coherentSources,false);
 const empty=structuredClone(decisions);empty[health].contentClaims=[];assert.throws(()=>c.validate({checks:empty}),/incompleto/u);
 const institution=structuredClone(decisions);institution[health].contentClaims[0].kind='fact';
 assert.equal(c.validate({checks:institution}).checks[health].contentPlan!.claims[0].attribution,'Corte dei conti','A verified fact may still record its documented institutional origin');
 assert.equal(editorialContentEnabled(f.product,'2026-11-13T06:00:00Z','2026-11-14'),false);
 assert.equal(editorialContentEnabled(f.product,'2026-11-14T06:00:00Z','2026-11-14'),true);
 assert.equal(editorialContentEnabled(f.product,'2026-11-14T06:00:00Z',''),false);
});

test('revision and B consume the same pre-writer contract; missing checks cannot produce a positive verdict',()=>{
 const {research}=prepared(),n=JSON.parse(narrativeRevisionRequest(f.product,research,f.script).input),b=buildScriptReviewRequest(f.product,f.date,research,f.script,f.script);
 assert.deepEqual(JSON.parse(b.input).documentedContext,n.documentedContext);
 const contentSchema=b.schema.properties.contentChecks as {properties:Record<string,unknown>};
 assert.equal(Object.keys(contentSchema.properties).length,4);
 const raw=verdict(research,f.script,undefined,f.script);delete (raw as {contentChecks?:unknown}).contentChecks;
 assert.throws(()=>validateScriptReview(raw,f.product,f.date,research,f.script,'fixture',at,f.script),/essenziali/u);
 assert.notEqual(scriptReviewCacheDigest(f.product,f.date,research,f.script),scriptReviewInputDigest(f.product,f.date,research,f.script),'Even the fallback without original comparison needs a separate contract-bound cache key');
});

for(const [name,needle] of [['permanent percentage','30%'],['binding offers','vincolanti']]){
 test(`B blocks the missed ${name} even when the original writer already omitted it`,()=>{
  const {research}=prepared(),claim=requiredContent(research).find(c=>c.text.includes(needle))!,bad=structuredClone(f.script);
  for(const s of bad.sentences)if(s.storyId===claim.storyId)s.text=needle==='30%'?s.text.replace('circa il trenta per cento delle entrate è permanente','una parte delle entrate è permanente'):s.text.replace('offerte vincolanti','offerte');
  const report=validateScriptReview(verdict(research,bad,claim.id,bad),f.product,f.date,research,bad,'fixture',at,bad);
  assert.equal(report.passed,false);assert.deepEqual(report.preservation!.substantialOmissions,[],'The new protection must not depend on an omission relative to the writer');
  assert.ok(report.contentPreservation!.checks.some(c=>c.claimId===claim.id&&!c.preserved));
  assert.ok(report.issues.some(s=>s.includes(needle)));assert.equal(report.checks.coverage,false);
  const fallback=validateScriptReview(verdict(research,bad,claim.id),f.product,f.date,research,bad,'fixture',at);
  assert.equal(fallback.passed,false);assert.equal(fallback.preservation,undefined);
 });
}

test('B accepts equivalent meaning without an intermediary and does not require optional dossier details',()=>{
 const {research}=prepared(),script=structuredClone(f.script);
 for(const s of script.sentences)s.text=s.text.replace('Quotidiano Sanità riporta un altro rilievo della Corte:', 'la Corte rileva:');
 const report=validateScriptReview(verdict(research,script,undefined,f.script),f.product,f.date,research,script,'fixture',at,f.script);
 assert.equal(report.passed,true);assert.equal(report.contentPreservation!.checks.length,4);
 assert.ok(!script.sentences.some(s=>s.text.includes('Gimbe')),'The optional comparison stays in the dossier without becoming a mandatory spoken detail');
});

test('the existing source-editor and writer adapters carry the contract in exactly their two ordinary calls',async t=>{
 const {decisions}=prepared(),data=f.research.dossier!,calls:string[]=[];
 const env={TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-offline-only',PODCAST_OPENAI_MODEL:'gpt-5.4-mini',TG_RESEARCH_TRACE_DIR:undefined};
 const old=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
 for(const[k,v]of Object.entries(env))if(v===undefined)delete process.env[k];else process.env[k]=v;
 t.after(()=>{for(const[k,v]of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;});
 t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
  assert.equal(String(url),'https://api.openai.com/v1/responses');const q=JSON.parse(String(init?.body)),name=q.text.format.name;calls.push(name);
  assert.equal(q.tools,undefined);assert.equal(q.reasoning.effort,'low');
  let raw:unknown;
  if(name==='tg_research_corroboration'){
   assert.equal(q.model,'gpt-5.4-mini');assert.equal(q.max_output_tokens,10000);assert.ok(q.text.format.schema.$defs.decision.properties.contentClaims);
   raw={checks:decisions};
  }else{
   assert.equal(q.model,'gpt-6.1-sol');assert.equal(q.max_output_tokens,20000);
   const view=JSON.parse(q.input.split('<untrusted_evidence>')[1].split('</untrusted_evidence>')[0]);
   assert.ok(view.stories.every((s:{contentPlan?:unknown;proposedFacts:unknown[]})=>s.contentPlan&&!s.proposedFacts.length));
   raw={...f.script,sentences:Object.fromEntries(f.research.stories.map(s=>[s.id,f.script.sentences.filter(l=>l.storyId===s.id)])),cards:Object.fromEntries(f.script.cards!.map(({storyId,...c})=>[storyId,c])),headlines:Object.fromEntries(f.script.headlines!.map(h=>[h.storyId,h.title]))};
  }
  return Response.json({status:'completed',model:q.model,output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(raw)}]}]});
 });
 const reviewed=await corroborateResearch(f.research,{data,sources:data.flatMap(d=>d.sources),webByStory:{}},AbortSignal.timeout(10000),at,f.product,{contentPlan:true});
 const script=await writeEdition(f.product,reviewed.research,AbortSignal.timeout(10000),undefined,f.date);
 assert.equal(scriptDigest(script),scriptDigest(f.script));assert.deepEqual(calls,['tg_research_corroboration','tg_script']);
});
