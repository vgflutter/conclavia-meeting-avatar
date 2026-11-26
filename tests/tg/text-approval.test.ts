import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import {createManualTextApproval,manualTextApprovalIsCurrent} from '../../src/lib/tg/text-approval';
import {scoredNarration} from '../../src/lib/tg/script-review';
import {dailyGreeting,dailyClosing,scriptDigest,scriptSchema} from '../../src/lib/tg/editorial';
import {editorialFixture} from './editorial-fixture';
import {scriptReviewFixture} from './fixtures';
import {produceTg,type TgProductionPorts} from '../../src/lib/tg/pipeline';
import {synthesize} from '../../src/lib/tg/media';
import {freshnessFixture} from './freshness-fixture';
import {tgSpeechPlan} from '../../src/lib/tg/speech-plan';
import {parseProduct} from '../../src/lib/tg/config';
import {auditIsBound,auditIsCurrent} from '../../src/lib/tg/review';
import {validateFreshness} from '../../src/lib/tg/freshness';
import type {TgJob,TgManifest,TgProduct,TgState} from '../../src/lib/tg/types';
const now=new Date('2026-10-25T09:00:00Z');
function receipt(job:TgJob){
 return {mode:'manual' as const,reviewer:'Synthetic user fixture',at:now.toISOString(),date:job.date,scriptSha256:scriptDigest(job.script!),scoreSha256:createHash('sha256').update(scoredNarration(job.script!).scoreMarkup).digest('hex')};
}
function harness(mode:TgProduct['textReviewMode']){
 const job=editorialFixture(now);job.product={...job.product,productionMode:'full',textReviewMode:mode,automatic:false};
 const template=structuredClone(job.audit!),assets=job.assets;job.audit=undefined;job.scriptReview=undefined;job.assets=[];
 const calls:string[]=[],states:TgState[]=[],exported:TgJob[]=[];
 const ports:TgProductionPorts={
  research:async()=>{assert.fail('No new research');},write:async()=>{assert.fail('No unexpected rewrite');},
  audit:async(research,script)=>{calls.push('A');return {...template,scriptSha256:scriptDigest(script),freshness:freshnessFixture(research,script,now)};},
  reviewScript:async(research,script)=>{calls.push('B');return scriptReviewFixture(job.product,job.date,research,script,now);},
  editorialReady:async draft=>{calls.push('export');exported.push(draft);},
  voiceConfigurationSha256:()=>'c'.repeat(64),
  voice:async(_research,script)=>{
   calls.push('voice');const step=192/(script.sentences.length-1);
   const manifest:TgManifest={version:1,product:job.product,date:job.date,seconds:200,stories:[],sources:[],speech:tgSpeechPlan(job.product),fps:50,voiceConfigSha256:'c'.repeat(64),lipSync:'word-anchored-estimate',openingPause:{atSeconds:6,addedSeconds:1.8,wordGapSeconds:2,quietRms:0,fadeSeconds:.006},
    cues:script.sentences.map((s,i)=>({...s,start:i?7+(i-1)*step:0,end:i?7+i*step-.1:5,alignment:'word',...(s.intent==='point-down'?{gestureAlignment:'word',gestureAccent:1}:{})}))};
   return manifest;
  },
  render:async manifest=>{calls.push('render');return assets.map(a=>a.name.endsWith('.mp4')?{...a,duration:manifest.seconds}:a);},
  now:()=>now,checkpoint:async state=>{states.push(state);},
 };
 return {job,ports,calls,states,exported};
}
test('manual text confirmation is tied to the exact words, moods, intentions and edition date',()=>{
 const job=editorialFixture(now);job.product.textReviewMode='manual';
 assert.equal(manualTextApprovalIsCurrent(job,now),false);
 job.textApproval={mode:'manual',reviewer:'Synthetic user fixture',at:now.toISOString(),date:job.date,scriptSha256:scriptDigest(job.script!),scoreSha256:createHash('sha256').update(scoredNarration(job.script!).scoreMarkup).digest('hex')};
 assert.equal(manualTextApprovalIsCurrent(job,now),true);
 for(const change of [()=>job.script!.sentences[1].text+=' Modifica.',()=>job.script!.sentences[1].mood='curiosity',()=>job.script!.sentences[1].intent='reflect']){
  const original=structuredClone(job.script);change();assert.equal(manualTextApprovalIsCurrent(job,now),false);job.script=original;
 }
 assert.equal(manualTextApprovalIsCurrent(job,new Date('2026-10-26T09:00:00Z')),false);
});
test('an AI-approved script in full mode still waits for the user and never calls media ports',async()=>{
 const job=editorialFixture(now);job.product={...job.product,productionMode:'full',textReviewMode:'manual'};
 job.scriptReview=scriptReviewFixture(job.product,job.date,job.research!,job.script!,now);const states:TgState[]=[];
 await produceTg(job,'',{research:async()=>job.research!,write:async()=>{assert.fail('No rewrite');},audit:async()=>job.audit!,reviewScript:async()=>job.scriptReview!,editorialReady:async()=>{},
  voice:async()=>{assert.fail('No TTS');},render:async()=>{assert.fail('No render');},now:()=>now,checkpoint:async s=>{states.push(s);}});
 assert.equal(states.at(-1),'editorial_ready');
 await assert.rejects(synthesize(job.id,job.product,job.date,job.research!,job.script!,AbortSignal.abort()),/OK manuale/u);
});
for(const mode of ['manual','ai',undefined] as const)test(`the review setting only adds the user gate after both AI checks: ${mode??'omitted'}`,async()=>{
 const h=harness(mode);await produceTg(h.job,'',h.ports);
 assert.deepEqual(h.calls,mode==='manual'?['A','B','export']:['A','B','export','voice','render']);
 assert.equal(h.states.at(-1),mode==='manual'?'editorial_ready':'needs_review');
});
for(const failed of ['A','B'] as const)test(`disabling manual review cannot bypass a negative AI ${failed} verdict`,async()=>{
 const h=harness('ai');h.job.editorialRepairs=1;
 if(failed==='A'){const audit=h.ports.audit;h.ports.audit=async(...args)=>({...await audit(...args),passed:false,issues:['Unsupported fixture claim']});}
 else{const review=h.ports.reviewScript;h.ports.reviewScript=async(...args)=>({...await review(...args),passed:false,issues:['Editorial fixture correction required']});}
 await produceTg(h.job,'',h.ports);assert.equal(h.states.at(-1),'blocked');
 assert.deepEqual(h.calls,failed==='A'?['A']:['A','B']);assert.equal(h.exported.length,0);
});
test('a current manual confirmation proceeds through the same checked media path',async()=>{
 const h=harness('manual');h.job.audit=await h.ports.audit(h.job.research!,h.job.script!);h.job.scriptReview=await h.ports.reviewScript(h.job.research!,h.job.script!);h.calls.length=0;
 h.job.textApproval=receipt(h.job);h.job.attempts=3;
 h.ports.audit=async()=>{assert.fail('Approved text must not restart A');};h.ports.reviewScript=async()=>{assert.fail('Approved text must not restart B');};
 await produceTg(h.job,'',h.ports);
 assert.deepEqual(h.calls,['export','voice','render']);assert.equal(h.states.at(-1),'needs_review');assert.equal(h.job.attempts,3);
});
test('rendering an exact manually approved snapshot does not renew or repeat expired A/B',async()=>{
 const h=harness('manual');h.job.audit=await h.ports.audit(h.job.research!,h.job.script!);h.job.scriptReview=await h.ports.reviewScript(h.job.research!,h.job.script!);h.calls.length=0;
 h.job.textApproval=receipt(h.job);h.job.attempts=3;
 const audit=structuredClone(h.job.audit),review=structuredClone(h.job.scriptReview);
 h.ports.now=()=>new Date(now.getTime()+2*3600000);
 h.ports.audit=async()=>{assert.fail('No repeated A during media');};h.ports.reviewScript=async()=>{assert.fail('No repeated B during media');};
 await produceTg(h.job,'',h.ports);
 assert.deepEqual(h.calls,['export','voice','render']);assert.equal(h.states.at(-1),'needs_review');
 assert.deepEqual(h.job.audit,audit);assert.deepEqual(h.job.scriptReview,review);assert.equal(h.job.attempts,3);
});
test('a duration rewrite asks again for manual confirmation before any second voice call',async()=>{
 const h=harness('manual');h.job.audit=await h.ports.audit(h.job.research!,h.job.script!);h.job.scriptReview=await h.ports.reviewScript(h.job.research!,h.job.script!);h.calls.length=0;h.job.textApproval=receipt(h.job);
 h.ports.voice=async()=>{h.calls.push('voice');throw Object.assign(new Error('Synthetic duration mismatch'),{ratio:1.2,actualSeconds:700});};
 h.ports.write=async()=>{h.calls.push('rewrite');const script=structuredClone(h.job.script!);script.sentences[1].text+=' Una correzione sintetica.';return script;};
 await produceTg(h.job,'',h.ports);
 assert.deepEqual(h.calls,['export','voice','rewrite','A','B','export']);assert.equal(h.states.at(-1),'editorial_ready');
 assert.equal(h.exported.at(-1)?.textApproval,undefined);assert.notEqual(scriptDigest(h.exported.at(-1)!.script!),h.job.textApproval.scriptSha256);
});
test('manual review does not change the writing format or accept unknown configuration values',()=>{
 const {job}=harness('manual');
 assert.deepEqual(scriptSchema(job.product,job.research!),scriptSchema({...job.product,textReviewMode:'ai'},job.research!));
 assert.deepEqual(scriptSchema(job.product,job.research!),scriptSchema({...job.product,textReviewMode:undefined},job.research!));
 for(const textReviewMode of ['manual','ai',undefined])assert.equal(parseProduct({...job.product,textReviewMode}).textReviewMode,textReviewMode);
 assert.throws(()=>parseProduct({...job.product,textReviewMode:'unknown'}));
});
test('reviewed bookends retain the approved copy, edition date and single comments pointer',()=>{
 const opening=dailyGreeting('it','2026-10-25','reviewed');
 assert.equal(opening,'Ciao, sono Alex. Questo è Conclavia Daily: le notizie del giorno, spiegate per capire cosa succede e perché ci riguarda. Oggi è il venticinque ottobre 2026.');
 const closing=dailyClosing('it','reviewed');assert.equal(closing.filter(s=>s.intent==='point-down').length,1);
 assert.deepEqual(closing.map(s=>s.text),['Quale notizia vorresti approfondire?','Scrivicelo nei commenti.','Trovi le fonti su daily.conclavia.me.','Grazie di essere stato con noi.']);
 assert.equal(closing.find(s=>s.intent==='point-down')?.gestureWord,'commenti');
});
test('only an explicit confirmation of current A/B, words and score creates a same-day text receipt',()=>{
 const at=new Date('2026-10-26T07:00:00Z'),job=editorialFixture(at);
 job.state='editorial_ready';job.product={...job.product,productionMode:'full',textReviewMode:'manual',productionTime:'07:30',publishTime:'08:15',timezone:'Europe/Rome'};
 job.scriptReview=scriptReviewFixture(job.product,job.date,job.research!,job.script!,at);
 const input={confirmed:true,reviewer:'Synthetic test reviewer',scriptSha256:scriptDigest(job.script!),reviewInputSha256:job.scriptReview.inputSha256};
 const approval=createManualTextApproval(job,input,at);
 assert.equal(manualTextApprovalIsCurrent({...job,textApproval:approval},at),true);
 for(const invalid of [{confirmed:false},{reviewer:''},{scriptSha256:'changed'},{reviewInputSha256:'changed'}])assert.throws(()=>createManualTextApproval(job,{...input,...invalid},at));
 assert.equal(createManualTextApproval(job,input,new Date('2026-10-26T08:00:00Z')).scriptSha256,input.scriptSha256);
 assert.equal(createManualTextApproval({...job,attempts:3},input,at).scriptSha256,input.scriptSha256);
 assert.throws(()=>createManualTextApproval({...job,scriptReview:undefined},input,at),/controlli AI/u);
 assert.throws(()=>createManualTextApproval({...job,audit:{...job.audit!,passed:false}},input,at),/controlli AI/u);
 assert.throws(()=>createManualTextApproval({...job,product:{...job.product,productionMode:'editorial'}},input,at),/non attende/u);
});
test('09:12 completed A/B remain approvable after 09:17; expired receipts cannot support a NEW check',()=>{
 const at=new Date('2026-10-30T08:12:00Z'),later=new Date('2026-10-30T09:00:00Z'),job=editorialFixture(at);
 job.state='editorial_ready';job.attempts=3;job.assets=[];
 job.product={...job.product,productionMode:'full',textReviewMode:'manual',productionTime:'06:45',publishTime:'08:15',timezone:'Europe/Rome'};
 job.scriptReview=scriptReviewFixture(job.product,job.date,job.research!,job.script!,at);
 const f=job.audit!.freshness!;f.evidenceRetrievedAt=Object.fromEntries(job.research!.stories.map(s=>[s.id,at.toISOString()]));
 const original=structuredClone({audit:job.audit,B:job.scriptReview});
 assert.equal(auditIsCurrent(job,later),false);assert.equal(auditIsBound(job,later),true);
 const input={confirmed:true,reviewer:'Synthetic delayed user',scriptSha256:scriptDigest(job.script!),reviewInputSha256:job.scriptReview.inputSha256};
 const approval=createManualTextApproval(job,input,later);assert.equal(approval.at,later.toISOString());
 assert.deepEqual({audit:job.audit,B:job.scriptReview},original);
 const checks=Object.fromEntries(f.checks.map(c=>[c.storyId,c])),web=Object.fromEntries(f.checks.map(c=>[c.storyId,c.webUrls]));
 const newReview=validateFreshness({checks},job.research!,job.script!,[],web,later,f.evidenceCheckedAt,f.evidenceRetrievedAt);
 assert.equal(newReview.passed,false);assert.ok(newReview.issues.includes('Ricerca degli aggiornamenti non contemporanea alla verifica'));
 for(const mutate of [
  (j:TgJob)=>{j.script!.sentences[1].text+=' Un fatto nuovo.';},
  (j:TgJob)=>{j.scriptReview=undefined;},
  (j:TgJob)=>{j.audit!.passed=false;},
  (j:TgJob)=>{j.issues=['Contraddizione fattuale sostanziale documentata'];},
  (j:TgJob)=>{const t=new Date(at.getTime()-6*60000).toISOString();j.audit!.freshness!.evidenceCheckedAt=t;j.audit!.freshness!.evidenceRetrievedAt=Object.fromEntries(j.research!.stories.map(s=>[s.id,t]));},
 ]){const invalid=structuredClone(job);mutate(invalid);assert.equal(auditIsBound(invalid,later),false);assert.throws(()=>createManualTextApproval(invalid,input,later));}
});
test('fresh A/B allow explicit approval after the new-edition cutoff with exhausted editorial attempts',()=>{
 const at=new Date('2026-10-26T09:00:00Z'),job=editorialFixture(at);
 job.state='editorial_ready';job.product={...job.product,productionMode:'full',textReviewMode:'manual',productionTime:'06:45',publishTime:'08:15',timezone:'Europe/Rome'};
 job.scriptReview=scriptReviewFixture(job.product,job.date,job.research!,job.script!,at);
 const input={confirmed:true,reviewer:'Synthetic test reviewer',scriptSha256:scriptDigest(job.script!),reviewInputSha256:job.scriptReview.inputSha256};
 assert.equal(createManualTextApproval(job,input,at).scriptSha256,input.scriptSha256);
 assert.equal(createManualTextApproval({...job,attempts:3},input,at).scriptSha256,input.scriptSha256);
});
