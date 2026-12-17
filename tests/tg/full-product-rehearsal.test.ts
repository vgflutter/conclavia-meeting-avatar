import {webEvidenceFixtureText} from './fixtures';
import {factReferenceField} from './fixtures';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
import {runProductionJob} from '../../src/lib/tg/production-runner';
import {agentDecision,parseAgentSchedule} from '../../src/lib/tg/agent-schedule';
import {createManualTextApproval} from '../../src/lib/tg/text-approval';
import {scriptDigest,sentenceDigest,auditTargets,validateAudit} from '../../src/lib/tg/editorial';
import {validateScriptReview,scriptReviewIsCurrent} from '../../src/lib/tg/script-review';
import {TG_FEEDS} from '../../src/lib/tg/sources';
import {tgSpeechPlan} from '../../src/lib/tg/speech-plan';
import {macProductionStage} from '../../src/lib/tg/mac-production-stage';
import {editorialCostEstimate} from '../../src/lib/tg/consumption';
import type {TgJob,TgManifest,TgScript,TgStory,TgSource} from '../../src/lib/tg/types';
const base=JSON.parse(readFileSync(new URL('./fixtures/budget-partial-b-20261029.json',import.meta.url),'utf8')).job as TgJob;
const delta=JSON.parse(readFileSync(new URL('./fixtures/detail-resolution-20261029.json',import.meta.url),'utf8'));
const retained=JSON.parse(readFileSync(new URL('./fixtures/complete-recovery-dossier-20261029.json',import.meta.url),'utf8'));
const at=new Date('2026-10-30T05:45:00Z');
const body=(data:unknown)=>Response.json({status:'completed',model:'gpt-5.4-mini-2026-03-17',usage:{input_tokens:100,output_tokens:50},output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(data)}]}]});
function xml(s:string){return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}

