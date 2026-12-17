import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {tgPromoFrameAt} from '@conclavia/avatar-kit/formats/tg';
import {parseAgentSchedule} from '../../src/lib/tg/agent-schedule';
import {ALEX_DAILY_BOOKENDS,AMBRA_DAILY_BOOKENDS,BRIEF_DAILY_BOOKENDS,COPPER_DAILY_BOOKENDS,STUDIO_DAILY_BOOKENDS,dailyBookendRevision} from '../../src/lib/tg/bookend-revision';
import {dailyCopperStudioVideoIdentity,usesCopperStudio} from '../../src/components/tg/daily-copper-studio-video-identity';
import {dailyAlexStudioVideoIdentity,usesAlexStudio} from '../../src/components/tg/daily-alex-studio-video-identity';
import {dailyAmbraStudioVideoIdentity,usesAmbraStudio} from '../../src/components/tg/daily-ambra-studio-video-identity';
import {dailyStudioVideoIdentity} from '../../src/components/tg/daily-studio-video-identity';
import {dailyProductionRenderOptions} from '../../src/lib/tg/daily-render-profile';
import {dailyRenderSequence} from '../../src/lib/tg/daily-render-sequence';
import {directDailyCueMotion} from '../../src/lib/tg/performance-direction';
import type {TgCue,TgManifest,TgStory} from '../../src/lib/tg/types';

const product=parseAgentSchedule(JSON.parse(readFileSync(new URL('../../config/tg/daily-agent.json',import.meta.url),'utf8'))).product;
const first='Il nuovo mercato coperto apre al pubblico in centro oggi. Tutti i banchi resteranno aperti anche la domenica mattina.';
const cues:TgCue[]=[
 ['intro',6,9,'Oggi è il quattordici dicembre.'],['second',9.3,21,first],
 ['first',22.1,42,'La città apre la nuova biblioteca comunale vicino alla stazione.'],['outro',42.5,45,'A presto.'],
].map(([id,start,end,text])=>({storyId:String(id),text:String(text),start:Number(start),end:Number(end),sourceIds:['src'],speaker:0,mood:'curiosity',intensity:.7,intent:'explain'}));
const words=cues.flatMap(c=>c.text.split(' ').map((text,i)=>({text,start:c.start+i*.5,end:c.start+i*.5+.42})));
const stories:TgStory[]=['first','second'].map(id=>({id,headline:id==='second'?'Centro, apre il mercato coperto':'Biblioteca, inaugurazione in città',category:'society',importance:80,sourceIds:['src'],changedSinceYesterday:'',whyItMatters:'',facts:[],uncertainty:''}));
const manifest:TgManifest={version:1,date:'2026-12-14',product,cues,stories,seconds:46,sources:[],
 bookends:{revision:BRIEF_DAILY_BOOKENDS,openingSeconds:5.92,closingStart:42.4,stingStarts:[21.1],newsSeparators:{
  revision:'news-soft-cue-v1',audioSha256:'fixture',seconds:.46,gain:1,transitions:[
   {beforeStoryId:'second',afterStoryId:'first',voiceEnd:21,start:21.1,nextVoiceStart:22.1,addedSeconds:.15,quietPeak:0,quietRms:0},
  ]}}};
const opts=dailyProductionRenderOptions(manifest,{version:1,words});

