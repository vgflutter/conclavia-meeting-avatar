import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {applySourceEditorReview,sourceReviewContract,type SourceEditorCheck} from '../../src/lib/tg/selection-review';
import {writingEvidence} from '../../src/lib/tg/narrative-policy';
import {patchEdition} from '../../src/lib/tg/agents';
import type {TgAuditEvidence} from '../../src/lib/tg/evidence-cache';
import type {TgProduct,TgResearch,TgScript} from '../../src/lib/tg/types';

const fixture=JSON.parse(readFileSync(new URL('./fixtures/central-development-real-20261108.json',import.meta.url),'utf8')) as {
 provenance:{clock:string};research:TgResearch;evidence:TgAuditEvidence;originalChecks:Record<string,SourceEditorCheck>;script:TgScript;
};
const product:TgProduct={edition:'it',name:'Conclavia Daily Italia',language:'it',seconds:300,presenters:1,productionStandard:'cdaily-v1',editorialProfile:'italia-events-v3',productionMode:'editorial',publishTime:'08:15',timezone:'Europe/Rome',enabled:true,automatic:true,platforms:[]};
const [ukraine,krakow]=fixture.research.stories;

test('8 November actual source decisions: the Ukrainian rejection is preserved, without rejecting its corroborated sibling',()=>{
 const before=JSON.stringify(fixture),original=fixture.originalChecks[ukraine.id];
 assert.equal(original.coreSupported,true);
 assert.equal(original.coherentSources,false);
 assert.match(original.reason,/due sviluppi distinti/u);
 const checked=applySourceEditorReview(fixture.research,fixture.originalChecks,product);
 assert.deepEqual(checked.stories.map(s=>s.id),[krakow.id]);
 assert.equal(checked.selectionReport!.candidates.find(s=>s.id===ukraine.id)!.decision,'excluded');
 assert.equal(checked.selectionReport!.candidates.find(s=>s.id===ukraine.id)!.reason,original.reason);
 assert.equal(checked.stories[0].importance,91);
 assert.equal(JSON.stringify(fixture),before,'Never change an archived decision, date, proposal or evidence passage');
});

test('the actual Ukrainian payload preserves separate raid dates and casualty statements; two hosts do not resolve that chronology',()=>{
 const contract=sourceReviewContract(fixture.research,fixture.evidence,new Date(fixture.provenance.clock));
 const candidate=contract.material.candidates.find(s=>s.id===ukraine.id)!;
 const refs=Object.values(contract.material.references);
 const rai=refs.find(s=>s.url.includes('rainews.it')&&candidate.refs.some(n=>contract.material.references[n]===s))!;
 const euronews=refs.find(s=>s.url.includes('/video/2026/11/07/'))!;
 assert.match(rai.publishedAt!,/^2026-11-08/u);
 assert.match(rai.excerpt!,/un morto/u);
 assert.match(euronews.publishedAt!,/^2026-11-07/u);
 assert.match(euronews.title,/cinque feriti/u);
 assert.ok(candidate.facts.some(f=>/l’8 novembre/u.test(f.text)));
 assert.ok(candidate.facts.some(f=>/il 7 novembre/u.test(f.text)));
 const brief=candidate.evidence[0].brief;
 assert.ok(typeof brief==='string');
 assert.match(brief,/non consente di verificare qui il bilancio completo/u);
 // Semantic event matching belongs to the existing corroborator. This test
 // proves that it receives the distinction; it does not simulate a factual pass.
});

test('an explicitly limited admit already reaches writing with its limitation and original source bindings',()=>{
 const research={...structuredClone(fixture.research),stories:[structuredClone(krakow)]};
 const contract=sourceReviewContract(research,fixture.evidence,new Date(fixture.provenance.clock));
 const refs=contract.material.candidates[0].refs;
 const cite=(host:string)=>refs.find(n=>new URL(contract.material.references[n].url).hostname.includes(host))!;
 const limitation='Il fatto centrale ammesso è la sparatoria del 7 novembre con sei morti. Non attestato il dettaglio degli studenti presenti in piazza; non combinare i diversi bilanci dei feriti.';
 // A controlled adapter case, not a new model verdict or approval of the
 // historical edition. The original real admit is separately preserved above.
 const review=contract.validate({checks:{[krakow.id]:{decision:'admit',scope:'major-world',reason:limitation,evidenceRefs:[cite('adnkronos'),cite('euronews')]}}});
 const checked=applySourceEditorReview(research,review.checks,product);
 assert.deepEqual(checked.stories.map(s=>s.id),[krakow.id]);
 assert.equal(checked.stories[0].importance,krakow.importance);
 assert.equal(checked.selectionReport!.candidates[0].check!.reason,limitation);
 const writer=writingEvidence(checked).stories[0];
 assert.equal(writer.corroboration!.reason,limitation);
 assert.deepEqual(writer.corroboration!.sourceIds,review.checks[krakow.id].sources!.map(s=>s.id));
 assert.deepEqual(writer.proposedFacts,krakow.facts,'Proposals are retained as proposals, never silently recertified');
 assert.deepEqual(checked.stories[0].facts,krakow.facts);
});

