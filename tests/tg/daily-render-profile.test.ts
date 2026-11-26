import assert from 'node:assert/strict';
import test from 'node:test';
import {dailyProductionRenderOptions} from '../../src/lib/tg/daily-render-profile';
import {dailyRenderSequence} from '../../src/lib/tg/daily-render-sequence';
import {STUDIO_DAILY_BOOKENDS} from '../../src/lib/tg/bookend-revision';
import type {TgManifest} from '../../src/lib/tg/types';

const text='La speranza di vita arriva a 83,7 anni.';
const words=text.split(' ').map((text,i)=>({text,start:i*.3,end:i*.3+.25}));
const manifest={version:1,seconds:10,date:'2026-10-28',product:{edition:'it',name:'Fixture',productionStandard:'cdaily-v1'},
 cues:[{text,storyId:'s',speaker:0,start:0,end:10,mood:'attention',intensity:.6,intent:'explain',sourceIds:['a']}],
 stories:[{id:'s',headline:'Fixture',sourceIds:['a'],facts:[{text:'Fixture riporta che '+text,sourceIds:['a']}]}],
 sources:[{id:'a',publisher:'Fixture'}]} as TgManifest;

test('production uses the combined profile with the identical complete measured speech',()=>{
 const frozen=structuredClone(manifest),timing={version:1,words},before=structuredClone(timing);
 const options=dailyProductionRenderOptions(manifest,timing),sequence=dailyRenderSequence(manifest,options);
 assert.equal(options.direction,'adaptive');assert.equal(options.performance,'conversational');
 assert.deepEqual(options.words,words);assert.equal(options.cardLabels,undefined);
 assert.equal(sequence.scenes[0].direction?.composition,'adaptive');
 assert.equal(sequence.cues[0].choreography?.delivery,'conversational');
 assert.deepEqual(manifest,frozen);assert.deepEqual(timing,before);
 for(const mood of ['empathy','curiosity','doubt'] as const){
  const expressive=structuredClone(manifest);expressive.cues[0].mood=mood;
  assert.equal(dailyRenderSequence(expressive,dailyProductionRenderOptions(expressive,timing)).cues[0].mood,mood,'Production must preserve the actual visible attitude');
 }
});
test('missing, stale or malformed timings cannot silently return to legacy direction',()=>{
 for(const invalid of [undefined,{}, {version:1,words:[]},{version:2,words},
  {version:1,words:[{text:'Altro testo',start:0,end:1}]},
  {version:1,words:words.map((w,i)=>i? w:{...w,start:1,end:.5})},
  {version:1,words:words.map((w,i)=>i? w:{...w,end:20})}]){
  assert.throws(()=>dailyProductionRenderOptions(manifest,invalid));
 }
});
test('render options do not construct a second summary from possibly older dossier facts',()=>{
 const m=structuredClone(manifest);m.stories[0].facts=[{text:'Un dato precedente diverso dal parlato.',sourceIds:['a']}];
 const options=dailyProductionRenderOptions(m,{version:1,words});
 assert.equal(options.cardLabels,undefined);assert.deepEqual(options.words,words);
 assert.deepEqual(m.cues,manifest.cues);assert.equal(dailyRenderSequence(m,options).words.length,0,'no burned-in subtitles');
});

test('Studio keeps the full measured sentence with its subject, period and source on a data card',()=>{
 const excerpt="Sul consumo di antibiotici, i dati diffusi in occasione della campagna dell'Agenzia italiana del farmaco mostrano un calo del 4,9 per cento nel 2025 rispetto al 2024.";
 const measured=excerpt.split(' ').map((text,i)=>({text,start:8.5+i*.6,end:8.9+i*.6}));
 const m=structuredClone(manifest);
 m.date='2026-11-20';m.seconds=46;
 m.bookends={revision:STUDIO_DAILY_BOOKENDS,openingSeconds:8.42,closingStart:36.36,stingStarts:[]};
 Object.assign(m.cues[0],{text:excerpt,start:8.5,end:35});
 Object.assign(m.stories[0],{headline:'Antibiotico-resistenza, campagna di prevenzione',category:'science'});
 m.sources[0].publisher='Quotidiano Sanità';
 const options=dailyProductionRenderOptions(m,{version:1,words:measured});
 const card=dailyRenderSequence(m,options).scenes[0].direction?.inserts?.[0];
 assert.equal(card?.value,'4,9%');
 assert.equal(card?.displayText,excerpt);
 assert.equal(card?.source,'Quotidiano Sanità');
});
