import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {test} from 'node:test';
import {publicationCopy} from '../../src/lib/tg/presentation';
import {captionsVtt,measuredCaptionCues,inspectCaptionText} from '../../src/lib/tg/timeline';
import {dailyEditorialQualityEnabled} from '../../src/lib/tg/narrative-policy';
import {FINAL_REVIEW_CHECKS,validateFinalReview,finalReviewInputDigest,finalReviewIsBound} from '../../src/lib/tg/final-review-policy';
import {reviewFinalVideo} from '../../src/lib/tg/final-review';
import {publicSiteEdition} from '../../src/lib/tg/site-publication';
import {reviewFixture,scriptReviewFixture} from './fixtures';
import {freshnessFixture} from './freshness-fixture';
import {scriptDigest} from '../../src/lib/tg/editorial';
import {applyNarrativeRevision,narrativeRevisionRequest} from '../../src/lib/tg/narrative-revision';
import {withProviderTelemetry,type ProviderObservation} from '../../src/lib/podcast/provider-telemetry';
import {dailyOpenAiRetry} from '../../src/lib/tg/technical-retry';
import type {TgCaptionEvidence,TgJob,TgManifest,TgPlatform,TgFinalAssessment} from '../../src/lib/tg/types';
import type {SpeechWord} from '@conclavia/avatar-kit/speech';

type Case={provenance:string;job:TgJob;manifest:TgManifest;words:SpeechWord[];timingSources:string[];legacyCaptionSha256:string;legacyPosts:{platform:TgPlatform;sha256:string}[];originalScript?:TgJob['script'];preservation?:{substantialOmissions:unknown[]};finalReview?:{checks:Record<string,boolean>;issues:string[]}};
const fixture=JSON.parse(readFileSync(new URL('./fixtures/editorial-quality-real-20261111.json',import.meta.url),'utf8')) as {cases:Case[]};
const sha=(text:string)=>createHash('sha256').update(text).digest('hex');
const flatten=(text:string)=>text.replace(/\s+/gu,' ').trim();
const future=(c:Case)=>({...structuredClone(c.job),date:'2026-11-12'});
function positive(){const assessments={} as Record<typeof FINAL_REVIEW_CHECKS[number],TgFinalAssessment>;for(const k of FINAL_REVIEW_CHECKS)assessments[k]={status:'passed',findings:[]};return {assessments};}

for(const c of fixture.cases){
 test(`real ${c.provenance}: archived captions and every social copy remain byte-identical`,()=>{
  assert.equal(dailyEditorialQualityEnabled(c.job.product,c.job.date),false);
  assert.equal(sha(captionsVtt(c.manifest)),c.legacyCaptionSha256);
  for(const post of c.legacyPosts??[]){const actual=publicationCopy(c.job,post.platform);assert.equal(sha(actual.title+'\n'+actual.description),post.sha256);}
 });
 test(`real ${c.provenance}: measured subtitles retain every word, number and negation in short synchronized blocks`,()=>{
  const before=JSON.stringify(c),blocks=measuredCaptionCues(c.manifest,c.words);
  assert.equal(flatten(blocks.map(b=>b.text).join(' ')),flatten(c.manifest.cues.map(b=>b.text).join(' ')));
  assert.ok(blocks.length>c.manifest.cues.length);
  for(const [i,b]of blocks.entries()){
   assert.ok(b.text.split('\n').length<=2&&b.text.split('\n').every(l=>l.length<=42));
   assert.ok(b.end>b.start&&b.start>=0&&b.end<=c.manifest.seconds+.02);
   assert.ok(c.words.some(w=>w.start===b.start),'A measured start, not a proportional estimate');
   assert.ok(c.words.some(w=>w.end===b.end)||blocks[i+1]?.start===b.end);
   if(i)assert.ok(b.start>=blocks[i-1].end);
   assert.ok(c.manifest.cues.some(p=>b.start>=p.start-.03&&b.end<=p.end+.03),'No subtitle crosses a narrative passage');
  }
  const m={...c.manifest,date:'2026-11-12'},vtt=captionsVtt(m,c.words),proof=inspectCaptionText(m,c.words,vtt);
  assert.equal(proof.textVerified,true);assert.equal(proof.timingVerified,true);assert.equal(proof.words,flatten(c.manifest.cues.map(b=>b.text).join(' ')).split(' ').length);
  assert.equal(JSON.stringify(c),before,'Read-only historical material');
 });
 test(`real ${c.provenance}: future publication uses an audited leading fact and separates the source directory`,()=>{
  const job=future(c);job.product.siteFirst=true;job.script!.headlines?.reverse();
  const id=job.script!.sentences.find(s=>!['intro','outro'].includes(s.storyId))!.storyId,lead=job.script!.headlines!.find(h=>h.storyId===id)!.title;
  for(const platform of job.product.platforms){
   const copy=publicationCopy(job,platform);assert.ok(copy.title.startsWith(lead));assert.ok(copy.description.includes(job.script!.description));
   assert.ok(copy.description.includes(`/edizioni/${job.edition}/${job.date}/`));
   assert.ok(copy.description.length<=(['instagram','tiktok'].includes(platform)?2200:4800));
   for(const source of job.research!.sources)assert.ok(!copy.description.includes(source.url),'Full source metadata stays on the edition page');
  }
 });
}

