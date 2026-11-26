# Rehearsal audiovisivo storico — 27 ottobre 2026

## Separazione implementata

Il renderer e la sintesi esistenti sono già utilizzabili senza una nuova redazione. Il precedente comando di rehearsal passava però attraverso `produceTg`, il rinnovo dei controlli live e l'approvazione riferita alla giornata corrente. Per una prova storica ciò impediva di raggiungere i media.

Aggiunta l'opzione esplicita **`--historical` al comando privato esistente `daily:rehearsal-media`**. Il ramo storico usa direttamente le stesse funzioni `synthesize`, `renderMedia` e `inspectFinalMedia`: nessuna copia del renderer, dell'avatar, del trasporto vocale o della pipeline editoriale. Il ramo ordinario non seleziona questa modalità.

La modalità storica:

- Richiede conferma esplicita, revisore, snapshot, revisione e hash del copione.
- Verifica A/B originali sul medesimo testo, score, ricerca e prodotto, usando l'istante dell'ultimo controllo originale soltanto per accertare la validità di quella prova archiviata. Non modifica `checkedAt`, la data dell'edizione o il testo; non dichiara attuali i rapporti scaduti.
- Crea un ID privato distinto e una ricevuta legata all'intero snapshot. La sintesi accetta tale ricevuta soltanto nel percorso `.tg-artifacts/rehearsals/DATA/NOME/artifacts`, con pubblicazione esplicitamente disabilitata e senza symlink di destinazione.
- Non importa né chiama ricercatore, writer, database, scheduler, uploader o publisher. Nel processo storico sono consentiti solo gli endpoint della voce ElevenLabs e dell'eventuale allineamento audio OpenAI. Le chiamate editoriali sono negate.
- Usa un solo take/cache e un'unica sincronizzazione per le due composizioni native. I marker di tentativo già esistenti impediscono la ripetizione automatica di richieste vocali o ASR incerte.
- Marca il manifest con `demo: true` e `historicalRehearsal`, `publicationEligible: false`; il ramo storico prevede la sovrimpressione **«PROVA STORICA · NON PUBBLICABILE · 2026-10-27»**. La verifica reale successiva ha rilevato che non è visibile nei fotogrammi del landscape: vedere il limite annotato sotto. I gate di approvazione pubblica rifiutano questi manifest indipendentemente dall'età dei controlli.
- Conserva le verifiche locali dei media codificati: due formati, audio presente, durata, fps, integrità, sottotitoli/timeline. Non emette una revisione editoriale finale o un'approvazione alla distribuzione.

La produzione ordinaria mantiene finestra di attualità, rinnovo A/B, approvazione manuale, controlli finali e gate di pubblicazione. Non sono cambiati modelli, effort, prompt editoriali, identità visiva, parametri di Alex 2, date o programmazione.

## Primo tentativo reale

Snapshot originale: job `6ae040d53a80c1de325ac358`, revisione **26**, copione:

```text
18b70b70c1a7e121bf8fc3df89611f5e59d9eaec071538a53365541f28e586a0
```

A originale positivo alle `2026-10-27T07:38:15.648Z`; B originale positivo alle `2026-10-27T07:41:55.295Z`. Esiti e binding verificati, nessun rinnovo o modifica. La conferma dell'utente è registrata nella ricevuta del solo rehearsal storico.

ID privato: `e7707cadbec0963cd77f1e29`. Directory:

```text
/Users/vins/work/conclavia-meeting-avatar/.tg-artifacts/rehearsals/2026-10-27/alex2-r26-historical/
```

**Esito reale: bloccato durante voce/allineamento; rendering non iniziato.**

La voce configurata è stata riconosciuta come Alex 2. ElevenLabs ha restituito due take audio HTTP 200. Il primo ha superato i controlli di sincronizzazione; il secondo è stato conservato ma ha richiesto il fallback di allineamento già esistente con OpenAI. Quest'ultimo ha risposto **HTTP 429**. Il codice nativo di dettaglio dell'errore non è conservato nei log disponibili: non è possibile stabilire con certezza se si tratti di quota esaurita o rate limit temporaneo. Nessuna nuova richiesta diagnostica, retry o rigenerazione vocale eseguita dopo l'arresto.

