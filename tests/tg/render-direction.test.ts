import assert from 'node:assert/strict';
import test from 'node:test';
import {dailyRenderDirection} from '../../src/lib/tg/daily-render-direction';
import {dailyRenderSequence} from '../../src/lib/tg/daily-render-sequence';
import type {TgManifest,TgStory,TgCue} from '../../src/lib/tg/types';
const story:TgStory={id:'s',headline:'Vaccinazioni, dati verificati',category:'society',importance:80,changedSinceYesterday:'',whyItMatters:'',uncertainty:'',sourceIds:['a'],facts:[{text:'Una copertura della seconda dose dell’84,45 per cento.',sourceIds:['a']}]};
const cues:TgCue[]=[{text:'Il contesto del dato.',start:0,end:12,storyId:'s',speaker:0,mood:'attention',intensity:.7,sourceIds:['a'],intent:'explain'},
 {text:'Una copertura della seconda dose dell’84,45 per cento.',start:12,end:24,storyId:'s',speaker:0,mood:'surprise',intensity:.7,sourceIds:['a'],intent:'contrast'},
 {text:'Una riflessione.',start:24,end:34,storyId:'s',speaker:0,mood:'attention',intensity:.7,sourceIds:['a'],intent:'reflect'}];
const manifest={seconds:34,stories:[story],cues,sources:[{id:'a',publisher:'Fixture',url:'https://fixture.test',title:'',evidence:'',publishedAt:'',independentGroup:'a'}],product:{name:'Fixture',edition:'it'},date:'2026-10-27'} as TgManifest;
const words=cues.flatMap(c=>c.text.split(' ').map((text,i)=>({text,start:c.start+1+i*.4,end:c.start+1.2+i*.4})));
const numericAnchor=words.find(w=>w.text==='dell’84,45')!.start;
test('cards retain exact verified copy, source and measured anchor without mutating the manifest',()=>{
 const before=structuredClone(manifest),d=dailyRenderDirection(manifest,story,cues,words,34)!;
 assert.deepEqual(d.inserts,[{start:numericAnchor,end:numericAnchor+7.5,value:'84,45%',displayText:'Vaccinazioni · copertura della seconda dose',text:story.facts[0].text,source:'Fixture'}]);
 assert.ok(d.close?.length);assert.ok(d.close.every(shot=>!d.inserts!.some(card=>shot.start<card.end&&shot.end>card.start)));assert.deepEqual(manifest,before);
 assert.equal(dailyRenderSequence(manifest).scenes[0].direction,undefined,'normal path is not enabled by this preview');
 assert.ok(dailyRenderSequence(manifest,{direction:'semantic',words}).scenes[0].direction);
});
test('missing timing, unrelated cue sources and years alone cannot create cards',()=>{
 assert.equal(dailyRenderDirection(manifest,story,cues,[],34)?.inserts,undefined);
 const unrelated=cues.map(c=>({...c,sourceIds:['missing']}));
 assert.equal(dailyRenderDirection(manifest,story,unrelated,words,34)?.inserts,undefined);
 assert.equal(dailyRenderDirection(manifest,story,cues,[{text:'83,7',start:30,end:31}],34)?.inserts,undefined);
 const years=[{...cues[0],text:'Anno 2026.'}];
 assert.equal(dailyRenderDirection(manifest,story,years,[{text:'2026.',start:8,end:9}],34)?.inserts,undefined);
});

test('the isolated movement trial preserves frozen speech, appearance and camera composition',()=>{
 const frozen=structuredClone(manifest),legacy=dailyRenderSequence(manifest),trial=dailyRenderSequence(manifest,{performance:'conversational',words});
 assert.deepEqual(manifest,frozen);assert.deepEqual(trial.scenes,legacy.scenes);
 for(let i=0;i<trial.cues.length;i++){
  const {choreography:next,performanceWindow:nextWindow,...spoken}=trial.cues[i];
  const {choreography:old,performanceWindow:oldWindow,...prior}=legacy.cues[i];
  void old;void oldWindow;void nextWindow;
  assert.deepEqual(spoken,prior);assert.equal(next?.delivery,'conversational');
 }
});

test('adaptive composition accepts reviewed short card labels without changing facts, clocks or movement',()=>{
 const frozen=structuredClone(manifest),old=dailyRenderSequence(manifest,{direction:'semantic',performance:'conversational',words});
 const adapted=dailyRenderSequence(manifest,{direction:'adaptive',performance:'conversational',words,cardLabels:{[story.facts[0].text]:'Copertura seconda dose'}});
 assert.deepEqual(manifest,frozen);assert.deepEqual(adapted.cues,old.cues);
 assert.equal(adapted.scenes[0].direction?.composition,'adaptive');
 assert.deepEqual(adapted.scenes[0].direction?.inserts,[{...old.scenes[0].direction!.inserts![0],displayText:'Copertura seconda dose'}]);
 assert.equal(old.scenes[0].direction?.composition,undefined);
});

test('publisher numbers and generic calendar dates cannot occupy an information card',()=>{
 const fact={text:'Il Sole 24 Ore riferisce che gli interrogatori sono fissati per il 3 novembre.',sourceIds:['a']};
 const dateStory={...story,facts:[fact]},dateCues=[{...cues[0],text:fact.text,start:0,end:30}];
 const m={...manifest,sources:[{...manifest.sources[0],publisher:'Il Sole 24 Ore'}]};
 const dateWords=fact.text.split(' ').map((text,i)=>({text,start:8+i*.5,end:8.3+i*.5}));
 const d=dailyRenderDirection(m,dateStory,dateCues,dateWords,30)!;
 assert.equal(d.inserts,undefined);
 assert.equal(fact.text,'Il Sole 24 Ore riferisce che gli interrogatori sono fissati per il 3 novembre.');
});

 test('cards use approved speech, including spelled numbers, instead of conflicting dossier copy',()=>{
 const text='Dai quattro casi inizialmente registrati si passa a undici casi confermati.';
 const cue={...cues[0],text,start:0,end:30};
 const w=text.split(' ').map((text,i)=>({text,start:9+i*.5,end:9.3+i*.5}));
 const frozen=structuredClone(manifest);
 const d=dailyRenderDirection(manifest,story,[cue],w,30)!;
 assert.equal(d.inserts?.[0].text,text);assert.equal(d.inserts[0].value,'4 casi → 11 casi');
 assert.equal(d.inserts[0].displayText,'Vaccinazioni · inizialmente registrati → confermati');
 assert.equal(d.inserts[0].source,'Fixture');assert.deepEqual(manifest,frozen);
 assert.ok(d.inserts[0].start===w.find(w=>w.text==='quattro')!.start);
});

test('compact cards cannot turn a negated or conditional statement into an affirmative figure',()=>{
 for(const text of ['Non sono confermati quattro morti.','Potrebbero esserci quattro feriti.']){
  const cue={...cues[0],text,start:0,end:30},w=text.split(' ').map((text,i)=>({text,start:9+i*.5,end:9.3+i*.5}));
  assert.equal(dailyRenderDirection(manifest,story,[cue],w,30)?.inserts,undefined);
 }
});

test('compact percentages retain a meaningful denominator and normalize spoken units',()=>{
 for(const [text,value] of [['Una copertura del 91,1 per cento.','91,1%'],['Una copertura del quindici per cento.','15%']]){
  const cue={...cues[0],text,start:0,end:30},w=text.split(' ').map((text,i)=>({text,start:9+i*.5,end:9.3+i*.5}));
  assert.equal(dailyRenderDirection(manifest,story,[cue],w,30)?.inserts?.[0].value,value);
 }
});
