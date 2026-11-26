import assert from 'node:assert/strict';
import {test} from 'node:test';
import {editorialFixture} from './editorial-fixture';
import {patchRequestTargets,editorialPatchSchema,applyEditorialPatch} from '../../src/lib/tg/editorial-patch';
import {scriptDigest} from '../../src/lib/tg/editorial';
function fixture(){const j=editorialFixture(new Date());j.script!.headlines=j.research!.stories.map((story,i)=>({storyId:story.id,title:`Titolo verificato ${i}`}));return j;}

test('spoken findings do not authorize incidental titles, cards, metadata or registered bookends',()=>{
 const j=fixture(),s=j.script!;
 const targets=patchRequestTargets(s,['sentence_3: improve naturalness']);
 assert.ok(targets.length);assert.ok(targets.every(t=>t.target.startsWith('sentence_')));
 assert.ok(targets.every(t=>!['intro','outro'].includes(s.sentences[Number(t.target.slice(9))].storyId)));
});
test('requested headline has exact target/before and an 82-character schema bound',()=>{
 const j=fixture(),s=j.script!,targets=patchRequestTargets(s,['headline_0: correct an unsupported claim']);
 assert.ok(targets.some(t=>t.target==='headline_0'));assert.ok(!targets.some(t=>t.target==='headline_1'));
 const branch=editorialPatchSchema(s,targets).properties.changes.items.anyOf.find(v=>v.properties.target.enum[0]==='headline_0')!;
 assert.equal(branch.properties.after.maxLength,82);assert.equal('before' in branch.properties,false);
});
test('patch field recognition preserves exact names, summary aliases and quoted values without widening scope',()=>{
 const s=fixture().script!,targets=(issues:string[])=>patchRequestTargets(s,issues).map(t=>t.target);
 for(const name of ['description','SUMMARY','sintesi','riassunto'])assert.deepEqual(targets([`${name}: correggere attribuzione`]),['description']);
 assert.deepEqual(targets(['TITLE, HEADLINE_0: correggere attribuzione']),['title','headline_0']);
 assert.deepEqual(targets([`Correggere il cartello «${s.headlines![1].title}».`]),['headline_1']);
 for(const issue of ['subtitle: consiglio','headline_00: inesistente','headline_0_extra: inesistente','sentence_999: inesistente'])assert.deepEqual(targets([issue]),[]);
 s.cards=[{storyId:s.sentences[1].storyId,context:'',change:''}];
 assert.deepEqual(targets([]),['context_0'],'An empty optional change stays locked');
 s.cards[0].context='x'.repeat(151);
 assert.deepEqual(targets([]),['context_0'],'A structurally overlong field remains repairable');
});
test('out-of-scope or overlong replacements reject the whole patch without changing the script',()=>{
 const j=fixture(),s=j.script!,original=structuredClone(s);
 const patch={baseSha256:scriptDigest(s),changes:[{target:'headline_0',before:s.headlines![0].title,after:'x'.repeat(83)}]};
 assert.throws(()=>applyEditorialPatch(s,patch,j.product,j.research!),/82 caratteri/);assert.deepEqual(s,original);
 patch.changes[0].after='Titolo diverso';
 assert.throws(()=>applyEditorialPatch(s,patch,j.product,j.research!,['sentence_3']),/non autorizzato/);assert.deepEqual(s,original);
 const changed=applyEditorialPatch(s,patch,j.product,j.research!,['headline_0']);
 assert.deepEqual(changed.sentences,s.sentences);assert.deepEqual(changed.cards,s.cards);assert.equal(changed.description,s.description);
 assert.deepEqual(changed.headlines!.map(h=>h.storyId),s.headlines!.map(h=>h.storyId));
 assert.deepEqual(changed.headlines!.slice(1),s.headlines!.slice(1));
});

test('multiline originals remain payload data; exact text and hash are enforced locally',()=>{
 const j=fixture(),s=j.script!;s.description='Sintesi verificata.\nSeconda riga.\nTerza riga.';
 const targets=patchRequestTargets(s,['description: correggere attribuzione']);
 const schema=editorialPatchSchema(s,targets);
 assert.ok(targets.some(t=>t.before.includes('\n')));
 for(const branch of schema.properties.changes.items.anyOf)assert.equal('before' in branch.properties,false);
 const patch={baseSha256:scriptDigest(s),changes:[{target:'description',before:s.description,after:'Sintesi verificata.\nAttribuzione corretta.'}]};
 assert.doesNotThrow(()=>applyEditorialPatch(s,patch,j.product,j.research!,['description']));
 assert.throws(()=>applyEditorialPatch(s,{...patch,changes:[{...patch.changes[0],before:s.description.replaceAll('\n',' ')}]},j.product,j.research!),/testo esatto/);
 assert.throws(()=>applyEditorialPatch(s,{...patch,baseSha256:'0'.repeat(64)},j.product,j.research!),/versione diversa/);
});
