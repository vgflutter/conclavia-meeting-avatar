import assert from 'node:assert/strict';
import {test} from 'node:test';
import {newsroomAudioTags,freshAlex2AudioTags,newsroomVocalDirectionEnabled} from '../../src/lib/tg/vocal-direction';
import {alex2AudioTags,DAILY_VOICE_TONES,DAILY_VOICE_PACES} from '../../src/lib/tg/speech-plan';
import type {TgSentence,TgVoiceDirection} from '../../src/lib/tg/types';
import {elevenLabsSpeechPcm} from '@conclavia/avatar-kit/speech/server';
const line=(storyId:string,text='Un fatto documentato.'):TgSentence=>({storyId,text,speaker:0,mood:'attention',intensity:.65,intent:'explain',sourceIds:['source'],voice:{tone:'engaged',pace:'flowing'}});
test('entry and continuation differ without rewriting explain, score or copy',()=>{
 const lines=[line('a'),line('a','Il contesto necessario.'),line('b','Un altro avvenimento.')],old=JSON.stringify(lines),tags=newsroomAudioTags(lines);
 assert.match(tags[0].tag,/direct entry/u);assert.doesNotMatch(tags[1].tag,/entry/u);assert.match(tags[2].tag,/direct entry/u);assert.equal(JSON.stringify(lines),old);
 const other=lines.map(s=>({...s,text:'Parole diverse e altri protagonisti.'}));assert.deepEqual(newsroomAudioTags(other).map(t=>t.tag),tags.map(t=>t.tag));
});
test('all vocal palettes are distinct, bounded and accepted by the existing tag transport',()=>{
 for(const tone of Object.keys(DAILY_VOICE_TONES) as TgVoiceDirection['tone'][])for(const pace of Object.keys(DAILY_VOICE_PACES) as TgVoiceDirection['pace'][])for(const intent of ['explain','contrast','emphasize','question','reassure','invite','acknowledge','reflect'] as const){const s={...line('a'),intent,voice:{tone,pace}},tag=newsroomAudioTags([s])[0].tag;assert.match(tag,/^[a-z][a-z, -]{0,99}$/u);assert.ok(tag.length<=100);}
 const s={...line('a'),voice:{tone:'engaged',pace:'measured'} as const};assert.match(newsroomAudioTags([s])[0].tag,/connected speech, clear/u);assert.doesNotMatch(newsroomAudioTags([s])[0].tag,/slower|diction|measured/u);
});
test('rollout starts with future Daily editions and never changes undated or historical synthesis',()=>{
 for(const date of [undefined,'','invalid','2026-11-16','2026-11-15'])assert.equal(newsroomVocalDirectionEnabled(date),false);
 for(const date of ['2026-11-17','2026-11-18','2027-01-01'])assert.equal(newsroomVocalDirectionEnabled(date),true);
});
test('uncertainty and empathy retain restraint; emphasis is semantic, not a visual-intensity shortcut',()=>{
 const s={...line('a'),mood:'empathy' as const,voice:{tone:'serious',pace:'measured'} as const};assert.match(newsroomAudioTags([s])[0].tag,/serious, gentle, composed entry/u);assert.doesNotMatch(newsroomAudioTags([s])[0].tag,/direct entry|excited|shout/u);
 assert.deepEqual(newsroomAudioTags([s]),newsroomAudioTags([{...s,intensity:.9}]));
 const c={...line('a'),intent:'contrast' as const};assert.match(newsroomAudioTags([c])[0].tag,/clear contrast/u);
 const e={...line('a'),intent:'emphasize' as const};assert.match(newsroomAudioTags([e])[0].tag,/focused emphasis/u);
});
test('legacy and fixed cues retain the existing policy and the historical helper remains frozen',()=>{
 const s=line('a');delete s.voice;assert.deepEqual(newsroomAudioTags([s]),alex2AudioTags([s]));
 const legacy=[s,{...s,text:'Il contesto della medesima notizia.'},{...s,storyId:'b',text:'Un altro fatto.'}];assert.deepEqual(newsroomAudioTags(legacy),alex2AudioTags(legacy));
 const intro={...line('intro'),voice:undefined};assert.deepEqual(newsroomAudioTags([intro]),alex2AudioTags([intro]));
 assert.match(alex2AudioTags([{...line('a'),voice:{tone:'engaged',pace:'measured'}}])[0].tag,/slightly slower/u);
});
test('production direction preserves take boundaries and falls back before the submitted-text ceiling',()=>{
 const lines=Array.from({length:24},(_,i)=>({...line('news-'+i,'Un fatto.'),voice:{tone:'thoughtful',pace:'flowing'} as const}));
 const bytes=(tags:ReturnType<typeof newsroomAudioTags>,s:TgSentence[])=>s.map(x=>x.text).join(' ').length+tags.reduce((n,t)=>n+t.tag.length+3,0);
 const padding=Math.max(0,4000-bytes(alex2AudioTags(lines),lines));lines[0].text+='a'.repeat(padding);
 assert.ok(bytes(newsroomAudioTags(lines),lines)>4000);assert.ok(bytes(alex2AudioTags(lines),lines)<=4000);
 assert.deepEqual(freshAlex2AudioTags(lines),alex2AudioTags(lines));
 assert.deepEqual(freshAlex2AudioTags([line('a')]),newsroomAudioTags([line('a')]));
});
test('canonical transport sends exact candidate directions without altering spoken copy or model settings',async()=>{
 const sentences=[line('a'),line('a','Il contesto necessario.'),{...line('b','La verifica resta aperta.'),mood:'doubt' as const}],text=sentences.map(s=>s.text).join(' '),tags=newsroomAudioTags(sentences);
 let payload:Record<string,unknown>|undefined,calls=0;
 await assert.rejects(elevenLabsSpeechPcm({text,voiceId:'fixturevoice',model:'eleven_v4',language:'it',audioTags:tags,signal:AbortSignal.timeout(2000)},{apiKey:'fixture-only',fetcher:async(_url,init)=>{calls++;payload=JSON.parse(String(init?.body));return new Response('{}',{status:503});}}));
 assert.equal(calls,1);assert.equal(payload?.model_id,'eleven_v4');assert.equal(payload?.voice_settings,undefined);
 assert.equal(String(payload?.text).replace(/\[[a-z, -]+\] /gu,''),text);
 for(const t of tags)assert.ok(String(payload?.text).includes('['+t.tag+'] '));
});
