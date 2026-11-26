import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile,writeFile,mkdir,mkdtemp,rm} from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {alex2Config,alex2ConfigDigest} from '../../src/lib/tg/alex2-config';
import os from 'node:os';
import {writeEdition,writeReplacementStory} from '../../src/lib/tg/agents';
import {scriptDigest,scriptSchema,validateScript,requireEditorialScore} from '../../src/lib/tg/editorial';
import {scoredNarration,scriptReviewIsCurrent} from '../../src/lib/tg/script-review';
import {alex2AudioTags,DAILY_VOICE_TONES,DAILY_VOICE_PACES} from '../../src/lib/tg/speech-plan';
import {alex2Passages,recordAlex2Passages,assembleAlex2Take} from '../../src/lib/tg/alex2-speech';
import {newsroomAudioTags} from '../../src/lib/tg/vocal-direction';
import {applyEditorialPatch} from '../../src/lib/tg/editorial-patch';
import {editionTextFiles} from '../../src/lib/tg/edition-text-files';
import {editorialFixture} from './editorial-fixture';
import type {TgSentence,TgVoiceDirection} from '../../src/lib/tg/types';

const voice:TgVoiceDirection={tone:'serious',pace:'measured'};
test('current writer and replacement schema require explicit voice, independently of visual mood',async t=>{
 const j=editorialFixture(new Date('2026-11-07T08:00:00Z'));
 const attitudes=['empathy','curiosity','doubt'] as const;
 const body=j.script!.sentences.filter(s=>!['intro','outro'].includes(s.storyId)).map((s,i)=>({...s,mood:attitudes[i%attitudes.length],voice:{...voice}}));
 const raw={title:j.script!.title,description:j.script!.description,sentences:Object.fromEntries(j.research!.stories.map(s=>[s.id,body.filter(l=>l.storyId===s.id)])),cards:Object.fromEntries(j.research!.stories.map(s=>[s.id,{context:'Una scheda completa.',change:''}])),headlines:Object.fromEntries(j.research!.stories.map(s=>[s.id,s.headline]))};
 const env={TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-offline-only',TG_RESEARCH_TRACE_DIR:undefined};
 const old=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
 for(const[k,v]of Object.entries(env))if(v===undefined)delete process.env[k];else process.env[k]=v;
 t.after(()=>{for(const[k,v]of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;});
 let calls=0;
 t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
  assert.equal(String(url),'https://api.openai.com/v1/responses');calls++;
  const q=JSON.parse(String(init?.body)),replacement=q.text.format.name==='tg_replacement_slot';
  assert.match(q.instructions,/voice:\{tone,pace\}/u);
  const entry=replacement?q.text.format.schema.properties.sentences:Object.values(q.text.format.schema.properties.sentences.properties)[0] as {items:{required:string[];properties:{voice:unknown}}};
  assert.ok(entry.items.required.includes('voice'));
  assert.match(entry.items.properties.mood.description,/Factual accuracy and impartiality do not imply attention/u);
  assert.match(entry.items.properties.intensity.description,/not confidence in the facts/u);
  assert.match(q.instructions,/Journalistic impartiality concerns claims and attribution/u);
  assert.deepEqual(entry.items.properties.mood.enum,['attention','curiosity','doubt','agreement','amusement','empathy','disagreement','surprise']);
  assert.deepEqual(entry.items.properties.voice,{type:'object',properties:{tone:{type:'string',enum:Object.keys(DAILY_VOICE_TONES),description:entry.items.properties.voice.properties.tone.description},pace:{type:'string',enum:Object.keys(DAILY_VOICE_PACES),description:entry.items.properties.voice.properties.pace.description}},required:['tone','pace'],additionalProperties:false});
  const data=replacement?{sentences:[body[0]],headline:j.research!.stories[0].headline,card:{context:'Una scheda completa.',change:''}}:raw;
  return Response.json({status:'completed',model:q.model,output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(data)}]}]});
 });
 const written=await writeEdition(j.product,j.research!,AbortSignal.timeout(10000),undefined,j.date);
 assert.deepEqual(written.sentences.filter(s=>!['intro','outro'].includes(s.storyId)),body);
 assert.deepEqual(scoredNarration(written).sentences,written.sentences);
 const story=j.research!.stories[0],slot=await writeReplacementStory(j.product,{...j.research!,stories:[story]},story.id,AbortSignal.timeout(10000));
 assert.deepEqual(slot.sentences[0].voice,voice);assert.equal(calls,2,'No extra direction generation');
 assert.equal(slot.sentences[0].mood,body[0].mood,'Replacement must not flatten the visible attitude');
 assert.match(editionTextFiles({...j,script:written})['edition-dossier.md'],/voce: serious, measured/u);
});

