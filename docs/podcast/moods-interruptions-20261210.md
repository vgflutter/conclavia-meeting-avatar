# Podcast: mood configurabili e prova OpenAI del 10 dicembre

L’editor originale conserva la scelta di due o tre AI e del provider di ciascun personaggio. Aggiunge controlli espliciti per l’interpretazione delle frasi, le espressioni, le reazioni in ascolto e la sovrapposizione delle voci. Il Kit rimane proprietario del renderer e del mixer; scelte editoriali, prompt e persistenza sono nel consumer Meeting. Daily e onboarding non adottano una nuova identità.

## Controlli della puntata

| Impostazione | Effetto | Compatibilità |
| --- | --- | --- |
| `moodStyle` | Sobri, Naturali o Marcati; guida il mood/intensità generati per ogni frase e i tag vocali ElevenLabs | Assente = Classici, stessa regia precedente |
| `expressionStrength` | Forza visiva di occhi, sopracciglia e muscoli del volto, da 0 a 1 | Assente o 0,5 = posa originale |
| `listenerReactivity` | Reazioni finite e distinte in ascolto: dubbio, obiezione, sorpresa, accordo e altri mood | Assente o 0,5 = comportamento originale |
| `allowInterruptions` | Consente repliche incalzanti e interruzioni pianificate | Interruttore già esistente |
| `interruptionOverlapMs` | Sovrapposizione massima realmente udibile, da 0 a 650 ms; zero mantiene l’alternanza | Assente = 420 ms precedenti |

Il preset Bitcoin nuovo usa mood Marcati, espressioni 85%, reazioni 80% e sovrapposizione 320 ms. La GUI permette di modificarli. Pazienza, tensione e tendenza a interrompere restano parametri del singolo personaggio, con i preset Calmo/Serrato/Acceso già presenti. Il mood segue gli argomenti; non impone una lite, un accordo o una quota di emozioni.

I parametri sono validati, salvati nel modello e conservati nello snapshot della sessione. Modificare la puntata vale per le nuove sessioni. I controlli visivi sono disponibili senza ospite; nel formato con ospite la GUI li disabilita e spiega il limite. I tre AI non perdono il terzo personaggio quando un vecchio record riserva uno spazio ospite: un quarto partecipante effettivo richiede un cambio di formato, segnalato esplicitamente.

La scena espressiva condivisa supporta anche due AI, con sottotitoli nel canvas. Studio e uscita separata usano la stessa regola, senza duplicare i sottotitoli. Le vecchie scene a due prive delle nuove impostazioni mantengono il percorso precedente. I valori del renderer aggiornati a clock fermo applicano un nuovo input una volta; una pausa invariata resta ferma e il silenzio misurato chiude la bocca.

## Voce, interruzioni e camera

Con un nuovo `moodStyle`, `podcastVocalDirection` traduce le frasi AI salvate in tag vocali puntuali per ElevenLabs. Una domanda, un’obiezione e una concessione possono avere interpretazioni differenti; testo pronunciato e cue nativi restano quelli originali. Nessun time-stretch, voce sostitutiva o nuova generazione del testo. Offset non allineati o tag oltre il limite non vengono inventati.

Il player canonico permette al massimo due voci contemporanee, per una breve coda PCM completata. Esclude ospiti umani, stesso interlocutore e chiusure, evita sovrapposizioni consecutive e conserva una sola richiesta HTTP vocale attiva. Con una durata esplicita, un nuovo challenge con disaccordo/dubbio intenso può prendere la parola anche da un interlocutore calmo. L’attenuazione 0,7/0,3 favorisce la voce entrante; la durata configurata non garantisce un’interruzione se l’audio successivo non è pronto.

La camera automatica passa a due interlocutori durante la sovrapposizione effettiva; le scelte manuali restano autoritative. Mood e camera non possono aprire la bocca di chi non ha audio in riproduzione.

## Prova reale e consumi

Nuova identità privata `openai-mood-test-20261210`, separata dai piloti e dalla precedente prova multiprovider. Directory `.local/podcast-episodes/openai-mood-test-20261210`.

- Tre personaggi Alex/Lia/Nico, tutti OpenAI `gpt-6.1-sol`, con prospettive e caratteri separati. Cinque interventi più chiusura; quattro fonti Bitcoin già verificate e conservate come byte identificati.
- **8 richieste LLM**, comprese due revisioni fuori onda; **24.533 token input e 3.111 output**. Tetto congelato 10 richieste, con 2 riservate al controllo finale: le 8 posizioni di generazione sono consumate. Nessun ulteriore esperimento o uso delle riserve per rigenerare.
- **6 richieste TTS**, **1.502 caratteri inviati inclusi i tag**, **662 crediti ElevenLabs confermati**, nessuna ricevuta dal consumo sconosciuto. Voci italiane esistenti Alex 2, Roberta e Nico. Limiti congelati 6 invii / 3.000 caratteri / 3.000 crediti conservativi.
- **11 cue native per frase**, PCM totale 71,36 s. La verifica successiva di riuso effettua zero invii provider.
- Nessun fixture nel database reale e nessuna pubblicazione. Marker, risultati, hash e ricevute sono preservati; i vecchi budget rimangono chiusi.

Il dialogo generato contiene attenzione, curiosità, disaccordo e dubbio. È una prova tecnica breve con un’obiezione esplicita, non l’attestazione di una conversazione lunga o di tre provider diversi.

## Video consegnato e limiti delle prove

File: `.local/podcast-episodes/openai-mood-test-20261210/deterministic-export/conclavia-openai-mood-test.mp4`.