test('recorded revisions across different topics preserve working passages and the existing immutable editorial contract',()=>{
 for(const c of fixture.cases.filter(c=>c.originalScript)){
  const original=c.originalScript!,request=narrativeRevisionRequest(c.job.product,c.job.research!,original),ids=new Set(c.job.research!.stories.map(s=>s.id));
  const raw={passages:Object.fromEntries(c.job.script!.sentences.flatMap((s,i)=>ids.has(s.storyId)?[[`sentence_${i}`,s.text]]:[]))};
  const copy=applyNarrativeRevision(raw,c.job.product,c.job.research!,original);
  assert.equal(scriptDigest(copy),scriptDigest(c.job.script!),'Replay of an observed output, not a new quality verdict');
  assert.deepEqual(c.preservation?.substantialOmissions,[]);
  assert.ok(original.sentences.some((s,i)=>ids.has(s.storyId)&&s.text===copy.sentences[i].text),'Already working text can remain unchanged');
  const unchanged=applyNarrativeRevision({passages:Object.fromEntries(original.sentences.flatMap((s,i)=>ids.has(s.storyId)?[[`sentence_${i}`,s.text]]:[]))},c.job.product,c.job.research!,original);
  assert.equal(scriptDigest(unchanged),scriptDigest(original),'No minimum editing percentage');
  assert.equal(request.schemaName,'tg_narrative_revision');assert.equal(request.maxOutputTokens,12000);
 }
});

test('long publication summaries fall back to a complete audited fact, without cutting a qualification or inventing a teaser',()=>{
 const job=future(fixture.cases.at(-1)!);job.product.siteFirst=true;
 const id=job.script!.sentences.find(s=>!['intro','outro'].includes(s.storyId))!.storyId,lead=job.script!.headlines!.find(h=>h.storyId===id)!.title;
 job.script!.description='Un testo troppo lungo, con una condizione che non deve essere tagliata. '.repeat(100);
 for(const platform of ['instagram','youtube'] as const){const copy=publicationCopy(job,platform);assert.ok(copy.description.includes(lead));assert.ok(!copy.description.includes('Un testo troppo lungo'));}
 job.product.siteFirst=false;assert.match(publicationCopy(job,'youtube').description,/Fonti:\n/u,'Do not promise a nonexistent edition source page');
});