test('voice survives validation and patches; changing only tone or pace invalidates the exact A/B hash',()=>{
 const j=editorialFixture(new Date('2026-11-07T08:00:00Z')),oldHash=scriptDigest(j.script!);
 const copy=structuredClone(j.script!),i=copy.sentences.findIndex(s=>s.storyId!=='intro');copy.sentences[i].voice={...voice};
 const validated=validateScript(copy,j.product,j.research!);assert.deepEqual(validated.sentences[i].voice,voice);
 assert.notEqual(scriptDigest(validated),oldHash);assert.equal(scriptReviewIsCurrent({...j,script:validated},new Date(j.createdAt)),false);
 const changed=structuredClone(validated);changed.sentences[i].voice!.pace='brisk';assert.notEqual(scriptDigest(changed),scriptDigest(validated));
 const changedMood=structuredClone(j.script!);changedMood.sentences[i].mood='empathy';assert.notEqual(scriptDigest(changedMood),oldHash);assert.equal(scriptReviewIsCurrent({...j,script:changedMood},new Date(j.createdAt)),false,'A new visual score cannot inherit approval');
 const field=`sentence_${i}`,patched=applyEditorialPatch(validated,{baseSha256:scriptDigest(validated),changes:[{target:field,before:validated.sentences[i].text,after:validated.sentences[i].text.replace('Questo testo','Il testo')}]},j.product,j.research!,[field]);
 assert.deepEqual(patched.sentences[i].voice,voice);assert.equal(scriptDigest(j.script!),oldHash,'No historical migration');
 const missing=copy.sentences.filter(s=>!['intro','outro'].includes(s.storyId)).map(s=>{const line={...s};delete line.voice;return line;});assert.throws(()=>requireEditorialScore({sentences:missing},true),/tono e ritmo/u);
 for(const invalid of [null,{tone:'shouting',pace:'brisk'},{tone:'serious',pace:'pause'},{tone:'serious',pace:'flowing',tag:'[laugh]'}]){
  const bad=structuredClone(copy);Object.assign(bad.sentences[i],{voice:invalid});assert.throws(()=>validateScript(bad,j.product,j.research!),/Direzione vocale/u);
 }
 const legacy=scriptSchema({...j.product,productionStandard:undefined},j.research!);
 assert.ok(!JSON.stringify(legacy).includes('"voice"'),'Other formats keep their contract');
});

test('real neutral copy supports different explicit voice colours and pacing without changing words, moods or take count',async()=>{
 const fixture=JSON.parse(await readFile(new URL('./fixtures/voice-cadence-real-20261106.json',import.meta.url),'utf8'));
 const before=fixture.sentences as TgSentence[],sentences=before.map((s,i)=>({...s,voice:{tone:i%2?'thoughtful':'engaged',pace:i%2?'measured':'brisk'} as TgVoiceDirection}));
 const tags=alex2AudioTags(sentences),plain=sentences.map(s=>s.text).join(' ');
 assert.ok(sentences.every(s=>s.mood==='attention'));assert.equal(alex2Passages(sentences).length,alex2Passages(before).length);
 assert.ok(tags.some(t=>/thoughtful.*slightly slower/u.test(t.tag)));assert.ok(tags.some(t=>/engaged.*slightly faster/u.test(t.tag)));
 assert.deepEqual(sentences.map(s=>{const line:TgSentence={...s};delete line.voice;return line;}),before);assert.equal(tags.length,sentences.length,'Explicit directions replace inferred interior cadence');
 assert.ok(plain.length+tags.reduce((n,t)=>n+t.tag.length+3,0)<=4000);
 for(const tone of Object.keys(DAILY_VOICE_TONES) as TgVoiceDirection['tone'][])for(const pace of Object.keys(DAILY_VOICE_PACES) as TgVoiceDirection['pace'][]){
  const tag=alex2AudioTags([{...before[0],voice:{tone,pace},intensity:.8,intent:'contrast'}])[0];
  assert.match(tag.tag,/^[a-z][a-z, -]{0,99}$/u);assert.doesNotMatch(tag.tag,/pause|shout|whisper|laugh/u);
 }
});

