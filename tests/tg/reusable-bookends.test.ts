import assert from 'node:assert/strict';
import {test} from 'node:test';
import {lstatSync} from 'node:fs';
import {readFile,writeFile,mkdtemp,mkdir,cp,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {DAILY_FIXED_OPENING,DAILY_FIXED_CLOSING,hasDailyFixedBookends,dailyBookendCopy,BRIEF_DAILY_CLAIM} from '../../src/lib/tg/narrative-policy';
import {dailyGreeting,withDailyGreeting,withDailyClosing,scriptDigest} from '../../src/lib/tg/editorial';
import {alex2Passages,assembleAlex2Take,readDailyBookends,dailyBookendPassage} from '../../src/lib/tg/alex2-speech';
import {alex2Config,alex2ConfigDigest} from '../../src/lib/tg/alex2-config';
import {synthesize,dailyStingStarts,joinDailyVideo,mixDailyBookends} from '../../src/lib/tg/media';
import {validMasterClock} from '../../src/lib/tg/media-contract';
import {dailyRenderSequence} from '../../src/lib/tg/daily-render-sequence';
import {TG_PRODUCTS} from '../../src/lib/tg/config';
import type {TgSentence,TgManifest} from '../../src/lib/tg/types';
import {wave} from '../../src/lib/tg/wave';
import {mediaCommand} from '../../src/lib/tg/final-review-media';
import {assertNewsSeparatorAudio} from '../../src/lib/tg/news-separators';
import {NEWS_SEPARATOR} from '../../src/lib/tg/news-separator-policy';
import {captionsVtt,inspectCaptionText} from '../../src/lib/tg/timeline';
import {parseAgentSchedule} from '../../src/lib/tg/agent-schedule';
import {ALEX_DAILY_BOOKENDS,AMBRA_DAILY_BOOKENDS,BRIEF_DAILY_BOOKENDS,COPPER_DAILY_BOOKENDS,DAILY_SEATED_STUDIO_STYLE,DAILY_STUDIO_STYLE,LEGACY_DAILY_BOOKENDS,SEATED_DAILY_BOOKENDS,STUDIO_DAILY_BOOKENDS,dailyBookendRevision,isBriefDailyBookendRevision} from '../../src/lib/tg/bookend-revision';

const line=(text:string,storyId='story-a'):TgSentence=>({text,storyId,speaker:0,mood:'attention',intensity:.5,intent:'explain',sourceIds:[]});
const bookended=(body:TgSentence[],date='2026-11-07')=>withDailyClosing(withDailyGreeting({title:'Prova tecnica sintetica',description:'Non è una puntata.',sentences:body},'it',date,'reviewed'),'it','reviewed');

// Ambra is an optional private recording. Even a partial install or dangling
// symlink must exercise readDailyBookends and fail its normal integrity checks.
const ambraAbsent=['config/tg/daily-bookends-ambra-v1.json','assets/tg/daily-bookends-ambra-v1']
 .every(file=>!lstatSync(file,{throwIfNoEntry:false}));
const mediaOptions=(revision:string)=>({skip:revision===AMBRA_DAILY_BOOKENDS&&ambraAbsent?'Private Ambra recording not installed':false});

test('new production copy has reusable exact bookends and one spoken edition date; historical greetings stay unchanged',()=>{
 const body=[line('Un fatto sintetico, senza notizie reali.')],script=bookended(body);
 assert.ok(hasDailyFixedBookends(script.sentences));
 assert.deepEqual(script.sentences.slice(0,2),DAILY_FIXED_OPENING);
 assert.equal(script.sentences[2].text,'Oggi è il sette novembre 2026.');
 assert.deepEqual(script.sentences.slice(-4),DAILY_FIXED_CLOSING);
 assert.ok(!script.sentences.some(s=>s.text.includes('domani')));
 assert.equal(script.sentences.filter(s=>s.text.includes('Oggi è')).length,1);
 assert.deepEqual(bookended(script.sentences),script);
 assert.equal(dailyGreeting('it','2026-10-24'),'Ciao, questo è Conclavia Daily. Oggi è il ventiquattro ottobre.');
 assert.equal(dailyGreeting('en','2026-10-24'),'Hi, this is Conclavia Daily. Today is October 24.');
 const old={...script,sentences:[line('Ciao a tutti, è Conclavia Daily. Meno rumore, più contesto. Oggi è il sette novembre.','intro'),...body]};
 assert.deepEqual(withDailyGreeting(old,'it','2026-11-07','reviewed').sentences,script.sentences.slice(0,-4));
 assert.notEqual(scriptDigest(script),scriptDigest(bookended(body,'2026-11-08')),'a new date never inherits an old A/B hash');
 assert.equal(hasDailyFixedBookends([{...script.sentences[0],intensity:.9},...script.sentences.slice(1)]),false,'changed performance cannot reuse different paid delivery');
});

test('only automatic Italian Daily moves from Alex A on the 14th to copper on the 15th, retaining the brief script',async()=>{
 const product=parseAgentSchedule(JSON.parse(await readFile('config/tg/daily-agent.json','utf8'))).product;
 assert.equal(dailyBookendRevision('2026-12-13',product),STUDIO_DAILY_BOOKENDS);
 assert.equal(dailyBookendRevision('2026-12-14',product),ALEX_DAILY_BOOKENDS);
 for(const date of ['2026-12-15','2027-01-01'])assert.equal(dailyBookendRevision(date,product),COPPER_DAILY_BOOKENDS);
 for(const change of [{automatic:false},{edition:'world' as const},{programme:'ma-quindi' as const}]){
  assert.equal(dailyBookendRevision('2026-12-14',{...product,...change}),STUDIO_DAILY_BOOKENDS);
  assert.equal(dailyBookendRevision('2026-12-15',{...product,...change}),STUDIO_DAILY_BOOKENDS);
 }
 assert.equal(dailyGreeting('it','2026-12-14',AMBRA_DAILY_BOOKENDS),'Ciao, sono Ambra. Questo è Conclavia Daily. Le notizie che contano, spiegate bene. Oggi è il quattordici dicembre 2026.');
 assert.deepEqual(dailyBookendCopy(true),dailyBookendCopy(BRIEF_DAILY_BOOKENDS));
 assert.deepEqual(dailyBookendCopy(ALEX_DAILY_BOOKENDS),dailyBookendCopy(BRIEF_DAILY_BOOKENDS));
 assert.deepEqual(dailyBookendCopy(COPPER_DAILY_BOOKENDS),dailyBookendCopy(BRIEF_DAILY_BOOKENDS));
 assert.equal(dailyGreeting('it','2026-12-14',ALEX_DAILY_BOOKENDS),dailyGreeting('it','2026-12-14',BRIEF_DAILY_BOOKENDS));
 assert.deepEqual(dailyBookendCopy(AMBRA_DAILY_BOOKENDS).closing,dailyBookendCopy(BRIEF_DAILY_BOOKENDS).closing);
 const active=await readDailyBookends('2026-12-14',dailyBookendRevision('2026-12-14',product));
 const opening=await dailyBookendPassage(active,'opening');
 assert.equal(opening.sentences[0].text,'Ciao, sono Alex.');
 assert.equal(active.opening.seconds,5.92);
 const score=[...opening.sentences,line('Storia sintetica.'),...dailyBookendCopy(true).closing];
 assert.ok(hasDailyFixedBookends(score,ALEX_DAILY_BOOKENDS));
 assert.ok(hasDailyFixedBookends(score,COPPER_DAILY_BOOKENDS));
 assert.ok(hasDailyFixedBookends(score,BRIEF_DAILY_BOOKENDS));
 assert.ok(!hasDailyFixedBookends(score,AMBRA_DAILY_BOOKENDS));
});

test('Alex swaps only four MP4 files and preserves the archived audio and timing',async()=>{
 const date='2026-12-15';
 const [alex,brief,copper]=await Promise.all(([ALEX_DAILY_BOOKENDS,BRIEF_DAILY_BOOKENDS,COPPER_DAILY_BOOKENDS] as const)
  .map(revision=>readDailyBookends(date,revision)));
 assert.equal(copper.revision,COPPER_DAILY_BOOKENDS);
 assert.equal(copper.voiceConfigSha256,brief.voiceConfigSha256);
 assert.deepEqual(copper.newsSeparator,brief.newsSeparator);
 assert.equal(alex.revision,ALEX_DAILY_BOOKENDS);
 assert.equal(brief.revision,BRIEF_DAILY_BOOKENDS);
 assert.equal(alex.voiceConfigSha256,brief.voiceConfigSha256);
 assert.deepEqual(alex.newsSeparator,brief.newsSeparator);
 for(const name of ['opening','closing'] as const){
  const {videos,...sound}=alex[name],{videos:archived,...prior}=brief[name];
  const {videos:updated,...retained}=copper[name];
  assert.deepEqual(retained,prior);
  assert.deepEqual(sound,prior);
  assert.equal(sound.pcm,`assets/tg/daily-bookends-brief-v1/${name}-voice.pcm`);
  assert.equal(sound.audio,`assets/tg/daily-bookends-brief-v1/${name}.wav`);
  for(const format of ['landscape','portrait'] as const){
   assert.equal(videos[format].file,`assets/tg/daily-bookends-alex-v1/${name}-${format}.mp4`);
   assert.equal(archived[format].file,`assets/tg/daily-bookends-brief-v1/${name}-${format}.mp4`);
   assert.notEqual(videos[format].sha256,archived[format].sha256);
   assert.equal(updated[format].file,`assets/tg/daily-bookends-alex-rame-v1/${name}-${format}.mp4`);
   assert.notEqual(updated[format].sha256,videos[format].sha256);
  }
 }
});

test('private Ambra recording stays bound to its own voice and videos',mediaOptions(AMBRA_DAILY_BOOKENDS),async()=>{
 const ambra=await readDailyBookends('2026-12-15',AMBRA_DAILY_BOOKENDS);
 assert.equal(ambra.revision,AMBRA_DAILY_BOOKENDS);
 assert.equal((await dailyBookendPassage(ambra,'opening')).sentences[0].text,'Ciao, sono Ambra.');
 for(const name of ['opening','closing'] as const)for(const format of ['landscape','portrait'] as const){
  assert.equal(ambra[name].videos[format].file,`assets/tg/daily-bookends-ambra-v1/${name}-${format}.mp4`);
 }
});

test('Italian dates elide the article before a vowel without splitting the existing connected take',()=>{
 const body=[line('Un fatto sintetico, senza notizie reali.')];
 for(const [date,day]of [['2026-11-08','otto'],['2026-11-11','undici']]){
  const script=bookended(body,date),dated=script.sentences[2];
  assert.equal(dated.text,`Oggi è l’${day} novembre 2026.`);
  assert.deepEqual(bookended(script.sentences,date),script,'Canonicalisation does not duplicate the date or bookends');
  assert.equal(alex2Passages([dated,...body]).length,1,'Same date/body take, no additional synthesis');
  const old={...script,sentences:[...script.sentences.slice(0,2),{...dated,text:`Oggi è il ${day} novembre 2026.`},...script.sentences.slice(3)]};
  assert.deepEqual(bookended(old.sentences,date),script,'Previously generated spelling remains recognisable');
 }
 assert.match(bookended(body,'2026-11-18').sentences[2].text,/Oggi è il diciotto/u);
});

for(const [date,revision] of [['2026-11-07',LEGACY_DAILY_BOOKENDS],['2026-11-22',SEATED_DAILY_BOOKENDS],['2026-12-14',BRIEF_DAILY_BOOKENDS],['2026-12-15',AMBRA_DAILY_BOOKENDS],['2026-12-16',COPPER_DAILY_BOOKENDS]] as const)
for(const format of ['landscape','portrait'] as const)test(`${date} ${revision} ${format} concatenation preserves every fixed frame and starts video at audio zero`,mediaOptions(revision),async()=>{
 const assets=await readDailyBookends(date,revision),directory=await mkdtemp(path.join(os.tmpdir(),'daily-fixed-video-')),signal=AbortSignal.timeout(30000);
 try{
  const size=format==='portrait'?'1080x1920':'1920x1080',seconds=assets.opening.seconds+1+assets.closing.seconds;
  await mediaCommand('ffmpeg',['-y','-v','error','-f','lavfi','-i',`color=c=0xfafbfc:s=${size}:r=50:d=1`,'-c:v','libx264','-preset','ultrafast','-pix_fmt','yuv420p','-an',path.join(directory,`dynamic-${format}.mp4`)],signal,1000);
  await writeFile(path.join(directory,'track.wav'),wave(Buffer.alloc(Math.round(seconds*24000)*2)));
  const manifest:TgManifest={version:1,product:TG_PRODUCTS[0],date,seconds,stories:[],sources:[],cues:[],bookends:{revision:assets.revision,openingSeconds:assets.opening.seconds,closingStart:assets.opening.seconds+1,stingStarts:[]}};
  await joinDailyVideo(directory,format,manifest,assets,signal);
  const output=path.join(directory,format+'.mp4.partial.mp4'),probe=JSON.parse((await mediaCommand('ffprobe',['-v','error','-show_streams','-show_format','-of','json',output],signal,100000)).toString());
  assert.ok(Math.abs(Number(probe.streams.find((s:{codec_type:string})=>s.codec_type==='video').start_time))<1/48000);
  const hashes=async(file:string,start:number,frames:number)=>(await mediaCommand('ffmpeg',['-v','error',...(start?['-ss',String(start)]:[]),'-i',file,'-map','0:v:0','-frames:v',String(frames),'-f','framemd5','pipe:1'],signal,200000)).toString().split('\n').filter(s=>s&&!s.startsWith('#')).map(s=>s.split(',').at(-1)!.trim());
  for(const [name,start] of [['opening',0],['closing',manifest.bookends!.closingStart]] as const){
   const frames=Math.round(assets[name].seconds*50);assert.deepEqual(await hashes(output,start,frames),await hashes(path.resolve(assets[name].videos[format].file),0,frames));
  }
 }finally{await rm(directory,{recursive:true,force:true});}
});

test('date and lead stay in one connected dynamic request instead of a dedicated date synthesis',()=>{
 const script=bookended([line('Primo servizio con contesto.'),line('Un altro servizio spiegato.','story-b')]);
 const dynamic=script.sentences.slice(2,-4),groups=alex2Passages(dynamic);
 assert.equal(groups.length,1);assert.deepEqual(groups[0],dynamic);
 assert.equal(groups[0][0].storyId,'intro');assert.ok(groups[0].some(s=>s.storyId==='story-a'));
});

test('two-second music separators fit the measured news gaps without overlapping words',()=>{
 const cue=(text:string,id:string,start:number,end:number)=>({...line(text,id),start,end});
 const cues=[cue('Data.','intro',0,1),cue('Primo servizio.','a',1.5,3),cue('Sempre il primo.','a',3.5,5),cue('Secondo servizio.','b',7.5,9),cue('Terzo servizio.','c',11.05,12),cue('Invito.','outro',12.5,13)];
 const pcm=Buffer.alloc(14*48000),before=Buffer.from(pcm),copy=JSON.stringify(cues);
 const starts=dailyStingStarts(pcm,cues);assert.equal(starts.length,2);assert.ok(Math.abs(starts[0]-5.5)<1e-10);assert.ok(Math.abs(starts[1]-9.05)<1e-10);
 assert.deepEqual(pcm,before);assert.equal(JSON.stringify(cues),copy);
 for(let at=Math.floor(5.19*24000)*2;at<Math.ceil(5.47*24000)*2;at+=2)pcm.writeInt16LE(2000,at);
 assert.deepEqual(dailyStingStarts(pcm,cues),starts,'Only the measured clock determines placement; speech PCM stays untouched');
});

test('saved real bookends retain exact word clocks, comment gesture and frame-aligned closing after the intro pause edit',async()=>{
 const assets=await readDailyBookends(),opening=await dailyBookendPassage(assets,'opening'),closing=await dailyBookendPassage(assets,'closing');
 const lines=[line('Oggi è il sette novembre 2026.','intro'),line('Una spiegazione verificata della notizia.')];
 const tokens=lines.map(s=>s.text).join(' ').split(/\s+/u),words=tokens.map((text,i)=>({text,start:.1+i*.35,end:.3+i*.35})),pcm=Buffer.alloc(Math.round((tokens.length*.35+1)*24000)*2);
 const take=assembleAlex2Take([opening,{sentences:lines,pcm,words},closing],'2026-11-07');
 assert.deepEqual(take.words.slice(0,opening.words.length),opening.words);
 const offset=take.words.at(-closing.words.length)!.start-closing.words[0].start;
 assert.ok(Math.abs(offset*50-Math.round(offset*50))<1e-7);
 assert.ok(Math.abs(take.seconds-offset-closing.pcm.length/48000)<1/24000);
 const pointer=take.cues.find(c=>c.gestureWord==='commenti')!,source=closing.fixed!.cues.find(c=>c.gestureWord==='commenti')!;
 assert.equal(pointer.gestureAlignment,'word');assert.deepEqual(pointer.choreography,source.choreography);
 assert.equal(pointer.gestureAccent,source.gestureAccent);
});

test('Studio changes only the approved video selection and preserves older editions',async()=>{
 assert.equal(dailyBookendRevision('2026-11-19'),LEGACY_DAILY_BOOKENDS);
 assert.equal(dailyBookendRevision('2026-11-20'),STUDIO_DAILY_BOOKENDS);
 assert.equal(dailyBookendRevision('2026-11-21'),STUDIO_DAILY_BOOKENDS);
 assert.equal(dailyBookendRevision('2026-11-22'),SEATED_DAILY_BOOKENDS);
 assert.equal(dailyBookendRevision('2026-11-23'),STUDIO_DAILY_BOOKENDS);
 const archived=await readDailyBookends('2026-11-19',LEGACY_DAILY_BOOKENDS);
 const studio=await readDailyBookends('2026-11-20',STUDIO_DAILY_BOOKENDS);
 const seated=await readDailyBookends('2026-11-22',SEATED_DAILY_BOOKENDS);
 assert.deepEqual(studio.newsSeparator,archived.newsSeparator);
 assert.deepEqual(seated.newsSeparator,archived.newsSeparator);
 assert.equal(studio.voiceConfigSha256,archived.voiceConfigSha256);
 assert.equal(seated.voiceConfigSha256,archived.voiceConfigSha256);
 for(const name of ['opening','closing'] as const){
  const {videos:archivedVideo,...archivedSound}=archived[name];
  const {videos:studioVideo,...studioSound}=studio[name];
  const {videos:seatedVideo,...seatedSound}=seated[name];
  assert.deepEqual(studioSound,archivedSound);
  assert.deepEqual(seatedSound,archivedSound);
  for(const format of ['landscape','portrait'] as const){
   assert.notEqual(studioVideo[format].sha256,archivedVideo[format].sha256);
   assert.notEqual(seatedVideo[format].sha256,studioVideo[format].sha256);
  }
 }
});

for(const [date,spokenDay,revision] of [
 ['2026-11-07','sette',LEGACY_DAILY_BOOKENDS],
 ['2026-11-13','tredici',LEGACY_DAILY_BOOKENDS],
 ['2026-11-20','venti',STUDIO_DAILY_BOOKENDS],
 ['2026-11-22','ventidue',SEATED_DAILY_BOOKENDS],
 ['2026-12-14','quattordici',ALEX_DAILY_BOOKENDS],
 ['2026-12-15','quindici',COPPER_DAILY_BOOKENDS],
] as const)test(`actual synthesize ${date}: approved sound contract, one cached dynamic voice request, fixed bookends intact`,async()=>{
 const cwd=process.cwd(),directory=await mkdtemp(path.join(os.tmpdir(),'daily-bookend-production-')),network=globalThis.fetch;
 const env={ELEVENLABS_API_KEY:'synthetic-test-key',TG_ELEVENLABS_API_KEY:'synthetic-test-key',TG_IT_ELEVENLABS_VOICE_ID:'synthetic-voice-id',TG_ELEVENLABS_MODEL_ID:'eleven_v4',TG_IT_ELEVENLABS_SETTINGS:undefined,TG_ARTIFACT_DIR:path.join(directory,'artifacts'),PODCAST_SPEECH_ENABLED:'true'};
 const previous=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
 for(const [k,v] of Object.entries(env))if(v===undefined)delete process.env[k];else process.env[k]=v;
 const brief=isBriefDailyBookendRevision(revision),month=brief?'dicembre':'novembre',fixed=dailyBookendCopy(revision);
 const scheduled=parseAgentSchedule(JSON.parse(await readFile(path.join(cwd,'config/tg/daily-agent.json'),'utf8'))).product;
 let posts=0;
 try{
  await cp(path.join(cwd,'assets/tg/daily-bookends-v1'),path.join(directory,'assets/tg/daily-bookends-v1'),{recursive:true});
  await mkdir(path.join(directory,'config/tg'),{recursive:true});
  const audioLabel=(brief?BRIEF_DAILY_BOOKENDS:LEGACY_DAILY_BOOKENDS).slice(1);
  const meta=JSON.parse(await readFile(path.join(cwd,'config/tg',audioLabel+'.json'),'utf8'));meta.voiceConfigSha256=alex2ConfigDigest(alex2Config());
  await writeFile(path.join(directory,'config/tg',audioLabel+'.json'),JSON.stringify(meta));
  // The former Alex videos are deliberately absent on this synthetic host.
  if(brief)await cp(path.join(cwd,'assets/tg',audioLabel),path.join(directory,'assets/tg',audioLabel),{recursive:true,filter:file=>!file.endsWith('.mp4')});
  if(revision!==LEGACY_DAILY_BOOKENDS){
   const label=revision.slice(1);
   const assetDirectory=`assets/tg/${label}`,config=`config/tg/${label}.json`;
   await cp(path.join(cwd,assetDirectory),path.join(directory,assetDirectory),{recursive:true});
   await cp(path.join(cwd,config),path.join(directory,config));
  }
  process.chdir(directory);
  globalThis.fetch=async(url,init)=>{
   assert.ok(String(url).startsWith('https://api.elevenlabs.io/'));
   if(init?.method!=='POST')return Response.json({voice_id:env.TG_IT_ELEVENLABS_VOICE_ID,name:'Alex 2 - daily'});
   posts++;const request=JSON.parse(String(init.body)),text=request.text.replace(/\[[a-z, -]+\] /gu,'') as string;
   assert.ok(text.startsWith(`Oggi è il ${spokenDay} ${month} 2026.`));
   assert.ok(!text.includes('Ciao, sono')&&!text.includes('Scrivicelo nei commenti'));
   assert.equal(request.previous_text,fixed.opening.map(s=>s.text).join(' '));
   assert.equal(request.next_text,fixed.closing.map(s=>s.text).join(' '));
   const chars=[...text],seconds=70,step=(seconds-.4)/chars.length,pcm=Buffer.alloc(seconds*48000);
   chars.forEach((char,i)=>{if(/\s/u.test(char))return;for(let sample=Math.ceil((.1+i*step+.001)*24000);sample<Math.floor((.1+(i+1)*step-.001)*24000);sample++)pcm.writeInt16LE(Math.round(Math.sin(sample*.12)*2000),sample*2);});
   return Response.json({audio_base64:pcm.toString('base64'),alignment:{characters:chars,character_start_times_seconds:chars.map((_,i)=>.1+i*step),character_end_times_seconds:chars.map((_,i)=>.1+(i+1)*step)}});
  };
  const historical=bookended([line('Un primo evento sintetico viene spiegato con il contesto necessario per comprendere protagonisti e conseguenze.'),line('Un secondo evento sintetico viene spiegato attraverso fatti documentati e un confronto utile per comprendere il cambiamento.','story-b')],date);
  const script=brief?withDailyClosing(withDailyGreeting({...historical,sentences:historical.sentences.filter(s=>s.storyId.startsWith('story-'))},'it',date,revision),'it',revision):historical;
  const product=brief?scheduled:{...TG_PRODUCTS[0],productionStandard:'cdaily-v1' as const,editorialProfile:'italia-events-v3' as const,textReviewMode:'ai' as const},research={stories:[],sources:[],collectedAt:'2026-11-07T06:00:00Z',searchCalls:0,warnings:[]},id='b'.repeat(24);
  const manifest=await synthesize(id,product,date,research,script,AbortSignal.timeout(30000));
  assert.equal(posts,1);assert.equal(manifest.bookends?.openingSeconds,brief?5.92:8.42);assert.equal(validMasterClock(product,manifest),true);
  assert.equal(manifest.bookends?.revision,revision);
  assert.equal(manifest.bookends?.stingStarts.length,date==='2026-11-07'?0:1,'future production requires a separator; archived editions retain their original contract');
  const first=manifest.cues.filter(c=>c.storyId==='story-a').at(-1)!,second=manifest.cues.find(c=>c.storyId==='story-b')!;
  if(date==='2026-11-07')assert.ok(second.start-first.end<1,'the historical route preserves the native gap');
  else assert.ok(Math.abs(second.start-first.end-1.10)<2/24000,'approved acoustic voice-to-voice gap');
  const sequence=dailyRenderSequence(manifest);assert.deepEqual(sequence.scenes[0].lines,[`${Number(date.slice(-2))} ${month} 2026`]);
  if(date==='2026-11-20')assert.equal(sequence.styleReference,DAILY_STUDIO_STYLE);
  if(brief){
   assert.equal(sequence.styleReference,DAILY_STUDIO_STYLE);
   assert.equal(sequence.claim,BRIEF_DAILY_CLAIM);
   assert.ok(!/minut|second|\d/iu.test(sequence.claim));
   assert.equal(manifest.cues[0].text,'Ciao, sono Alex.');
   assert.ok(hasDailyFixedBookends(script.sentences,revision));assert.ok(!hasDailyFixedBookends(script.sentences,AMBRA_DAILY_BOOKENDS));
   assert.equal(dailyBookendRevision('2026-12-13',product),STUDIO_DAILY_BOOKENDS);
   assert.equal(dailyBookendRevision(date,{...product,automatic:false}),STUDIO_DAILY_BOOKENDS);
   assert.deepEqual(withDailyClosing(withDailyGreeting(script,'it',date,revision),'it',revision),script);
   const pointer=manifest.cues.find(c=>c.intent==='point-down')!;
   const stroke=pointer.choreography!.strokes.find(s=>s.kind==='point-down')!;
   assert.equal(pointer.gestureWord,'commenti');
   assert.ok(Math.abs(stroke.apex-pointer.gestureAccent!)<1e-9,'word onset is preserved after shifting to the master clock');
   assert.ok(stroke.hold>=1.15);
   assert.ok(Math.abs(pointer.performanceWindow!.end-manifest.cues.at(-1)!.end)<1e-9);
   assert.deepEqual(pointer.choreography,meta.closing.cues[1].choreography);
   assert.equal(Number((manifest.seconds-manifest.bookends!.closingStart).toFixed(2)),7.32);
  }
  if(date==='2026-11-22')assert.equal(sequence.styleReference,DAILY_SEATED_STUDIO_STYLE);
  await synthesize(id,product,date,research,script,AbortSignal.timeout(30000));assert.equal(posts,1,'a repeated media call does not rebill the saved dynamic take');
  const {mediaCommand}=await import('../../src/lib/tg/final-review-media');
  const decode=(file:string)=>mediaCommand('ffmpeg',['-v','error','-i',file,'-ar','48000','-ac','2','-f','s24le','pipe:1'],AbortSignal.timeout(10000),40000000);
  const track=await decode(path.join(env.TG_ARTIFACT_DIR,id,'track.wav')),approved=await decode(path.join(directory,meta.opening.audio));
  assert.equal(track.length,Math.round(manifest.seconds*48000)*6,'the mixed master retains the exact measured sample clock, including the normalization flush');
  assert.deepEqual(track.subarray(0,approved.length),approved,'approved intro piano/voice mix stays bit-identical before AAC encoding');
  const closing=await decode(path.join(directory,meta.closing.audio)),closingSample=Math.round(manifest.bookends!.closingStart*48000);
  assert.deepEqual(track.subarray(closingSample*6),closing,'the saved closing audio starts at the same measured frame as its fixed video');
  if(date!=='2026-11-07'){
    const mono=async(file:string)=>mediaCommand('ffmpeg',['-v','error','-i',file,'-ar','16000','-ac','1','-f','s16le','pipe:1'],AbortSignal.timeout(10000),4000000);
    assertNewsSeparatorAudio(await mono(path.join(env.TG_ARTIFACT_DIR,id,'track.wav')),await mono(path.join(directory,NEWS_SEPARATOR.file)),16000,manifest);
    const broken=structuredClone(manifest);broken.bookends!.stingStarts=[];
    assert.equal(validMasterClock(product,broken),false,'a missing separator blocks the real master gate');
    const timing=JSON.parse(await readFile(path.join(env.TG_ARTIFACT_DIR,id,'word-timings.json'),'utf8'));
    const captionProof=inspectCaptionText(manifest,timing.words,captionsVtt(manifest,timing.words));
    assert.equal(captionProof.textVerified,true);assert.equal(captionProof.timingVerified,true,'captions follow the edited acoustic word clock');
  }
  if(revision!==LEGACY_DAILY_BOOKENDS){
   const studio=await readDailyBookends(date,revision);
   await writeFile(studio.closing.videos.portrait.file,'changed');
   await assert.rejects(synthesize(id,product,date,research,script,AbortSignal.timeout(10000)),/alterato/);
   await cp(path.join(cwd,studio.closing.videos.portrait.file),studio.closing.videos.portrait.file);
  }
  await writeFile(path.join(directory,date==='2026-11-07'?meta.sting.file:meta.newsSeparator.file),'changed');
  await assert.rejects(synthesize(id,product,date,research,script,AbortSignal.timeout(10000)),/alterato/);assert.equal(posts,1,'damaged assets never trigger a paid bookend replacement');
 }finally{
  globalThis.fetch=network;process.chdir(cwd);for(const [k,v] of Object.entries(previous))if(v===undefined)delete process.env[k];else process.env[k]=v;await rm(directory,{recursive:true,force:true});
 }
});

for(const revision of [STUDIO_DAILY_BOOKENDS,BRIEF_DAILY_BOOKENDS,AMBRA_DAILY_BOOKENDS,ALEX_DAILY_BOOKENDS,COPPER_DAILY_BOOKENDS] as const)
test(`${revision}: only the brief mix lifts speech presence and tames a sibilant burst without ducking the next phrase`,mediaOptions(revision),async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'daily-dialogue-')),rate=24000,signal=AbortSignal.timeout(30000);
 try{
   const assets=await readDailyBookends('2026-12-14',revision),openingSeconds=assets.opening.seconds,closingStart=openingSeconds+6;
   const raw=Buffer.alloc(2*Math.round(rate*(closingStart+assets.closing.seconds)));
   // Equal levels of lower midrange and presence, plus a loud, bright burst.
   for(let i=0;i<6*rate;i++){
    const t=i/rate,a=2*Math.PI*t;
    const value=.12*(Math.sin(290*a)+Math.sin(1900*a))+(t>2&&t<3 ? .25 : .01)*Math.sin(8400*a);
    raw.writeInt16LE(Math.round(value*32767),2*(Math.round(openingSeconds*rate)+i));
   }
   await writeFile(path.join(dir,'raw.wav'),wave(raw));
   await mixDailyBookends(dir,assets,{revision,openingSeconds,closingStart,stingStarts:[]},signal);
   const pcm=await mediaCommand('ffmpeg',['-v','error','-ss',String(openingSeconds),'-t','6','-i',path.join(dir,'track.wav'),'-ar',String(rate),'-ac','1','-f','f32le','pipe:1'],signal,1000000);
   // Measure the tone ratio in 200 ms windows so loudness matching cancels.
   function level(start:number,hz:number){
    const from=Math.round(start*rate);let x=0,y=0;
    for(let i=0;i<rate/5;i++){
     const s=pcm.readFloatLE((from+i)*4),a=2*Math.PI*hz*i/rate;
     x+=s*Math.cos(a);y+=s*Math.sin(a);
    }
    return Math.hypot(x,y);
   }
   const presence=(t:number)=>20*Math.log10(level(t,1900)/level(t,290));
   const brightness=(t:number,amplitude:number)=>20*Math.log10(level(t,8400)/amplitude/level(t,290));
   const before=presence(1),attenuation=brightness(1,.01)-brightness(2.1,.25),after=presence(3.25);
   if(isBriefDailyBookendRevision(revision)){
    assert.ok(before>2.5&&before<4.5);
    assert.ok(attenuation>1&&attenuation<5,'sibilant burst triggers de-essing');
   }else assert.ok(Math.abs(before)<.1&&Math.abs(attenuation)<.1,'legacy voice remains uncoloured');
   assert.ok(Math.abs(before-after)<.15,'presence recovers by the next phrase');
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('the legacy mixer can still reproduce archived separators only when their times are supplied explicitly',async()=>{
 const assets=await readDailyBookends(),directory=await mkdtemp(path.join(os.tmpdir(),'daily-audible-sting-')),seconds=assets.opening.seconds+8+assets.closing.seconds;
 const starts=[assets.opening.seconds+1,assets.opening.seconds+4.5],signal=AbortSignal.timeout(30000);
 try{
  await writeFile(path.join(directory,'raw.wav'),wave(Buffer.alloc(Math.round(seconds*24000)*2)));
  await mixDailyBookends(directory,assets,{revision:assets.revision,openingSeconds:assets.opening.seconds,closingStart:assets.opening.seconds+8,stingStarts:starts},signal);
  const bytes=await mediaCommand('ffmpeg',['-v','error','-i',path.join(directory,'track.wav'),'-ar','24000','-ac','1','-f','f32le','pipe:1'],signal,4000000);
  const rms=(start:number,duration:number)=>{let power=0;const n=Math.round(duration*24000),from=Math.round(start*24000);for(let i=0;i<n;i++){const x=bytes.readFloatLE((from+i)*4);power+=x*x;}return 10*Math.log10(power/n);};
  for(const start of starts)assert.ok(rms(start,2)>-30&&rms(start,2)<-15,'Sting must survive the complete production mix, not merely appear in metadata');
  assert.ok(rms(assets.opening.seconds+.2,.2)<-90,'No background music is added between accents');
 }finally{await rm(directory,{recursive:true,force:true});}
});

test('the archived two-second piano remains reproducible without the opening voice/music composite',async()=>{
 const assets=await readDailyBookends(),signal=AbortSignal.timeout(30000);
 assert.equal(assets.sting.file,'assets/tg/daily-bookends-v1/news-piano-break.wav');assert.equal(assets.sting.seconds,2);
 const proof=JSON.parse(await readFile('assets/tg/daily-bookends-v1/news-piano-break.source.json','utf8'));
 const hash=async(file:string)=>(await import('node:crypto')).createHash('sha256').update(await readFile(file)).digest('hex');
 assert.equal(await hash(proof.source.file),proof.source.sha256);
 assert.equal(await hash(proof.reconstruction.mixedFile),proof.reconstruction.mixedSha256);
 assert.equal(await hash(proof.reconstruction.voiceFile),proof.reconstruction.voiceSha256);
 const decode=(file:string,input:string[]=[])=>mediaCommand('ffmpeg',['-v','error',...input,'-i',file,'-ar','48000','-ac','2','-f','f32le','pipe:1'],signal,4000000);
 const [mix,voice,music]=await Promise.all([decode(proof.reconstruction.mixedFile),decode(proof.reconstruction.voiceFile,['-f','s16le','-ar','24000','-ac','1']),decode(proof.source.file)]);
 assert.equal(mix.length,music.length);assert.equal(voice.length,music.length);
 let difference=0;
 for(let i=0;i<mix.length;i+=4)difference=Math.max(difference,Math.abs(mix.readFloatLE(i)-voice.readFloatLE(i)-music.readFloatLE(i)));
 assert.ok(difference<3e-7,'Isolated music must equal the original mix MINUS the exact retained voice');
 const expected=await mediaCommand('ffmpeg',['-v','error','-ss',String(proof.source.offsetSeconds),'-i',proof.source.file,'-t','2','-af','afade=t=in:d=0.015,afade=t=out:st=1.75:d=0.25','-ar','24000','-ac','1','-f','s16le','pipe:1'],signal,200000);
 const actual=await mediaCommand('ffmpeg',['-v','error','-i',assets.sting.file,'-ar','24000','-ac','1','-f','s16le','pipe:1'],signal,200000);
 assert.equal(actual.length,2*24000*2);assert.equal(actual.length,expected.length);
 let xy=0,xx=0;for(let i=0;i<actual.length;i+=2){const x=expected.readInt16LE(i),y=actual.readInt16LE(i);xy+=x*y;xx+=x*x;}
 const gain=xy/xx;let residual=0;
 for(let i=0;i<actual.length;i+=2)residual=Math.max(residual,Math.abs(actual.readInt16LE(i)-gain*expected.readInt16LE(i)));
 assert.ok(residual<2,'The actual separator must be only that instrumental excerpt, with gain/fades; no greeting can be mixed back in');
});