test('06:45 offline rehearsal: RSS → selection/dossier → writer/save → independent A/B → local repair → manual text gate → shared audio/two video ports → private media review',async t=>{
 const root=await mkdtemp(path.join(tmpdir(),'cdaily-oct30-full-')),historical=JSON.stringify(base),job=structuredClone(base);
 const names=['TG_AI_ENABLED','PODCAST_AI_ENABLED','OPENAI_API_KEY','PODCAST_OPENAI_MODEL','TG_RESEARCH_MODEL','TG_ARTIFACT_DIR','TG_EDITORIAL_ADDITIONAL_USD_LIMIT','TG_RESEARCH_TRACE_DIR'],old=names.map(k=>process.env[k]);
 Object.assign(process.env,{TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-no-network',PODCAST_OPENAI_MODEL:'gpt-5.4-mini',TG_RESEARCH_MODEL:'gpt-5.4-mini',TG_ARTIFACT_DIR:root});delete process.env.TG_EDITORIAL_ADDITIONAL_USD_LIMIT;delete process.env.TG_RESEARCH_TRACE_DIR;
 t.after(async()=>{names.forEach((k,i)=>old[i]===undefined?delete process.env[k]:process.env[k]=old[i]);await rm(root,{recursive:true,force:true});});
 t.mock.timers.enable({apis:['Date'],now:at.getTime()});
 const shift=at.getTime()-Date.parse(delta.provenance.referenceTime);
 const original={...structuredClone(base),...structuredClone(delta.jobDelta)} as TgJob;
 const sources=original.research!.sources.map(s=>({...s,publishedAt:new Date(Date.parse(s.publishedAt)+shift).toISOString()}));
 const originalById=new Map(original.research!.stories.map(s=>[s.id,s]));
 job.id=randomBytes(12).toString('hex');job.date='2026-10-30';job.state='queued';job.attempts=1;job.editorialRepairs=0;job.events=[];job.issues=[];job.assets=[];job.deliveries=[];
 const plan=parseAgentSchedule(JSON.parse(readFileSync('config/tg/daily-agent.json','utf8')));delete plan.product.editorialMode;job.product={...plan.product}; // Explicit legacy AI-review rehearsal.
 for(const key of ['research','script','audit','scriptReview','manifest','textApproval','review','approvedAt','publicationPlan','finalReview','editorialRecovery','coverageRecovery','technicalFailure'] as const)delete job[key];
 assert.equal(agentDecision(plan,at).due,true);assert.equal(macProductionStage(job.product,undefined,at),'editorial');
 let selected=0,written=0,patched=false,patches=0,voices=0,renders=0,finalReviews=0,rss=0;const counts:Record<string,number>={},hashes={A:[] as string[],B:[] as string[]};
 const known=new Map<string,{story:TgStory;urls:string[]}>();
 const extract=(input:string,tag:string)=>JSON.parse(input.split(`<untrusted_${tag}>`)[1].split(`</untrusted_${tag}>`)[0]);
 t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
  const u=String(url);
  if(u!=='https://api.openai.com/v1/responses'){
   const feed=TG_FEEDS.find(f=>f.url===u);assert.ok(feed,'No unmocked web/DB/provider call permitted');rss++;
   const entries=sources.filter(s=>s.independentGroup===feed.group).map(s=>`<item><title>${xml(s.title)}</title><link>${xml(s.url)}</link><description>${xml(s.evidence)}</description><pubDate>${new Date(s.publishedAt).toUTCString()}</pubDate></item>`).join('');
   return new Response(`<rss><channel>${entries}</channel></rss>`);
  }
  const q=JSON.parse(String(init?.body)),name=q.tools?'web':q.text.format.name;counts[name]=(counts[name]??0)+1;
  assert.equal(q.model,name==='tg_freshness_audit'?'gpt-5.4':'gpt-5.4-mini');
  if(name==='tg_source_selection'){
   selected++;assert.equal(selected,1);const raw=extract(q.input,'source_ledger');
   const ledger:TgSource[]=Array.isArray(raw)?raw:raw.events.flat().map((row:unknown[])=>{
    const original=sources.find(v=>v.title===row[3]&&v.independentGroup===raw.origins[Number(row[1])]);assert.ok(original);
    return {...original,id:String(row[0]),publishedAt:String(row[2]),evidence:String(row[4])};
   });
   const bodyWords=original.script!.sentences.filter(v=>!['intro','outro'].includes(v.storyId)).map(v=>v.text).join(' ').split(/\s+/u).length;
   return body({comparison:[],stories:original.research!.stories.map(s=>{const available=ledger.filter(a=>sources.some(v=>s.sourceIds.includes(v.id)&&v.url===a.url));const a=available[0],b=available.find(v=>v.independentGroup!==a?.independentGroup);assert.ok(a&&b,s.headline);return {...s,coverageSeconds:Math.max(1,Math.floor((job.product.seconds-20)*original.script!.sentences.filter(v=>v.storyId===s.id).map(v=>v.text).join(' ').split(/\s+/u).length/bodyWords)),selectionReason:s.whyItMatters.slice(0,240),sourceIds:undefined,sourcePair:{first:a.id,second:b.id},facts:s.facts.map(f=>({text:f.text,sourceIds:[a.id,b.id]}))};})});
  }
  if(name==='web'){
   const story=original.research!.stories.find(s=>q.input.includes(s.headline));assert.ok(story);
   const id=q.input.match(/"storyId":"([^"]+)"/u)![1],urls=sources.filter(s=>story.sourceIds.includes(s.id)).map(s=>s.url);
   known.set(id,{story,urls});const evidence=retained.evidenceDossier.find((e:{storyId:string})=>e.storyId===story.id);
   const text=typeof evidence?.brief==='string'?evidence.brief:story.facts.map(f=>f.text).join(' ');
   return Response.json({status:'completed',model:'gpt-5.4-mini',usage:{input_tokens:100,output_tokens:50},output:[{type:'web_search_call',action:{sources:urls.map(url=>({url,title:'Historical fixture source; time-shifted simulation only'}))}},{type:'message',content:[{type:'output_text',text:webEvidenceFixtureText(text,q),annotations:urls.map(url=>({type:'url_citation',url,title:'Historical fixture'}))}]}]});
  }
  if(name==='tg_research_corroboration'){const m=extract(q.input,'evidence');return body({checks:Object.fromEntries(m.candidates.map((c:{id:string;refs:number[]})=>[c.id,{decision:'admit',scope:'italy',reason:'',evidenceRefs:c.refs.slice(0,2)}]))});}
  if(name==='tg_script'){
   written++;assert.equal(written,1);assert.equal(q.reasoning.effort,'low');assert.equal(q.max_output_tokens,20000);
   const r=extract(q.input,'evidence');
   const script=original.script!;
   return body({title:'SIMULAZIONE PRIVATA · fonti storiche 29 ottobre',description:script.description,
    sentences:Object.fromEntries(r.stories.map((s:TgStory)=>{const source=known.get(s.id)!.story;return [s.id,script.sentences.filter(v=>v.storyId===source.id).map(v=>({...v,storyId:s.id,sourceIds:s.sourceIds}))];})),
    headlines:Object.fromEntries(r.stories.map((s:TgStory)=>[s.id,script.headlines!.find(h=>h.storyId===known.get(s.id)!.story.id)!.title])),
    cards:Object.fromEntries(r.stories.map((s:TgStory)=>{const c=script.cards!.find(v=>v.storyId===known.get(s.id)!.story.id)!;return [s.id,{context:c.context,change:c.change}];}))});
  }
  assert.ok(job.script,'Complete copy saved before any review/patch');
  assert.equal(JSON.parse(await readFile(path.join(root,job.id,'draft-script.json'),'utf8')).title,job.script!.title);
  if(name==='tg_editorial_patch'){
   patches++;assert.equal(patches,1);assert.equal(hashes.A.length,1);assert.equal(hashes.B.length,1);
   const m=JSON.parse(q.input);patched=true;
   return body({baseSha256:m.baseSha256,changes:[{target:'sentence_8',after:'Per i trasporti le indicazioni restano discordanti: il perimetro effettivo delle adesioni non è ancora chiarito.'},{target:'context_4',after:job.script!.sentences[15].text}]});
  }
  if(name==='tg_script_review_b'){
   assert.equal(q.reasoning.effort,'none');assert.doesNotMatch(q.input,/researchRequired|checkedStoryClaims|sourceCandidates|rawOutput/);
   const m=JSON.parse(q.input);hashes.B.push(sentenceDigest(m.script.sentences));
   return body({reviewedSentenceCount:m.script.sentences.length,summary:'Giudizio narrativo sintetico della simulazione: il solo problema sostanziale è delimitato, i consigli stilistici non bloccano.',findings:[...(patched?[]:[{severity:'blocking',criterion:'comprehension',reason:'Il dettaglio operativo contestato deve essere qualificato per non far apparire certa la copertura dei trasporti.',passages:[m.script.sentences[8].text]}]),{severity:'advisory',criterion:'naturalness',reason:'Una formulazione potrebbe essere più sciolta, senza alterare la comprensione o l’imparzialità della puntata.',clauseIndices:[4]}]});
  }
  assert.equal(name,'tg_freshness_audit');assert.equal(q.reasoning.effort,'low');
  const m=extract(q.input,'current_material');hashes.A.push(sentenceDigest(m.script.sentences));
  assert.equal(Object.keys(q.text.format.schema.properties.checks.properties).length,auditTargets(m.script).length);
  const schema=q.text.format.schema;
  const checks=Object.fromEntries(Object.entries(schema.properties.checks.properties).map(([key,def])=>{
   const ref=factReferenceField(def).items.$ref;
   const allowed=ref?schema.$defs[ref.split('/').at(-1)!].enum:[];
   return [key,{status:!patched&&key==='context_4'?'unverifiable':'supported',evidence:!patched&&key==='context_4'?'Il cartello aggiunge una spiegazione non necessaria: usare il solo fatto già verificato nel parlato.':'',evidenceIds:allowed.slice(0,1)}];
  }));
  const fresh=Object.fromEntries(m.research.stories.map((s:TgStory)=>{const urls=known.get(s.id)!.urls;const a=m.research.sources.find((v:TgSource)=>s.sourceIds.includes(v.id)),b=m.research.sources.find((v:TgSource)=>s.sourceIds.includes(v.id)&&v.independentGroup!==a.independentGroup);return [s.id,{status:'new',development:s.changedSinceYesterday,eventDate:'2026-10-30',evidence:'Synthetic relative chronology preserves historical ages; not future real-world news.',latest:{status:'current',evidence:'Synthetic full comparison against preserved historical fixture evidence, not a real freshness claim.',webUrls:urls.slice(0,2),supersededText:'',replacementText:''},sourcePair:{first:a.id,second:b.id},sourceIds:[a.id,b.id],webUrls:urls.slice(0,2),previousStoryKeys:[]}];}));
  return body({issues:[],checks,freshness:{checks:fresh},researchRequired:[]});
 });
 const runtime={signal:new AbortController().signal,editorialOnly:false,manualMediaReview:true,readJob:async()=>job,checkpoint:async(state:TgJob['state'],data:Partial<TgJob>,detail:string)=>{Object.assign(job,data,{state});job.events.push({at:at.toISOString(),stage:state,detail});},media:{
  voiceConfigurationSha256:()=>'a'.repeat(64),
  voice:async(_r:unknown,s:TgScript)=>{voices++;let cursor=0;const cues=s.sentences.map((c,i)=>{if(i===1)cursor+=2;const start=cursor;cursor+=8;return {...c,start,end:cursor,alignment:'word' as const,...(c.intent==='point-down'?{gestureAlignment:'word' as const,gestureAccent:1}:{})};});return {version:1,product:job.product,date:job.date,seconds:Math.max(300,cursor+1),fps:50,voiceConfigSha256:'a'.repeat(64),speech:tgSpeechPlan(job.product),lipSync:'word-anchored-estimate',openingPause:{atSeconds:8,addedSeconds:2,wordGapSeconds:2,quietRms:0,fadeSeconds:0},stories:job.research!.stories,sources:job.research!.sources,cues} as TgManifest;},
  render:async()=>{renders++;return ['landscape.mp4','portrait.mp4','audio.mp3','captions.vtt','manifest.json'].map(name=>({name:name as TgJob['assets'][number]['name'],bytes:100,sha256:'b'.repeat(64),...(name.endsWith('.mp4')?{duration:300}:{})}));},
  finalReview:async()=>{finalReviews++;return {...base.finalReview!,version:1 as const,passed:true,issues:[],summary:'Mock media review only; no paid image assessment.'};},
 }};
 await runProductionJob(job,[],runtime);
 assert.equal(job.state,'editorial_ready');assert.ok(job.audit?.passed);assert.ok(job.scriptReview?.passed);assert.equal(job.audit!.scriptSha256,job.scriptReview!.scriptSha256);assert.equal(job.textApproval,undefined);assert.equal(voices,0);assert.equal(renders,0);
 assert.ok(rss>0);assert.equal(selected,1);assert.equal(written,1);assert.equal(patches,1);assert.equal(hashes.A.length,2);assert.equal(hashes.B.length,2);assert.equal(hashes.A[1],hashes.B[1]);assert.notEqual(hashes.A[0],hashes.A[1]);
 assert.equal(counts.web,original.research!.stories.length,'One shared evidence dossier; no duplicate research after a text-only correction');
 assert.ok(job.scriptReview!.advisories!.length);assert.equal(macProductionStage(job.product,job,at),'waiting');
 job.textApproval=createManualTextApproval(job,{confirmed:true,reviewer:'SIMULAZIONE OFFLINE — non approvazione utente',scriptSha256:scriptDigest(job.script!),reviewInputSha256:job.scriptReview!.inputSha256},at);job.state='queued';
 const countA=counts.tg_freshness_audit,countB=counts.tg_script_review_b;
 assert.equal(macProductionStage(job.product,job,at),'media');await runProductionJob(job,[],runtime);
 assert.equal(job.state,'needs_review');assert.equal(voices,1);assert.equal(renders,1);assert.equal(finalReviews,1);assert.equal(counts.tg_freshness_audit,countA);assert.equal(counts.tg_script_review_b,countB);
 assert.equal(job.approvedAt,undefined);assert.equal(job.publicationPlan,undefined);assert.deepEqual(job.deliveries,[]);assert.equal(macProductionStage(job.product,job,at),'stopped');assert.equal(JSON.stringify(base),historical);assert.ok(originalById.size);
 const evidence={kind:'offline-historical-fixture',notRealFutureNews:true,originalReference:delta.provenance.referenceTime,simulatedAt:at.toISOString(),timestampTranslationMs:shift,selected,written,patches,voices,renders,counts,hashes,state:job.state};
 t.diagnostic(JSON.stringify(evidence));await writeFile(path.join(root,'simulation.json'),JSON.stringify(evidence));
});

