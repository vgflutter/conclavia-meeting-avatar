import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {eventCatalogText,parseFeed,TG_FEEDS} from '../../src/lib/tg/sources';
import type {TgSource} from '../../src/lib/tg/types';
import {decodeEventCatalog} from './two-level-catalog-fixture';

const fixture=JSON.parse(readFileSync(new URL('./fixtures/rss-description-real-20261108.json',import.meta.url),'utf8')) as {
 provenance:{at:string};examples:{handle:string;source:TgSource;originalRow:string}[];
 feeds:{id:string;url:string;capturedAt:string;xml:string}[];
};

test('real 8 November: selector sees the omitted deadline with its original ANSA attribution',()=>{
 const ledger=fixture.examples.map(e=>e.source),frozen=JSON.stringify(ledger);
 assert.ok(fixture.examples.every(e=>e.originalRow.split('\t')[4]===''));
 const decoded=decodeEventCatalog(eventCatalogText(ledger,0,new Date(fixture.provenance.at))),rows=decoded.events.flat();
 const deadline=rows.find(row=>row[0]==='s2')!;
 assert.equal(deadline[4],ledger[2].evidence);assert.match(String(deadline[4]),/Domenica termine per le offerte/u);
 assert.equal(decoded.origins[Number(deadline[1])],ledger[2].independentGroup);assert.equal(deadline[2],ledger[2].publishedAt);
 assert.equal(rows.find(row=>row[0]==='s0')![4],ledger[0].evidence);
 assert.equal(rows.find(row=>row[0]==='s1')![4],'','Do not borrow another article’s description for Libero');
 assert.equal(JSON.stringify(ledger),frozen);assert.equal(rows.length,ledger.length);
});

test('five real raw RSS samples contain genuinely empty descriptions, not lost alternative text',()=>{
 assert.equal(fixture.feeds.length,5);
 for(const f of fixture.feeds){
  const feed=TG_FEEDS.find(feed=>feed.id===f.id)!;assert.ok(feed);assert.equal(feed.url,f.url);
  assert.match(f.xml,/<description\s*\/?>/u);assert.doesNotMatch(f.xml,/<(?:summary|content(?::encoded)?)\b/u);
  const sources=parseFeed(f.xml,feed,new Date(f.capturedAt),7);assert.equal(sources.length,1,f.id);
  assert.equal(sources[0].evidence,`HEADLINE ONLY; no article body retrieved: ${sources[0].title}`);
  const row=decodeEventCatalog(eventCatalogText(sources,0,new Date(f.capturedAt))).events.flat()[0];
  assert.equal(row[3],sources[0].title);assert.equal(row[4],'');
 }
});

test('RSS prefixes stay literal, bounded and attributable without discarding unbroken text',()=>{
 const original=fixture.examples[2].source;
 const long={...original,id:'long',evidence:'Contesto documentato. '.repeat(40)},unbroken={...original,id:'unbroken',evidence:'X'.repeat(700)};
 const ledger=[long,unbroken],frozen=JSON.stringify(ledger),rows=decodeEventCatalog(eventCatalogText(ledger,0,new Date(fixture.provenance.at))).events.flat();
 for(const row of rows){const source=ledger[Number(String(row[0]).slice(1))];assert.ok(String(row[4]).length>0);assert.ok(String(row[4]).length<=550);assert.ok(source.evidence.startsWith(String(row[4])));}
 assert.equal(rows.find(r=>r[0]==='s1')![4],'X'.repeat(550));assert.equal(JSON.stringify(ledger),frozen);
});