Visione locale: <http://localhost:3110/proof-video.mp4>. Il lettore espone soltanto quel file, con GET/HEAD e Range verificati; il link non pubblica il video su un servizio remoto. `delivery-verification.private.json` registra identità e controllo di consegna.

**1920×1080, 30 fps, H.264/AAC stereo, 72,5 s**, sottotitoli incisi nel canvas e traccia testo/VTT. Export deterministico offline del dialogo e delle voci reali in cache, usando `StudioRenderer`, `podcastStudioFrame`, `speechFrameAt`, la regola `overlapAllowed` e il mixer canonico. Backend Canvas temporaneo soltanto in `/tmp`, senza dipendenze aggiunte ai consumer o implementazioni grafiche duplicate.

Il terzo intervento entra con una sovrapposizione programmata di **319,958 ms**. L’analisi canonica rileva entrambe le sorgenti vocali udibili per circa **210 ms**. Il mix resta sotto il clipping. Le sei sorgenti sono riconosciute nel file codificato con correlazioni 0,999741–0,999982; tre confronti AAC contro WAV restituiscono scostamento zero campioni e correlazione minima 0,999837. Timeline, provenienza, WAV, VTT, fotogrammi e `verification.private.json` sono accanto al video.

Separatamente, la GUI originale è stata operata in Chrome tramite il lettore privato su loopback 3110: sei avanzamenti, sei risposte vocali identiche alla cache e massimo una HTTP vocale simultanea, senza inoltrare API reali. `playback-status.private.json` conserva la ricevuta. Questa prova del trasporto GUI non misura l’overlap udibile del browser né la latenza di generazione live. La cattura MediaRecorder è stata avviata ma non viene presentata come file finalizzato: il controllo macOS non ha più attivato lo Stop; la revisione automatica ha respinto la chiusura della finestra per rischio di perdere la cattura. La finestra è conservata con il limite automatico già previsto di 20 minuti. Il MP4 consegnato è l’export deterministico descritto sopra.

## Verifiche

313 test del Kit, typecheck, `check:features` e `check:consumers` positivi sul sorgente condiviso `0f50e9105b20342cdac451a47b0d8554fa79f04fc910d06809c3fe91cbd3970c`. Test pertinenti del motore/player/sicurezza podcast e delle impostazioni positivi; 25 controlli puri di protocollo/clock/metriche positivi. Le prove browser/API che richiedono il server di fixture non sono incluse in quei 25: due tentativi di selezione iniziale li hanno inclusi erroneamente, fallendo per browser headless e base URL assenti, prima della selezione corretta.

Entrambi i consumer hanno build isolate con provider disabilitati e configurazioni generate ripristinate: Onboarding `.next-build-podcast-moods-final-20261210`; Meeting `.next-build-podcast-moods-reviewed-20261210`. Log sotto `.local/podcast-moods-20261210` nei rispettivi repository. L’anteprima normale 3107 è separata dal lettore privato 3110 e dal suo upstream di sola GUI 3111.

## Correzione del volto dopo la segnalazione dell’utente

Il primo export mostrava un difetto reale del disegno editoriale: il naso attraversava la lente destra, la barba applicata nella scala dei capelli produceva un secondo bordo del mento e i riflessi chiari raddoppiavano barba e labbro. La correzione canonica è in `conclavia-avatar-kit/src/lib/podcast-originals/{editorial,acting}.ts`: naso corto sotto la zona delle lenti, occhiali disegnati per ultimi con astina più corta, barba sfumata e ritagliata sul volto effettivo, riflessi dei capelli attenuati e nessuna seconda linea luminosa sulla bocca a riposo. Capelli grigi e occhiali mantengono l’identità del personaggio.

Il video è stato riesportato usando gli stessi PCM, cue, sottotitoli e sovrapposizioni: zero nuove richieste OpenAI o TTS. WAV e VTT sono identici al primo export; anche l’audio decodificato integralmente dai due MP4 è identico byte per byte. Il nuovo MP4 conserva 1920×1080, 30 fps e 72,5 s; SHA-256 `6063fdd1213cfeea61e7730c9d2bcc5af2fef9bbedc95d0abae109449a913962`. Il link aggiornato è <http://localhost:3110/proof-video.mp4?v=face-cleanup>, verificato con HEAD 200, Range 206 e confronto integrale dei byte HTTP. L’export precedente, compresa la verifica audio originale, è conservato in `deterministic-export-before-face-cleanup`; `deterministic-export/face-cleanup-verification.private.json` documenta il confronto. Nessun marker o registro di consumo è stato modificato.

Le immagini e i sorgenti precedenti sono conservati per confronto in `.local/face-cleanup-20261210` nel Kit e nella directory privata della prova. L’audit offline confronta 144 pose prima/dopo: otto mood, bocche a riposo/A/M-B-P e due inclinazioni, con 48 verifiche della chiusura della bocca. Anche un fotogramma estratto dal nuovo MP4 è stato ispezionato.

Sul sorgente condiviso `32b92778bd2f0e20847fd4aea945632adeaf0a08fb7620d9eb5a317bf730a1d7` passano nuovamente 313 test Kit, typecheck, `check:features`, `check:consumers`, 89 test Meeting e 82 test Onboarding, oltre a ESLint Onboarding. Entrambe le build isolate `.next-build-podcast-face-cleanup-20261210` passano, con configurazioni ripristinate. Meeting conserva tre warning non bloccanti di tracing per artefatti Telegram preesistenti; Onboarding non ha warning. Prove in `.local/podcast-face-cleanup-20261210` nei consumer.
