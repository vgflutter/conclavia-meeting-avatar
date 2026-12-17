# Podcast: prova audiovisiva del 10 dicembre 2026

Il pilot Bitcoin usa il copione versionato in `src/lib/podcast/pilot-bitcoin.ts`: dodici interventi e tre identità virtuali. È un campione editoriale preparato, distinto da una conversazione generata dal vivo e dalla futura puntata completa. I file locali non costituiscono una pubblicazione social o un'approvazione del prodotto.

## Preparazione della voce

Il comando esplicito `scripts/podcast/prepare-poc-audio.ts` riusa il trasporto canonico del kit. Il primo tentativo Inworld è stato conservato; il catalogo di sola lettura ha poi risposto 401. Nessun reinvio o cambio di provider avviene automaticamente.

Il piano e le ricevute private sono in `.local/podcast-poc/20261210`. Ogni richiesta ha un'impronta legata al testo e alla voce, un marker scritto prima dell'invio e un risultato verificato tramite SHA-256. Un marker senza audio confermato resta incerto e ferma il reinvio. Il riavvio riusa i file conclusi. I limiti non si azzerano cambiando la destinazione dei file.

La preparazione crea PCM/WAV, MP3, VTT e `audio.json` sotto `public/podcast/pilot-bitcoin`, senza attivare provider nel browser o modificare i flag dell'applicazione. La durata e i confini degli interventi derivano dai campioni PCM, non da un conteggio di parole. I tempi di parola nativi vengono usati solo se compatibili con testo e durata; altrimenti il manifesto dichiara confini dell'intervento misurati. Il labiale derivato da testo e PCM è esplicitamente un'approssimazione, non un'analisi fonetica certificata.

## Recupero vocale effettivamente eseguito

Il recupero esplicito usa `prepare-eleven-poc-audio.ts`, attraverso `elevenLabsSpeechPcm` del kit, modello `eleven_v4`. Tre voci già presenti nell'account: Alex 2, Roberta e la precedente Daily IT — Alex. Non sono state create o clonate voci. Il programma contiene undici sorgenti pagate: dieci interventi separati e una sola sorgente Alex con `t09` e `t12`.

La sorgente combinata è divisa fra parole native complete dentro venti millisecondi di silenzio misurato. Le due parti, ricongiunte, conservano tutti i 241.920 campioni originali. Non viene accelerato il parlato o ritagliata una parola. La prova acustica e gli hash sorgente/parti restano privati. Quattro test sintetici verificano conservazione dei campioni e rifiuto di tagli attraverso voce o confini testuali non misurati.

Il totale cumulativo è dodici tentativi di sintesi, incluso quello Inworld incerto, e 1.574 caratteri inviati inclusi i tag. Undici risposte ElevenLabs sono concluse. I costi dichiarati dalle risposte sommano 657 crediti, uguali alla variazione osservata del contatore dell'account; il limite era 2.500 crediti. Non ci sono stati reinvii, ASR, altri modelli o pubblicazioni. Il marker Inworld resta conservato separatamente.

```sh
TG_PUBLISH_ENABLED=false node --conditions=react-server --import tsx --env-file-if-exists=.env.local scripts/podcast/prepare-eleven-poc-audio.ts --confirm --verify-reuse
```

Questa modalità verifica le dodici parti già registrate senza inviare sintesi e senza riscrivere i file pubblici. La prova ha riusato tutte le parti con zero nuove richieste. La traccia è WAV mono a 24 kHz, dura **74,660 secondi** e tutti i dodici interventi hanno tempi di parola nativi. La misura sul WAV decodificato è −16,28 LUFS, −1,48 dBTP e LRA 3,00; questi numeri non costituiscono un'approvazione percettiva delle voci.

## Esportazione deterministica

La pagina di programma espone `window.__PODCAST_POC__` con `ready`, `duration`, `seek(seconds)`, `canvas()` e `diagnostics()`. Il suo orologio e l'audio devono coincidere. Il canvas deve includere le scritte desiderate nel master: una didascalia HTML esterna al canvas non entra nei fotogrammi.

```sh
node scripts/podcast/export-poc.mjs --url='http://127.0.0.1:3107/podcast/lab?render=1&direction=salon&shot=auto' --name=salon
```

Per confrontare movimento e voce prima del master completo sono disponibili `--start=0 --seconds=20.28 --name=salon-preview --fps=12`: conserva i primi tre interventi interi. Gli estratti devono terminare a un confine misurato di intervento; anche l'inizio, se diverso da zero, deve coincidere con uno di questi confini. Il nome esplicito è obbligatorio per gli estratti, così la prova breve non sostituisce il master. L'offset del video e dell'audio è identico e i sottotitoli separati vengono ritraslati e limitati all'intervallo.

