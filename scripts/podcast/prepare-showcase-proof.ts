/** Prepare a separately budgeted, private AI/work dialogue. No paid API calls.
 * --fetch-sources downloads public primary pages only; no credentials are used.
 */
import path from 'node:path';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {episodeSha256 as sha,readEpisodeJson as read,prepareFileEpisode} from '../../src/lib/podcast/file-episode-run';
import type {TalkInput} from '../../src/types/podcast';
import type {EpisodeVoiceBudget} from './episode-audio-plan';

const episodeId='ai-stipendio-showcase-20261210';
const sources=[
 {id:'ilo-exposure-2025',title:'ILO · Generative AI and Jobs: A Refined Global Index of Occupational Exposure',
  url:'https://www.ilo.org/publications/generative-ai-and-jobs-refined-global-index-occupational-exposure',
  claims:['Il rapporto ILO del 20 maggio 2025 stima che un lavoratore su quattro nel mondo sia in un’occupazione con un certo grado di esposizione alla GenAI. Esposizione potenziale non significa un posto già eliminato.',
   'La maggior parte delle occupazioni include compiti che richiedono input umano: l’ILO considera la trasformazione dei lavori l’effetto più probabile. Non è una previsione certa per ogni mestiere.']},
 {id:'ilo-evidence-2026',title:'ILO · The impact of GenAI on jobs, productivity and work organization',
  url:'https://www.ilo.org/publications/impact-genai-jobs-productivity-and-work-organization-review-empirical',
  claims:['La rassegna ILO del 1 giugno 2026 trova guadagni di produttività reali ma diseguali e spesso non verificati. La sostituzione su larga scala dei posti rimane limitata nell’evidenza esaminata.',
   'Il tempo risparmiato dichiarato dai lavoratori non si è ancora tradotto automaticamente in maggiori risultati misurati, redditi o occupazione. La rassegna segnala rischi per disuguaglianze, accesso dei giovani al lavoro e autonomia.']},
 {id:'ecb-workers-2026',title:'BCE · AI at work: perceived productivity gains and expectations in the euro area',
  url:'https://www.ecb.europa.eu/press/research-publications/resbull/2026/html/ecb.rb261209~c609eaa618.en.html',
  claims:['Il Research Bulletin BCE del 9 dicembre 2026 analizza percezioni dei lavoratori nell’area euro. Nel sondaggio di giugno 2026 circa il 56% di chi usava AI al lavoro dichiarava di completare più lavoro; circa il 47% dichiarava miglioramenti della qualità.',
   'Sono risposte soggettive di utilizzatori dell’AI, non percentuali di tutti i lavoratori né misure oggettive di produttività. Verificare e correggere gli output può ridurre i benefici. I lavoratori intervistati non si aspettano automaticamente salari settoriali più alti nei cinque anni successivi.']},
 {id:'oecd-productivity-2026',title:'OCSE · Adopting Artificial Intelligence: From technological promise to economic gains',
  url:'https://www.oecd.org/en/publications/2026/12/oecd-economic-outlook-volume-2026-issue-2_a0662bef/full-report/adopting-artificial-intelligence-from-technological-promise-to-economic-gains_0eaa0e7c.html',
  claims:['Il capitolo OCSE di dicembre 2026 distingue risultati su compiti specifici da effetti sull’intera economia: sono documentati guadagni importanti a livello di singoli compiti, mentre le prove macroeconomiche restano limitate e non conclusive.',
   'L’adozione efficace dipende anche da competenze, organizzazione e investimenti complementari. Una possibilità tecnica non determina da sola chi riceverà i benefici economici.']},
];