test('the existing take grouping accounts for explicit tag bytes before hitting the provider ceiling',()=>{
 const lines:TgSentence[]=Array.from({length:56},(_,i)=>({text:'Il dato è confermato.',storyId:'news-'+Math.floor(i/7),mood:'attention',intensity:.8,intent:'contrast',speaker:0,sourceIds:['registered'],voice:{tone:i%2?'curious':'thoughtful',pace:'brisk'}}));
 const plain=lines.map(s=>s.text).join(' ');assert.ok(plain.length<2400);
 assert.ok(plain.length+alex2AudioTags(lines).reduce((n,t)=>n+t.tag.length+3,0)>4000);
 const groups=alex2Passages(lines);assert.ok(groups.length>1);assert.deepEqual(groups.flat(),lines);
 for(const group of groups)assert.ok(group.map(s=>s.text).join(' ').length+alex2AudioTags(group).reduce((n,t)=>n+t.tag.length+3,0)<=4000);
});

test('explicit writer directions reach actual ElevenLabs request text, cache identity and measured actor cues offline',async t=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'daily-explicit-voice-'));
 const env={TG_ELEVENLABS_API_KEY:'synthetic',TG_IT_ELEVENLABS_VOICE_ID:'synthetic-voice-id',TG_ELEVENLABS_MODEL_ID:'eleven_v4',TG_ARTIFACT_DIR:root};
 const old=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));Object.assign(process.env,env);
 t.after(async()=>{for(const[k,v]of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;await rm(root,{recursive:true,force:true});});
 const line=(text:string,storyId:string,direction:TgVoiceDirection,mood:TgSentence['mood']):TgSentence=>({text,storyId,voice:direction,mood,intensity:.5,intent:'explain',speaker:0,sourceIds:[]});
 const lines=[line('Oggi è il sette novembre 2026.','intro',{tone:'warm',pace:'flowing'},'attention'),line('Il fatto è confermato.','news',{tone:'serious',pace:'measured'},'empathy'),line('Spieghiamo il confronto.','news',{tone:'curious',pace:'flowing'},'curiosity')],requests:string[]=[];
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{
  if(init?.method!=='POST')return Response.json({voice_id:env.TG_IT_ELEVENLABS_VOICE_ID,name:'Alex 2 - daily'});
  const q=JSON.parse(String(init.body)),plain=q.text.replace(/\[[a-z, -]+\] /gu,'');requests.push(q.text);
  assert.equal(q.model_id,'eleven_v4');const chars=[...plain],step=.025,news=plain.indexOf('Il fatto'),gap=(i:number)=>news>=0&&i>=news?.35:0;
  return Response.json({audio_base64:Buffer.alloc(Math.ceil((chars.length*step+.55)*24000)*2).toString('base64'),alignment:{characters:chars,character_start_times_seconds:chars.map((_,i)=>i*step+gap(i)),character_end_times_seconds:chars.map((_,i)=>(i+1)*step+gap(i))}});
 });
 const directionContext={editionDate:'2026-11-17'};
 const id='d'.repeat(24),parts=await recordAlex2Passages(id,lines,AbortSignal.timeout(10000),directionContext);
 await recordAlex2Passages(id,lines,AbortSignal.timeout(10000),directionContext);assert.equal(requests.length,alex2Passages(lines).length,'Identical score reuses paid cache');
 const submitted=requests.join(' ');for(const tag of newsroomAudioTags(lines))assert.ok(submitted.includes('['+tag.tag+'] '));assert.doesNotMatch(submitted,/slightly slower|clear diction/u);
 const take=assembleAlex2Take(parts,'2026-11-07');assert.deepEqual(take.cues.map(c=>c.voice),lines.map(s=>s.voice));assert.deepEqual(take.cues.map(c=>c.mood),lines.map(s=>s.mood));assert.ok(take.cues.every(c=>c.alignment==='word'));assert.deepEqual(take.cues.map(c=>c.text),lines.map(s=>s.text));
 const changed=structuredClone(lines);changed[1].voice!.tone='firm';await recordAlex2Passages(id,changed,AbortSignal.timeout(10000),directionContext);assert.equal(requests.length,alex2Passages(lines).length+1,'Direction participates in the existing request identity');
});