test('the future edition page retains every spoken source and uses the same verified leading title as its social copy',()=>{
 const c=fixture.cases.at(-1)!,job=future(c);job.manifest={...structuredClone(c.manifest),date:job.date};job.assets=reviewFixture().assets;
 job.review={decision:'approved',reviewer:'synthetic test object only',at:'2026-11-12T07:00:00Z',note:'No publication or database call',checks:{},bundleSha256:'a'.repeat(64)};
 job.publicationPlan={platforms:[],scheduledAt:'2026-11-12T07:00:00Z'};
 const page=publicSiteEdition(job,'2026-11-12T07:00:00Z');
 assert.equal(page.title,publicationCopy(job,'youtube').title);
 const spoken=new Set(job.script!.sentences.flatMap(s=>s.sourceIds));
 assert.deepEqual(page.sources.map(s=>s.url),job.research!.sources.filter(s=>spoken.has(s.id)).map(s=>s.url));
 assert.equal(page.transcript,job.script!.sentences.map(s=>s.text).join('\n\n'));
});

test('missing, changed, added words, altered values and shifted or absent timing never pass subtitle validation',()=>{
 const c=fixture.cases.at(-1)!,m={...c.manifest,date:'2026-11-12'},vtt=captionsVtt(m,c.words);
 const mutations=[c.words.slice(1),[...c.words,{text:'davvero',start:m.seconds-.01,end:m.seconds}],c.words.map((w,i)=>i===0?{...w,text:'No'}:w),c.words.map(w=>({...w,start:w.start+.5,end:w.end+.5})),c.words.map((w,i)=>i===0?{...w,start:NaN}:w)];
 for(const words of mutations)assert.throws(()=>measuredCaptionCues(m,words),/misurate|allineati/u);
 assert.throws(()=>captionsVtt(m),/Tempi delle parole/u);
 for(const text of [vtt.replace('58,9','589'),vtt.replace(/00:00:00\.\d{3}/u,'00:00:09.000'),vtt.replace('Ciao,','Ciao, davvero')])assert.throws(()=>inspectCaptionText(m,c.words,text),/diversi/u);
});

test('a short last word is grouped with its measured phrase while older sidecars remain verifiable',()=>{
 const c=fixture.cases.at(-1)!;
 const words=[
  {text:'Il',start:0,end:.18},{text:'Guardian',start:.2,end:.6},{text:'ha',start:.62,end:.72},
  {text:'raccolto',start:.76,end:1.04},{text:'a',start:1.06,end:1.14},
  {text:'Narva',start:1.16,end:1.46},{text:'le',start:1.5,end:1.64},
  {text:'preoccupazioni',start:1.68,end:2.28},{text:'di',start:2.32,end:2.46},{text:'residenti',start:2.5,end:2.88},
  {text:'con',start:2.9,end:3.02},{text:'parenti',start:3.12,end:3.52},{text:'in',start:3.56,end:3.76},
  {text:'Russia.',start:4.2,end:4.68},
 ];
 const text=words.map(word=>word.text).join(' '),m={...c.manifest,date:'2026-12-02',cues:[{...c.manifest.cues[0],start:0,end:4.68,text}]};
 const blocks=measuredCaptionCues(m,words);
 assert.deepEqual(blocks.at(-1),{start:3.12,end:4.68,text:'parenti in Russia.'});
 assert.equal(flatten(blocks.map(block=>block.text).join(' ')),text);
 assert.ok(blocks.every(block=>block.text.split('\n').every(line=>line.length<=42)));
 const old='WEBVTT\n\n1\n00:00:00.000 --> 00:00:03.760\nIl Guardian ha raccolto a Narva le\npreoccupazioni di residenti con parenti in\n\n2\n00:00:04.200 --> 00:00:04.680\nRussia.\n';
 assert.equal(inspectCaptionText(m,words,old).words,words.length);
});

