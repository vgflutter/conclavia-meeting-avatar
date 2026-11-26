import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {alex2AudioTags} from '../../src/lib/tg/speech-plan';
import {alex2Passages,recordAlex2Passages} from '../../src/lib/tg/alex2-speech';
import {alex2Config,alex2ConfigDigest} from '../../src/lib/tg/alex2-config';
import type {TgSentence} from '../../src/lib/tg/types';

const line=(text:string,storyId='event'):TgSentence=>({text,storyId,speaker:0,mood:'attention',intensity:.5,intent:'explain',sourceIds:['source-a','source-b']});
test('neutral passages retain an engaged base and distinguish lead, explanation and a new event without inventing moods',()=>{
 const sentences=[line('Primo fatto documentato.'),line('Spiegazione del contesto.'),line('Conseguenza dello stesso fatto.'),line('Una notizia distinta.','second-event')];
 const original=structuredClone(sentences),text=sentences.map(s=>s.text).join(' '),tags=alex2AudioTags(sentences);
 assert.equal(alex2Passages(sentences).length,1);assert.equal(tags.length,3);
 assert.match(tags[0].tag,/engaged, conversational/);assert.match(tags[0].tag,/slightly faster/);
 assert.match(tags[1].tag,/flowing, connected speech/);assert.match(tags[2].tag,/slightly faster/);
 assert.equal(text.slice(tags[2].offset),sentences[3].text);assert.ok(tags.every(t=>!t.tag.includes('varied intonation')));
 assert.deepEqual(sentences,original);assert.ok(sentences.every(s=>s.mood==='attention'));
});
test('all eight existing moods, meaningful intensity and existing intentions alter delivery within provider limits',()=>{
 const moods=['attention','curiosity','doubt','agreement','amusement','empathy','disagreement','surprise'] as const;
 const tones=moods.map(mood=>alex2AudioTags([{...line('Il testo resta identico.'),mood}])[0].tag);
 assert.equal(new Set(tones).size,8);assert.match(tones[5],/serious, gentle/);assert.match(tones[6],/firm, composed/);
 const low=alex2AudioTags([{...line('Un dato verificato.'),intensity:.2}])[0].tag,high=alex2AudioTags([{...line('Un dato verificato.'),intensity:.8}])[0].tag;
 assert.match(low,/subtle emphasis/);assert.match(high,/clear emphasis/);
 for(const mood of moods)for(const intensity of [.2,.5,.8])for(const intent of ['explain','question','contrast','reflect','emphasize','invite','reassure'] as const){
  const tag=alex2AudioTags([{...line('Solo le parole approvate.'),mood,intensity,intent}])[0].tag;
  assert.match(tag,/^[a-z][a-z, -]{0,99}$/u);assert.doesNotMatch(tag,/whisper|shout|laugh|cry|pause|very fast|very slow/);
 }
 assert.match(alex2AudioTags([{...line('Una distinzione documentata.'),intent:'contrast'}])[0].tag,/clear contrast/);
});

test('real neutral copy receives local cadence changes without changing mood, words, punctuation or take count',async()=>{
 const fixture=JSON.parse(await readFile(new URL('./fixtures/voice-cadence-real-20261106.json',import.meta.url),'utf8'));
 const sentences=fixture.sentences as TgSentence[],before=structuredClone(sentences),text=sentences.map(s=>s.text).join(' '),tags=alex2AudioTags(sentences);
 assert.ok(sentences.every(s=>s.mood==='attention'));
 assert.equal(alex2Passages(sentences).length,1);assert.equal(tags.length,5);
 assert.match(tags[0].tag,/slightly faster/);assert.match(tags[1].tag,/slightly slower/);assert.match(tags[2].tag,/flowing/);
 assert.equal(text.slice(tags[1].offset).startsWith('A Tokyo'),true);
 assert.equal(text.slice(tags[4].offset).startsWith('Il volo Helsinki-Roma'),true);
 for(const [i,tag]of tags.entries()){
  assert.match(tag.tag,/^[a-z][a-z, -]{0,99}$/u);assert.ok(!i||tag.offset>tags[i-1].offset);
  assert.ok(!tag.offset||/\s/u.test(text[tag.offset-1]));assert.ok(/\S/u.test(text[tag.offset]));
 }
 assert.ok(text.length+tags.reduce((n,t)=>n+t.tag.length+3,0)<4000);
 assert.deepEqual(sentences,before);
 const recovered=JSON.parse(await readFile(new URL('./fixtures/alex2-timestamp-real-20261106.json',import.meta.url),'utf8'));
 for(const group of alex2Passages(recovered.sentences))assert.ok(group.map(s=>s.text).join(' ').length+alex2AudioTags(group).reduce((n,t)=>n+t.tag.length+3,0)<4000);
});

test('local cadence respects decimal punctuation, short copy and restrained moods without a cue on every sentence',()=>{
 const text='Il costo è di 2.900 euro. Il dato resta provvisorio. Le verifiche proseguono.';
 const tags=alex2AudioTags([line(text)]);assert.equal(tags.length,2);assert.equal(text.slice(tags[1].offset).startsWith('Il dato'),true);
 assert.equal(alex2AudioTags([line('Una frase senza seguito.')]).length,1);
 assert.equal(alex2AudioTags([line('Parla il prof. Rossi. La seduta riprende.')]).length,1);
 for(const mood of ['empathy','doubt'] as const){
  const directed=alex2AudioTags([{...line(text),mood}]);assert.ok(directed.every(t=>!t.tag.includes('faster')&&!t.tag.includes('slower')));
 }
});

