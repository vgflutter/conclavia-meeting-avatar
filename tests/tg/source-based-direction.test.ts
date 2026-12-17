import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {parseAgentSchedule} from '../../src/lib/tg/agent-schedule';
import {assembleAlex2Take} from '../../src/lib/tg/alex2-speech';
import {ALEX_DAILY_BOOKENDS,BRIEF_DAILY_BOOKENDS,COPPER_DAILY_BOOKENDS} from '../../src/lib/tg/bookend-revision';
import {dailyRenderSequence} from '../../src/lib/tg/daily-render-sequence';
import {scriptDigest,scriptSchema,validateScript} from '../../src/lib/tg/editorial';
import {BRIEF_DAILY_CLAIM,BRIEF_DAILY_CLOSING} from '../../src/lib/tg/narrative-policy';
import {directDailyCueMotion} from '../../src/lib/tg/performance-direction';
import {createSourceBasedApproval,sourceBasedMediaIsBound} from '../../src/lib/tg/review';
import {scoredNarration} from '../../src/lib/tg/script-review';
import {assertSiteReady,publicSiteEdition} from '../../src/lib/tg/site-publication';
import {normalizeBriefDirection} from '../../src/lib/tg/source-based-direction';
import type {TgCue,TgSentence} from '../../src/lib/tg/types';
import {checkedDailyFixture} from './editorial-fixture';

const date='2026-12-14',prior='2026-12-13',at=new Date(date+'T06:05:00Z');
const product=parseAgentSchedule(JSON.parse(readFileSync(new URL('../../config/tg/daily-agent.json',import.meta.url),'utf8'))).product;
const sentence:TgSentence={
 text:'Da oggi il piano prevede due misure per i cittadini.',storyId:'s',sourceIds:['a'],speaker:0,
 mood:'curiosity',intensity:.6,voice:{tone:'engaged',pace:'flowing'},intent:'explain',
 nuance:'inquiring',gestureWord:'due misure',itemCount:2,
};
function timing(cue:TgCue){
 return cue.text.split(' ').map((text,i)=>({text,start:cue.start+i*.5,end:cue.start+i*.5+.3}));
}

test('the same writer supplies meaning and delivery only in new automatic source-based Italian editions',()=>{
 const job=checkedDailyFixture(at,product),research=job.research!;
 function line(day:string,p=product){
  const schema=scriptSchema(p,research,false,day);
  const body=schema.properties.sentences as {properties:Record<string,{items:{required:string[]}}>};
  return body.properties[research.stories[0].id].items.required;
 }
 for(const key of ['mood','intensity','intent','voice'])assert.ok(line(date).includes(key)&&line(prior).includes(key));
 for(const key of ['nuance','gestureWord','itemCount']){
  assert.ok(line(date).includes(key));
  assert.ok(!line(prior).includes(key));
  assert.ok(!line(date,{...product,automatic:false}).includes(key));
 }
 const script=job.script!,body=script.sentences[1];
 script.sentences[1]={...sentence,storyId:body.storyId,sourceIds:body.sourceIds,gestureWord:'DUE misure.'};
 const checked=validateScript(script,product,research,{deferFormRepair:true,editionDate:date});
 assert.equal(checked.sentences[1].gestureWord,'due misure');
 const score=scoredNarration(checked);
 assert.equal(score.sentences[1].nuance,'inquiring');assert.equal(score.sentences[1].itemCount,2);
 assert.ok(score.narrationText.includes(sentence.text));assert.doesNotMatch(score.narrationText,/inquiring|itemCount/u);
 const legacy=validateScript(checked,product,research,{deferFormRepair:true});
 assert.equal(legacy.sentences[1].nuance,undefined);assert.equal(legacy.sentences[1].itemCount,undefined);
 assert.equal(scriptDigest(legacy),scriptDigest(checked),'the original publisher receives the same spoken score');
 script.sentences[1].gestureWord='non presente';
 assert.equal(validateScript(script,product,research,{deferFormRepair:true,editionDate:date}).sentences[1].gestureWord,undefined);
 assert.throws(()=>validateScript(script,product,research,{deferFormRepair:true,editionDate:prior}),/Direzione del gesto/u);
 script.sentences[1].intensity=1.5;
 assert.throws(()=>validateScript(script,product,research,{deferFormRepair:true,editionDate:date}),/recitazione/u);
});

