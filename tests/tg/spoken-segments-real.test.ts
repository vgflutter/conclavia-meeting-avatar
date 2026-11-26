import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test,type TestContext} from 'node:test';
import {scriptSchema,scriptDigest,validateScript} from '../../src/lib/tg/editorial';
import {applyEditorialPatch,bindEditorialPatch,editorialPatchSchema,patchRequestTargets} from '../../src/lib/tg/editorial-patch';
import {scoredNarration,scriptReviewIsCurrent,validateScriptReview,bindReviewPassages} from '../../src/lib/tg/script-review';
import {ALEX2_PASSAGE_CHARACTERS} from '../../src/lib/tg/speech-plan';
import {alex2Passages,assembleAlex2Take} from '../../src/lib/tg/alex2-speech';
import {judgeEdition,writeEdition} from '../../src/lib/tg/agents';
import {auditReferenceContract} from '../../src/lib/tg/audit-context';
import {researchDigest} from '../../src/lib/tg/freshness';
import type {TgAuditEvidence} from '../../src/lib/tg/evidence-cache';
import type {TgProduct,TgResearch,TgScript} from '../../src/lib/tg/types';

const real=JSON.parse(readFileSync(new URL('./fixtures/spoken-segments-20261105.json',import.meta.url),'utf8'));
const product=real.product as TgProduct,research=real.research as TgResearch,script=real.script as TgScript;
const material=JSON.parse(real.A.request.input.split('<untrusted_current_material>')[1].split('</untrusted_current_material>')[0]);
const at=new Date(real.A.request.input.match(/Current verification UTC (\S+)\./u)[1]);
const normalize=(s:string)=>s.replace(/\s+/gu,' ').trim();
function joined(){
 const s=structuredClone(script),a=s.sentences[9],b=s.sentences[10];
 a.text+=' '+b.text;a.sourceIds=[...new Set([...a.sourceIds,...b.sourceIds])];s.sentences.splice(10,1);return s;
}
function offline(t:TestContext){
 const values={TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-offline-only',TG_RESEARCH_TRACE_DIR:undefined};
 const before=Object.fromEntries(Object.keys(values).map(k=>[k,process.env[k]]));
 for(const[k,v]of Object.entries(values))if(v===undefined)delete process.env[k];else process.env[k]=v;
 t.after(()=>{for(const[k,v]of Object.entries(before))if(v===undefined)delete process.env[k];else process.env[k]=v;});
 t.mock.timers.enable({apis:['Date'],now:at.getTime()});
 t.mock.method(globalThis,'fetch',async()=>assert.fail('No real provider in regression'));
}
const response=(x:unknown)=>Response.json({status:'completed',model:'gpt-5.4',usage:{input_tokens:1,output_tokens:1},output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(x)}]}]});

test('actual 5 November defect: raw 450-character ending continues in the next spoken segment; real no-op patches remain rejected',()=>{
 const first=JSON.parse(real.patches[0].request.input).targets[0].before;
 assert.equal(first.length,450);assert.ok(first.endsWith('come un’'));
 assert.equal(real.patches[0].response.changes[0].after,first);
 assert.ok(script.sentences[10].text.startsWith('equivalente crescita'));
 assert.ok(normalize(scoredNarration(script).narrationText).includes('come una equivalente crescita delle quantità acquistate.'));
 assert.equal(real.audit.passed,false);assert.equal(real.B.passed,true);
 assert.equal(real.audit.scriptSha256,real.B.scriptSha256);assert.equal(scriptDigest(script),real.provenance.finalHash);
 const last=real.patches.at(-1),targets=patchRequestTargets(script,real.audit.issues);
 assert.deepEqual(targets.map(t=>t.target),['sentence_9']);
 assert.throws(()=>applyEditorialPatch(script,bindEditorialPatch(script,last.response,targets),product,research,['sentence_9']),/Patch senza modifiche effettive/u);
});

test('writer schema and local contract accept the complete real paragraph above 450, with the existing Alex take bound',()=>{
 const s=joined(),before=JSON.stringify(script),id=s.sentences[9].storyId;
 assert.ok(s.sentences[9].text.length>450);assert.ok(s.sentences[9].text.length<ALEX2_PASSAGE_CHARACTERS);
 const schema=scriptSchema(product,research),items=(schema.properties.sentences as {properties:Record<string,{items:{properties:{text:{maxLength:number}}}}>}).properties[id].items;
 assert.equal(items.properties.text.maxLength,ALEX2_PASSAGE_CHARACTERS);
 assert.equal(validateScript(s,product,research).sentences[9].text,s.sentences[9].text);
 assert.equal(normalize(scoredNarration(s).narrationText),normalize(scoredNarration(script).narrationText));
 assert.equal(JSON.stringify(script),before);assert.notEqual(scriptDigest(s),scriptDigest(script));
 assert.equal(scriptReviewIsCurrent({product,date:real.date,research,script:s,scriptReview:real.B},at),false,'The longer version never inherits old B approval');
 const tooLong=structuredClone(s);tooLong.sentences[9].text='x'.repeat(ALEX2_PASSAGE_CHARACTERS+1);
 assert.throws(()=>validateScript(tooLong,product,research),/Frase non attribuita/u);
 const legacy={...product,productionStandard:undefined};
 assert.throws(()=>validateScript(s,legacy,research),/Frase non attribuita/u,'Archived non-Alex contracts retain their old bound');
});