test('3 December regression groups a 390 ms comparison with the measured amount',()=>{
 const words=[
  {text:'milioni',start:0,end:.88},{text:'di',start:.96,end:1.04},{text:'clienti,',start:1.28,end:1.96},
  {text:'la',start:2,end:2.08},{text:'spesa',start:2.16,end:2.4},{text:'dell’utente',start:2.427,end:2.88},
  {text:'tipo',start:3.04,end:3.2},{text:'è',start:3.36,end:3.387},{text:'aumentata',start:3.413,end:3.92},
  {text:'dell’1,2%',start:3.96,end:4.8},{text:'rispetto',start:4.84,end:6},{text:'a',start:6.08,end:6.16},{text:'ottobre.',start:6.24,end:6.47},
 ];
 const base=fixture.cases.at(-1)!.manifest,text=words.map(w=>w.text).join(' ');
 const manifest={...base,date:'2026-12-03',cues:[{...base.cues[0],text,start:0,end:6.47}]};
 const archived={...manifest,date:'2026-12-02'};
 assert.deepEqual(measuredCaptionCues(archived,words).at(-1),{start:6.08,end:6.47,text:'a ottobre.'});
 const blocks=measuredCaptionCues(manifest,words),vtt=captionsVtt(manifest,words);
 assert.deepEqual(blocks.at(-1),{start:3.96,end:6.47,text:'dell’1,2% rispetto a ottobre.'});
 assert.equal(flatten(blocks.map(block=>block.text).join(' ')),text);
 assert.equal(inspectCaptionText(manifest,words,vtt).measuredAnchors,words.length);
 assert.equal(inspectCaptionText(manifest,words,captionsVtt(archived,words)).timingVerified,true);
});

test('caption encoding preserves comparison signs and never truncates an indivisible name',()=>{
 const original=fixture.cases[0].manifest,text='Il valore è < 3% e > 1% & resta una stima.';
 const words=text.split(' ').map((text,i)=>({text,start:i*.3,end:i*.3+.25})),m={...original,date:'2026-11-12',seconds:20,cues:[{...original.cues[0],text,start:0,end:words.at(-1)!.end}]};
 const vtt=captionsVtt(m,words);assert.match(vtt,/&lt;/u);assert.match(vtt,/&gt;/u);assert.match(vtt,/&amp;/u);assert.equal(inspectCaptionText(m,words,vtt).textVerified,true);
 const long='x'.repeat(43);assert.throws(()=>measuredCaptionCues({...m,cues:[{...m.cues[0],text:long,end:1}]},[{text:long,start:0,end:1}]),/nessun taglio/u);
});

test('structured final assessments cannot hide a substantive or inconclusive finding behind a positive flag',()=>{
 const real=fixture.cases.find(c=>c.finalReview)!.finalReview!;
 assert.equal(real.checks.captions,true);assert.ok(real.issues.some(i=>/sottotitoli/u.test(i)),'The real report contained this contradiction');
 const raw=positive();raw.assessments.captions.findings=[real.issues.find(i=>/sottotitoli/u.test(i))!];
 const result=validateFinalReview(raw,true);assert.equal(result.passed,false);assert.equal(result.checks.captions,false);assert.equal(result.assessments!.captions.status,'inconclusive');assert.equal(result.assessments!.captions.reportedStatus,'passed');assert.ok(result.issues.length);
 assert.equal(validateFinalReview(positive(),true).passed,true);
 for(const k of FINAL_REVIEW_CHECKS){const negative=positive();negative.assessments[k]={status:'failed',findings:[]};const report=validateFinalReview(negative,true);assert.equal(report.checks[k],false);assert.ok(report.issues.length);}
 assert.throws(()=>validateFinalReview({...positive(),summary:'Everything passes'},true),/non valido/u,'No second unbound verdict in prose');
});

test('legacy final-review input digests remain identical; new contracts bind the actual public copy too',()=>{
 for(const c of fixture.cases){const job=c.job;const expected=sha(JSON.stringify({version:1,product:job.product,date:job.date,script:job.script,audit:job.audit,scriptReview:job.scriptReview,manifest:job.manifest,assets:[...(job.assets??[])].sort((a,b)=>a.name.localeCompare(b.name))}));assert.equal(finalReviewInputDigest({...job,assets:job.assets??[]}),expected);}
 const job=future(fixture.cases.at(-1)!);job.assets=[];
 const expected=sha(JSON.stringify({version:1,product:job.product,date:job.date,script:job.script,audit:job.audit,scriptReview:job.scriptReview,manifest:job.manifest,assets:[],reviewContract:'listening-v1',publication:job.product.platforms.map(platform=>({platform,...publicationCopy(job,platform)}))}));assert.equal(finalReviewInputDigest(job),expected);
});