test('performance hints are optional and whole words must be unambiguous',()=>{
 for(const gestureWord of ['','pian','il','casa','....','a'.repeat(41)]){
  const cue=normalizeBriefDirection({...sentence,text:sentence.text+' Il resto non cambia.',gestureWord});
  assert.equal(cue.gestureWord,undefined);assert.equal(cue.nuance,'inquiring');
 }
 const cue=normalizeBriefDirection({...sentence,text:'Con l’accordo cambiano le tariffe.',gestureWord:"l'accordo"});
 assert.equal(cue.gestureWord,'l’accordo');
});

test('expressive acting hits the actual word inside the phrase and falls back locally without shifting speech',()=>{
 const cue:TgCue={...sentence,start:10,end:18},words=timing(cue);
 const act=(c:TgCue,w=words)=>directDailyCueMotion([c],date,{delivery:'conversational',style:'expressive',words:w})[0];
 const actual=act({...cue});
 assert.equal(actual.gestureAlignment,'word');assert.equal(actual.gestureAccent,2.5);
 const plan=actual.choreography!;
 assert.equal(plan.strokes[0].apex,2.5);assert.equal(plan.strokes[0].kind,'count-two');assert.ok(plan.inflections?.length);
 const fallback=act({...cue,gestureWord:'assente'});
 assert.equal(fallback.gestureAlignment,'phrase');assert.equal(fallback.gestureAccent,undefined);
 assert.ok(words.slice(1,-1).some(w=>w.start-cue.start===fallback.choreography!.strokes[0].apex));
 const missing=act({...cue},words.map(w=>({...w,start:w.start+10,end:w.end+10})));
 assert.equal(missing.gestureAlignment,'phrase');assert.equal(missing.gestureAccent,undefined);
 assert.equal(missing.start,cue.start);assert.equal(missing.end,cue.end);
 for(const c of [fallback,missing,act({...cue,itemCount:3})])assert.ok(c.choreography!.strokes.every(s=>!s.kind.startsWith('count-')));
});

test('the measured audio assembly uses the same clock as the expressive renderer',()=>{
 const words=timing({...sentence,start:.1,end:6}),pcm=Buffer.alloc(6*24000*2);
 for(const w of words)for(let i=Math.ceil(w.start*24000);i<Math.floor(w.end*24000);i++)pcm.writeInt16LE(Math.round(Math.sin(i*.2)*5000),i*2);
 const take=assembleAlex2Take([{sentences:[sentence],words,pcm}],date,{openingPause:false,style:'expressive'});
 const cue=take.cues[0];
 assert.equal(cue.gestureAlignment,'word');assert.equal(cue.gestureAccent,take.words[5].start-cue.start);
 assert.equal(cue.choreography!.strokes[0].apex,cue.gestureAccent);
});

test('the comment pointer holds into the next closing line without altering audio or the prior edition',()=>{
 const closing:TgCue[]=BRIEF_DAILY_CLOSING.map((s,i)=>({...s,start:[0,2,3.709][i],end:[1.766,3.525,6.882][i],
  ...(s.intent==='point-down'?{gestureAccent:.88,gestureAlignment:'word' as const}:{})}));
 const actual=directDailyCueMotion(structuredClone(closing),date,{delivery:'conversational',style:'expressive',words:[]});
 const legacy=directDailyCueMotion(structuredClone(closing),prior,{delivery:'conversational',words:[]});
 assert.deepEqual(actual.map(c=>[c.start,c.end,c.text]),closing.map(c=>[c.start,c.end,c.text]));
 assert.deepEqual(actual[1].performanceWindow,{start:2,end:6.882});assert.equal(actual[1].choreography,actual[2].choreography);
 assert.equal(legacy[1].performanceWindow!.end,3.525);
 const pointer=actual[1].choreography!.strokes[0];
 assert.equal(pointer.kind,'point-down');assert.equal(pointer.apex,.88);assert.ok(pointer.hold>=1.18);
});

