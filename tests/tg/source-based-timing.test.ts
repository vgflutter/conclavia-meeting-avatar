import assert from 'node:assert/strict';
import {test} from 'node:test';
import {announcedForEdition} from '../../src/lib/tg/source-based-timing';
import {eventCatalogText,eventSourceCatalog} from '../../src/lib/tg/sources';
import {sourceBasedWindowStart} from '../../src/lib/tg/selection-request';
import type {TgSource,TgStory} from '../../src/lib/tg/types';
import {decodeEventCatalog} from './two-level-catalog-fixture';

const date='2026-12-13',now=new Date(date+'T05:00:00Z');
const source:TgSource={id:'notice',title:'Orario dei trasporti',url:'https://www.ansa.it/test',publisher:'ANSA',
 independentGroup:'ansa',publishedAt:'2026-12-11T18:00:00.000Z',evidence:'Domenica è previsto lo sciopero dei trasporti.'};
function anchor(evidence:string,fact=evidence,publishedAt=source.publishedAt,edition=date,title=source.title){
 const story={facts:[{text:fact,sourceIds:[source.id]}]} as TgStory;
 return announcedForEdition(story,new Map([[source.id,{...source,title,evidence,publishedAt}]]),edition,'Europe/Rome');
}
test('an announcement can identify the edition day explicitly or relative to its publication day',()=>{
 for(const text of ['Domenica termine per le offerte','Scadenza il 13 dicembre','Attesa per il voto del 13 dicembre 2026',
  'Il voto è previsto per il 13/12/2026','Voto previsto per il 2026-12-13','Dopodomani è previsto il voto']){
  assert.equal(anchor(text,'Il voto è previsto per domenica 13 dicembre.'),source.id,text);
 }
});
test('explicit future deadlines stay eligible only on the announced day',()=>{
 for(const text of ['Domenica 13 dicembre scadrà il bando.', 'Domenica scadranno i termini per le domande.',
  'Le offerte dovranno pervenire domenica 13 dicembre.', 'La domanda dovrà pervenire dopodomani.']){
  assert.equal(anchor(text),source.id,text);
 }
 for(const text of ['Domenica 20 dicembre scadrà il bando.', 'Il bando non scadrà domenica 13 dicembre.',
  'Le offerte non dovranno pervenire domenica.', 'Le offerte dovranno pervenire domani.']){
  assert.equal(anchor(text),undefined,text);
 }
});
test('an explicit cancellation in the next sentence or excerpt withdraws that same announcement',()=>{
 const plan='Il voto era in programma per domenica 13 dicembre.';
 assert.equal(anchor(plan+' È stato annullato.',plan),undefined);
 assert.equal(anchor(plan,plan+' Il voto è stato rinviato a data da destinarsi.'),undefined);
 const strike='Sciopero previsto per domenica 13 dicembre';
 for(const text of ['Sciopero annullato.', 'Lo sciopero è stato revocato.', 'È stato rinviato.']){
  assert.equal(anchor(text,strike,source.publishedAt,date,strike),undefined,text);
 }
});
test('an earlier postponement, a different event or a question cannot veto a new dated plan',()=>{
 const plan='Lo sciopero è in programma per domenica 13 dicembre.';
 assert.equal(anchor('Lo sciopero è stato rinviato. '+plan,plan),source.id);
 assert.equal(anchor(plan+' Il voto è stato annullato.',plan),source.id);
 assert.equal(anchor(plan+' Sciopero annullato?',plan),source.id);
 assert.equal(anchor(plan+' Lo sciopero precedente è stato rinviato.',plan),source.id);
 assert.equal(anchor(plan+' È stato rinviato. '+plan,plan),source.id);
});
test('local calendar arithmetic survives midnight UTC, New Year and daylight saving time',()=>{
 const text='Domani si vota.';
 assert.equal(anchor(text,text,'2026-12-11T23:10:00Z'),source.id);
 assert.equal(anchor(text,text,'2026-12-11T22:50:00Z'),undefined);
 assert.equal(anchor('Termine il primo gennaio','Termine il 1 gennaio 2027','2026-12-30T13:00:00Z','2027-01-01'),source.id);
 assert.equal(anchor('Dopodomani si vota.','Voto previsto lunedì.','2026-03-27T23:30:00Z','2026-03-30'),source.id);
 assert.equal(anchor(text,text,'2026-10-24T22:30:00Z','2026-10-26'),source.id);
});
test('an old article cannot acquire a current date from the proposal, a different source or hidden text',()=>{
 const claim='Domenica 13 dicembre è previsto lo sciopero.';
 for(const text of ['Oggi lo sciopero','Domani lo sciopero','Lo sciopero di domenica scorsa','Sciopero di domenica annullato',
  'Sciopero previsto domenica 20 dicembre','Voto domenica 20','Lo sciopero di domenica non si terrà',
  'Sciopero previsto il 13 dicembre 2025','Domenica giornata fredda',
  'Attese novità sullo sciopero','Domenica sciopero rinviato a lunedì','a'.repeat(550)+' '+claim]){
  assert.equal(anchor(text,claim),undefined,text);
 }
 assert.equal(anchor(claim,'Lo sciopero si terrà il 14 dicembre.'),undefined);
 assert.equal(anchor(claim,claim,'2026-12-01T12:00:00Z'),undefined);
 const other={...source,id:'context',evidence:'Valutazioni sul servizio.'};
 const story={facts:[{text:claim,sourceIds:[other.id]},{text:'Servizio locale.',sourceIds:[source.id]}]} as TgStory;
 assert.equal(announcedForEdition(story,new Map([[source.id,source],[other.id,other]]),date,'Europe/Rome'),undefined);
});
test('recent supplemental rows fit the existing budget without displacing or regrouping original evidence',()=>{
 const feeds=Array.from({length:100},(_,i)=>({...source,id:'test'+i,url:source.url+'-'+i,
  title:'Avviso regionale sintetico numero '+i,publishedAt:new Date(now.getTime()-i*120000).toISOString(),
  evidence:'Integrazione del comunicato nella regione '+i+'. Testo per questa edizione.'}));
 feeds.push({...feeds[0],id:'copy',url:source.url+'-copy'},{...feeds[1],id:'older',url:source.url+'-older',publishedAt:source.publishedAt});
 const original=structuredClone(feeds),base=eventSourceCatalog(feeds,now),expanded=eventSourceCatalog(feeds,now,240,sourceBasedWindowStart(now));
 assert.deepEqual(feeds,original);
 assert.equal(expanded.byteLimit,base.byteLimit);
 assert.equal(expanded.groupedPrefix,base.ledger.length);
 assert.deepEqual(expanded.ledger.slice(0,base.ledger.length),base.ledger);
 assert.ok(expanded.ledger.length>base.ledger.length&&expanded.ledger.length<=980);
 const extra=expanded.ledger.slice(base.ledger.length);
 for(const s of extra){
  assert.equal(base.events.flatMap(e=>e.articles).find(a=>a.sourceId===s.id)?.reason,'context-byte-limit');
  assert.equal(expanded.events.flatMap(e=>e.articles).find(a=>a.sourceId===s.id)?.decision,'presented');
  assert.ok(Date.parse(s.publishedAt)>=sourceBasedWindowStart(now));
 }
 const before=decodeEventCatalog(eventCatalogText(base.ledger,550,now));
 const after=decodeEventCatalog(eventCatalogText(expanded.ledger,550,now,false,expanded.groupedPrefix));
 assert.deepEqual(after.events.slice(0,before.events.length),before.events);
 assert.deepEqual(after.events.slice(before.events.length).flat().map(row=>row[4]),extra.map(s=>s.evidence));
 assert.equal(new Set(after.events.flat().map(row=>row[0])).size,expanded.ledger.length);
 assert.deepEqual(eventSourceCatalog(feeds,now,240,now.getTime()+1).ledger,base.ledger);
});