test('17 December enables phrased motion on the automatic Alex stories only, including on a retry',()=>{
 const edition=structuredClone(manifest);
 edition.date='2026-12-17';
 edition.bookends!.revision=dailyBookendRevision(edition.date,product);
 const timing={version:1,words};
 // The voice master already carries the recorded closing and a first pass
 // on the stories. Rendering must replace only the latter on a resumed job.
 directDailyCueMotion(edition.cues,edition.date,{delivery:'conversational',style:'expressive',words});
 const saved=structuredClone(edition);
 const options=dailyProductionRenderOptions(edition,timing);
 assert.equal(options.motion,'phrased');
 const actual=dailyRenderSequence(edition,options);
 const prior=dailyRenderSequence(edition,{...options,motion:undefined});
 assert.deepEqual(actual.scenes,prior.scenes);
 for(const [i,cue] of actual.cues.entries()){
  const old=prior.cues[i];
  if(cue.scene==='intro'||cue.scene==='outro'){
   assert.deepEqual(cue,old);
   assert.deepEqual(cue.choreography,saved.cues[i].choreography);
  }
  else{
   assert.ok(cue.choreography?.strokes.length);
   assert.ok(cue.choreography.strokes.every(s=>s.dynamics));
   assert.deepEqual({...cue,choreography:old.choreography},old);
  }
 }
 assert.deepEqual(edition,saved);
 const retry=structuredClone(saved);
 assert.deepEqual(dailyRenderSequence(retry,dailyProductionRenderOptions(retry,timing)),actual);
 assert.equal(dailyProductionRenderOptions({...edition,date:'2026-12-18'},timing).motion,'phrased');
 const excluded:TgManifest[]=[
  {...edition,date:'2026-12-16'},
  {...edition,bookends:{...edition.bookends!,revision:AMBRA_DAILY_BOOKENDS}},
  {...edition,product:{...product,edition:'world' as const}},
  {...edition,product:{...product,programme:'ma-quindi' as const}},
  {...edition,product:{...product,automatic:false}},
 ];
 for(const other of excluded)assert.equal(dailyProductionRenderOptions(other,timing).motion,undefined);
});

test('automatic Italian Daily selects clean-shaven Alex, keeps the studio and never changes archived editions',()=>{
 const alex=structuredClone(manifest);
 alex.bookends!.revision=dailyBookendRevision(alex.date,alex.product);
 assert.equal(alex.bookends!.revision,ALEX_DAILY_BOOKENDS);
 assert.ok(usesAlexStudio(alex));
 assert.ok(!usesAmbraStudio(alex));
 assert.deepEqual(dailyAlexStudioVideoIdentity,{
  ...dailyStudioVideoIdentity,palette:{...dailyStudioVideoIdentity.palette,studioPortrait:'amber-square'}
 });
 assert.deepEqual(dailyRenderSequence(alex,opts),dailyRenderSequence(manifest,opts));
 assert.equal(usesAlexStudio({...alex,bookends:undefined}),false);
 assert.equal(usesAlexStudio({...alex,product:{...product,edition:'world'}}),false);
 assert.equal(usesAlexStudio({...alex,product:{...product,programme:'ma-quindi'}}),false);
 for(const revision of [AMBRA_DAILY_BOOKENDS,BRIEF_DAILY_BOOKENDS,STUDIO_DAILY_BOOKENDS] as const){
  alex.bookends!.revision=revision;
  assert.equal(usesAlexStudio(alex),false);
 }
});

test('the recorded copper revision matches Alex in the opening, stories and closing, independently of replay date',()=>{
 const copper=structuredClone(manifest);
 copper.date='2026-12-15';
 copper.bookends!.revision=dailyBookendRevision(copper.date,product);
 assert.equal(copper.bookends!.revision,COPPER_DAILY_BOOKENDS);
 assert.ok(usesCopperStudio(copper));
 assert.equal(usesAlexStudio(copper),false);
 assert.equal(usesAmbraStudio(copper),false);
 const {palette}=dailyCopperStudioVideoIdentity;
 assert.equal(palette.studioPortrait,'amber-square');
 assert.equal(palette.studioSuspension,'magnetic');
 assert.equal(palette.studioWardrobe,'copper');
 assert.equal(palette.posture,'standing');
 assert.equal(palette.handStyle,'anatomical');
 assert.equal(dailyAlexStudioVideoIdentity.palette.studioSuspension,undefined);
 assert.equal(usesCopperStudio({...copper,bookends:undefined}),false);
 assert.equal(usesCopperStudio({...copper,product:{...product,edition:'world'}}),false);
 assert.equal(usesCopperStudio({...copper,product:{...product,programme:'ma-quindi'}}),false);
 const expected=dailyRenderSequence(copper,opts);
 for(const revision of [ALEX_DAILY_BOOKENDS,AMBRA_DAILY_BOOKENDS,BRIEF_DAILY_BOOKENDS] as const){
  copper.bookends!.revision=revision;
  assert.equal(usesCopperStudio(copper),false);
  assert.deepEqual(dailyRenderSequence(copper,opts),expected);
 }
});

