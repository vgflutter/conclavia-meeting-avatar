import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {applyEditorialPatch,bindEditorialPatch,patchRequestTargets,type EditorialPatch} from '../../src/lib/tg/editorial-patch';
import {scriptDigest} from '../../src/lib/tg/editorial';
import {auditIsBound} from '../../src/lib/tg/review';
import {reviewFixture} from './fixtures';
import type {TgProduct,TgResearch,TgScript} from '../../src/lib/tg/types';

const real=JSON.parse(readFileSync(new URL('./fixtures/patch-noop-real-20261105.json',import.meta.url),'utf8')) as {provenance:{scriptSha256:string};product:TgProduct;research:TgResearch;script:TgScript;patches:{baseSha256:string;changes:{target:string;after:string}[]}[];issues:string[]};
const allowed=patchRequestTargets(real.script,real.issues),keys=allowed.map(t=>t.target);
const bound=(raw=real.patches[0])=>bindEditorialPatch(real.script,raw,allowed);
const apply=(patch:EditorialPatch)=>applyEditorialPatch(real.script,patch,real.product,real.research,keys);

test('both real rejected batches apply four genuine replacements despite unchanged sentence_9; no metadata or judgement is inherited',()=>{
 const original=JSON.stringify(real);
 assert.equal(scriptDigest(real.script),real.provenance.scriptSha256);
 for(const raw of real.patches){
  const p=bound(raw),same=p.changes.filter(c=>c.before===c.after);assert.deepEqual(same.map(c=>c.target),['sentence_9']);
  const fixed=apply(p);assert.notEqual(scriptDigest(fixed),real.provenance.scriptSha256);
  assert.deepEqual(fixed.sentences.flatMap((v,i)=>v.text!==real.script.sentences[i].text?[i]:[]),[4,5,8,12]);
  fixed.sentences.forEach((v,i)=>assert.deepEqual({...v,text:real.script.sentences[i].text},real.script.sentences[i]));
  assert.deepEqual(fixed.headlines,real.script.headlines);assert.deepEqual(fixed.cards,real.script.cards);
  assert.equal(fixed.title,real.script.title);assert.equal(fixed.description,real.script.description);
  const job={...reviewFixture(),product:real.product,script:fixed,research:real.research};
  job.audit!.scriptSha256=real.provenance.scriptSha256;job.scriptReview!.scriptSha256=real.provenance.scriptSha256;
  assert.equal(auditIsBound(job),false,'A changed copy does not acquire A/B approval');
 }
 assert.equal(JSON.stringify(real),original);
});

test('an entirely unchanged batch remains no progress; invalid or duplicated fields still reject atomically',()=>{
 const p=bound(),original=JSON.stringify(real.script),unchanged=p.changes.find(c=>c.target==='sentence_9')!;
 assert.throws(()=>apply({...p,changes:[unchanged]}),/senza modifiche effettive/);
 for(const wrong of [
  {...unchanged,before:'Not the locked original'},
  {...unchanged,target:'sentence_999'},
  {...unchanged,target:'title',before:real.script.title,after:real.script.title},
  {...unchanged,after:' '},
  {...unchanged,after:'x'.repeat(2401)},
 ])assert.throws(()=>apply({...p,changes:[...p.changes.filter(c=>c.target!=='sentence_9'),wrong]}));
 assert.throws(()=>apply({...p,changes:[...p.changes,unchanged]}),/testo esatto/);
 assert.throws(()=>apply({...p,baseSha256:'wrong-hash'}),/versione diversa/);
 assert.equal(JSON.stringify(real.script),original,'A rejected batch never partially mutates the saved copy');
});
