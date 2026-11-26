import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {dailyRenderDirection} from '../../src/lib/tg/daily-render-direction';
import {dailyRenderSequence} from '../../src/lib/tg/daily-render-sequence';
import type {TgManifest} from '../../src/lib/tg/types';
import type {SpeechWord} from '@conclavia/avatar-kit/speech';

const fixture=JSON.parse(readFileSync(new URL('./fixtures/quantitative-cards-20261107.json',import.meta.url),'utf8'));
const manifest=fixture.manifest as TgManifest,words=fixture.words as SpeechWord[];
const worker=manifest.stories[0],seats=manifest.stories[1];
const direction=(m=manifest,w=words)=>m.stories.map(story=>dailyRenderDirection(m,story,m.cues.filter(c=>c.storyId===story.id),w,m.cues.filter(c=>c.storyId===story.id).at(-1)!.end)!);

test('7 November real score: ceilings and coordinated quantities produce two sourced, self-contained cards instead of zero',()=>{
 const before=JSON.stringify(manifest),cards=direction().flatMap(d=>d.inserts??[]);
 assert.deepEqual(fixture.provenance.originalCards,[]);
 assert.equal(cards.length,2);
 assert.equal(cards[0].value,'fino a 8.622 lavoratori');
 assert.equal(cards[0].displayText,'cassa integrazione · richiesta dell’azienda');
 assert.match(cards[0].text,/non il numero di persone coinvolte nello spegnimento/u);
 assert.equal(cards[0].start,words.find(w=>w.text==='8.622')!.start);
 assert.equal(cards[1].value,'140 seggi / 103 seggi');
 assert.equal(cards[1].displayText,'Lista studentesca / lista di Aleksandar Vučić');
 assert.ok(cards.every(card=>card.source&&manifest.cues.some(c=>c.text.includes(card.text))));
 assert.equal(JSON.stringify(manifest),before,'Renderer never rewrites approved words, sources or timestamps');
});

test('real inserts keep measured timing, readable duration and separation from titles and close shots',()=>{
 for(const d of direction())for(const card of d.inserts??[]){
  assert.ok(card.start>=d.titleEnd!+.8);
  assert.ok(card.end-card.start>=4&&card.end-card.start<=7.5);
  assert.ok(!d.close?.some(shot=>shot.start<card.end&&shot.end>card.start));
  assert.ok(card.value.length<=48&&card.displayText!.length<=112);
 }
 const sequence=dailyRenderSequence(manifest,{direction:'adaptive',performance:'conversational',words});
 assert.equal(sequence.scenes.flatMap(s=>s.direction?.inserts??[]).length,2);
 assert.ok(sequence.scenes.every(s=>s.direction?.composition==='adaptive'));
});

test('denial or uncertainty of the count still suppresses the card, including a qualified ceiling',()=>{
 const base=manifest.cues.find(c=>c.storyId===worker.id&&c.text.includes('8.622'))!;
 for(const text of [
  base.text.replace('riguarda fino a','non riguarda fino a'),
  base.text.replace('riguarda fino a','potrebbe riguardare fino a'),
  'La richiesta dell’azienda potrebbe riguardare fino a 8.622 lavoratori.',
  'I risultati potrebbero assegnare 140 seggi alla prima lista e 103 alla seconda lista.',
  'I risultati non assegnano 140 seggi alla prima lista e 103 alla seconda lista.',
 ]){
  const cue={...base,text,start:0,end:45},w=text.split(' ').map((text,i)=>({text,start:9+i*.3,end:9.2+i*.3}));
  assert.equal(dailyRenderDirection(manifest,worker,[cue],w,45)?.inserts,undefined,text);
 }
});

test('unregistered sources or missing measured words cannot create quantity cards',()=>{
 assert.ok(direction(manifest,[]).every(d=>d.inserts===undefined));
 const missing={...manifest,cues:manifest.cues.map(c=>({...c,sourceIds:['not-registered']}))};
 assert.ok(direction(missing).every(d=>d.inserts===undefined));
 const dateCue={...manifest.cues.find(c=>c.storyId===seats.id)!,text:'I risultati sono stati adottati il 5 novembre e i mandati assegnati il 6 novembre.',start:0,end:30};
 const dateWords=dateCue.text.split(' ').map((text,i)=>({text,start:9+i*.4,end:9.3+i*.4}));
 assert.equal(dailyRenderDirection(manifest,seats,[dateCue],dateWords,30)?.inserts,undefined);
});

test('new complete run: compound numerals become readable digits and retain the explicit request ceiling and spoken scope',()=>{
 const m=fixture.finalRun.manifest as TgManifest,w=fixture.finalRun.words as SpeechWord[],s=m.stories[0];
 const frozen=JSON.stringify(m),d=dailyRenderDirection(m,s,m.cues,w,m.cues.at(-1)!.end)!,card=d.inserts?.[0];
 assert.equal(d.inserts?.length,1);
 assert.equal(card?.value,'massimo di 8.622 lavoratori');
 assert.equal(card.displayText,'cassa integrazione straordinaria · perimetro della richiesta');
 assert.match(card.text,/non il numero di persone già collocate in cassa/u);
 assert.equal(card.start,w.find(w=>w.text==='ottomilaseicentoventidue')!.start);
 assert.equal(card.end-card.start,7.5);
 assert.ok(!d.close?.some(shot=>shot.start<card.end&&shot.end>card.start));
 assert.equal(JSON.stringify(m),frozen);
});

test('compound request counts cannot become affirmative when their statement is denied or conditional',()=>{
 const m=fixture.finalRun.manifest as TgManifest,s=m.stories[0],base=m.cues.find(c=>c.text.includes('ottomilaseicentoventidue'))!;
 for(const text of [
  base.text.replace('riguarda un massimo','non riguarda un massimo'),
  base.text.replace('riguarda un massimo','potrebbe riguardare un massimo'),
  base.text.replace('è il perimetro della richiesta, non il numero di persone già collocate in cassa','non è un dato confermato'),
 ]){
  const cue={...base,text,start:0,end:70},w=text.split(' ').map((text,i)=>({text,start:10+i*.4,end:10.3+i*.4}));
  assert.equal(dailyRenderDirection(m,s,[cue],w,70)?.inserts,undefined,text);
 }
});

test('a scope noun cannot be borrowed from another cue, title or an ambiguous antecedent',()=>{
 const m=fixture.finalRun.manifest as TgManifest,s=m.stories[0],base=m.cues.find(c=>c.text.includes('ottomilaseicentoventidue'))!;
 const first=base.text.split(/(?<=[.!?])\s+/u)[0],rest=base.text.slice(first.length).trim();
 for(const text of [rest,first+' '+first+' '+rest]){
  const cue={...base,text,start:0,end:75},w=text.split(' ').map((text,i)=>({text,start:10+i*.4,end:10.3+i*.4}));
  const card=dailyRenderDirection(m,s,[cue],w,75)?.inserts?.[0];
  assert.ok(card);assert.equal(card.displayText,'perimetro della richiesta','No inferred or cross-cue expansion');
 }
});