test('the recorded Ambra revision selects the standing portrait and preserves every measured chapter and voice cue',()=>{
 const ambra=structuredClone(manifest);
 ambra.bookends!.revision=AMBRA_DAILY_BOOKENDS;
 assert.ok(usesAmbraStudio(ambra));
 assert.deepEqual(dailyAmbraStudioVideoIdentity,{
  ...dailyStudioVideoIdentity,palette:{...dailyStudioVideoIdentity.palette,studioPortrait:'amber'}
 });
 const {palette}=dailyAmbraStudioVideoIdentity;
 assert.equal(palette.posture,'standing');assert.equal(palette.handStyle,'anatomical');
 assert.equal(palette.finish,'studio');assert.equal(palette.identity,0);assert.equal(palette.headGeometry,undefined);
 assert.equal(dailyStudioVideoIdentity.palette.studioPortrait,undefined);
 assert.deepEqual(dailyRenderSequence(ambra,opts),dailyRenderSequence(manifest,opts));
 assert.equal(usesAmbraStudio(manifest),false);
 assert.equal(usesAmbraStudio({...ambra,bookends:undefined}),false);
 assert.equal(usesAmbraStudio({...ambra,product:{...product,edition:'world'}}),false);
 assert.equal(usesAmbraStudio({...ambra,product:{...product,programme:'ma-quindi'}}),false);
});

test('brief production cuts on the actual audio mark, holds the headline and follows the recorded voice independently',()=>{
 const before=structuredClone(manifest),sequence=dailyRenderSequence(manifest,opts);
 const [date,a,b,end]=sequence.scenes;
 assert.deepEqual(date.chapter,{kind:'edition',day:'14',month:'dicembre',year:'2026',reveal:5.92});
 assert.equal(end.chapter,undefined);assert.equal(sequence.neutralCutAt,42.4);
 assert.equal(a.end,21.1);assert.equal(a.end,b.start);assert.equal(a.direction?.titleEnd,14.3);
 assert.equal(a.chapter?.kind,'story');assert.equal(b.chapter?.kind,'story');
 if(a.chapter?.kind!=='story'||b.chapter?.kind!=='story')throw Error('missing story');
 assert.equal(a.chapter.total,2);assert.equal(a.chapter.ordinal,1);assert.equal(b.chapter.ordinal,2);
 assert.equal(a.chapter.lead,'Centro,');assert.equal(a.source,undefined);
 const phrase=a.chapter.emphasis!;
 assert.equal(a.lines[0].slice(phrase.from,phrase.to),'mercato coperto');
 assert.equal(phrase.start,10.3);assert.equal(phrase.end,11.22);
 for(const vertical of [false,true]){
  assert.equal(tgPromoFrameAt(sequence,21.08,vertical).direction?.solo,1);
  assert.equal(tgPromoFrameAt(sequence,21.1,vertical).scene.id,'first');
  assert.equal(tgPromoFrameAt(sequence,21.1,vertical).speaker.speaking,false);
  assert.equal(tgPromoFrameAt(sequence,22.12,vertical).speaker.speaking,true);
 }
 assert.deepEqual(sequence.words,[]);assert.deepEqual(manifest,before);
});

