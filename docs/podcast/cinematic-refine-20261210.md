# Seconda rifinitura dei video podcast — 10 dicembre 2026

Su nuova richiesta dell’utente, miglioramento esclusivamente visivo della puntata privata `ai-stipendio-showcase-20261210`. Dialogo, interpretazione AI già approvata, voci, cue e sovrapposizioni sono congelati: **zero OpenAI, TTS o ASR aggiuntivi**. I budget e i consumi precedenti rimangono identici.

## Modifiche visibili

La presentazione orizzontale marcata usa un’intestazione più compatta e una singola fascia bassa per nomi e sottotitoli. Recupera spazio per mani e busto, conserva tutte le parole dei sottotitoli e distingue le due voci simultanee. Il fondale canonico mantiene asset e attribuzioni, con un movimento di profondità limitato e un’ombra di scena leggera. Il ritratto verticale e la resa classica restano compatibili.

I gesti non collassano più quando la frase entra nella fase `settle`; le mani risolte seguono un filtro temporale, il polso recupera gradualmente e busto/testa seguono il gesto con un ritardo contenuto. I tre personaggi reagiscono con tempi distinti; uno sguardo neutro non diventa un annuire d’accordo.

## Correzione del clock

Il video precedente usava il tempo relativo della voce in primo piano anche per integrare le pose. Quando una voce entrava prima della fine dell’altra, il tempo passava da circa 9,72 s a 0,01 s: il motore riconosceva un seek e ricostruiva tutti i personaggi, producendo uno scatto reale. Il consumer ora pubblica un tempo di programma misurato da `AudioContext.currentTime`, uguale per tutte le voci simultanee e conservato dalla GUI durante i vuoti. La camera riceve separatamente il tempo locale del turno in `StudioFrame.turnElapsedSeconds`.

Studio, Rehearsal e Broadcast usano il medesimo contratto; senza un clock esplicito resta il percorso precedente. L’export offline fornisce gli stessi due tempi con il proprio clock misurato della timeline. Nessun `Date.now`, timer sintetico del parlato, riscalamento audio o nuova autorizzazione a parlare viene introdotto.

## Misure e verifiche

Audit sulla stessa riproduzione di 4.562 fotogrammi consecutivi: massimo salto della mano da **23,43 a 11,89 px locali**. Nel cambio voce problematico a 67,10 s: uscente **23,43 → 6,22**, entrante **19,89 → 5,06**, ascoltatore **19,35 → 3,91**. Nel vecchio salto di `settle` a 67,43 s: **19,70 → 6,08**. Sono misure geometriche, non un giudizio umano sulla naturalezza.

Audit nativo di 36 combinazioni di cast, formato, layout e inquadratura positivo; nessuna nuova collisione di volti o testi, bocche silenziose/M-B-P chiuse. Limite noto conservato: la miniatura verticale può ritagliare un gesto alto ai bordi della propria tile.

Sul sorgente Kit `7c440a76216f296986bd6038397287377e753df1a3c49dbc659a6a6e2f3eec9a` passano **332 test**, typecheck, `check:features` e `check:consumers`. Il nuovo clock ha 31 verifiche player e 17 adapter; i controlli del consumer e le build isolate vengono registrati accanto agli artefatti. I nuovi moduli rimangono nel Kit, senza copie nei consumer e senza nuove dipendenze server negli ingressi browser/universali.

## Provenienza e consegna

La versione consegnata precedente è conservata integralmente in `cinematic-refine-before/`, insieme a input, ricevute e byte dei sorgenti che ne riproducono la provenienza. La nuova esportazione è verificata separatamente prima di aggiornare il percorso del lettore privato. Devono risultare identici il WAV, il VTT, la timeline, tutto l’AAC decodificato e i nove input/ricevute congelati. Il nuovo MP4 deve invece differire per il video.

Il sorgente del dialogo resta `30fa9285a371f1561b7679e83ed6ad108331a5735bbc55f38352b69bd745d4e6`. La verifica non presenta l’export deterministico come cattura browser né come prova della latenza live. Nessuna pubblicazione o scrittura nel database.

## Versione aggiornata

Link locale verificato: <http://localhost:3113/proof-video.mp4?v=cinematic-refine-20261210>. File corrente `deterministic-export/conclavia-openai-mood-test.mp4`: **1920×1080, 30 fps, 152,066667 s, 19.030.105 byte**, SHA-256 `7877d64436841971e31eec07fbc269f0f77857482fde6ecf6c1b2ca7691eb64f`. Tutti i byte ricevuti via HTTP corrispondono al nuovo file. La precedente directory servita resta in `deterministic-export-before-cinematic-refine/`, oltre all’archivio iniziale; nessuna cattura o finestra è stata chiusa.

AAC decodificato integralmente, WAV, VTT e timeline sono **identici byte per byte** alla versione precedente. Anche tutti i 15 PCM/NDJSON e i nove input/ricevute congelati sono stati ricontrollati: nessuna rigenerazione, variazione dei consumi o modifica ai vecchi registri. Le nuove ricevute di consegna e completamento sono separate; quelle precedenti restano storiche. `latest-export.private.json` identifica l’artefatto corrente; `deterministic-export/cinematic-refinement-verification.private.json` conserva il confronto.

Entrambe le build isolate `.next-build-podcast-cinematic-refine-20261210` passano con configurazioni ripristinate byte per byte e sorgente invariato. Meeting: **91 test player/motore/sicurezza e 30 test frame/registrazione/performance**, oltre alle nuove verifiche del clock e alla suite completa del Kit. Due warning non bloccanti di tracing su vecchi artefatti Telegram; Onboarding nessuno. Ricevuta complessiva `.local/podcast-cinematic-refine-20261210/validation-summary.private.json`. Fotogrammi del MP4 finale di obiezione, overlap e distensione ispezionati; nessuna nuova collisione di nomi, sottotitoli o volti.
