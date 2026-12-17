/** One explicit interpretation pass over an exact completed private dialogue.
 * The provider returns annotation fields only; it cannot rewrite spoken text.
 * Original bytes, paid response and immutable provenance are preserved.
 */
import path from 'node:path';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {generateLlmJson} from '../../src/lib/podcast/llm-provider';
import {PODCAST_MOODS,parseGeneratedPerformance} from '../../src/lib/podcast/performance';
import {episodeSha256 as sha,readEpisodeJson as read,saveEpisodeJson as save,withEpisodeLock,withEpisodeProviderBudget,readEpisodeBudget} from '../../src/lib/podcast/file-episode-run';
import type {TalkRunResponse,TalkRunSentencePerformance} from '../../src/types/podcast-run';
import type {RecordedPodcastEpisode} from '../../src/lib/podcast/recorded-episode';
import type {TalkResponse} from '../../src/types/podcast';

interface Annotation {index:number;mood:TalkRunSentencePerformance['mood'];intensity:number;listenerMood:TalkRunSentencePerformance['listenerMood'];listenerIntensity:number}
interface Direction {turns:{sequence:number;sentences:Annotation[]}[]}
interface Bridge {sourceRunSha256:string;run:TalkRunResponse;talk:TalkResponse;[key:string]:unknown}
const annotationKeys=['index','mood','intensity','listenerMood','listenerIntensity'];
const exactKeys=(value:object,keys:string[])=>Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
async function preserve(file:string,bytes:Buffer){
 try{await writeFile(file,bytes,{flag:'wx',mode:0o600});}
 catch(error){if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error;if(!bytes.equals(await readFile(file)))throw Error('An existing archive differs; preserve all artifacts');}
}
async function main(){
 const args=process.argv.slice(2),value=args.find(arg=>arg.startsWith('--episode-dir='))?.slice('--episode-dir='.length);
 if(!value)throw Error('Pass the separately frozen private episode directory');
 const directory=path.resolve(value);
 if(!directory.startsWith(path.resolve('.local/podcast-episodes')+path.sep))throw Error('Interpretation stays inside the private episode directory');
 await withEpisodeLock(directory,async()=>{
  const receiptFile=path.join(directory,'direction-revision.private.json');
  const previous=await read<{revisedSourceRunSha256:string;summary:unknown}>(receiptFile);
  if(previous){
   if(sha(await readFile(path.join(directory,'run.private.json')))!==previous.revisedSourceRunSha256)throw Error('Directed source identity changed');
   console.log(JSON.stringify({state:'reused',...previous.summary as object,providerCalls:0}));return;
  }
  const budget=await readEpisodeBudget(directory);
  const runBytes=await readFile(path.join(directory,'run.private.json')),bridgeBytes=await readFile(path.join(directory,'playback.private.json'));
  const checkpoint=JSON.parse(runBytes.toString()) as {schema:1;inputSha256:string;run:TalkRunResponse;directionRevision?:unknown};
  const bridge=JSON.parse(bridgeBytes.toString()) as Bridge;
  const originalSourceRunSha256=sha(runBytes);
  const priorReview=await read<{sourceRunSha256:string;result:{acceptable:boolean;expressiveShowcaseReady:boolean}}>(path.join(directory,'editorial-final-review.private.json'));
  if(checkpoint.directionRevision||checkpoint.run.phase!=='completed'||checkpoint.run.messages.length!==15
   ||bridge.sourceRunSha256!==originalSourceRunSha256||bridge.talk.participants.length!==3||bridge.talk.participants.some(person=>person.kind!=='ai')
   ||JSON.stringify(bridge.run.messages)!==JSON.stringify(checkpoint.run.messages)
   ||!priorReview?.result.acceptable||priorReview.sourceRunSha256!==originalSourceRunSha256)throw Error('A complete, factually accepted original three-AI source is required');
  const messages=checkpoint.run.messages;
  const schema={type:'object',additionalProperties:false,properties:{turns:{type:'array',minItems:messages.length,maxItems:messages.length,
   items:{type:'object',additionalProperties:false,properties:{sequence:{type:'integer',enum:messages.map(message=>message.sequence)},
    sentences:{type:'array',minItems:1,maxItems:24,items:{type:'object',additionalProperties:false,properties:{index:{type:'integer',minimum:0,maximum:23},
     mood:{type:'string',enum:[...PODCAST_MOODS]},intensity:{type:'number',minimum:0,maximum:1},listenerMood:{type:'string',enum:[...PODCAST_MOODS]},listenerIntensity:{type:'number',minimum:0,maximum:1}},required:annotationKeys}}},required:['sequence','sentences']}}},required:['turns']};
  const instructions='Sei il regista di una conversazione fra tre personaggi virtuali AI. Il dialogo è già stato generato e controllato: interpreta ESATTAMENTE quelle frasi, senza riscrivere, aggiungere o togliere una parola. Il tuo output contiene solo indice di turno/frase e le quattro annotazioni vocali/visive. I personaggi non sono esseri umani e le annotazioni descrivono recitazione, non stati mentali reali. Tutti e tre sono AI: listenerMood riguarda esclusivamente gli altri personaggi virtuali, mai un utente o un ospite umano.\n\nL’utente vuole una regia MARCATA: dissenso incisivo quando una premessa viene contestata, reazioni leggibili, poi un vero ritorno alla calma quando una concessione chiarisce il punto. Mantieni l’intensità alta solo dove il contenuto regge. Le sfide di Alex sull’ammortamento, sui costi dell’AI difettosa e sul beneficio netto nullo sono opposizioni a premesse precise, non semplice curiosità astratta: possono avere un attacco frustrato/enfatico, seguito da ascolto. Le risposte di Lia che accettano una correzione o delimitano i costi possono abbassare il tono senza perdere fermezza. Le domande sincere di Nico restano domande sincere: non trasformarle in rabbia. Non rendere ogni frase accesa, non inventare un conflitto o un consenso assente, non imporre una quota di mood.\n\nUsa disagreement per opposizione motivata e netta, doubt per scetticismo, curiosity per domanda sincera, agreement per concessione o condizione accettata. Amusement, surprise ed empathy solo se semanticamente sostenuti. Listener reazioni finite: dubbio o dissenso per una premessa contestata, attenzione per spiegazione, accordo per concessione; niente sorpresa gratuita. L’ascoltatore principale può reagire con scetticismo prima di capire la concessione. Non lasciare tutti i listener genericamente in attenzione quando la frase mette in discussione la loro proposta. Gli effetti forti devono poi distendersi. Mantieni ordine e numero ESATTI dei turni e delle frasi. Nessun testo nel risultato.';
  const material={title:bridge.talk.title,centralQuestion:bridge.talk.centralQuestion,
   turns:messages.map(message=>({sequence:message.sequence,speaker:message.speakerName,intent:message.intent,target:message.targetSpeakerName,
    sentences:message.performance!.sentences.map((sentence,index)=>({index,...sentence}))}))};
  const request={schema:1,episodeId:budget.episodeId,originalSourceRunSha256,originalPlaybackSha256:sha(bridgeBytes),model:budget.model,
   role:'generation',purpose:'Explicit artistic interpretation revision of exact existing dialogue; no speech-text generation',instructions,material,schemaDefinition:schema};
  const inputSha256=sha(JSON.stringify(request));
  if(!args.includes('--confirm')){
   console.log(JSON.stringify({state:'planned',episodeId:budget.episodeId,originalSourceRunSha256,inputSha256,turns:messages.length,sentences:messages.reduce((sum,message)=>sum+message.performance!.sentences.length,0),providerCalls:0}));return;
  }
  if(process.env.PODCAST_AI_ENABLED!=='true')throw Error('Existing PODCAST_AI_ENABLED=true is required');
  process.env.PODCAST_OPENAI_MODEL=budget.model;
  const archive=path.join(directory,'native-generation');await mkdir(archive,{recursive:true,mode:0o700});
  for(const file of ['run.private.json','playback.private.json','programme.draft.json','editorial-final-review.private.json'])await preserve(path.join(archive,file),await readFile(path.join(directory,file)));
  await preserve(path.join(archive,'provenance.private.json'),Buffer.from(JSON.stringify({schema:1,originalSourceRunSha256,originalPlaybackSha256:sha(bridgeBytes),factsReviewSourceRunSha256:priorReview.sourceRunSha256,providerCalls:0},null,2)+'\n'));
  const marker=path.join(directory,'direction-request.private.json');
  try{await writeFile(marker,JSON.stringify({...request,inputSha256,at:new Date().toISOString(),uncertainCharge:true},null,2)+'\n',{flag:'wx',mode:0o600});}
  catch(error){if((error as NodeJS.ErrnoException).code==='EEXIST')throw Error('A previous interpretation request is retained; automatic resubmission is forbidden');throw error;}
  const response=await withEpisodeProviderBudget(directory,'generation',()=>generateLlmJson<Direction>({
   model:'openai-default',instructions,input:JSON.stringify(material),schemaName:'podcast_exact_dialogue_direction',schema,maxOutputTokens:4500,signal:AbortSignal.timeout(110000),
  }));
  const responseFile=path.join(directory,'direction-response.private.json');
  await save(responseFile,{schema:1,inputSha256,originalSourceRunSha256,response});
  const responseSha256=sha(await readFile(responseFile)),direction=response.data;
  if(!direction||!exactKeys(direction,['turns'])||!Array.isArray(direction.turns)||direction.turns.length!==messages.length)throw Error('Invalid interpretation envelope; paid response retained, do not resubmit');
  const revised=structuredClone(checkpoint),changes=[];
  for(let turnIndex=0;turnIndex<messages.length;turnIndex++){
   const original=messages[turnIndex],annotation=direction.turns[turnIndex],sentences=original.performance!.sentences;
   if(!exactKeys(annotation,['sequence','sentences'])||annotation.sequence!==original.sequence||!Array.isArray(annotation.sentences)||annotation.sentences.length!==sentences.length)
    throw Error('Interpretation changed sentence count/order; paid response retained');
   const marked=sentences.map((sentence,index)=>{
    const next=annotation.sentences[index];
    if(!next||!exactKeys(next,annotationKeys)||next.index!==index)throw Error('Interpretation index differs; paid response retained');
    const {mood,intensity,listenerMood,listenerIntensity}=next;
    return {...sentence,mood,intensity,listenerMood,listenerIntensity};
   });
   const checked=parseGeneratedPerformance({sentences:marked});
   if(checked.content!==original.content||JSON.stringify(checked.performance.sentences.map(sentence=>sentence.text))!==JSON.stringify(sentences.map(sentence=>sentence.text)))throw Error('Interpretation changed exact spoken text; paid response retained');
   revised.run.messages[turnIndex].performance=checked.performance;
   changes.push({sequence:original.sequence,speaker:original.speakerName,intent:original.intent,sentences:marked.map((sentence,index)=>({index,text:sentence.text,
    before:{mood:sentences[index].mood,intensity:sentences[index].intensity,listenerMood:sentences[index].listenerMood,listenerIntensity:sentences[index].listenerIntensity},
    after:{mood:sentence.mood,intensity:sentence.intensity,listenerMood:sentence.listenerMood,listenerIntensity:sentence.listenerIntensity}}))});
  }
  const withoutPerformance=(run:TalkRunResponse)=>({...run,messages:run.messages.map(message=>({...message,performance:undefined}))});
  if(JSON.stringify(withoutPerformance(revised.run))!==JSON.stringify(withoutPerformance(checkpoint.run)))throw Error('A non-performance run field changed; do not apply');
  revised.directionRevision={schema:1,kind:'explicit-ai-acting-reinterpretation',originalSourceRunSha256,originalPlaybackSha256:sha(bridgeBytes),inputSha256,responseSha256,
   exactTextPreserved:true,nonPerformanceFieldsPreserved:true,originalArchive:'native-generation',providerCalls:1};
  const revisedBytes=Buffer.from(JSON.stringify(revised,null,2)+'\n'),revisedSourceRunSha256=sha(revisedBytes);
  const newBridge={...bridge,run:{...bridge.run,messages:revised.run.messages},sourceRunSha256:revisedSourceRunSha256,directionRevision:revised.directionRevision};
  const programme=await read<RecordedPodcastEpisode>(path.join(archive,'programme.draft.json'));
  if(!programme||programme.turns.length!==messages.length)throw Error('The original programme has different turns');
  const revisedProgramme={...programme,turns:programme.turns.map((turn,index)=>{
   const performance=revised.run.messages[index].performance!;
   return {...turn,mood:performance.sentences[0].mood,intensity:performance.sentences[0].intensity,
    ...(turn.performance?{performance}:{})};
  })};
  const moodCounts:Record<string,number>={},listenerMoodCounts:Record<string,number>={};
  for(const message of revised.run.messages)for(const sentence of message.performance!.sentences){moodCounts[sentence.mood]=(moodCounts[sentence.mood]??0)+1;listenerMoodCounts[sentence.listenerMood]=(listenerMoodCounts[sentence.listenerMood]??0)+1;}
  const summary={episodeId:budget.episodeId,originalSourceRunSha256,revisedSourceRunSha256,turns:messages.length,sentences:messages.reduce((sum,message)=>sum+message.performance!.sentences.length,0),moodCounts,listenerMoodCounts,
   exactTextPreserved:true,nonPerformanceFieldsPreserved:true,factualAcceptanceCarriedFromExactText:priorReview.sourceRunSha256};
  await save(path.join(directory,'direction-application.private.json'),{schema:1,inputSha256,responseSha256,originalSourceRunSha256,revisedSourceRunSha256,changes,summary,publication:false});
  await save(path.join(directory,'run.private.json'),revised);await save(path.join(directory,'playback.private.json'),newBridge);await save(path.join(directory,'programme.draft.json'),revisedProgramme);
  await save(receiptFile,{schema:1,inputSha256,responseSha256,originalSourceRunSha256,revisedSourceRunSha256,summary,
   originalFactualReview:'native-generation/editorial-final-review.private.json',expressiveAcceptance:'Pending root review of explicit artistic revision; native generation did not meet expressive showcase requirement',providerCalls:1,publication:false});
  console.log(JSON.stringify({state:'directed',...summary,providerCalls:1,publication:false}));
 });
}
void main().catch(error=>{console.error(error instanceof Error?error.message:'Exact-dialogue interpretation stopped');process.exitCode=1;});