test('new screen copy hides publisher credits in the video only and preserves the entire evidence package',()=>{
 const job=checkedDailyFixture(at,product),manifest=job.manifest!,story=job.research!.stories[0],source=manifest.sources[0];
 const text='Una copertura della seconda dose dell’84,45 per cento.',sourceIds=[source.id];
 manifest.stories=[{...story,headline:'Vaccinazioni, dati verificati',category:'society',sourceIds,facts:[{text,sourceIds}]}];
 manifest.seconds=34;delete manifest.bookends;
 manifest.cues=['Il contesto del dato.',text,'Una riflessione.'].map((t,i)=>({...sentence,text:t,storyId:story.id,sourceIds,start:i*12,end:Math.min(34,(i+1)*12)}));
 const before=structuredClone(manifest),words=manifest.cues.flatMap(timing);
 const options={direction:'adaptive' as const,performance:'conversational' as const,words};
 const actual=dailyRenderSequence(manifest,options),legacy=dailyRenderSequence({...manifest,date:prior},options);
 assert.equal(actual.neutralCutAt,undefined);
 assert.equal(actual.claim,BRIEF_DAILY_CLAIM);assert.equal(actual.cta,BRIEF_DAILY_CLOSING[1].text);
 assert.equal(actual.scenes[0].source,undefined);assert.equal(legacy.scenes[0].source,source.publisher);
 assert.equal(actual.scenes[0].direction?.inserts?.[0].source,'SOCIETÀ');
 assert.equal(legacy.scenes[0].direction?.inserts?.[0].source,source.publisher);
 assert.deepEqual(manifest,before);
});

for(const revision of [BRIEF_DAILY_BOOKENDS,ALEX_DAILY_BOOKENDS,COPPER_DAILY_BOOKENDS] as const)
test(`the dynamic intro shows the date and a resumed master uses its recorded ${revision}`,()=>{
 const manifest=checkedDailyFixture(at,product).manifest!;
 assert.notEqual(dailyRenderSequence(manifest).claim,BRIEF_DAILY_CLAIM);
 const performance={performance:'conversational' as const,words:manifest.cues.flatMap(timing)};
 assert.equal(dailyRenderSequence(manifest,performance).neutralCutAt,undefined);
 manifest.bookends!.revision=revision;
 assert.equal(dailyRenderSequence(manifest,performance).neutralCutAt,manifest.bookends!.closingStart);
 const actual=dailyRenderSequence(manifest);
 assert.deepEqual(actual.scenes[0].lines,['14 dicembre 2026']);assert.equal(actual.scenes[0].support,BRIEF_DAILY_CLAIM);
 assert.deepEqual(actual.scenes.at(-1)?.lines,[BRIEF_DAILY_CLOSING[0].text]);assert.equal(actual.scenes.at(-1)?.support,BRIEF_DAILY_CLOSING[1].text);
});

test('extra facial direction remains covered by the existing signed media package',()=>{
 const job=checkedDailyFixture(at,product);job.state='reviewing';
 delete job.audit;delete job.scriptReview;delete job.finalReview;delete job.releaseFreshness;
 job.manifest!.bookends!.revision=ALEX_DAILY_BOOKENDS;
 const cue=job.manifest!.cues[1];
 for(const s of [cue,job.script!.sentences[1]]){
  s.nuance='reflective';s.gestureWord='testo sintetico';
 }
 const json=JSON.stringify(job.manifest),asset=job.assets.find(a=>a.name==='manifest.json')!;
 asset.bytes=Buffer.byteLength(json);asset.sha256=createHash('sha256').update(json).digest('hex');
 assert.ok(sourceBasedMediaIsBound(job,at));
 const ready={...job,...createSourceBasedApproval(job,at),state:'ready' as const};
 assert.doesNotThrow(()=>assertSiteReady(ready,[],at));assert.ok(publicSiteEdition(ready,at.toISOString()).sources.length);
 job.manifest!.bookends!.revision=BRIEF_DAILY_BOOKENDS;
 assert.equal(sourceBasedMediaIsBound(job,at),false,'A different video revision cannot reuse an existing approval');
 job.manifest!.bookends!.revision=COPPER_DAILY_BOOKENDS;
 assert.equal(sourceBasedMediaIsBound(job,at),false,'Copper cannot reuse a previous Alex media receipt');
 job.manifest!.bookends!.revision=ALEX_DAILY_BOOKENDS;
 assert.ok(sourceBasedMediaIsBound(job,at));
 cue.nuance='firm';assert.equal(sourceBasedMediaIsBound(job,at),false);
});
