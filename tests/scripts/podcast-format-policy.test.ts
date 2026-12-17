import assert from 'node:assert/strict';
import {test} from 'node:test';
import {STUDIO_FORMATS,applyPodcastFormat,matchesStudioFormat} from '../../src/lib/podcast/studio-formats';
import {bitcoinPodcastTemplate} from '../../src/lib/podcast/bitcoin-template';

test('every visual template retains a three-AI cast instead of reserving a fourth guest seat',()=>{
  const talk=bitcoinPodcastTemplate(),before=structuredClone(talk);
  for(const format of STUDIO_FORMATS){
    const settings=applyPodcastFormat(talk,format);
    assert.equal(settings.studioGuest,'hidden');
    for(const field of ['studioTheme','studioLayout'] as const)assert.equal(settings[field],format.selection[field]);
    assert.equal(settings.studioCast,format.id==='debate'?'contemporary':format.selection.studioCast);
    assert.ok(matchesStudioFormat(settings,format,talk.participants));
  }
  assert.deepEqual(talk,before);
});

test('the debate template keeps the selected articulated hosts without changing a legacy cast',()=>{
  const talk=bitcoinPodcastTemplate(),format=STUDIO_FORMATS.find(item=>item.id==='debate')!;
  talk.participants=talk.participants.slice(0,2);
  assert.equal(applyPodcastFormat(talk,format).studioCast,'contemporary');
  talk.participants[0]={...talk.participants[0],studioPortrait:undefined};
  assert.equal(applyPodcastFormat(talk,format).studioCast,'original');
});

test('automatic guest policy remains automatic for three AI; explicit reserve cannot become a fourth place',()=>{
  const original=bitcoinPodcastTemplate();
  for(const mode of ['auto','reserve'] as const){
    const talk={...original,settings:{...original.settings,studioGuest:mode}};
    for(const format of STUDIO_FORMATS.filter(item=>['interview','wellbeing'].includes(item.id)))assert.equal(applyPodcastFormat(talk,format).studioGuest,mode==='auto'?'auto':'hidden');
  }
});

test('two hosts and a real human retain the original template guest composition',()=>{
  const original=bitcoinPodcastTemplate(),talk={...original,participants:original.participants.map((person,index)=>index===2?{...person,kind:'human' as const}:person)};
  for(const format of STUDIO_FORMATS){
    const settings=applyPodcastFormat(talk,format);
    assert.equal(settings.studioGuest,format.selection.studioGuest);
    assert.ok(matchesStudioFormat(settings,format,talk.participants));
  }
});
