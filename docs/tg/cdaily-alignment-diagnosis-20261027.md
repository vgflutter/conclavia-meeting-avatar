# Alex 2 — diagnosi dell'allineamento, 27 ottobre 2026

> **Aggiornamento successivo alla diagnosi:** correzione minima implementata e verificata sui due take originali; recupero nativo esplicito effettuato conservando i marker. La ripresa audiovisiva e le misure reali sono documentate nel [dossier del rehearsal storico](cdaily-historical-rehearsal-20261027.md#ripresa-con-parser-terminale-corretto). Il testo seguente conserva le osservazioni della fase diagnostica, precedente all'implementazione.

## Esito

**La causa locale è il timestamp del solo punto finale**, non la mancanza di timestamp delle parole. Le informazioni native ElevenLabs salvate permettono il recupero locale dei due take senza nuova sintesi e senza ASR a pagamento, con una correzione circoscritta del parser da implementare soltanto dopo questa diagnosi.

In questa attività: **nessuna modifica al codice di produzione, al copione o alla cache operativa; nessuna chiamata ai provider del progetto, nessuna nuova voce, nessun rendering**. Consultata soltanto documentazione pubblica e riprodotte le funzioni esistenti offline. Risposte e marker originali verificati con SHA-256 prima/dopo.

## 1. Condizione precisa che provoca il fallback

L'adapter canonico è `conclavia-avatar-kit/src/features/speech/server/elevenlabs.ts`, funzione `elevenLabsWordTimings`, riga 49. Ogni carattere deve avere timestamp finiti, non negativi, ordinati e con:

```text
end <= durata_PCM + 0,020 secondi
```

Altri controlli: testo concatenato identico al copione, array della stessa lunghezza, massimo 8.000 elementi, `end >= start`, inizi e fini non decrescenti; ciascuna parola deve avere durata positiva e sovrapposizione massima di 30 ms con la precedente. Il validatore non distingue attualmente caratteri pronunciabili e punteggiatura finale rispetto al limite audio.

| Dato reale | Introduzione | Prima notizia |
| --- | ---: | ---: |
| PCM mono 24 kHz / 16 bit | 334.080 byte | 1.862.400 byte |
| Durata esatta PCM | 6,96 s | 38,80 s |
| Caratteri nativi / testo esatto | 89 / sì | 646 / sì |
| Parole | 15 | 101 nella prova diagnostica |
| Punto finale: start → end | 6,40 → 6,96 s | **38,80 → 38,88 s** |
| Massimo end ammesso | 6,98 s | **38,82 s** |
| Esito adapter invariato | Accettato | Rifiutato |

Nel secondo take l'elemento **645, contando da zero**, è `.`. Finisce 80 ms oltre l'audio, cioè 60 ms oltre la tolleranza. È l'unica violazione dei timestamp a livello di carattere rilevata. L'ultima lettera `e` di «ufficiale» ha invece intervallo **38,58–38,80 s**, interamente nel PCM. Non è un errore di arrotondamento numerico.

Il validatore genera `ElevenLabsSpeechError(502, 'timing')` localmente: **ElevenLabs aveva risposto HTTP 200**. `recordAlex2Passages` intercetta lo stage `timing`, conserva l'audio e richiama il fallback `alignAlex2Pcm`. Quest'ultimo crea il marker ASR e tenta OpenAI. Il 502 locale e il 429 successivo sono due eventi diversi.

## 2. Timestamp ElevenLabs già disponibili

Il percorso attuale è:

```text
POST https://api.elevenlabs.io/v1/text-to-speech/{voice_id}/with-timestamps?output_format=pcm_24000
model_id: eleven_v4
```

Le due risposte salvate contengono entrambe `audio_base64`, `alignment`, `normalized_alignment` e `quality_check` (quest'ultimo nullo). Gli allineamenti hanno i tre array `characters`, `character_start_times_seconds`, `character_end_times_seconds`.

La [documentazione ufficiale ElevenLabs](https://elevenlabs.io/docs/api-reference/text-to-speech/convert-with-timestamps/) descrive questi dati rispettivamente per testo originale e testo normalizzato. Nel campione reale **i due oggetti sono identici**, byte per byte nella loro serializzazione JSON; cambiare la preferenza tra i due non risolverebbe il punto finale. Nessun carattere del copione è assente o sostituito.

L'adapter usa `alignment ?? normalized_alignment`: il secondo è scelto se manca il primo, non viene provato come alternativa quando il primo fallisce. È un comportamento da conoscere, ma non la causa risolvibile in questo campione, dato che i due contenuti coincidono.

## 3. Soluzione più semplice e prova offline

Rimedio minimo consigliato: distinguere, **solo nel caso anomalo verificato**, una coda finale non pronunciabile dai caratteri del parlato. Se l'unico sforamento appartiene a punteggiatura/spazi terminali, tutti i caratteri pronunciabili sono validi e il testo originale coincide integralmente, ricavare gli estremi della parola dai suoi caratteri pronunciabili validi e conservare la punteggiatura nel testo. Conservare sempre anche la risposta grezza e una diagnostica della correzione.

Per «ufficiale.» l'ancoraggio così ricavato è **37,76–38,80 s**: entrambi gli estremi provengono dalla risposta originale. Il punto resta nella frase approvata. Nessun prolungamento del PCM, redistribuzione temporale, clamp di lettere, nuova trascrizione, modifica al testo o tolleranza maggiore sul parlato.

La verifica è stata eseguita **soltanto in memoria**: scartato dai dati temporali il solo punto anomalo terminale, applicato l'adapter esistente ai caratteri restanti, ripristinata la punteggiatura mediante `punctuateSpeechWordAnchors`, quindi eseguito `assembleAlex2Take` sui due PCM originali. Non è stata aggiunta una normalizzazione al codice di produzione.

Risultati misurati:

- Introduzione: 15 ancoraggi originali, invariati.
- Prima notizia: **101 ancoraggi**, testo approvato ricostruito integralmente, tutti gli intervalli dentro il PCM e con durata positiva.
- **Quattro cue**: introduzione e tre clausole della prima notizia, tutte con `alignment: word`, phones e livelli del labiale prodotti dalle funzioni esistenti.
- **4.569 frame di analisi labiale da 10 ms**, non fotogrammi di video già renderizzato.
- Pausa iniziale misurata dal normale assemblaggio: **2,00 s**. La modifica della pausa è quella già prevista dal prodotto e non una correzione dei timestamp nativi.
- Nessuna chiamata esterna nel probe; `fetch` esplicitamente vietato. Nessun nuovo file nella cache vocale/ASR operativa.

Questo dimostra compatibilità strutturale con il renderer attuale. Non misura indipendentemente l'errore acustico dei timestamp nativi. Il labiale resta, come già previsto dal renderer, una stima delle forme della bocca ancorata alle parole e all'energia audio, **non una misura nativa dei singoli fonemi**.

Gli strumenti locali già usati permettono questo recupero e la relativa validazione. `alignSpeechSegments` può produrre invece intervalli stimati proporzionali quando mancano gli ancoraggi: quel fallback non soddisfa la richiesta attuale. L'analisi di energia e i generatori di visemi non sono riconoscitori di parole. Nei comandi disponibili e nel Python corrente non risultano Whisper/WhisperX/Vosk/MFA/Aeneas installati; i percorsi sperimentali host MuseTalk/LatentSync contengono encoder audio/Whisper per il movimento labiale, non un forced-aligner italiano già validato e collegato al contratto Daily. Non serve introdurli per questo caso.

Una futura implementazione dovrà continuare a respingere lettere/numeri oltre PCM, trascrizioni diverse, regressioni temporali o altri errori. Il campione ha un solo punto terminale problematico: non giustifica ignorare indiscriminatamente la punteggiatura interna o tutti gli sforamenti.

## 4. Endpoint OpenAI e limite della diagnosi del 429

L'adapter effettivo è `conclavia-avatar-kit/src/features/speech/server/openai.ts`, `openAiSpeechWordTimings`:

```text
POST https://api.openai.com/v1/audio/transcriptions
model: whisper-1
response_format: verbose_json
timestamp_granularities[]: word
language: it
temperature: 0
prompt: copione del passaggio
file: WAV ottenuto dal PCM sintetico già registrato
```

Non è una nuova richiesta di sintesi vocale né una chiamata Responses per ragionamento. Limiti locali: WAV fino a 120 s, testo fino a 4.000 caratteri, timeout 90 s, nessun retry automatico. Il take di 38,80 s rientra in tali limiti.

Il log conserva una richiesta alle `2026-10-27T14:37:06.301Z`, HTTP 429, request ID `req_8c4ec199ab9047a4a700e05ad4276e9c`. **Il body dell'errore viene cancellato dall'adapter** e non sono salvati `error.code`, `error.type`, messaggio o `Retry-After`. La classificazione generale già presente per le chiamate editoriali non viene usata da questo adapter audio.

La [documentazione OpenAI sugli errori](https://developers.openai.com/api/docs/guides/error-codes) distingue più cause di 429, fra cui rate limit, credito esaurito e limiti di spesa. Con i log attuali **non è possibile classificare retroattivamente questo caso**. Il numero di richieste di questo processo, da solo, non esclude limiti condivisi dell'account. Non sono state fatte nuove richieste per diagnosticare il saldo.

Un miglioramento futuro strettamente diagnostico sarebbe conservare codice/tipo sanificati e `Retry-After` prima di scartare l'errore; non è implementato qui e non è necessario per recuperare localmente questi due take.

## 5. Riutilizzo integrale e marker

I due audio sono conservati integralmente nelle risposte ElevenLabs originali; l'introduzione ha anche PCM e metadati di parole già validati. Il secondo PCM si recupera senza perdita da `audio_base64`, con **lo stesso SHA-256**, senza altra sintesi.

Il recupero locale dei metadati nativi può evitare una nuova richiesta ASR, ma **non risolve né cancella l'incertezza economica del precedente 429**. Il marker `.asr-attempt.json` resta intatto e deve continuare a impedire una ripetizione automatica di quella richiesta. Non creare un `.asr.json` che faccia passare i timestamp ElevenLabs per una risposta OpenAI; la provenienza deve restare `elevenlabs-native-characters`.

I marker vocali `.attempt.json`, il marker ASR, le risposte e la cache sono rimasti invariati, verificati con impronte prima/dopo. Nessuna cache operativa è stata aggiornata da questa diagnosi.

## 6. Ripetibilità sugli altri passaggi, costi e rischi

Il copione è diviso dall'algoritmo esistente in **9 passaggi**. Due registrati, **7 ancora non registrati**. Un solo take problematico su due non fornisce un tasso di fallimento attendibile.

La stessa condizione può ripresentarsi su altre punteggiature finali. Possono inoltre emergere problemi diversi, come testo normalizzato non equivalente, numeri, durate nulle o regressioni: la correzione terminale non li risolve automaticamente e non deve renderli ammissibili. Ogni passaggio va validato singolarmente.

- **Diagnosi e recupero locale dei due take: zero nuove chiamate provider**. Nessun nuovo addebito del progetto in questa attività.
- L'addebito già avvenuto per la sintesi precedente e l'esito economico del 429 restano quelli documentati, senza cifre inventate.
- Un eventuale ASR futuro avrebbe tariffa pubblicata Whisper di [$0,006/minuto](https://developers.openai.com/api/docs/models/whisper-1): circa $0,0039 teorici per 38,80 s, prima di arrotondamenti/imposte. Non è una spesa sostenuta né una proposta di ripetere il tentativo incerto.
- Completare l'intero Daily richiederà ancora le normali sintesi dei sette passaggi mancanti, da effettuare successivamente; questo recupero non rende gratuita la restante voce e non garantisce già la sincronizzazione degli audio non prodotti.

**Raccomandazione:** correggere soltanto il trattamento conservativo della coda di punteggiatura nel parser canonico ElevenLabs, con regressioni mirate sul campione e sui casi che devono restare respinti. Poi riusare i due PCM e i timestamp nativi già prodotti, mantenendo tutti i marker. Nessuna modifica al renderer, alla voce, al copione o al modello ASR necessaria per questo difetto.

## Evidenze offline

Directory privata:

```text
.tg-artifacts/rehearsals/2026-10-27/alex2-r26-historical/alignment-diagnosis-20261027/
```

`diagnosis.json`: violazione esatta, dimensioni/durate, SHA-256 originali, esiti dei due adapter, risultati dell'assemblaggio e marker preservati. `word-anchors-diagnostic-only.json`: ancoraggi ottenuti per il solo confronto offline, **non importati nella cache di produzione**. Nessun audio/video nuovo generato. Il Daily del 28, le impostazioni, la selezione e il copione non sono stati modificati.
