import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import Ajv from 'ajv';
import {omissionRepairFacts,omissionRepairIssue,writerOmissionReason,patchRequestTargets,editorialRepairSchema,bindEditorialRepair,bindEditorialPatch,applyEditorialPatch,type EditorialRepairProposal,type EditorialRepairFact} from '../../src/lib/tg/editorial-patch';
import {classifyEditorialFindings} from '../../src/lib/tg/editorial-recovery';
import {scriptDigest} from '../../src/lib/tg/editorial';
import {patchEdition} from '../../src/lib/tg/agents';
import type {TgProduct,TgResearch,TgScript,TgScriptReview} from '../../src/lib/tg/types';
const f=JSON.parse(readFileSync(new URL('./fixtures/multiple-omission-repair-20261112.json',import.meta.url),'utf8')) as {product:TgProduct;research:TgResearch;script:TgScript;report:TgScriptReview;issues:string[];oldFacts:EditorialRepairFact[];oldSchema:object;raw:Parameters<typeof bindEditorialPatch>[1]};
const facts=()=>omissionRepairFacts(f.script,f.research,f.report);
const targets=()=>patchRequestTargets(f.script,f.issues);
function proposal(fs=facts()):EditorialRepairProposal{
 const p:EditorialRepairProposal={baseSha256:scriptDigest(f.script),replacements:Object.fromEntries(targets().filter(t=>fs.some(f=>f.targets.includes(t.target))).map(t=>[t.target,null])),resolutions:{}};
 for(const fact of fs){const target=fact.targets.at(-1)!;p.resolutions[fact.id]=target;p.replacements[target]=(p.replacements[target]??targets().find(t=>t.target===target)!.before)+' '+fact.missingInformation;}
 return p;
}
test('real two-omission failure: old schema allowed repeated weather identity and missing healthcare; keyed schema forbids that wire',()=>{
 const ajv=new Ajv({allErrors:true});assert.equal(ajv.validate(f.oldSchema,f.raw),true);assert.throws(()=>bindEditorialPatch(f.script,f.raw,targets(),f.oldFacts),/Omissione sconosciuta/u);
 const fs=facts(),schema=editorialRepairSchema(f.script,targets(),fs,true);assert.equal(fs.length,2);assert.equal(ajv.validate(schema,f.raw),false);assert.equal(ajv.validate(schema,proposal()),true,JSON.stringify(ajv.errors));
 assert.deepEqual((schema.properties.resolutions as {required:string[]}).required,fs.map(v=>v.id));
});
test('every required identity has one assignment; incomplete, unknown and cross-story assignments fail schema and decoder atomically',()=>{
 const fs=facts(),schema=editorialRepairSchema(f.script,targets(),fs,true),before=JSON.stringify(f.script),ajv=new Ajv(),p=proposal(),bad:EditorialRepairProposal[]=[];
 const missing=structuredClone(p);delete missing.resolutions[fs[1].id];bad.push(missing);
 const other=structuredClone(p);other.resolutions[fs[1].id]=fs[0].targets[0];bad.push(other);
 const unknown=structuredClone(p);unknown.resolutions.unknown=fs[0].targets[0];bad.push(unknown);
 const field=structuredClone(p);field.replacements.sentence_1='Unrelated change.';bad.push(field);
 const oldRepeated=structuredClone(p);(oldRepeated.resolutions as unknown as Record<string,unknown>)[fs[0].id]=[fs[0].targets[0],fs[0].targets[1]];bad.push(oldRepeated);
 for(const raw of bad){assert.equal(ajv.validate(schema,raw),false);assert.throws(()=>bindEditorialRepair(f.script,raw,targets(),fs,true));assert.equal(JSON.stringify(f.script),before);}
 assert.throws(()=>editorialRepairSchema(f.script,targets(),[fs[0],fs[0]],true),/duplicate/u);
});
test('assignments require genuine changed text; unassigned adjacent insertions and null resolutions cannot pass local validation',()=>{
 const fs=facts(),p=proposal(),before=JSON.stringify(f.script),nullTarget=structuredClone(p);nullTarget.replacements[p.resolutions[fs[0].id]]=null;
 assert.throws(()=>bindEditorialRepair(f.script,nullTarget,targets(),fs,true),/senza sostituzione/u);
 const unchanged=structuredClone(p);const key=p.resolutions[fs[0].id];unchanged.replacements[key]=targets().find(t=>t.target===key)!.before;
 assert.throws(()=>bindEditorialRepair(f.script,unchanged,targets(),fs,true),/Omissione sconosciuta/u);
 const duplicateText=structuredClone(p);duplicateText.replacements[fs[0].targets[0]]=duplicateText.replacements[key];
 assert.throws(()=>bindEditorialRepair(f.script,duplicateText,targets(),fs,true),/estranea/u);assert.equal(JSON.stringify(f.script),before);
});
test('two facts restore in two correct services; two distinct facts can share one combined replacement without repeated insertion',()=>{
 const fs=facts(),raw=proposal(),bound=bindEditorialRepair(f.script,raw,targets(),fs,true),after=applyEditorialPatch(f.script,bound,f.product,f.research,targets().map(t=>t.target),fs);
 assert.equal(bound.changes.length,2);assert.equal(after.sentences.map(s=>s.text).join(' ').match(/\b138\b/gu)?.length,1);assert.equal(bound.changes.flatMap(c=>c.resolves).length,2);
 for(let i=0;i<f.script.sentences.length;i++)if(![9,13].includes(i))assert.deepEqual(after.sentences[i],f.script.sentences[i]);assert.deepEqual(after.cards,f.script.cards);assert.deepEqual(after.headlines,f.script.headlines);
 const two=[fs[0],{...fs[0],id:'distinct-claim-same-service',missingInformation:'Un fatto distinto con le medesime fonti e il medesimo servizio.'}],p=proposal(two),combined=bindEditorialRepair(f.script,p,targets(),two,true);
 assert.equal(combined.changes.length,1);assert.equal(combined.changes[0].resolves!.length,2);assert.doesNotThrow(()=>applyEditorialPatch(f.script,combined,f.product,f.research,targets().map(t=>t.target),two));
});
test('exact claim/evidence identity consolidates reason variants and compatibility projections; different amounts, periods and negations stay distinct',()=>{
 const report=structuredClone(f.report),o=report.dossierPreservation!.writerOmissions[1],copy={...o,reason:'Una seconda motivazione del medesimo fatto documentato, senza cambiare contenuto o riferimenti.'};report.dossierPreservation!.writerOmissions.push(copy);
 for(const clause of report.clauses.filter(c=>[12,13].includes(c.index)))clause.reason+='; '+writerOmissionReason(copy);
 const story=f.research.stories.find(s=>s.id===o.storyId)!,extraSource=f.research.sources.find(s=>story.sourceIds.includes(s.id)&&!o.sourceUrls.includes(s.url))!;assert.ok(extraSource);
 report.dossierPreservation!.writerOmissions.push({...o,sourceUrls:[extraSource.url]});
 const fs=omissionRepairFacts(f.script,f.research,report);assert.equal(fs.length,2);assert.deepEqual(fs.map(v=>v.id),facts().map(v=>v.id));assert.deepEqual(fs[1].rationales,[o.reason,copy.reason]);assert.equal(classifyEditorialFindings({script:f.script,research:f.research,scriptReview:report}).length,2);
 assert.ok(fs[1].sourceUrls.includes(extraSource.url),'Additional registered evidence is retained without a second insertion task');
 for(const missingInformation of [o.missingInformation.replace('138','139'),o.missingInformation+' Il periodo è diverso.',o.missingInformation.replace('sarebbero','non sarebbero')])report.dossierPreservation!.writerOmissions.push({...o,missingInformation});
 assert.equal(omissionRepairFacts(f.script,f.research,report).length,5);
 const scoped=structuredClone(f.report);scoped.dossierPreservation!.writerOmissions[1].sourceUrls=scoped.dossierPreservation!.writerOmissions[0].sourceUrls;assert.throws(()=>omissionRepairFacts(f.script,f.research,scoped),/Omissione obbligatoria/u,'A bad required reference must stop recovery, never drop a task or fall back to an unkeyed patch');
 const unregistered=structuredClone(f.report);unregistered.dossierPreservation!.writerOmissions[1].sourceUrls=['https://unregistered.example/proof'];assert.throws(()=>omissionRepairFacts(f.script,f.research,unregistered),/Omissione obbligatoria/u);
});
test('actual adapter uses the keyed contract for multiple omissions in its single existing call, and old array output still rejects',async()=>{
 const native=globalThis.fetch,keys=['TG_AI_ENABLED','PODCAST_AI_ENABLED','OPENAI_API_KEY','TG_RESEARCH_TRACE_DIR'],old=keys.map(k=>process.env[k]);Object.assign(process.env,{TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'offline-only'});delete process.env.TG_RESEARCH_TRACE_DIR;
 let calls=0,invalid=false;globalThis.fetch=async(_u,init)=>{calls++;const q=JSON.parse(String(init?.body)),input=JSON.parse(q.input);assert.equal(input.repairContract,'required-resolution-map-v2');assert.equal(input.omissionRepairs.length,2);assert.equal(new Ajv().validate(q.text.format.schema,proposal()),true);assert.match(q.instructions,/never return resolves arrays|Never copy an identity/u);return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify(invalid?f.raw:proposal())}]}],usage:{input_tokens:1,output_tokens:1}});};
 try{const s=await patchEdition(f.product,f.research,f.script,facts().map(omissionRepairIssue),AbortSignal.timeout(5000),'2026-11-12',facts());assert.ok(s.sentences[13].text.includes('138'));assert.equal(calls,1);invalid=true;await assert.rejects(patchEdition(f.product,f.research,f.script,facts().map(omissionRepairIssue),AbortSignal.timeout(5000),'2026-11-12',facts()));assert.equal(calls,2,'One mocked call per invocation, no retry');}finally{globalThis.fetch=native;keys.forEach((k,i)=>old[i]===undefined?delete process.env[k]:process.env[k]=old[i]);}
});
test('an automatically invalid card stays in a mixed omission schema instead of being forbidden by omission-only scoping',async()=>{
 const native=globalThis.fetch,keys=['TG_AI_ENABLED','PODCAST_AI_ENABLED','OPENAI_API_KEY','TG_RESEARCH_TRACE_DIR'],old=keys.map(k=>process.env[k]);Object.assign(process.env,{TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'offline-only'});delete process.env.TG_RESEARCH_TRACE_DIR;
 const script=structuredClone(f.script),card=script.cards![2].context,badCard=card+' dettaglio'.repeat(30);script.cards![2].context=badCard;const fs=facts();let calls=0;
 globalThis.fetch=async(_u,init)=>{calls++;const q=JSON.parse(String(init?.body)),input=JSON.parse(q.input),p:EditorialRepairProposal={baseSha256:input.baseSha256,replacements:Object.fromEntries(input.targets.map((t:{target:string})=>[t.target,null])),resolutions:{}};assert.ok(Object.hasOwn(q.text.format.schema.properties.replacements.properties,'context_2'));
 for(const fact of fs){const target=fact.targets.at(-1)!;p.resolutions[fact.id]=target;p.replacements[target]=script.sentences[Number(target.slice(9))].text+' '+fact.missingInformation;}p.replacements.context_2=card;assert.equal(new Ajv().validate(q.text.format.schema,p),true);return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify(p)}]}],usage:{input_tokens:1,output_tokens:1}});};
 try{const fixed=await patchEdition(f.product,f.research,script,fs.map(omissionRepairIssue),AbortSignal.timeout(5000),'2026-11-12',fs);assert.equal(fixed.cards![2].context,card);assert.equal(calls,1);assert.equal(script.cards![2].context,badCard,'The submitted base stays unchanged');}finally{globalThis.fetch=native;keys.forEach((k,i)=>old[i]===undefined?delete process.env[k]:process.env[k]=old[i]);}
});