Il renderer viene interrogato normalmente a 30 fotogrammi al secondo; sono ammessi anche 24 e 25. I 12 fotogrammi al secondo sono riservati a confronti brevi e fotogrammi, mai al master completo. FFmpeg riceve i fotogrammi effettivi e l'audio verificato, produce H.264/AAC e aggiunge una traccia sottotitoli italiana `mov_text`. Rimane disponibile il VTT separato. Questa macchina non dispone del filtro FFmpeg `subtitles`/libass; i sottotitoli grafici sono quindi disegnati dal motore e sono disponibili anche come traccia nel lettore.

L'esportatore controlla codec, dimensioni e durata tramite ffprobe e conserva hash e diagnostica. `--stills` produce tre fotogrammi senza codificare il video. Non utilizza API vocali, LLM, database o invii social. Il solo 9:16 non viene ricavato tagliando alla cieca il tavolo: si esporta quando la pagina offre una composizione verticale effettivamente verificata.

Quando il server dell'applicazione non è avviato, `node scripts/podcast/serve-poc-render.mjs --port=3108` offre la medesima superficie di programma sul solo indirizzo locale, senza autenticazione, database, variabili d'ambiente o provider. Compila il renderer pubblico del kit e l'adattatore `pilot-timeline.ts` dell'applicazione, senza un'implementazione grafica alternativa. La ricevuta privata registra l'hash del bundle e di ogni sorgente compilata; la diagnostica del canvas riporta l'hash del bundle usato per l'esportazione.

`node scripts/podcast/verify-poc-export.mjs --name=salon` confronta nuovamente gli hash e decodifica l'audio del video. Cerca un eventuale spostamento rispetto al WAV originale entro cento millisecondi e lo misura al singolo campione. Le tre prove V3, Salon, Editorial e Signal, duravano 20,28 secondi e contenevano tutte le prime tre voci. Dopo la correzione dei capitoli per intervento sono state archiviate privatamente, insieme alla versione grafica precedente, per conservare la storia delle iterazioni senza confondere i file correnti. La traccia originale non viene modificata dal rendering.

## Consegna finale locale

Il master selezionato per il PoC usa Salon con tre identità illustrate e capitoli legati agli interventi. La quinta iterazione mantiene la stessa inquadratura durante ciascun intervento e nel breve silenzio successivo: totale per apertura/chiusura, duo per le domande reciproche, primo piano per le risposte. Entrambi i file finali sono stati esportati dalla GUI effettiva sulla porta 3107 dopo la correzione del suo caricamento e della direzione della camera. Le prove precedenti, compreso il primo master ottenuto dalla superficie isolata, sono conservate privatamente in `v3-before-held-shots` e `v4-before-gap-hold`; i file pubblici correnti contengono la direzione completa. La prova verticale è stata rigenerata dalla GUI corrente e ha mantenuto lo stesso hash.

| File in `public/podcast/pilot-bitcoin` | Contenuto | Byte | SHA-256 |
| --- | --- | ---: | --- |
| `conclavia-bitcoin-salon.mp4` | Master 1920×1080, 30 fps, 74,660 s di audio | 16.730.402 | `170911e09ec260ee95ce8b4b78fffa7b8bd5daef2114e78da95ebaeef28de929` |
| `conclavia-bitcoin-salon-portrait-preview.mp4` | Composizione adattiva 1080×1920, 30 fps, primi tre interventi interi, 20,280 s | 4.330.986 | `d34be5c0d1fb991b2acb20241354aa7e879a3807c726f69e5c95c230e6172703` |
| `salon-thumbnail.jpg` | Fotogramma del master | 287.767 | `2bf9fe1a46f57da84908dbd37aebfce1ec7663b1502b09e5a9bcf1c5e2b59f31` |

I manifest `salon-export.json` e `salon-portrait-preview-export.json` collegano video, miniatura, sottotitoli e audio originale con byte e hash. Entrambi i video sono H.264/AAC con sottotitoli italiani `mov_text`; il master ha anche i sottotitoli grafici nel canvas. ffprobe ha verificato dimensioni e durata. La durata video è arrotondata al fotogramma: 74,666667 s per il master, mentre la traccia audio resta esattamente 74,660 s. La verifica decodificata ha rilevato correlazione 0,999965 e scostamento zero campioni rispetto al WAV, senza errori di pagina o richieste esterne. Nessun file è stato pubblicato su servizi esterni.

## Confronto LiveAvatar, documentazione verificata il 10 dicembre 2026

