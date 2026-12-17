import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {writeArtifact} from '../../src/lib/tg/artifacts';
import {completeCoverJob,coverInputsMatch,registeredCoverJobs,restoreCoverInputs,youtubeShortEditorial,excerptCaptions} from '../../src/lib/tg/daily-cover-artifacts';
import {dailyCoverInput,coverStories,dailyCoverFormats} from '../../src/lib/tg/daily-cover-renderer';
import type {TgManifest,TgScript} from '../../src/lib/tg/types';

test('excerpt captions keep official text and measured times, rejecting a clipped caption',()=>{
 const vtt='WEBVTT\n\n1\n00:00:10.500 --> 00:00:12.000\nUn fatto provvisorio.\n\n2\n00:00:12.300 --> 00:00:15.000\nResta da confermare.\n';
 const cut={storyId:'test',start:10,end:16};
 assert.equal(excerptCaptions(vtt,cut),'WEBVTT\n\n1\n00:00:00.500 --> 00:00:02.000\nUn fatto provvisorio.\n\n2\n00:00:02.300 --> 00:00:05.000\nResta da confermare.\n');
 assert.throws(()=>excerptCaptions(vtt,{...cut,start:11}),/interrompe/u);
});

const proof={
 date:'2026-11-20',fps:50,seconds:40,
 bookends:{openingSeconds:8.42},
 cues:[
  {storyId:'lead',start:11.36,end:18.14,text:'Il primo bilancio è ancora provvisorio.'},
  {storyId:'lead',start:18.22,end:21.5,text:'Il numero può cambiare.'},
  {storyId:'strike',start:22.4,end:37.2,text:'Lo sciopero riguarda il trasporto pubblico locale. Lo sciopero esclude aerei e treni.'},
 ],
} as TgManifest;
const approved={
 headlines:[{storyId:'lead',title:'Raid nella notte, bilancio ancora provvisorio'},
  {storyId:'strike',title:'Sciopero del trasporto locale, aerei e treni esclusi'}],
 cards:[{storyId:'strike',change:'Lo sciopero esclude aerei e treni.'}],
} as TgScript;

test('daily covers take the first approved story and retain its uncertainty',()=>{
 for(const kind of ['youtubeDaily','instagramDaily'] as const){
  const input=dailyCoverInput(kind,proof,approved);
  assert.equal(input.title,approved.headlines![0].title);
  assert.equal(input.date,'20 novembre 2026');
  assert.equal(input.storyId,'lead');
 }
 assert.equal(dailyCoverInput('youtubeDaily',proof,approved).frameAt,2.8);
 assert.equal(dailyCoverFormats.instagramDaily.height,1920);
 assert.equal(dailyCoverFormats.youtubeDaily.width,1280);
});

test('the highlight uses the exact supplied story and frames inside its selection',()=>{
 const selection={storyId:'strike',start:22.4,end:37.2};
 const input=dailyCoverInput('instagramHighlight',proof,approved,selection);
 assert.deepEqual(input.selection,selection);
 assert(input.frameAt>=selection.start&&input.frameAt<selection.end);
 assert.equal(input.title,'Lo sciopero esclude aerei e treni.');
 assert.equal(coverStories(proof,approved)[1].storyId,selection.storyId);
});

test('a consequence outside the excerpt stays out of the title, and other stories do not borrow the highlight',()=>{
 const selection={storyId:'strike',start:26,end:34};
 assert.equal(dailyCoverInput('instagramHighlight',proof,approved,selection).title,approved.headlines![1].title);
 assert.throws(()=>dailyCoverInput('instagramHighlight',proof,approved,{...selection,storyId:'lead'}),/Intervallo/);
 assert.throws(()=>dailyCoverInput('instagramHighlight',proof,approved),/servizio/);
 assert.throws(()=>dailyCoverInput('instagramDaily',proof,approved,selection),/servizio/);
});

test('highlights preserve the requested transition padding while excluding other narration',()=>{
 const selection={storyId:'strike',start:22.1,end:37.59};
 const input=dailyCoverInput('instagramHighlight',proof,approved,selection);
 assert.deepEqual(input.selection,selection);
 assert(input.frameAt>=22.4&&input.frameAt<37.2);
 const overlapping={...proof,cues:proof.cues.map((cue,i)=>i===1?{...cue,end:22.2}:cue)};
 assert.throws(()=>dailyCoverInput('instagramHighlight',overlapping,approved,selection),/Intervallo/);
 assert.throws(()=>dailyCoverInput('instagramHighlight',proof,approved,{...selection,end:37.71}),/Intervallo/);
});

test('a Short covering the whole service proposes only other approved and spoken stories',()=>{
 const publicationKey='a'.repeat(64);
 const script={...approved,sentences:proof.cues,headlines:[...approved.headlines!,{storyId:'unrecorded',title:'Servizio non montato'}]};
 const selection={storyId:'lead',start:11.36,end:21.5};
 assert.deepEqual(youtubeShortEditorial(proof,script,selection,publicationKey),{
  publicationKey,editionUrl:'https://daily.conclavia.me/edizioni/it/2026-11-20/',outsideCut:[],
  otherStories:[{storyId:'strike',title:'Sciopero del trasporto locale, aerei e treni esclusi',
   bridge:'Nel Daily trovi anche «Sciopero del trasporto locale, aerei e treni esclusi».'}],
 });
});

test('a Short gets whole approved passages outside the cut, excluding overlaps and unapproved wording',()=>{
 const provisional={...proof.cues[1],start:21.5,end:22.3,text:'Secondo la fonte, il dato è ancora provvisorio.'};
 const approvedScript={...approved,sentences:[...proof.cues,provisional]};
 const changed={...provisional,start:22.31,end:22.39,text:'Il dato è definitivo.'};
 const measured={...proof,cues:[...proof.cues.slice(0,2),provisional,changed,proof.cues[2]]};
 const selection={storyId:'lead',start:15,end:21.5};
 assert.deepEqual(youtubeShortEditorial(measured,approvedScript,selection,'a'.repeat(64)).outsideCut,
  [{text:provisional.text,start:provisional.start,end:provisional.end}]);
});

test('a missing cover marker is restored only from both hash-verified masters',async t=>{
 const root=await mkdtemp(path.join(tmpdir(),'cdaily-cover-queue-')),previous=process.env.TG_ARTIFACT_DIR;
 process.env.TG_ARTIFACT_DIR=root;
 t.after(async()=>{
  if(previous===undefined)delete process.env.TG_ARTIFACT_DIR;
  else process.env.TG_ARTIFACT_DIR=previous;
  await rm(root,{recursive:true,force:true});
 });
 const id='41234567890abcdef1234567';
 const assets=await Promise.all([writeArtifact(id,'portrait.mp4','portrait'),writeArtifact(id,'landscape.mp4','landscape')]);
 assert.deepEqual(await registeredCoverJobs(),[]);
 assert.equal(await restoreCoverInputs(id,assets),true);
 assert.equal(await coverInputsMatch(id,assets),true);
 assert.deepEqual(await registeredCoverJobs(),[id]);
 await completeCoverJob(id);
 await writeArtifact(id,'portrait.mp4','changed!');
 assert.equal(await restoreCoverInputs(id,assets),false);
 assert.deepEqual(await registeredCoverJobs(),[]);
});