test('optional interior cadence cannot push a valid eighteen-story take over the existing provider input limit',()=>{
 const text='Il provvedimento riguarda i servizi locali e le procedure amministrative. La decisione sarà discussa nella prossima riunione.';
 const sentences=Array.from({length:18},(_,i)=>line(text,'event-'+i)),tags=alex2AudioTags(sentences),plain=sentences.map(s=>s.text).join(' ');
 assert.equal(alex2Passages(sentences).length,1);assert.ok(plain.length+tags.reduce((n,t)=>n+t.tag.length+3,0)<=4000);
 let at=0;for(const sentence of sentences){assert.ok(tags.some(t=>t.offset===at),'every story retains its own mood/delivery');at+=sentence.text.length+1;}
});

test('paid descriptive takes and uncertain markers survive the new cadence with their original request identity',async t=>{
 const fixture=JSON.parse(await readFile(new URL('./fixtures/voice-cadence-real-20261106.json',import.meta.url),'utf8'));
 const root=await mkdtemp(path.join(os.tmpdir(),'daily-cadence-cache-'));
 const values={TG_ELEVENLABS_API_KEY:'synthetic',TG_IT_ELEVENLABS_VOICE_ID:'synthetic-voice-id',TG_ELEVENLABS_MODEL_ID:'eleven_v4',TG_ARTIFACT_DIR:root};
 const old=Object.fromEntries(Object.keys(values).map(k=>[k,process.env[k]]));Object.assign(process.env,values);
 t.after(async()=>{for(const [k,v]of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;await rm(root,{recursive:true,force:true});});
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{assert.notEqual(init?.method,'POST','No rebilling on a policy upgrade');return Response.json({name:'Alex 2 - daily',voice_id:values.TG_IT_ELEVENLABS_VOICE_ID});});
 const sentences=fixture.sentences as TgSentence[],text=sentences.map(s=>s.text).join(' '),id='f'.repeat(24);
 const request={version:1,config:alex2ConfigDigest(alex2Config()),text,previousText:undefined,nextText:undefined};
 const key=createHash('sha256').update(JSON.stringify({...request,audioTags:fixture.previousTags})).digest('hex'),dir=path.join(root,id,'.speech/alex2');await mkdir(dir,{recursive:true});
 const pcm=Buffer.alloc(90*48000),words=text.split(/\s+/u).map((text,i)=>({text,start:i*.3,end:i*.3+.25}));
 await writeFile(path.join(dir,key+'.pcm'),pcm);await writeFile(path.join(dir,key+'.json'),JSON.stringify({pcmSha256:createHash('sha256').update(pcm).digest('hex'),words,timingSource:'elevenlabs-native-characters'}));
 const result=await recordAlex2Passages(id,sentences,AbortSignal.timeout(10000));assert.deepEqual(result[0].pcm,pcm);assert.deepEqual(result[0].words,words);
 await rm(path.join(dir,key+'.json'));await writeFile(path.join(dir,key+'.attempt.json'),JSON.stringify({audioTags:fixture.previousTags}));
 await assert.rejects(recordAlex2Passages(id,sentences,AbortSignal.timeout(10000)),/già iniziata/);
});
test('a paid mood-only take and its uncertain marker retain their exact key after the delivery upgrade',async t=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'daily-voice-compat-'));
 const values={TG_ELEVENLABS_API_KEY:'synthetic',TG_IT_ELEVENLABS_VOICE_ID:'synthetic-voice-id',TG_ELEVENLABS_MODEL_ID:'eleven_v4',TG_ARTIFACT_DIR:root};
 const old=Object.fromEntries(Object.keys(values).map(k=>[k,process.env[k]]));Object.assign(process.env,values);
 t.after(async()=>{for(const [k,v]of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;await rm(root,{recursive:true,force:true});});
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{assert.notEqual(init?.method,'POST','Never repeat paid speech or run alignment');return Response.json({name:'Alex 2 - daily',voice_id:values.TG_IT_ELEVENLABS_VOICE_ID});});
 const sentences=[line('Ciao Daily.')],id='e'.repeat(24),audioTags=[{offset:0,tag:'conversational'}];
 const request={version:1,config:alex2ConfigDigest(alex2Config()),text:'Ciao Daily.',previousText:undefined,nextText:undefined};
 const key=createHash('sha256').update(JSON.stringify({...request,audioTags})).digest('hex'),dir=path.join(root,id,'.speech/alex2');await mkdir(dir,{recursive:true});
 const pcm=Buffer.alloc(48000),words=[{text:'Ciao',start:.1,end:.3},{text:'Daily.',start:.4,end:.7}];
 await writeFile(path.join(dir,key+'.pcm'),pcm);await writeFile(path.join(dir,key+'.json'),JSON.stringify({pcmSha256:createHash('sha256').update(pcm).digest('hex'),words,timingSource:'elevenlabs-native-characters'}));
 const result=await recordAlex2Passages(id,sentences,AbortSignal.timeout(5000));assert.deepEqual(result[0].pcm,pcm);assert.deepEqual(result[0].words,words);
 await rm(path.join(dir,key+'.json'));await writeFile(path.join(dir,key+'.attempt.json'),JSON.stringify({audioTags}));
 await assert.rejects(recordAlex2Passages(id,sentences,AbortSignal.timeout(5000)),/già iniziata/);
});