Per aggiungere in futuro volti realistici mantenendo dialogo e voci Conclavia, la modalità pertinente è **LITE**: riceve l'audio della nostra pipeline e produce video in tempo reale. FULL gestisce anche la conversazione. Il formato richiesto da LITE, PCM16 mono a 24 kHz, coincide con quello della traccia del pilot; l'integrazione futura potrebbe quindi riusare le registrazioni. [LITE](https://docs.liveavatar.com/docs/lite-mode/overview), [eventi e formato audio](https://docs.liveavatar.com/docs/lite-mode/events).

La documentazione descrive sessioni WebRTC/LiveKit e comandi WebSocket; questo controllo non ha verificato un export MP4 batch. Servirebbe catturare e comporre i flussi conservando la nostra regia. [Ciclo della sessione](https://docs.liveavatar.com/docs/lite-mode/lifecycle). I gesti dipendono dal video di addestramento, mentre gli stati di ascolto e riposo sono comandabili: manca il controllo dinamico dei gesti personalizzati. [FAQ ufficiale](https://help.heygen.com/en/articles/12758866-liveavatar-faq), [eventi](https://docs.liveavatar.com/docs/lite-mode/events).

LITE costa un credito per minuto di sessione attiva: tre avatar mantenuti attivi per dieci minuti equivalgono a trenta minuti-sessione, più i costi della nostra voce e orchestrazione. [Crediti](https://docs.liveavatar.com/docs/faq/credits). Il sandbox gratuito dura circa un minuto e offre solo Wayne, quindi non collauda le tre identità del pilot. [Sandbox](https://docs.liveavatar.com/docs/sandbox-mode). Nessuna sessione è stata aperta; il motore illustrato resta la proposta effettivamente provata per la prima uscita.


## Puntate distinte: preparazione da file

`prepare-episode-audio.ts` legge il documento validato della puntata e un budget privato separato. La modalità predefinita calcola richieste, caratteri effettivamente inviati inclusi i tag e riserva conservativa di crediti; non apre richieste vocali. Il budget canonico della prima puntata completa è `.local/podcast-episodes/bitcoin-01-20261210/voice-budget.json`: 36 richieste, 15.000 caratteri inviati, 15.000 crediti. Le identità vocali e i cataloghi verificati restano privati. Il budget del vecchio pilot resta chiuso.

```sh
TG_PUBLISH_ENABLED=false node --conditions=react-server --import tsx --env-file-if-exists=.env.local scripts/podcast/prepare-episode-audio.ts --episode=public/podcast/episodes/bitcoin-01-20261210/episode.json --budget=.local/podcast-episodes/bitcoin-01-20261210/voice-budget.json
```

Solo lo step di registrazione autorizzato aggiunge `--confirm`. Ogni richiesta ha un marker durevole scritto prima dell'invio. Un marker senza risposta confermata impedisce il reinvio; ledger alterati o mancanti non azzerano il conteggio. Scope e cache appartengono alla directory canonica dell'episodio e non cambiano con `--out`. Non esistono retry, retake, ASR o cambio provider automatici. Ogni sorgente corrisponde a un intervento intero, con parole native verificate: non servono tagli stimati fra interlocutori. `--verify-reuse` ricontrolla le registrazioni e l'output esistente senza inviare sintesi o riscrivere gli asset.

L'identità della puntata è SHA-256 dei **byte esatti** di `episode.json`. Dopo la registrazione quel file non va riformattato. Il manifest pubblico aggiunge `episodeId`, `episodeSha256` e `programmeUrl`, mantenendo WAV/MP3/VTT e clock assoluto dei turni. Modello, voci e ricevute dei provider restano fuori dal manifest pubblico. Il vecchio preparatore del pilot riusa lo stesso assemblatore tramite un adattatore di compatibilità.

```sh
node scripts/podcast/export-poc.mjs --url='http://127.0.0.1:3107/podcast/lab?render=1&episode=bitcoin-01-20261210&direction=salon&shot=auto' --out=public/podcast/episodes/bitcoin-01-20261210 --private-root=.local/podcast-episodes/bitcoin-01-20261210 --asset-base=/podcast/episodes/bitcoin-01-20261210 --file-prefix=conclavia-bitcoin --name=episode-01 --fps=30
node scripts/podcast/verify-poc-export.mjs --out=public/podcast/episodes/bitcoin-01-20261210 --private-root=.local/podcast-episodes/bitcoin-01-20261210 --file-prefix=conclavia-bitcoin --name=episode-01
```

L'esportatore continua a usare il renderer condiviso attraverso la GUI e la stessa API deterministica. Per le puntate distinte confronta l'hash del documento con audio e diagnostica della GUI prima di catturare fotogrammi. L'output dell'esempio è `conclavia-bitcoin-episode-01.mp4`. I vecchi valori predefiniti rimangono validi per verificare il pilot storico. Tutti i nuovi test sono offline, con dati sintetici e chiavi assenti.
