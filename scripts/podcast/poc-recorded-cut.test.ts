import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SPEECH_SAMPLE_RATE,type SpeechWord} from '@conclavia/avatar-kit/speech';
import {splitRecorded} from './poc-recorded-cut';

const words:SpeechWord[]=[{text:'Una',start:.1,end:.35},{text:'frase.',start:.4,end:.9},{text:'Altra',start:1.5,end:1.8},{text:'frase.',start:1.85,end:2.1}];
function recording(){const pcm=Buffer.alloc(Math.round(2.3*SPEECH_SAMPLE_RATE)*2);for(let n=0;n<pcm.length/2;n++){const at=n/SPEECH_SAMPLE_RATE;if(at<.9||at>1.5)pcm.writeInt16LE(Math.round(Math.sin(n*.19)*5000),n*2);}return pcm;}

test('the only combined source is split inside measured silence and preserves every recorded sample',()=>{
 const pcm=recording(),result=splitRecorded(pcm,words,['Una frase.','Altra frase.']);
 assert.deepEqual(Buffer.concat(result.clips.map(clip=>clip.pcm)),pcm);
 assert.ok(result.proof);assert.equal(result.proof.quiet.rms,0);assert.equal(result.proof.quiet.peak,0);
 assert.ok(result.clips[0].words.at(-1)!.end<result.proof.cutSample/SPEECH_SAMPLE_RATE);
 assert.ok(result.clips[1].words[0].start>0);
 assert.equal(result.clips[0].pcm.length+result.clips[1].pcm.length,pcm.length);
});

test('a nominal timestamp gap cannot authorize a cut through actual voice',()=>{
 const pcm=recording();for(let n=Math.round(.9*SPEECH_SAMPLE_RATE);n<Math.round(1.5*SPEECH_SAMPLE_RATE);n++)pcm.writeInt16LE(Math.round(Math.sin(n*.19)*5000),n*2);
 assert.throws(()=>splitRecorded(pcm,words,['Una frase.','Altra frase.']),/measured quiet/u);
});

test('a rewritten script or an unmeasured tiny gap never creates a synthetic source boundary',()=>{
 assert.throws(()=>splitRecorded(recording(),words,['Una frase diversa.','Altra frase.']),/exact native/u);
 const touching=words.map(word=>({...word}));touching[2].start=.91;
 assert.throws(()=>splitRecorded(recording(),touching,['Una frase.','Altra frase.']),/word gap/u);
});

test('a separately synthesized utterance keeps its entire PCM and original native times',()=>{
 const pcm=recording(),result=splitRecorded(pcm,words,['Una frase. Altra frase.']);
 assert.equal(result.clips.length,1);assert.equal(result.proof,undefined);assert.equal(result.clips[0].pcm,pcm);assert.equal(result.clips[0].words,words);
});