| Operazione | Esito osservato | Tempo |
| --- | --- | ---: |
| Identità voce ElevenLabs | HTTP 200 | 0,343 s fino agli header |
| Sintesi introduzione, 89 caratteri | HTTP 200, audio 6,96 s | 3,680 s fino agli header |
| Sintesi prima notizia, 646 caratteri | HTTP 200, audio 38,80 s | 11,200 s fino agli header |
| Allineamento OpenAI del secondo take | HTTP 429 | 1,143 s fino agli header |
| Fase completa voce/allineamento | Interrotta | **16,519 s reali** |
| Rendering e controllo video | Non avviati | Non disponibili |

Le durate delle singole richieste misurano l'arrivo degli header e non l'intero download; la fase complessiva comprende elaborazione locale e risposta. Sono disponibili **45,76 secondi di audio parziale**, non un master né un prodotto con sincronizzazione completa. Nessun MP4 portrait o landscape è stato generato; durata reale della puntata non disponibile.

Consumi osservati: **due richieste di sintesi per 735 caratteri complessivi inviati**, una lettura dell'identità voce, un tentativo di allineamento. I provider non hanno restituito nei metadati conservati l'addebito monetario o i crediti effettivamente detratti: costo finale **non disponibile**, non assunto pari a zero. Nessuna chiamata LLM editoriale o nuova ricerca.

Risposte ElevenLabs con PCM, take validato dell'introduzione e marker dell'allineamento fallito sono conservati nella cache privata sotto `artifacts/e7707cadbec0963cd77f1e29/.speech/alex2/`. Un eventuale proseguimento dovrà rispettare il marker ASR incerto e riusare l'audio salvato, senza risintetizzare automaticamente.

## Verifiche eseguite

- Test nuovi: **5/5** positivi, con provider simulati o vietati. Originali storici validi senza diventare attuali; alterazioni di testo, ricerca, A/B e revisione respinte; conferma e percorso privato obbligatori; sintesi ordinaria ancora protetta; manifest storici rifiutati dalla pubblicazione.
- Suite TG completa: **266 casi, 238 passati, 28 integrazioni opzionali saltate, 0 falliti**.
- Typecheck e lint dei file interessati: positivi.
- Build separata webpack `.next-build-verify`: positiva.
- Identità video: **17 impronte approvate corrispondenti**.
- `git diff --check`: positivo.
- Hash del piano Daily invariato dopo l'esecuzione. Nessuna scrittura al database o intervento sul Daily del 28. Prova del 26 non modificata.

File interessati: `src/lib/tg/historical-rehearsal.ts` (ricevuta/verifica e isolamento), `scripts/tg/historical-rehearsal-media.ts` (adattatore privato), una diramazione in `scripts/tg/rehearsal-media.ts`, opzione strettamente verificata in `src/lib/tg/media.ts`, metadato in `types.ts`, diniego pubblico in `review.ts`, sola etichetta condizionale in `scripts/tg/daily-render-surface.ts`, relativi test. Nessuna modifica al kit avatar, alla pipeline editoriale o al timer.

## Log e ripresa

Il comando eseguito è quello ordinario della prova con l'opzione storica:

```sh
npm run daily:rehearsal-media -- --historical \
 --rehearsal=alex2-r26-historical \
 --snapshot=.tg-artifacts/reviews/2026-10-27/product-handoff/job-readonly-snapshot.json \
 --source-revision=26 \
 --script-sha256=18b70b70c1a7e121bf8fc3df89611f5e59d9eaec071538a53365541f28e586a0 \
 --reviewer=vins --confirm-text
```

