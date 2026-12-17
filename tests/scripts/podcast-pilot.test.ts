import assert from 'node:assert/strict';
import {test} from 'node:test';
import {podcastPilot,podcastPilotEstimatedSeconds,podcastPilotWordCount} from '../../src/lib/podcast/pilot-bitcoin';

test('the pilot binds every dialogue turn and question to actual cast members',()=>{
 const speakers=new Set<string>(podcastPilot.speakers.map(speaker=>speaker.id));
 const turns=new Set(podcastPilot.turns.map(turn=>turn.id));
 assert.equal(speakers.size,3);assert.equal(turns.size,podcastPilot.turns.length);
 const exchanges=new Set<string>();
 for(const turn of podcastPilot.turns){
  assert.ok(speakers.has(turn.speakerId));
  if('addresseeId' in turn){
   assert.ok(speakers.has(turn.addresseeId));assert.notEqual(turn.speakerId,turn.addresseeId);
   if(turn.text.includes('?'))exchanges.add(turn.speakerId+'>'+turn.addresseeId);
  }
 }
 for(const speaker of speakers)assert.ok([...exchanges].some(exchange=>exchange.startsWith(speaker+'>')));
 assert.ok(exchanges.has('nico>lia'));assert.ok(exchanges.has('lia>nico'));
 assert.equal(podcastPilot.turns[2].addresseeId,podcastPilot.turns[3].speakerId);
 assert.equal(podcastPilot.turns[3].addresseeId,podcastPilot.turns[4].speakerId);
});

test('factual turns cite the retained primary or institutional source material',()=>{
 const sources=new Set<string>(podcastPilot.sources.map(source=>source.id));
 for(const source of podcastPilot.sources){
  assert.equal(new URL(source.url).protocol,'https:');assert.ok(source.claims.length>0);
 }
 for(const turn of podcastPilot.turns)for(const id of turn.sourceIds)assert.ok(sources.has(id),'Unknown source '+id);
 assert.ok(podcastPilot.turns[3].sourceIds.includes('bitcoin-faq'));
 assert.ok(podcastPilot.turns[6].sourceIds.includes('esa-warning'));
 assert.ok(podcastPilot.turns[7].sourceIds.includes('esa-warning'));
 assert.equal(podcastPilot.mode,'scripted-pilot');
});

test('the spoken demo stays within its short proof duration without invented measured media',()=>{
 assert.ok(podcastPilotEstimatedSeconds>=60&&podcastPilotEstimatedSeconds<=90);
 assert.ok(podcastPilotWordCount>150&&podcastPilotWordCount<230);
 assert.ok(!('audio' in podcastPilot));
 assert.ok(podcastPilot.turns.every(turn=>turn.intensity>=0&&turn.intensity<=1));
 assert.ok(podcastPilot.turns.every((turn,index)=>index===0||turn.speakerId!==podcastPilot.turns[index-1].speakerId));
});

test('the ten-minute outline preserves a coherent order and explicit unresolved disagreement',()=>{
 let end=0;
 const sourceIds=new Set<string>(podcastPilot.sources.map(source=>source.id));
 for(const chapter of podcastPilot.outline){
  assert.equal(chapter.startMinute,end);assert.ok(chapter.endMinute>chapter.startMinute);end=chapter.endMinute;
  for(const source of chapter.sourceIds)assert.ok(sourceIds.has(source));
 }
 assert.ok(end>=8&&end<=12);
 assert.equal(podcastPilot.turns[10].speakerId,'nico');
 assert.match(podcastPilot.turns[10].text,/non basta/u);
 assert.equal(podcastPilot.turns.at(-1)?.intent,'closing');
});