test('missing or unsafe separator timings fall back to the voice, and historical profiles retain their original graphics',()=>{
 for(const start of [20.9,22.05,NaN]){
  const copy=structuredClone(manifest);
  copy.bookends!.newsSeparators!.transitions[0].start=start;
  assert.equal(dailyRenderSequence(copy,opts).scenes[2].start,22.1);
 }
 const archived=structuredClone(manifest);archived.bookends!.revision=STUDIO_DAILY_BOOKENDS;
 for(const seq of [dailyRenderSequence(archived,opts),dailyRenderSequence({...manifest,date:'2026-12-13'},opts),dailyRenderSequence(manifest,{...opts,presentation:undefined})]){
  assert.equal(seq.scenes[2].start,22.1);assert.ok(seq.scenes.every(s=>!s.chapter));
 }
});

function titleChapter(headline:string,speech:string,revision:typeof BRIEF_DAILY_BOOKENDS|typeof AMBRA_DAILY_BOOKENDS|typeof ALEX_DAILY_BOOKENDS=ALEX_DAILY_BOOKENDS){
 const copy=structuredClone(manifest),cue=copy.cues[1];
 copy.bookends!.revision=revision;
 copy.stories[1].headline=headline;cue.text=speech;
 const timed=speech.split(' ').map((text,i)=>({text,start:cue.start+i*.4,end:cue.start+i*.4+.3}));
 const {chapter,lines}=dailyRenderSequence(copy,{...opts,words:timed}).scenes[1];
 assert.equal(lines[0],headline);assert.ok(chapter?.kind==='story');
 return chapter;
}

test('brief headlines retain the whole approved claim while the measured amount and its unit receive the accent',()=>{
 const headline='Bollette, la CGIA stima 367 euro in più a famiglia nel 2026';
 const bill=titleChapter(headline,'Sono trecentosessantasette euro in più.');
 assert.deepEqual(titleChapter(headline,'Sono trecentosessantasette euro in più.',BRIEF_DAILY_BOOKENDS),bill);
 assert.deepEqual(titleChapter(headline,'Sono trecentosessantasette euro in più.',AMBRA_DAILY_BOOKENDS),bill);
 assert.equal(bill.lead,'367 euro');
 assert.equal(headline.slice(bill.emphasis!.from,bill.emphasis!.to),'367 euro');
 assert.equal(bill.emphasis!.start,cues[1].start+.4);
 assert.equal(bill.emphasis!.end,cues[1].start+.8+.3);
 assert.equal(titleChapter('Bando, fino a 1.200 euro per famiglia','Fino a milleduecento euro per famiglia.').lead,'fino a 1.200 euro');
 assert.equal(titleChapter('Aiuti, coperto il 15% della spesa','Coperto il quindici per cento della spesa.').lead,'15%');
 assert.equal(titleChapter('Aiuti, circa 10 miliardi di euro','Circa dieci miliardi di euro.').lead,'circa 10 miliardi di euro');
});

test('dates, competing figures, signs, uncertainty, wrong units and missing speech keep the ordinary accent',()=>{
 for(const [title,speech] of [
  ['rinvio al 2027','Rinvio al duemilaventisette.'],
  ['da 12 a 18 euro','Sono diciotto euro.'],
  ['18 euro e 7 euro','Diciotto euro e sette euro.'],
  ['non sono 18 euro','Non sono diciotto euro.'],
  ['18 euro','Non sono diciotto euro.'],
  ['18 euro','Diciotto. Euro in calo.'],
  ['18 euro','Fino a diciotto euro.'],
  ['fino a 18 euro','Diciotto euro.'],
  ['18 euro','Diciotto dollari.'],
  ['18 euro','Diciotto euro più altri diciotto euro.'],
  ['18 euro','Diciannove euro.'],
  ['18 euro','Diciotto milioni di euro.'],
  ['18%','Sette virgola diciotto per cento.'],
  ['-18%','Diciotto per cento.'],
 ])assert.equal(titleChapter('Dati, '+title,speech).lead,'Dati,',title+' / '+speech);
});