test('one existing writer request can return the intact paragraph without truncation, extra generation or changed models',async t=>{
 offline(t);const s=joined();for(const line of s.sentences)if(!['intro','outro'].includes(line.storyId))line.voice={tone:'engaged',pace:'flowing'};let calls=0;
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{
  calls++;const q=JSON.parse(String(init?.body));assert.equal(q.model,'gpt-6.1-sol');assert.equal(q.reasoning.effort,'low');assert.equal(q.max_output_tokens,20000);
  assert.match(q.input,/Keep spoken sentences intact/u);
  assert.equal(q.text.format.schema.properties.sentences.properties[s.sentences[9].storyId].items.properties.text.maxLength,ALEX2_PASSAGE_CHARACTERS);
  return response({title:s.title,description:s.description,sentences:Object.fromEntries(research.stories.map(r=>[r.id,s.sentences.filter(x=>x.storyId===r.id)])),headlines:Object.fromEntries(s.headlines!.map(h=>[h.storyId,h.title])),cards:Object.fromEntries(s.cards!.map(c=>[c.storyId,{context:c.context,change:c.change}]))});
 });
 const result=await writeEdition(product,research,new AbortController().signal,undefined,real.date);
 assert.equal(calls,1);assert.ok(result.sentences.some(x=>x.text===s.sentences[9].text));
 const body=(copy:TgScript)=>normalize(copy.sentences.filter(line=>!['intro','outro'].includes(line.storyId)).map(line=>line.text).join(' '));
 assert.equal(body(result),body(s),'Fresh writer preserves the full body; app-owned current bookends are separate');
});

test('existing patches support long spoken replacements; exact before/hash, scope and technical bounds remain mandatory',()=>{
 const s=joined(),before=structuredClone(s),target='sentence_9';
 const targets=patchRequestTargets(s,[target+': correggere la formulazione']);
 const schema=editorialPatchSchema(s,targets);assert.equal(schema.properties.changes.items.anyOf[0].properties.after.maxLength,ALEX2_PASSAGE_CHARACTERS);
 const change={target,before:s.sentences[9].text,after:s.sentences[9].text.replace('non va letto come una equivalente','non equivale a una')};
 assert.ok(change.after.length>450);
 const patch={baseSha256:scriptDigest(s),changes:[change]},result=applyEditorialPatch(s,patch,product,research,[target]);
 assert.deepEqual(result.sentences[9],{...s.sentences[9],text:change.after});assert.deepEqual(result.sentences.filter((_,i)=>i!==9),s.sentences.filter((_,i)=>i!==9));
 assert.deepEqual(result.cards,s.cards);assert.deepEqual(result.headlines,s.headlines);assert.deepEqual(s,before);
 assert.throws(()=>applyEditorialPatch(s,{...patch,baseSha256:'0'.repeat(64)},product,research,[target]),/versione diversa/u);
 assert.throws(()=>applyEditorialPatch(s,{...patch,changes:[{...change,before:change.before+' '} ]},product,research,[target]),/testo esatto/u);
 assert.throws(()=>applyEditorialPatch(s,patch,product,research,['sentence_8']),/non autorizzato/u);
 assert.throws(()=>applyEditorialPatch(s,{...patch,changes:[{...change,after:'x'.repeat(ALEX2_PASSAGE_CHARACTERS+1)}]},product,research,[target]),/oltre il limite/u);
});

test('a genuine repair across two named segments uses the same atomic patch without losing or repeating words',()=>{
 const marker='L’aumento complessivo',i=script.sentences[9].text.indexOf(marker);assert.ok(i>0);
 const issues=['sentence_9, sentence_10: ricomporre la frase fra i due segmenti'],targets=patchRequestTargets(script,issues);
 assert.deepEqual(targets.map(t=>t.target),['sentence_9','sentence_10']);
 const patch={baseSha256:scriptDigest(script),changes:[
  {target:'sentence_9',before:script.sentences[9].text,after:script.sentences[9].text.slice(0,i).trim()},
  {target:'sentence_10',before:script.sentences[10].text,after:script.sentences[9].text.slice(i)+' '+script.sentences[10].text},
 ]};
 const result=applyEditorialPatch(script,patch,product,research,targets.map(t=>t.target));
 assert.equal(normalize(scoredNarration(result).narrationText),normalize(scoredNarration(script).narrationText));
 assert.equal(result.sentences.length,script.sentences.length);assert.ok(result.sentences[9].text.endsWith('.'));assert.ok(result.sentences[10].text.startsWith(marker));
 assert.equal(scriptReviewIsCurrent({product,date:real.date,research,script:result,scriptReview:real.B},at),false);
});