test('an unverifiable central fact, essential magnitude or source gap remains excluded despite a positive core flag elsewhere',()=>{
 for(const verdict of ['unsupported','sources'] as const){
  const research={...structuredClone(fixture.research),stories:[structuredClone(krakow)]};
  const contract=sourceReviewContract(research,fixture.evidence,new Date(fixture.provenance.clock));
  const checks=contract.validate({checks:{[krakow.id]:{decision:verdict,scope:'major-world',reason:'Il fatto centrale o il suo bilancio essenziale non è verificabile con due origini pertinenti al medesimo episodio.',evidenceRefs:contract.material.candidates[0].refs.slice(0,2)}}}).checks;
  assert.equal(applySourceEditorReview(research,checks,product).stories.length,0,verdict);
 }
});

test('a limited admit cannot bypass the existing independent-origin and dated-source requirements',()=>{
 for(const mode of ['one-origin','expired','future','unregistered'] as const){
  const research={...structuredClone(fixture.research),stories:[structuredClone(krakow)]},evidence=structuredClone(fixture.evidence);
  const ids=new Set(krakow.sourceIds),used=research.sources.filter(s=>ids.has(s.id));
  if(mode==='one-origin'){
   for(const s of used)s.independentGroup='ansa';
   for(const d of evidence.data)if(d.storyId===krakow.id)for(const s of d.sources)s.independentGroup='https://www.ansa.it';
  }
  if(mode==='expired'||mode==='future')for(const s of used)s.publishedAt=mode==='expired'?'2026-11-04T08:00:00.000Z':'2026-11-09T08:00:00.000Z';
  const contract=sourceReviewContract(research,evidence,new Date(fixture.provenance.clock));
  const refs=contract.material.candidates[0].refs;
  const cited=mode==='unregistered'?[99999]:refs.slice(0,2);
  const checks=contract.validate({checks:{[krakow.id]:{decision:'admit',scope:'major-world',reason:'Escludere i dettagli accessori non stabiliti dalle prove.',evidenceRefs:cited}}}).checks;
  assert.equal(checks[krakow.id].coherentSources,false,mode);
  assert.equal(applySourceEditorReview(research,checks,product).stories.length,0,mode);
 }
});

test('the existing patch request retains the limited admission, original proposals and source-bound explanation',async t=>{
 const keys=['TG_AI_ENABLED','PODCAST_AI_ENABLED','OPENAI_API_KEY','PODCAST_OPENAI_MODEL','TG_RESEARCH_TRACE_DIR'],old=keys.map(k=>process.env[k]);
 Object.assign(process.env,{TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'offline-never-sent',PODCAST_OPENAI_MODEL:'gpt-5.4-mini'});
 delete process.env.TG_RESEARCH_TRACE_DIR;
 t.after(()=>keys.forEach((k,i)=>old[i]===undefined?delete process.env[k]:process.env[k]=old[i]));
 const research={...structuredClone(fixture.research),stories:[structuredClone(krakow)]};
 const limitation='La sparatoria è ammessa; non attestata la presenza degli studenti nella piazza.';
 const checks=structuredClone(fixture.originalChecks);checks[krakow.id].reason=limitation;
 const admitted=applySourceEditorReview(research,checks,product),script=structuredClone(fixture.script);
 let calls=0;
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{
  calls++;const request=JSON.parse(String(init?.body));
  assert.equal(request.text.format.name,'tg_editorial_patch');
  const material=JSON.parse(request.input),story=material.research.stories.find((s:{id:string})=>s.id===krakow.id);
  assert.equal(story.corroboration.reason,limitation);
  assert.deepEqual(story.proposedFacts,krakow.facts);
  assert.ok(material.research.retrievedContext.some((d:{storyId:string;brief:string})=>d.storyId===krakow.id&&/nesso con la piazza non è esplicitato/u.test(d.brief)));
  assert.match(request.instructions,/brief constrains the replacement even when a proposal uses different wording/u);
  // Deliberately invalid patch: this captures transport without manufacturing
  // an applied correction, a successful factual judgement or a new approval.
  return Response.json({status:'completed',output:[{content:[{type:'output_text',text:'{}'}]}]});
 });
 await assert.rejects(patchEdition(product,admitted,script,[`sentence_0: correggere solo il dettaglio non attestato, conservando il fatto centrale`],new AbortController().signal,'2026-11-08'));
 assert.equal(calls,1);
 assert.deepEqual(script,fixture.script);
});
