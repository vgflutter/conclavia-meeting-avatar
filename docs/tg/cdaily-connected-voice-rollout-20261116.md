# Alex 2 — fraseggio collegato, rilascio del 16 novembre

**ATTIVATO per le nuove edizioni Daily dal 17 novembre 2026**, dopo l’istruzione esplicita dell’utente di integrare i miglioramenti e rendere il tono meno scandito. Il test precedente `cdaily-vocal-direction-trial-20261116.md` resta un documento storico della candidata v1 non attiva; questo rilascio ne supera la decisione, senza riscriverne gli artefatti.

## Modifica effettiva

La regia applicativa resta nel consumer, `vocal-direction.ts`, revisione `newsroom-connected-v2`. Flowing richiede `faster, connected speech`, measured `connected speech, clear`, brisk `brisk, flowing speech`. Rimossi il rallentamento automatico, il richiamo continuo alla dizione scandita e la traduzione dell’intensità visiva in accento su tutto il paragrafo. Attacco distinto dalla continuazione; sobrietà per empatia e incertezza; enfasi e contrasti guidati dal significato dello score. Nessuna quota, regola per argomento o nuova classificazione LLM. Toni e ritmi restano quelli approvati nello score; cambia la loro resa al provider.

`media.synthesize` passa la data a `recordAlex2Passages`; quest’ultimo usa la nuova direzione per date dal17, senza cambiare testo, hash editoriale, impostazioni vocali o contesti. Date precedenti e invocazioni senza data mantengono la regia storica. Il producer Mac esegue `daily-agent.ts` via tsx in un nuovo processo: la prossima run legge queste sorgenti, non la build della GUI. Scheduler e processi esistenti non sono stati riavviati o modificati; nessun processo produttivo Daily risultava attivo alla verifica.

`alex2AudioTags` rimane la funzione storica congelata per ricostruire le identità. Cache/risposte/marker già presenti, compresi quelli della regia esplicita immediatamente precedente, prevalgono prima della nuova richiesta. Nessuna nuova sintesi per effetto del rilascio su un take già pagato o incerto. Raggruppamento dei take invariato; se la direzione più dettagliata supera il limite già esistente di4000caratteri, si conserva la direzione precedente di quel gruppo, senza tagliare testo o creare nuove chiamate. La richiesta salvata contiene i tag realmente utilizzati e quindi identifica la resa effettiva.

Il modello rimane eleven_v4, voce Alex2 approvata, nessun override dei parametri. Non si inserisce `speed=1.01`: il parametro non è supportato da questo modello secondo la [referenza ufficiale specifica ElevenLabs](https://github.com/elevenlabs/skills/blob/main/text-to-speech/references/voice-settings.md). SpeakingRate1 continua a significare nessun moltiplicatore numerico o time-stretch. La velocità naturale viene indirizzata dai tag; un incremento esatto e ripetibile non viene promesso.

## Unica verifica privata aggiuntiva

Directory `.tg-artifacts/voice-connected-20261116/`. Un solo nuovo take, stesso testo approvato del16,338parole, stessa voce/modello/impostazioni e medesimo contesto del take originale. Identità del controllo A ricostruita e coincidente con la cache reale `980e4e64…`: testo e contesti identici, unica variabile i tag. Tutte le338parole complete, timestamp nativi validi, zeroASR. Nessuna modifica al copione o alle sigle.

| Misura | Originale | Nuova regia |
|---|---:|---:|
|Take completo|138,72s|137,92s|
|Attacco Ucraina|20,120s|20,011s|
|Contrasto Ucraina|20,803s|20,272s|
|Precisazione Hormuz|18,163s|18,003s|
|Passaggio empatico Gaza|16,480s|16,320s|
|Intervalli quieti nel corpo, stesso metodo|15,60s|13,52s|

Effetto complessivo lieve:−0,80s, circa0,58%. Non tutti i segmenti accelerano: l’attacco Hormuz passa15,443→15,710s. Gli intervalli quieti sono misure RMS<0,01 in finestre80ms/passo20ms, durata almeno120ms; includono articolazione/respiri e non equivalgono a pause editoriali eliminabili. Le misure confermano audio diverso e una lieve maggiore agilità in questo take; **non certificano una migliore naturalezza all’ascolto né una percentuale costante nelle future run**. La richiesta finale dell’utente autorizza l’integrazione; non viene inventato un ascolto critico automatico.

Consumo effettivo: **una richiesta ElevenLabs HTTP200**,2746caratteri inviati inclusi i tag, `character-cost`**1208crediti**, request-id `JurSJP3UQ7ymYOaL6WFh`. Nessun retry, nessuna chiamata OpenAI, nessun ASR. Importo monetario non disponibile, non convertito arbitrariamente in dollari. Insieme alla prova del turno precedente: due sintesi,2403crediti registrati. Non vengono toccati i contatori esauriti dei vecchi esperimenti editoriali.

## Artefatti e controlli

`mini-confronto.mp4`,60,44s/1920×1080/50fps: A originale0–20,28s; B nuova sintesi nativa20,28–40,46s; C riferimento B1,01×40,46–60,44s. Solo C impiega atempo/PTS, con clock di video e sottotitoli scalati insieme, esclusivamente nella prova privata. La produzione non usa postprocessing di velocità. Due coppie MP3: `attacco-attuale/nuova-regia` e `incertezza-attuale/nuova-regia`.

B usa il renderer canonico e il labiale ricostruito dal nuovo PCM e dai nuovi anchor;1009frame, nessun errore browser. Caption private verificate con il contratto ordinario: testo esatto,376anchor comprese le sigle di contesto,47cue, massimo2righe/42caratteri. MiniMP4: video60,440s/audio60,431s, differenza9ms; VTT esterno e sottotitoli selezionabili inclusi. Fotogramma B ispezionato. La verifica tecnica non sostituisce il giudizio percettivo durante la riproduzione.

**53 test pertinenti positivi**, comprendenti invio effettivo dei tag tramite mock canonico, combinazioni di toni/ritmi/intenti, gating storico/futuro, cache precedenti e marker incerti, tetto caratteri, allineamento e stacchi. Typecheck, lint dei file coinvolti e build Next webpack isolata positivi. Log nella directory privata. Nessun provider a pagamento nei test. Build distinta `.next-build-vocal-direction-20261116`, GUI su3000 preservata.

`verification.json` conferma copione e hash di MP3/landscape/portrait/VTT pubblicati del16 identici. Nessuna scrittura a job, database, sito, scheduler o media storici. Selettore, writer, A/B, fallback editoriale, approvazioni e pubblicazione invariati. Nessun nuovo agente o chiamata produttiva aggiunti. Non sono previsti altri cicli sperimentali per questo rilascio.
