import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dailyCoverInput,coverStories,dailyCoverFormats} from '../../src/lib/tg/daily-cover-renderer';
import type {TgManifest,TgScript} from '../../src/lib/tg/types';

const proof={
 date:'2026-11-20',fps:50,
 bookends:{openingSeconds:8.42},
 cues:[
  {storyId:'lead',start:11.36,end:18.14,text:'Il primo bilancio è ancora provvisorio.'},
  {storyId:'lead',start:18.22,end:21.5,text:'Il numero può cambiare.'},
  {storyId:'strike',start:22.4,end:37.2,text:'Lo sciopero riguarda il trasporto pubblico locale. Lo sciopero esclude aerei e treni.'},
 ],
} as TgManifest;
const approved={
 headlines:[{storyId:'lead',title:'Raid nella notte, bilancio ancora provvisorio'},
  {storyId:'strike',title:'Sciopero del trasporto locale, aerei e treni esclusi'}],
 cards:[{storyId:'strike',change:'Lo sciopero esclude aerei e treni.'}],
} as TgScript;

test('daily covers take the first approved story and retain its uncertainty',()=>{
 for(const kind of ['youtubeDaily','instagramDaily'] as const){
  const input=dailyCoverInput(kind,proof,approved);
  assert.equal(input.title,approved.headlines![0].title);
  assert.equal(input.date,'20 novembre 2026');
  assert.equal(input.storyId,'lead');
 }
 assert.equal(dailyCoverInput('youtubeDaily',proof,approved).frameAt,2.8);
 assert.equal(dailyCoverFormats.instagramDaily.height,1920);
 assert.equal(dailyCoverFormats.youtubeDaily.width,1280);
});

test('the highlight uses the exact supplied story and frames inside its selection',()=>{
 const selection={storyId:'strike',start:22.4,end:37.2};
 const input=dailyCoverInput('instagramHighlight',proof,approved,selection);
 assert.deepEqual(input.selection,selection);
 assert(input.frameAt>=selection.start&&input.frameAt<selection.end);
 assert.equal(input.title,'Lo sciopero esclude aerei e treni.');
 assert.equal(coverStories(proof,approved)[1].storyId,selection.storyId);
});

test('a consequence outside the excerpt stays out of the title, and other stories do not borrow the highlight',()=>{
 const selection={storyId:'strike',start:26,end:34};
 assert.equal(dailyCoverInput('instagramHighlight',proof,approved,selection).title,approved.headlines![1].title);
 assert.throws(()=>dailyCoverInput('instagramHighlight',proof,approved,{...selection,storyId:'lead'}),/Intervallo/);
 assert.throws(()=>dailyCoverInput('instagramHighlight',proof,approved),/servizio/);
 assert.throws(()=>dailyCoverInput('instagramDaily',proof,approved,selection),/servizio/);
});