Artefatti: `historical-authorization.json`, `frozen-source.json`, `isolation.json`, `production-metrics.jsonl`, `media-result.json`. Il `--dry-run` con gli stessi argomenti verifica lo snapshot senza provider o media. Non ripetere la prova per aggirare un marker di addebito incerto. Il primo risultato bloccato è stato successivamente archiviato in un file `media-result-before-native-recovery-<sha256>.json`, con suffisso derivato dal contenuto; il log append-only conserva il 429 originale.

## Ripresa con parser terminale corretto

Autorizzazione successiva dell'utente: correggere esclusivamente il parser nativo ElevenLabs e completare la medesima prova privata. Nessuna revisione editoriale, ricerca, nuova approvazione pubblica o modifica al renderer.

Modifica canonica in `conclavia-avatar-kit/src/features/speech/server/elevenlabs.ts`: quando il solo suffisso finale di punteggiatura/spazi supera la durata PCM, al massimo di **100 ms**, gli estremi della parola provengono dai caratteri pronunciati validi; il testo conserva la punteggiatura. **La tolleranza generale resta 20 ms**. Il parser continua a verificare testo esatto, ordine, valori finiti, intervalli positivi e limiti delle lettere; non altera gli array originali. La punteggiatura entro durata mantiene i suoi timestamp precedenti.

Regressioni in `conclavia-avatar-kit/tests/elevenlabs-speech.test.ts`: punto terminale a +80 ms, quote terminali, introduzione valida invariata, array immutabili; rifiuto di lettera/segno combinante fuori durata, punteggiatura interna anomala, sforamento oltre 100 ms, regressioni di inizio/fine, intervalli invertiti, NaN, tempi negativi, testo sostituito e punteggiatura isolata senza parlato.

Verifiche eseguite dopo la modifica:

- **248/248 test del kit**, inclusi anatomia, movimento, playback e speech; **18/18 test Meeting** relativi ad Alex 2, sincronizzazione, cache e isolamento storico. Nessun provider reale nei test.
- `check:features`, `check:consumers` e typecheck del kit: positivi.
- Build webpack separate di **Meeting e Onboarding**: positive; nessuna modifica persistente alla configurazione dei consumer.
- Identità audiovisiva: **17 impronte approvate invariate**.
- Due take originali riverificati offline attraverso l'adapter effettivo: **6,96 s / 15 parole** e **38,80 s / 101 parole**. PCM identici tramite SHA-256, introduzione con gli stessi ancoraggi, secondo take con «ufficiale.» a **37,76–38,80 s**. Zero chiamate provider.
- Recupero esplicito del secondo `.pcm` e dei metadati nativi `.json`, con provenienza `elevenlabs-native-characters`. Nessun `.asr.json` creato. File originali e marker ASR invariati, con impronte nella ricevuta privata **`native-recovery-receipt.json`**.