async function immutable(file:string,value:unknown){
 const bytes=Buffer.from(JSON.stringify(value,null,2)+'\n');
 try{await writeFile(file,bytes,{flag:'wx',mode:0o600});}
 catch(error){if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error;
  if(!bytes.equals(await readFile(file)))throw Error('Frozen showcase input differs; preserve the existing file: '+path.basename(file));}
}
async function main(){
 const args=process.argv.slice(2),flag=(name:string)=>args.find(arg=>arg.startsWith(name+'='))?.slice(name.length+1);
 const directory=path.resolve(flag('--episode-dir')??path.join('.local/podcast-episodes',episodeId));
 if(!directory.startsWith(path.resolve('.local/podcast-episodes')+path.sep))throw Error('The showcase must stay in the private episode directory');
 const previous=path.resolve('.local/podcast-episodes/openai-mood-test-20261210');
 const oldTalk=await read<TalkInput>(path.join(previous,'talk-input.private.json'));
 const oldVoice=await read<EpisodeVoiceBudget>(path.join(previous,'voice-budget.json'));
 if(!oldTalk||!oldVoice)throw Error('The previous verified cast metadata is required; no API lookup or new voice is created');
 await mkdir(path.join(directory,'sources'),{recursive:true,mode:0o700});
 const packSources=[];
 for(const source of sources){
  const captureType=source.id==='oecd-productivity-2026'?'web-tool-retrieval-not-original-html':'original-html';
  const sourceFile='sources/'+source.id+(captureType==='original-html'?'.html':'.web-tool.json'),file=path.join(directory,sourceFile);
  let bytes:Buffer;
  try{bytes=await readFile(file);}catch(error){
   if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;
   if(captureType!=='original-html')throw Error('The OECD page requires its separately archived web-tool retrieval, not an invented HTML capture');
   if(!args.includes('--fetch-sources'))throw Error('Missing captured source; pass --fetch-sources for public unauthenticated primary-page downloads');
   const response=await fetch(source.url,{redirect:'follow',signal:AbortSignal.timeout(30000)});
   if(!response.ok||!response.headers.get('content-type')?.includes('text/html'))throw Error('Primary source download did not return HTML: '+source.id);
   bytes=Buffer.from(await response.arrayBuffer());
   if(bytes.length<500||bytes.length>3_000_000)throw Error('Primary source size is outside the bounded capture: '+source.id);
   await writeFile(file,bytes,{flag:'wx',mode:0o600});
  }
  packSources.push({...source,sourceFile,captureType,bytes:bytes.length,sha256:sha(bytes)});
 }
 const talk:TalkInput={
  ...oldTalk,
  title:'Se un’AI fa il tuo lavoro, chi dovrebbe incassare lo stipendio?',
  topic:'Chi dovrebbe ricevere il beneficio del lavoro risparmiato dall’intelligenza artificiale?',
  centralQuestion:'Se l’AI riduce davvero il tempo necessario a fare un lavoro, chi dovrebbe ricevere quel beneficio: il lavoratore, l’impresa o il cliente, e con quale criterio verificabile?',
  description:'Conversazione di idee verificata al 10 dicembre 2026. Il caso di apertura è esplicitamente ipotetico: una persona completa lo stesso lavoro, con qualità verificata, in quattro ore anziché otto grazie a un’AI. Non è una statistica né una promessa. Nessuna legge viene inventata. Si confrontano scelte possibili: tempo libero, maggior salario, investimento dell’impresa, prezzi inferiori o maggiori risultati.\n\nLa domanda deve restare concreta: chi controlla il risultato, chi sostiene i costi e chi decide come ripartire il tempo guadagnato? Partite dal caso, mettetelo alla prova con errori e responsabilità, confrontate una proposta praticabile e chiudete con una concessione motivata o un dissenso preciso.\n\nFONTI PRIMARIE E LIMITI\n'+sources.map(source=>source.title+'\n'+source.url+'\n'+source.claims.join('\n')).join('\n\n'),
  editorialInstructions:'Una conversazione breve ma sviluppata, non tre editoriali separati. Circa 30–45 parole per intervento; una domanda o obiezione precisa alla volta. Riprendi un punto appena detto, lascia all’interlocutore una risposta e contestala nel merito. Le posizioni hanno tutte un costo e una ragione legittima. Non far dire a tutti la stessa cosa. Il confronto può scaldarsi quando una premessa viene elusa: frasi incisive, impazienza e sovrapposizioni brevi motivate. Dopo aver chiarito il punto torna a un tono più calmo e spiega una concessione reale. Non restare arrabbiato per tutta la puntata, non imporre una lite o un accordo, non annunciare i mood nel parlato. Le frasi hanno espressività distinta coerente col significato: domanda curiosa, replica netta, dubbio, sorpresa o empatia quando giustificati. Nessuna citazione o esperienza personale inventata. Qualsiasi esempio sul tempo dimezzato è dichiarato ipotetico, mai risultato delle ricerche. Esposizione all’AI non equivale a licenziamento; percezioni dichiarate non sono produttività misurata. Le proposte sulla ripartizione dei guadagni sono opinioni, non diritti vigenti o consigli legali. Niente dati ulteriori e niente previsioni certe sul futuro.',
  participants:oldTalk.participants.map((person,index)=>({
   ...person,modelOverride:'openai-default' as const,
   role:['Domande e casi concreti','Innovazione e benefici condivisi','Potere contrattuale e responsabilità'][index],
   perspectivePrompt:[
    'Non assegnare in anticipo il beneficio a nessuno. Il tuo criterio è che il risultato e la qualità siano verificabili, e che chi assume costi e rischi sia visibile. Metti tutte le posizioni davanti allo stesso caso ipotetico.',
    'Difendi l’adozione dell’AI come occasione per creare valore e ripartirlo: un’impresa sostiene costi e investimenti, ma il lavoratore deve vedere un beneficio concreto. Pretendi un accordo praticabile, non un rifiuto dello strumento.',
    'Difendi l’autonomia di chi lavora: produrre più rapidamente non dovrebbe trasformarsi automaticamente in più lavoro allo stesso salario. Tieni conto di costi e concorrenza, ma chiedi chi ha il potere reale di decidere la ripartizione.',
   ][index],
   personalityPrompt:[
    'Caldo e curioso, con domande taglienti. Se qualcuno scappa negli slogan lo richiami al caso. Puoi accenderti su un’evasione e poi rallentare per distinguere due problemi. Nessun accordo di facciata.',
    'Energica e tenace. Si irrita quando innovazione viene equiparata a sfruttamento, risponde con una distinzione concreta e sa riconoscere un limite. Non cedere solo per rassicurare l’altro.',
    'Diretto e impaziente quando una promessa evita la domanda su chi decide. Può partire con una replica accesa, poi tranquillizzarsi se trova una garanzia concreta. Contesta l’argomento, non la persona.',
   ][index],
   speakingStylePrompt:'Italiano colloquiale, frasi brevi, una distinzione concreta e domande reciproche. Non recitare un saggio, non nominare sempre gli altri. Cambia ritmo con il contenuto.',
   goals:[
    'Fai emergere una regola verificabile per il caso ipotetico e almeno un limite di ciascuna proposta. Lascia il dissenso chiaro se non si risolve.',
    'Proponi un modo concreto per condividere i guadagni senza ignorare investimento, errori e qualità. Chiedi a Nico quale condizione lo convincerebbe e rispondi a quella condizione.',
    'Metti alla prova una proposta di Lia chiedendo chi decide e chi controlla. Se emerge una tutela concreta riconoscila, ma spiega che cosa resta aperto.',
   ][index],
   nonNegotiables:'Non inventare fatti, leggi, salari o esperienze reali. Le due metà di una giornata lavorativa sono un caso ipotetico. Non attaccare la persona e non trasformare dissenso in insulti.',
   assertiveness:[72,86,90][index],patience:[40,25,20][index],interruptiveness:[60,82,85][index],baselineTension:[45,60,65][index],
   voiceDelivery:'energetic' as const,
  })),
  settings:{...oldTalk.settings,maxTurns:14,targetDurationMinutes:4,pace:'fast',allowInterruptions:true,interruptionOverlapMs:500,
   moodStyle:'marked',expressionStrength:.95,listenerReactivity:.9,gestureStrength:.95,cameraEnergy:.9},
 };
 const speakers=talk.participants.map((person,index)=>({id:(['alex','lia','nico'] as const)[index],name:person.name,role:person.role,
  perspective:person.perspectivePrompt!,appearance:person.sex,accent:['#71c9c8','#e5b371','#a79cd4'][index]}));
 const programme={title:talk.title,subtitle:'Tre voci, una giornata dimezzata: chi guadagna davvero?',
  description:'Un caso dichiaratamente ipotetico mette alla prova tempo, produttività e potere contrattuale. Tre personaggi virtuali discutono proposte diverse usando quattro fonti primarie. Bozza privata, senza pubblicazione.',speakers};
 await immutable(path.join(directory,'plan.private.json'),{schema:1,episodeId,
  purpose:'New user-requested expressive podcast showcase on a new topic; bounded private autonomous dialogue',
  authorization:'User requested stronger video, marked moods, hands/body, overlap, anger and calming, then a new engaging podcast test',
  oldBudgets:'Closed and untouched',editorial:{maxCalls:36,maxInputTokens:450000,maxOutputTokens:60000,reservedRootReviewCalls:4,model:'gpt-6.1-sol'},
  speech:{maxCalls:18,maxSubmittedCharacters:6500,maxConservativeCredits:6500,model:'eleven_v4'},
  costPlanning:{currency:'USD',maximumPlanningEnvelope:5,hardGuards:'Request/token/character/credit caps above; no budget expansion',llmStandardRatePerMillion:{input:2,output:10},voiceListRatePerThousandCharacters:.08},
  participantTurnCap:14,closingTurnCap:1,automaticRetries:0,database:false,publication:false,providerRequestsAtPreparation:0});
 await immutable(path.join(directory,'editorial-budget.json'),{schema:1,episodeId,maxCalls:36,maxInputTokens:450000,maxOutputTokens:60000,model:'gpt-6.1-sol',rootReviewCallsReserved:4,
  scope:'Only this new user-requested all-OpenAI AI/work showcase; fourteen participant turns plus closing, source-backed speculation, no automatic retry or publication. Four calls reserved for final reviews.'});
 const voiceBudget={...oldVoice,episodeId,maxCalls:18,maxCharacters:6500,maxCredits:6500,
  verifiedVoicesFile:path.join(directory,'verified-voices.private.json'),verifiedModelsFile:path.join(directory,'verified-models.private.json')};
 await immutable(path.join(directory,'voice-budget.json'),voiceBudget);
 await immutable(path.join(directory,'source-pack.json'),{schema:1,kind:'private-topic',editionDate:'2026-12-10',sources:packSources,programme});
 await immutable(path.join(directory,'talk-input.private.json'),talk);
 if(!await read(path.join(directory,'speech-requests.private.json')))await immutable(path.join(directory,'speech-requests.private.json'),{schema:1,episodeId,attempts:[]});
 const reused=[];
 for(const name of ['verified-voices.private.json','verified-models.private.json']){
  const bytes=await readFile(path.join(previous,name)),file=path.join(directory,name);
  try{await writeFile(file,bytes,{flag:'wx',mode:0o600});}catch(error){if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error;
   if(!bytes.equals(await readFile(file)))throw Error('Verified provider metadata changed');}
  reused.push({file:name,source:path.join(previous,name),sha256:sha(bytes)});
 }
 await immutable(path.join(directory,'provider-metadata-provenance.private.json'),{schema:1,source:'Existing verified metadata from the prior proof; no lookup or paid call',reused,providerCalls:0});
 const prepared=await prepareFileEpisode(directory,talk);
 console.log(JSON.stringify({state:'planned',episodeId,inputSha256:prepared.inputSha256,participantTurns:14,closingTurns:1,targetMinutes:4,
  primarySources:packSources.length,maxLlmCalls:36,reservedFinalReviews:4,maxTtsCalls:18,maxSubmittedCharacters:6500,maxConservativeCredits:6500,
  providerCalls:0,database:false,publication:false}));
}
void main().catch(error=>{console.error(error instanceof Error?error.message:'Showcase planning stopped');process.exitCode=1;});