test('compact B advice never blocks, a material unscoped issue blocks, and A cannot omit targets or cite unrelated URLs',()=>{
 const job=structuredClone(base),script=job.script!,summary='La lettura completa è stata valutata sui soli criteri sostanziali della narrazione.';
 const advisory=validateScriptReview({reviewedSentenceCount:script.sentences.length,summary,findings:[{severity:'advisory',criterion:'rhythm',reason:'La sintesi social potrebbe essere accorciata senza modificare i fatti o la comprensione.',clauseIndices:[0]}]},job.product,job.date,job.research!,script,'offline',new Date());
 assert.equal(advisory.passed,true);assert.ok(scriptReviewIsCurrent({...job,scriptReview:advisory}));
 const blocking=validateScriptReview({reviewedSentenceCount:script.sentences.length,summary,findings:[{severity:'blocking',criterion:'impartiality',reason:'L’intero copione presenta una conclusione di parte come fatto senza attribuzione.',clauseIndices:[]}]},job.product,job.date,job.research!,script,'offline');assert.equal(blocking.passed,false);assert.equal(blocking.checks.impartiality,false);
 assert.throws(()=>validateScriptReview({reviewedSentenceCount:script.sentences.length-1,summary,findings:[]},job.product,job.date,job.research!,script,'offline'),/attestata/);
 assert.throws(()=>validateAudit({issues:[],checks:{}},script,job.research!.sources,new Date()),/incompleta/);
 assert.equal(editorialCostEstimate('gpt-5.4-mini',1000000,100000,100000,1),1.1425);
});