Preflight gratuito prima della sintesi: identità **Alex 2 - daily**, modello `eleven_v4` e digest della configurazione uguali ai take originali; quota inclusa residua **108.990**, superiore ai **4.275 caratteri** dei sette passaggi mancanti. Nessun cambio piano, acquisto o modifica alle impostazioni. Lettura tramite [endpoint ufficiale della sottoscrizione ElevenLabs](https://elevenlabs.io/docs/api-reference/user/subscription/get). Il saldo OpenAI non è stato verificato con richieste a pagamento.

Ripresa attraverso lo **stesso entrypoint storico**, stessa ricevuta, ID privato, revisione 26 e hash. I due take esistenti sono stati riutilizzati integralmente; soltanto i **sette passaggi mancanti** hanno richiesto sintesi. Tutti e nove i take hanno timestamp nativi accettati; **zero nuove richieste OpenAI/ASR e zero retry**. Il difetto terminale a +80 ms compare in otto dei nove take, compreso il secondo già salvato; nessuna anomalia delle lettere rilevata. `complete-voice-validation.json` conserva il dettaglio.

Voce e sincronizzazione completate in **74,238 s reali**. Audio nativo totale **319,04 s**, master assemblato **323,48 s (5:23,48)** con pausa iniziale pulita di **2 s**; **26 cue** agganciati alle parole e **5.172 intervalli di visemi** derivati dall'audio. Il gesto finale `point-down` resta ancorato alla parola **«commenti»**, a **315,26 s** della timeline. Nessun time stretching.

Lettura gratuita successiva alla voce: contatore account **12.079 → 13.545**, variazione osservata **1.466 crediti**; 107.524 residui. I caratteri inviati alle sette sintesi sono 4.275: non sono equiparati automaticamente ai crediti addebitati. La variazione del contatore è una misura dell'account nell'intervallo, non un estratto di fatturazione per richiesta. **Costo monetario non disponibile**; header `chargedCharacters` non esposto. Evidenze in `credit-preflight.json`, `credit-postflight.json` e `production-metrics.jsonl`.

**Esito finale: completato, esclusivamente storico e privato.** Entrambi i master sono disponibili; nessuna pubblicazione o distribuzione effettuata.

| Fase della ripresa | Tempo reale registrato |
| --- | ---: |
| Voce, riuso cache, allineamento e assemblaggio | 74,238 s |
| Avvio host di rendering privato | 0,035 s |
| Rendering dei due formati e completamento pacchetto | 2.235,578 s — 37 min 15,578 s |
| Controlli dei media codificati | 6,600 s |
| **Totale dell'esecuzione applicativa** | **2.316,458 s — 38 min 36,458 s** |

Intervallo registrato: `2026-10-27T15:07:22.946Z`–`2026-10-27T15:45:59.381Z`. Il totale non include sviluppo, test/build e recupero offline precedenti. Le misure sono quelle reali del processo, non una stima dalla durata del video. Il log non misura separatamente le due composizioni: timestamp dei file indicano circa 31 min 51 s per il landscape e 5 min 16 s per il portrait, **stime da filesystem**, non due durate di fase strumentate. La causa del lungo intervallo landscape non è determinabile da questa telemetria e non viene attribuita ai provider vocali. Nessuna ottimizzazione aggiuntiva avviata.

File finali sotto `.tg-artifacts/rehearsals/2026-10-27/alex2-r26-historical/artifacts/e7707cadbec0963cd77f1e29/`:

| File | Formato | Durata | Byte | SHA-256 |
| --- | --- | ---: | ---: | --- |
| `portrait.mp4` | 1080×1920, 9:16, H.264/AAC, 50 fps | 323,48 s | 58.336.355 | `2d9b2ea7eeee0e442507fe4a840f0acd0a5506f004a45e6bd6b01c6831858949` |
| `landscape.mp4` | 1920×1080, 16:9, H.264/AAC, 50 fps | 323,48 s | 53.942.578 | `5006793507178649944178279b337efbf5efb87508e884d3b7042775e6b5da09` |

Presenti anche `audio.mp3`, `captions.vtt` e `manifest.json`, soltanto nel pacchetto privato. Decodifica integrale dei due video riuscita, sottotitoli e manifest coerenti, durata audio completa. Tracce **AAC identiche byte per byte** nei due MP4: SHA-256 `3e9f740a8722ff67b782170822e5fd586b96fcde0936a3412a170157785cf261`. RMS 0,14942, picco 0,85559, clipping rilevato **0**; silenzio iniziale circa 0,037 s, coda circa 1,300 s. La pausa fra apertura e prima notizia resta 2 s.

Verifica successiva indipendente: copione/revisione 26 e ricevuta storica corrispondenti; configurazione vocale e piano Daily invariati; tutti i file originali della cache e il marker ASR conservano le impronte precedenti; lock del processo rilasciato. **7 nuove sintesi / 4.275 caratteri, zero nuove chiamate OpenAI, zero retry.** Evidenze con tempi, asset e misure in `completion-verification.json`, `media-result.json`, `media-inspection.json` e nel log append-only. Nessuna modifica alla prova del 26, al database o al Daily ordinario del 28.

Limite rilevato nella verifica visiva dei file codificati: la sovrimpressione storica prevista dal wrapper non è visibile nei campioni landscape a 1, 120 e 315,8 s né nei campioni portrait a 1 e 315,8 s. Nessuna modifica al renderer effettuata in questa prova. Restano attivi manifest storico, percorso privato, ricevuta e diniego dei gate pubblici. Il movimento verso i commenti è visibile a 315,8 s in entrambe le composizioni. Un campionamento statico non certifica da solo naturalezza del movimento o precisione acustica del labiale: la valutazione audiovisiva finale resta all'utente. Il 429 precedente conserva il suo esito economico non classificabile; il recupero nativo non lo trasforma in una richiesta ASR riuscita.

## Correzione della sovrimpressione storica

Correzione successiva richiesta dall'utente, limitata a `scripts/tg/daily-render-surface.ts`. Il renderer canonico lascia sul canvas la trasformazione dallo spazio logico a quello di esportazione: **1,5×** in entrambi i formati. Il wrapper disegnava invece la banda usando già `canvas.width/height` in pixel fisici, senza azzerare la trasformazione. La coordinata verticale risultava nuovamente moltiplicata per 1,5 e cadeva oltre il bordo. Inoltre ereditava il `textBaseline` del renderer.

La sovrimpressione ora usa un proprio `save`/`restore`, trasformazione identità, alpha e baseline espliciti. Landscape: banda in alto a destra, x=52% e y=7%, larga 43%, alta 44 px, carattere 22 px. Portrait: sotto il marchio e sopra il titolo, x=7% e y=10,5%, larga 86%, alta 48 px, carattere 24 px. Le posizioni lasciano libere le aree inferiori social, il volto e le mani. Il testo comprende «PROVA STORICA · NON PUBBLICABILE» e la data originale.

La condizione richiede `historicalRehearsal.kind === 'historical-private'` e `publicationEligible === false`. Nessuna etichetta per Daily ordinari o semplici demo. **Nessuna modifica a ricevute, verifica A/B, approvazioni, isolamento, gate di pubblicazione o distribuzione.**

Regressione reale locale: `TG_VISUAL_TESTS=1 node --test tests/scripts/historical-label.visual.test.mjs`. Usa fixture sintetiche, Chromium/FFmpeg locali e solo GET loopback. Verifica il contrasto della banda e la maschera dei caratteri attesi sui **pixel decodificati da H.264**, non sul manifest: entrambi i formati hanno superato il controllo, con 100% dei pixel interni dei caratteri attesi e dello sfondo campionato. Una banda senza testo non supera il test. Controllati anche posizione nelle safe area, ripristino dello stato canvas, assenza nei frame ordinari/demo/marker non storico e rimozione della scritta dopo un cambio di modalità. Test positivo: **3/3** (padre e due formati). Il confronto iniziale pixel-perfect dell'intera scena è stato sostituito con controlli della regione e dello stato: il rasterizzatore produce differenze fuori dall'etichetta anche tra preparazioni equivalenti, estranee al requisito.

Verifiche aggiuntive: **5/5** test storici/gate, **1/1** test di isolamento del server Mac, typecheck, lint dei file interessati e `git diff --check` positivi. Nessuna dipendenza, chiamata provider o modifica al kit condiviso in questa correzione.

Prova visiva privata sul vero manifest storico: **2 secondi per formato**, 1920×1080 e 1080×1920, 50 fps, riusando audio e sincronizzazione esistenti dal secondo 1. Entrambi i file sono stati decodificati integralmente e i fotogrammi estratti sono stati ispezionati visivamente: etichetta leggibile in entrambi, senza sovrapposizione a marchio, titolo, volto o mani. Tempo reale della prova: **6,927 s**. Percorsi:

```text
.tg-artifacts/rehearsals/2026-10-27/alex2-r26-historical/historical-label-proof/landscape.mp4
.tg-artifacts/rehearsals/2026-10-27/alex2-r26-historical/historical-label-proof/portrait.mp4
```

`historical-label-proof/report.json` conserva hash, durata, risoluzioni e assenza di chiamate provider. I precedenti master completi restano conservati nella versione originale: **non sono stati rigenerati o sostituiti**. Nessuna nuova voce, copione o pubblicazione.
