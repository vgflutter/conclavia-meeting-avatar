import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {test} from 'node:test';
import {scriptDigest} from '../../src/lib/tg/editorial';
import {maQuindiProduct,type MaQuindiDraft,type MaQuindiInput} from '../../src/lib/tg/ma-quindi-editorial';
import {runMaQuindi,type MaQuindiRuntime} from '../../src/lib/tg/ma-quindi';
import {freshnessFixture} from './freshness-fixture';
import {reviewFixture,scriptReviewFixture} from './fixtures';

for(const scenario of ['resolved','contradiction','interrupted','still-uncertain'] as const){
 test(`Ma quindi currentness ${scenario} preserves the approved draft and the existing media`,async t=>{
  const root=await mkdtemp(path.join(tmpdir(),'ma-quindi-currentness-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const date='2026-12-04',checkedAt=new Date(date+'T09:00:00Z'),now=new Date(date+'T10:01:00Z');
  const publicationKey='a'.repeat(64),daily={date,publicationKey};
  const {research,script,audit}=reviewFixture(checkedAt);
  assert.ok(research&&script&&audit);
  research.stories=research.stories.slice(0,1);
  const story=research.stories[0],source={date,publicationKey,storyId:story.id};
  script.sentences=script.sentences.filter(line=>line.storyId===story.id);
  const question='Qual è la nuova proposta per la biblioteca?';
  script.title=script.sentences[0].text=question;
  const input:MaQuindiInput={date,now:checkedAt,archives:[],previous:[]};
  const draft:MaQuindiDraft={state:'selected',question,topic:'Prestito',reason:'Spiega la proposta della biblioteca.',clipThrough:1,source,research,script};
  const scriptSha256=scriptDigest(script);
  const baseline={...audit,scriptSha256,freshness:freshnessFixture(research,script,checkedAt)};
  const reviews={scriptSha256,audit:baseline,scriptReview:scriptReviewFixture(maQuindiProduct,date,research,script,checkedAt)};
  const positive={...baseline,checkedAt:now.toISOString(),freshness:freshnessFixture(research,script,now)};
  const report=structuredClone(positive);
  report.passed=false;
  report.researchRequired=[story.id];
  const check=report.freshness.checks[0],latest=check.latest!;
  if(scenario==='contradiction'){
   check.status='stale';
   latest.status='superseded';
   latest.supersededText=script.sentences[1].text;
   latest.replacementText='La biblioteca ha comunicato un quadro diverso.';
   assert.ok(latest.webUrls.length);
  }else{
   check.status='unverifiable';
   latest.status='unverifiable';
  }
  report.issues=[scenario==='contradiction'?'Il nuovo riscontro contraddice il testo.':'La ricerca chiede un riscontro mirato sul servizio.'];
  report.freshness.passed=false;
  report.freshness.issues=report.issues;
  const directory=path.join(root,date),waiting={
   directory:path.join(root,'finished-media'),digest:'b'.repeat(64),status:{
    schema:1,kind:'ma-quindi',edition:'it',episodeId:'ma-quindi-it-'+date,date,dailyPublicationKey:publicationKey,state:'ready',
    publicationKey:'c'.repeat(64),releaseUrl:'https://daily.conclavia.me/fixture/release.json',
   },
  };
  await mkdir(directory);
  await Promise.all(Object.entries({identity:daily,announced:true,input,selection:draft,reviews,ready:waiting})
   .map(([name,value])=>writeFile(path.join(directory,name+'.json'),JSON.stringify(value))));
  const unexpected=async()=>assert.fail('The frozen inputs and media should be reused');
  const attempts:string[]=[],deliveries:string[]=[];
  let interrupted=false;
  const runtime:MaQuindiRuntime={root,origin:'https://daily.conclavia.me',clock:()=>now,input:unexpected,select:unexpected,review:unexpected,
   reviewCopy:unexpected,synthesize:unexpected,render:unexpected,inspect:unexpected,files:unexpected,
   async freshen(candidate,original,findings){
    assert.deepEqual(candidate,draft);
    assert.deepEqual(original,baseline);
    if(!findings){attempts.push('initial');return report;}
    attempts.push('targeted');
    assert.deepEqual(findings,report);
    assert.deepEqual(JSON.parse(await readFile(path.join(directory,'currentness-follow-up.json'),'utf8')),{initial:report});
    if(scenario==='interrupted'&&!interrupted){
     interrupted=true;
     throw Error('Interruzione prima dell’esito mirato');
    }
    return scenario==='still-uncertain'?report:positive;
   },
   async deliver(transfer){
    deliveries.push(transfer.status.state);
    if(transfer.status.state==='ready')assert.deepEqual(transfer,waiting);
    return transfer.status;
   },
  };
  if(scenario==='interrupted')await assert.rejects(runMaQuindi(daily,runtime),/Interruzione/u);
  const result=await runMaQuindi(daily,runtime);
  const released=scenario==='resolved'||scenario==='interrupted';
  assert.equal(result.state,released?'ready':'absent');
  assert.deepEqual(deliveries,[result.state]);
  assert.deepEqual(attempts,scenario==='contradiction'?['initial']:scenario==='interrupted'?['initial','targeted','targeted']:['initial','targeted']);
  const receipt=path.join(directory,'currentness-follow-up.json');
  if(scenario==='contradiction')await assert.rejects(readFile(receipt),{code:'ENOENT'});
  else assert.deepEqual(JSON.parse(await readFile(receipt,'utf8')),{initial:report,result:released?positive:report});
  await runMaQuindi(daily,runtime);
  assert.equal(deliveries.length,1);
 });
}
