import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import Ajv from 'ajv';
import {editorialPatchSchema,patchRequestTargets,bindEditorialPatch,applyEditorialPatch} from '../../src/lib/tg/editorial-patch';
import {patchEdition} from '../../src/lib/tg/agents';
import type {TgScript,TgResearch,TgProduct} from '../../src/lib/tg/types';
import type {EditorialRepairFact} from '../../src/lib/tg/editorial-patch';
const f=JSON.parse(readFileSync(new URL('./fixtures/mixed-patch-binding-20261114.json',import.meta.url),'utf8')) as {base:TgScript;input:{issues:string[];repairFacts:EditorialRepairFact[]};raw:{baseSha256:string;changes:{target:string;after:string;resolves:string[]}[]};oldSchema:object};
const source=JSON.parse(readFileSync(new URL('./fixtures/omission-repair-20261114.json',import.meta.url),'utf8')) as {product:TgProduct;research:TgResearch};
const targets=()=>patchRequestTargets(f.base,f.input.issues),schema=()=>editorialPatchSchema(f.base,targets(),f.input.repairFacts,false);
function correctBindings(){const raw=structuredClone(f.raw);for(const c of raw.changes)c.resolves=c.target==='sentence_15'?[f.input.repairFacts[0].id]:[];return raw;}
test('historical mixed patch was permitted by the old schema; target-scoped legacy schema rejects the same response',()=>{
 const ajv=new Ajv({allErrors:true});assert.equal(ajv.validate(f.oldSchema,f.raw),true);assert.throws(()=>bindEditorialPatch(f.base,f.raw,targets(),f.input.repairFacts),/Omissione sconosciuta/u);
 assert.equal(ajv.validate(schema(),f.raw),false);assert.ok(ajv.errors?.some(e=>e.keyword==='maxItems'));
 const expected=correctBindings();assert.equal(ajv.validate(schema(),expected),true,JSON.stringify(ajv.errors));const bound=bindEditorialPatch(f.base,expected,targets(),f.input.repairFacts);assert.doesNotThrow(()=>applyEditorialPatch(f.base,bound,source.product,source.research,targets().map(t=>t.target),f.input.repairFacts));
});
test('unrelated speech, metadata and same-story cards require empty bindings; omission choices stay in their authorized story',()=>{
 const alternatives=schema().properties.changes.items.anyOf;
 for(const option of alternatives){const target=option.properties.target.enum[0],binding=option.properties.resolves!;
 if(['sentence_15','sentence_16'].includes(target)){assert.deepEqual(binding.items.enum,[f.input.repairFacts[0].id]);assert.equal(binding.maxItems,1);}else{assert.equal(binding.maxItems,0);assert.equal(binding.minItems,0);}}
 const sameStoryCard=editorialPatchSchema(f.base,[{target:'context_6',before:f.base.cards![6].context}],f.input.repairFacts);assert.equal(sameStoryCard.properties.changes.items.anyOf[0].properties.resolves!.maxItems,0);
 const noFacts=editorialPatchSchema(f.base,targets());assert.ok(noFacts.properties.changes.items.anyOf.every(o=>!o.required.includes('resolves')));
});
test('similar facts in different stories receive disjoint allowed identities; duplicate eligible bindings remain blocked',()=>{
 const first=f.input.repairFacts[0],second={...first,id:'another-source-bound-fact',storyId:f.base.sentences[11].storyId,targets:['sentence_11']},facts=[first,second],scoped=editorialPatchSchema(f.base,targets(),facts);
 const ajv=new Ajv(),good=correctBindings();good.changes.find(c=>c.target==='sentence_11')!.resolves=[second.id];assert.equal(ajv.validate(scoped,good),true);assert.doesNotThrow(()=>bindEditorialPatch(f.base,good,targets(),facts));
 const wrong=structuredClone(good);wrong.changes.find(c=>c.target==='sentence_11')!.resolves=[first.id];assert.equal(ajv.validate(scoped,wrong),false);assert.throws(()=>bindEditorialPatch(f.base,wrong,targets(),facts));
 const duplicate=correctBindings();duplicate.changes.find(c=>c.target==='sentence_16')!.resolves=[first.id];assert.equal(ajv.validate(schema(),duplicate),true,'Both target alternatives can resolve this fact individually');assert.throws(()=>bindEditorialPatch(f.base,duplicate,targets(),f.input.repairFacts),/Omissione sconosciuta/u,'The global once-only validator remains necessary and unchanged');
});
test('mixed real adapter advertises the same per-target identities as its schema, without a second provider operation',async()=>{
 const keys=['TG_AI_ENABLED','PODCAST_AI_ENABLED','OPENAI_API_KEY','TG_RESEARCH_TRACE_DIR'],old=keys.map(k=>process.env[k]),native=globalThis.fetch;Object.assign(process.env,{TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'offline-only'});delete process.env.TG_RESEARCH_TRACE_DIR;let calls=0;
 globalThis.fetch=async(_url,init)=>{calls++;const q=JSON.parse(String(init?.body)),input=JSON.parse(q.input);for(const t of input.targets)assert.deepEqual(t.resolvesAllowed,['sentence_15','sentence_16'].includes(t.target)?[f.input.repairFacts[0].id]:[]);assert.match(q.instructions,/all required target and omission keys/u);assert.match(q.instructions,/Never copy an identity/u);const old=correctBindings(),wire={baseSha256:old.baseSha256,replacements:Object.fromEntries(input.targets.map((t:{target:string})=>[t.target,old.changes.find(c=>c.target===t.target)?.after??null])),resolutions:Object.fromEntries(old.changes.flatMap(c=>c.resolves.map(id=>[id,c.target])))};assert.equal(new Ajv().validate(q.text.format.schema,wire),true);return Response.json({output:[{content:[{type:'output_text',text:JSON.stringify(wire)}]}],usage:{input_tokens:43_000,output_tokens:1}});};
 try{await patchEdition(source.product,source.research,f.base,f.input.issues,AbortSignal.timeout(10000),'2026-11-14',f.input.repairFacts);assert.equal(calls,1);}finally{globalThis.fetch=native;keys.forEach((key,n)=>old[n]===undefined?delete process.env[key]:process.env[key]=old[n]);}
});