test('A sees continuity explicitly but a replayed negative still blocks; all original facts and accessory targets remain mandatory',async t=>{
 offline(t);const data=structuredClone(material.liveEvidence.data) as TgAuditEvidence['data'];
 const evidence:TgAuditEvidence={data,sources:[...new Map(data.flatMap(x=>x.sources).map(x=>[x.url,{url:x.url,title:x.title}])).values()],webByStory:Object.fromEntries(data.map(x=>[x.storyId,x.latestSourceUrls??x.sources.map(s=>s.url)])),verification:{version:1,checkedAt:new Date(Math.min(...data.map(x=>Date.parse(x.retrievedAt!)))).toISOString(),scriptSha256:scriptDigest(script),researchSha256:researchDigest(research)}};
 const contract=auditReferenceContract(research,script,evidence),wire=structuredClone(real.A.response);
 const encode=(ids:string[])=>contract.encode(ids.map(id=>material.evidenceReferences[id].url));
 for(const c of Object.values(wire.checks) as {evidenceIds:string[]}[])c.evidenceIds=encode(c.evidenceIds);
 for(const c of Object.values(wire.freshness.checks) as {webUrls:string[];latest:{webUrls:string[]}}[]){c.webUrls=encode(c.webUrls);c.latest.webUrls=encode(c.latest.webUrls);}
 let calls=0;
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{
  calls++;const q=JSON.parse(String(init?.body));assert.equal(q.model,real.A.request.model);assert.deepEqual(q.reasoning,real.A.request.reasoning);assert.equal(q.max_output_tokens,real.A.request.max_output_tokens);
  assert.match(q.instructions,/read adjacent segments of the same story and speaker as continuous speech/u);assert.match(q.instructions,/not missing or truncated narration/u);assert.match(q.instructions,/identify all affected segment keys/u);
  assert.match(q.instructions,/visibly chopped word or unfinished required sentence/u,'Actual incomplete accessories remain blocking');
  const input=JSON.parse(q.input.split('<untrusted_current_material>')[1].split('</untrusted_current_material>')[0]);
  assert.equal(input.script.sentences[9].text,script.sentences[9].text);assert.equal(input.script.sentences[10].text,script.sentences[10].text);
  assert.deepEqual(Object.keys(q.text.format.schema.properties.checks.properties).sort(),Object.keys(wire.checks).sort());return response(wire);
 });
 const audit=await judgeEdition(product,research,script,evidence,new AbortController().signal,[],at);
 assert.equal(calls,1);assert.equal(audit.passed,false,'Offline contract changes cannot pretend the archived model produced a different judgment');assert.match(audit.issues.join(' '),/sentence_9/u);
});

test('B can bind its existing short exact excerpts inside a longer segment; real factual/comprehension findings still block',()=>{
 const s=joined(),excerpt='Per gli alimentari il calo è dello 0,3% rispetto ad agosto.';
 assert.deepEqual(bindReviewPassages(s,[excerpt]),[9]);
 const review=validateScriptReview({reviewedSentenceCount:s.sentences.length,summary:'Synthetic negative contract case, no actual model judgment.',findings:[{severity:'blocking',criterion:'comprehension',reason:'Questo passaggio attribuisce il calo al settore sbagliato nel testo sintetico.',passages:[excerpt]}]},product,real.date,research,s,'offline',at);
 assert.equal(review.passed,false);assert.match(review.issues[0],/^sentence_9:/u);
});

test('long natural paragraphs preserve every word and mood on the existing measured voice/lip-sync clock',()=>{
 const s=joined(),groups=alex2Passages(s.sentences);assert.deepEqual(groups.flat(),s.sentences);assert.ok(groups.every(g=>g.map(x=>x.text).join(' ').length<=ALEX2_PASSAGE_CHARACTERS));
 const parts=groups.map(sentences=>{
  const tokens=sentences.map(x=>x.text).join(' ').split(/\s+/u),words=tokens.map((text,i)=>({text,start:.05+i*.2,end:.17+i*.2}));
  const pcm=Buffer.alloc(Math.ceil((tokens.length*.2+.2)*24000)*2);
  for(const w of words)for(let i=Math.ceil(w.start*24000);i<Math.floor(w.end*24000);i++)pcm.writeInt16LE(Math.round(Math.sin(i*.2)*3000),i*2);
  return {sentences,pcm,words};
 });
 const take=assembleAlex2Take(parts,real.date);assert.deepEqual(take.cues.map(c=>c.text),s.sentences.map(c=>c.text));assert.deepEqual(take.cues.map(c=>c.mood),s.sentences.map(c=>c.mood));
 assert.ok(take.cues.every(c=>c.alignment==='word'));assert.ok(take.cues[9].text.length>450);assert.equal(take.words.map(w=>w.text).join(' '),s.sentences.map(x=>x.text).join(' '));
});