test('a paid pre-adjustment explicit-pace cache is reused without a new synthesis or changed word times',async t=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'daily-pace-cache-')),id='e'.repeat(24);
 const env={TG_ELEVENLABS_API_KEY:'synthetic',TG_IT_ELEVENLABS_VOICE_ID:'synthetic-voice-id',TG_ELEVENLABS_MODEL_ID:'eleven_v4',TG_ARTIFACT_DIR:root};
 const old=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));Object.assign(process.env,env);
 t.after(async()=>{for(const[k,v]of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;await rm(root,{recursive:true,force:true});});
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{assert.notEqual(init?.method,'POST','A saved take must never be synthesized again');return Response.json({voice_id:env.TG_IT_ELEVENLABS_VOICE_ID,name:'Alex 2 - daily'});});
 const line:TgSentence={text:'Una spiegazione semplice e verificata.',storyId:'news',speaker:0,mood:'curiosity',intensity:.5,intent:'explain',sourceIds:[],voice:{tone:'engaged',pace:'flowing'}};
 const request={version:1,config:alex2ConfigDigest(alex2Config()),text:line.text,previousText:undefined,nextText:undefined};
 const audioTags=alex2AudioTags([line],{...DAILY_VOICE_PACES,flowing:'flowing, connected speech'});
 assert.equal(DAILY_VOICE_PACES.flowing.length,'flowing, connected speech'.length,'Pace wording must not change the existing take boundaries or submitted-text budget');
 const hash=(v:string|Buffer)=>createHash('sha256').update(v).digest('hex'),key=hash(JSON.stringify({...request,audioTags})),dir=path.join(root,id,'.speech','alex2');await mkdir(dir,{recursive:true});
 const pcm=Buffer.alloc(2*24000*2),words=line.text.split(' ').map((text,i)=>({text,start:.1+i*.25,end:.3+i*.25}));
 await writeFile(path.join(dir,key+'.pcm'),pcm);await writeFile(path.join(dir,key+'.json'),JSON.stringify({version:1,pcmSha256:hash(pcm),words,timingSource:'elevenlabs-native-characters'}));
 await writeFile(path.join(dir,key+'.attempt.json'),JSON.stringify({version:1,requestSha256:key,audioTags,startedAt:'2026-11-08T05:48:00Z'}));
 const result=await recordAlex2Passages(id,[line],AbortSignal.timeout(10000));assert.deepEqual(result[0].pcm,pcm);assert.deepEqual(result[0].words,words);
 assert.notDeepEqual(alex2AudioTags([line]),audioTags,'New takes receive the requested small pace adjustment');
 await rm(path.join(dir,key+'.json'));await rm(path.join(dir,key+'.pcm'));
 await assert.rejects(recordAlex2Passages(id,[line],AbortSignal.timeout(10000)),/già iniziata/u,'An uncertain pre-adjustment attempt must still prevent a second paid request');
});

test('connected newsroom rollout reuses the immediately preceding explicit-voice cache and never bypasses its uncertain marker',async t=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'daily-connected-cache-')),id='f'.repeat(24);
 const env={TG_ELEVENLABS_API_KEY:'synthetic',TG_IT_ELEVENLABS_VOICE_ID:'synthetic-voice-id',TG_ELEVENLABS_MODEL_ID:'eleven_v4',TG_ARTIFACT_DIR:root};
 const old=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));Object.assign(process.env,env);
 t.after(async()=>{for(const[k,v]of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;await rm(root,{recursive:true,force:true});});
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{assert.notEqual(init?.method,'POST','Rollout must not repeat paid speech or alignment');return Response.json({voice_id:env.TG_IT_ELEVENLABS_VOICE_ID,name:'Alex 2 - daily'});});
 const line:TgSentence={text:'Ciao Daily.',storyId:'news',speaker:0,mood:'attention',intensity:.5,intent:'explain',sourceIds:[],voice:{tone:'engaged',pace:'measured'}};
 const request={version:1,config:alex2ConfigDigest(alex2Config()),text:line.text,previousText:undefined,nextText:undefined},audioTags=alex2AudioTags([line]);
 assert.notDeepEqual(newsroomAudioTags([line]),audioTags);
 const hash=(v:string|Buffer)=>createHash('sha256').update(v).digest('hex'),key=hash(JSON.stringify({...request,audioTags})),dir=path.join(root,id,'.speech/alex2');await mkdir(dir,{recursive:true});
 const pcm=Buffer.alloc(48000),words=[{text:'Ciao',start:.1,end:.3},{text:'Daily.',start:.4,end:.7}];
 await writeFile(path.join(dir,key+'.pcm'),pcm);await writeFile(path.join(dir,key+'.json'),JSON.stringify({pcmSha256:hash(pcm),words}));
 const replay=await recordAlex2Passages(id,[line],AbortSignal.timeout(5000),{editionDate:'2026-11-17'});assert.deepEqual(replay[0].pcm,pcm);assert.deepEqual(replay[0].words,words);
 await rm(path.join(dir,key+'.json'));await writeFile(path.join(dir,key+'.attempt.json'),JSON.stringify({audioTags}));
 await assert.rejects(recordAlex2Passages(id,[line],AbortSignal.timeout(5000),{editionDate:'2026-11-17'}),/già iniziata/u);
});
