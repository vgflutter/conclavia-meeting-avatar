import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ALEX_DAILY_BOOKENDS,AMBRA_DAILY_BOOKENDS,BRIEF_DAILY_BOOKENDS,COPPER_DAILY_BOOKENDS,STUDIO_DAILY_BOOKENDS,dailyBookendRevision} from '../../src/lib/tg/bookend-revision';
import {usesCopperStudio} from '../../src/components/tg/daily-copper-studio-video-identity';
import {usesAlexStudio} from '../../src/components/tg/daily-alex-studio-video-identity';
import {dailyCoverInput} from '../../src/lib/tg/daily-cover-renderer';
import type {TgManifest,TgScript} from '../../src/lib/tg/types';
import {tgPromoHostEyeOpening} from '@conclavia/avatar-kit/formats/tg';

const manifest={
 date:'2026-12-14',fps:50,seconds:94,
 product:{edition:'it',productionStandard:'cdaily-v1',siteFirst:true,publicationDriver:'chatgpt-work',
  automatic:true,editorialMode:'source-based',productionMode:'full',textReviewMode:'ai'},
 bookends:{revision:BRIEF_DAILY_BOOKENDS,openingSeconds:5.92},
 cues:[
  {storyId:'lead',start:7,end:50,text:'Il piano per le scuole è ancora in discussione.'},
  {storyId:'buses',start:54,end:88,text:'Lo sciopero esclude i treni.'},
 ],
} as TgManifest;
const script={
 title:'Le misure per le scuole e lo sciopero dei trasporti',
 headlines:[{storyId:'lead',title:'Scuole, piano ancora in discussione'},
  {storyId:'buses',title:'Sciopero dei bus, esclusi i treni'}],
 cards:[{storyId:'buses',change:'Lo sciopero esclude i treni.'}],
} as TgScript;

test('an excerpt cover avoids a blink without shifting the selected speech or using another story',()=>{
 const selection={storyId:'buses',start:153.34,end:173.007};
 const source={...manifest,seconds:180,cues:[{...manifest.cues[1],...selection}]};
 const input=dailyCoverInput('instagramHighlight',source,script,selection);
 assert.ok(tgPromoHostEyeOpening(selection.start+8)<.1);
 assert.ok(tgPromoHostEyeOpening(input.frameAt)>.98);
 assert.ok(input.frameAt>=selection.start&&input.frameAt<selection.end);
 assert.deepEqual(input.selection,selection);
});

test('both brief edition covers use the verified bulletin title and the saved opening',()=>{
 for(const kind of ['youtubeDaily','instagramDaily'] as const){
  const cover=dailyCoverInput(kind,manifest,script);
  assert.equal(cover.briefLayout,'edition');
  assert.equal(cover.title,script.title);
  assert.equal(cover.date,'14 dicembre 2026');
  assert.equal(cover.frameAt,2.8);
  assert.equal(cover.options.fact,script.headlines![0].title);
  const duplicate={...script,title:script.headlines![0].title};
  assert.equal(dailyCoverInput(kind,manifest,duplicate).title,'Le 2 notizie del giorno');
 }
});

test('Ambra covers sample the matching master, the opening for the edition and the selected story for the Short',()=>{
 const ambra=structuredClone(manifest);
 ambra.bookends!.revision=AMBRA_DAILY_BOOKENDS;
 for(const kind of ['youtubeDaily','instagramDaily','instagramHighlight'] as const){
  const cut=kind==='instagramHighlight'?{storyId:'buses',start:54,end:88}:undefined;
  assert.deepEqual(dailyCoverInput(kind,ambra,script,cut),dailyCoverInput(kind,manifest,script,cut));
 }
});

for(const [date,revision,match] of [['2026-12-14',ALEX_DAILY_BOOKENDS,usesAlexStudio],['2026-12-15',COPPER_DAILY_BOOKENDS,usesCopperStudio]] as const)
test(`Alex covers on ${date} use the saved opening for both editions and the matching service for Shorts`,()=>{
 const alex=structuredClone(manifest);
 alex.date=date;
 alex.bookends!.revision=dailyBookendRevision(alex.date,alex.product);
 assert.equal(alex.bookends!.revision,revision);
 assert.ok(match(alex));
 for(const kind of ['youtubeDaily','instagramDaily'] as const){
  const cover=dailyCoverInput(kind,alex,script);
  assert.equal(cover.briefLayout,'edition');
  assert.equal(cover.title,script.title);
  assert.equal(Boolean(cover.widePortrait),revision===COPPER_DAILY_BOOKENDS&&kind==='instagramDaily');
  assert.ok(cover.frameAt>=0&&cover.frameAt<alex.bookends!.openingSeconds);
 }
 const cut={storyId:'buses',start:54,end:88};
 const short=dailyCoverInput('instagramHighlight',alex,script,cut);
 assert.equal(short.briefLayout,'story');
 assert.equal(short.title,script.headlines![1].title);
 assert.ok(short.frameAt>=cut.start&&short.frameAt<cut.end);
 assert.equal(Boolean(short.widePortrait),revision===COPPER_DAILY_BOOKENDS);
 if(short.widePortrait)assert.ok(short.frameAt<cut.start+4);
});

test('copper thumbnail stays inside the first title cue without changing the cut or jumping back on a later excerpt',()=>{
 const copper=structuredClone(manifest);
 copper.date='2026-12-15';copper.bookends!.revision=COPPER_DAILY_BOOKENDS;
 copper.cues[1].end=55.1;
 copper.cues.push({...copper.cues[1],start:55.2,end:88});
 const cut={storyId:'buses',start:54,end:88};
 const cover=dailyCoverInput('instagramHighlight',copper,script,cut);
 assert.ok(cover.widePortrait);
 assert.ok(cover.frameAt>=cut.start&&cover.frameAt<55.1);
 assert.deepEqual(cover.selection,cut);
 const late=dailyCoverInput('instagramHighlight',copper,script,{...cut,start:64});
 assert.equal(late.widePortrait,undefined);
 assert.ok(late.frameAt>=64&&late.frameAt<cut.end);
});

test('each brief Short uses its own headline and frame, even with a shorter spoken consequence',()=>{
 for(const cue of manifest.cues){
  const selection={storyId:cue.storyId!,start:cue.start,end:cue.end};
  const cover=dailyCoverInput('instagramHighlight',manifest,script,selection);
  assert.equal(cover.briefLayout,'story');
  assert.equal(cover.title,script.headlines!.find(h=>h.storyId===cue.storyId)!.title);
  assert.ok(cover.frameAt>=cue.start&&cover.frameAt<cue.end);
 }
});

test('regenerating an older studio master keeps the original cover framing and title',()=>{
 const original={...manifest,bookends:{...manifest.bookends!,revision:STUDIO_DAILY_BOOKENDS}} as TgManifest;
 const cover=dailyCoverInput('instagramDaily',original,script);
 assert.ok(!('briefLayout' in cover));
 assert.equal(cover.frameAt,manifest.cues[0].start+9);
 assert.equal(cover.title,script.headlines![0].title);
 const selection={storyId:'buses',start:54,end:88};
 assert.equal(dailyCoverInput('instagramHighlight',original,script,selection).title,script.cards![0].change);
});