test('the final reviewer receives complete caption evidence and only rechecks a caption-only inconclusive result once',async t=>{
 const now=new Date('2026-11-12T07:00:00Z');t.mock.timers.enable({apis:['Date'],now:now.getTime()});
 const c=fixture.cases.at(-1)!,job=reviewFixture(now);job.product={...c.job.product,automatic:true,siteFirst:true,publicationDriver:'chatgpt-work'};job.script=structuredClone(c.job.script);job.research=structuredClone(c.job.research);job.research!.stories=job.research!.stories.map(s=>({...s,sourceIds:s.sourceIds.slice(0,8)}));
 job.research!.stories[0].whyItMatters='Conseguenza pubblica attestata nella prova.';
 job.audit!.scriptSha256=scriptDigest(job.script!);job.audit!.freshness=freshnessFixture(job.research!,job.script!,now);job.scriptReview=scriptReviewFixture(job.product,job.date,job.research!,job.script!,now);
 job.manifest={...structuredClone(c.manifest),date:job.date,product:job.product};
 job.manifest.stories=job.research!.stories;
 const captionVtt=captionsVtt(job.manifest,c.words);
 job.assets.find(a=>a.name==='captions.vtt')!.sha256=sha(captionVtt);
 const captions:TgCaptionEvidence={...inspectCaptionText(job.manifest,c.words,captionVtt),timingSha256:'d'.repeat(64),vttSha256:sha(captionVtt),timingSources:c.timingSources};
 const checked={captions,captionVtt,media:(['landscape','portrait'] as const).map(format=>({format,width:format==='landscape'?1920:1080,height:format==='landscape'?1080:1920,seconds:job.manifest!.seconds,fps:50,rms:.1,peak:.8,clippedRatio:0,leadingSilence:.1,trailingSilence:2,audioSha256:'e'.repeat(64)})),frames:(['landscape','portrait'] as const).flatMap(format=>[1,90,170].map(at=>({format,at,data:'synthetic-test-frame'})))};
 const env={TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',TG_AUTOMATIC_REVIEW_ENABLED:'true',OPENAI_API_KEY:'synthetic-test-only'},old=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));Object.assign(process.env,env);t.after(()=>{for(const[k,v]of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;});
 let calls=0;const ports={inspect:async()=>checked,fetch:async(_input:unknown,init?:RequestInit)=>{
  calls++;const body=JSON.parse(String(init?.body)),material=JSON.parse(body.input[0].content[0].text);assert.deepEqual(material.captions,captions);assert.equal(body.max_output_tokens,3000);assert.equal(body.store,false);assert.match(body.instructions,/sidecar WebVTT/u);assert.match(body.instructions,/explicit unjustified guarantees/u);assert.match(body.instructions,/not hypothetical implications/u);assert.ok(body.text.format.schema.properties.assessments);
  assert.equal(material.captionVtt,captionVtt);
  assert.deepEqual(material.openingPause,job.manifest!.openingPause);
  assert.equal(material.editorialSelection[0].whyItMatters,job.research!.stories[0].whyItMatters);
  return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify(positive())}]}]});}};
 const report=await reviewFinalVideo(job,new AbortController().signal,ports);assert.equal(calls,1);assert.equal(report.passed,true);assert.equal(finalReviewIsBound({...job,finalReview:report},now),true);
 assert.equal(finalReviewIsBound({...job,finalReview:{...report,captions:undefined}},now),false);
 assert.equal(finalReviewIsBound({...job,finalReview:{...report,media:report.media.map((m,i)=>i?{...m,audioSha256:'f'.repeat(64)}:m)}},now),false);
 await assert.rejects(reviewFinalVideo(job,new AbortController().signal,{...ports,inspect:async()=>({...checked,captions:undefined})}),/Prova di fedeltà/u);assert.equal(calls,1);
 for(const change of [{measuredAnchors:0},{maxLines:3},{timingSources:['estimated']},{vttSha256:'f'.repeat(64)},{words:captions.words-1}])await assert.rejects(reviewFinalVideo(job,new AbortController().signal,{...ports,inspect:async()=>({...checked,captions:{...captions,...change}})}),/Prova di fedeltà/u);
 await assert.rejects(reviewFinalVideo(job,new AbortController().signal,{...ports,inspect:async()=>({...checked,captionVtt:captionVtt+'changed'})}),/Prova di fedeltà/u);
 assert.equal(calls,1,'Invalid local evidence stops before a paid review');
 const inconclusive=positive();
 inconclusive.assessments.captions={status:'inconclusive',findings:['Manca il testo integrale dei sottotitoli.']};
 const failedCaptions=positive();
 failedCaptions.assessments.captions={status:'failed',findings:['Il testo del sottotitolo contiene un importo errato.']};
 const paired=structuredClone(inconclusive);
 paired.assessments.publication={status:'failed',findings:['Il riepilogo è fuorviante.']};
 for(const {replies,passed} of [
  {replies:[inconclusive,positive()],passed:true},
  {replies:[inconclusive,inconclusive],passed:false},
  {replies:[failedCaptions],passed:false},
  {replies:[paired],passed:false},
 ]){
  const requests:{input:unknown;instructions:string}[]=[];
  let inspections=0;
  const result=await reviewFinalVideo(job,new AbortController().signal,{
   inspect:async()=>{inspections++;return checked;},
   fetch:async(_input,init)=>{
    requests.push(JSON.parse(String(init?.body)));
    const reply=replies[requests.length-1];
    assert.ok(reply,'Review must not make any additional semantic requests');
    return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify(reply)}]}]});
   }
  });
  assert.equal(inspections,1);
  assert.equal(requests.length,replies.length);
  assert.equal(result.passed,passed);
  if(requests.length===2){
   assert.deepEqual(requests[0].input,requests[1].input);
   assert.match(requests[1].instructions,/Recheck the complete captionVtt/u);
  }
 }
 await t.test('malformed provider replies retry the frozen request before using a genuine negative verdict',async()=>{
  const events:ProviderObservation[]=[],requests:string[]=[];
  let inspections=0,clock=now.getTime();
  const retry=dailyOpenAiRetry(undefined,async()=>{},{now:()=>clock,wait:async ms=>{clock+=ms;}});
  const report=await withProviderTelemetry(async event=>{events.push(event);},()=>reviewFinalVideo(job,new AbortController().signal,{
   inspect:async()=>{inspections++;return checked;},
   fetch:async(_input,init)=>{
    requests.push(String(init?.body));
    if(requests.length===1)return new Response('{"status":');
    const text=['{','{}',JSON.stringify(failedCaptions)][requests.length-2];
    assert.ok(text,'A genuine negative verdict must not be retried');
    return Response.json({status:'completed',usage:{input_tokens:710,output_tokens:20},output:[{content:[{type:'output_text',text}]}]});
   }
  }),undefined,undefined,retry);
  assert.equal(report.passed,false);
  assert.match(report.issues.join(' '),/importo errato/u);
  assert.equal(inspections,1);
  assert.equal(requests.length,4);
  assert.equal(new Set(requests).size,1);
  assert.deepEqual(events.map(({ok,providerCode,inputTokens})=>[ok,providerCode,inputTokens]),[
   [false,'invalid_structured_output',undefined],[false,'invalid_structured_output',710],
   [false,'invalid_structured_output',710],[true,undefined,710],
  ]);
 });
 await t.test('explicit refusals and content-filtered replies do not retry',async()=>{
  const retry=dailyOpenAiRetry(undefined,async()=>assert.fail('Explicit provider stop must not retry'));
  for(const payload of [
   {status:'completed',output:[{content:[{type:'refusal'}]}]},
   {status:'incomplete',incomplete_details:{reason:'content_filter'},output:[]},
  ]){
   let sent=0;
   await assert.rejects(withProviderTelemetry(async()=>{},()=>reviewFinalVideo(job,new AbortController().signal,{
    inspect:async()=>checked,
    fetch:async()=>{sent++;return Response.json(payload);},
   }),undefined,undefined,retry));
   assert.equal(sent,1);
  }
 });
});
