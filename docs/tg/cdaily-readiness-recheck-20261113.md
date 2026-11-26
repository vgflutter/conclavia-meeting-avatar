# Ricontrollo operativo per il 13 novembre 2026

Verificato il **12 novembre 2026, dalle 13:03 Europe/Zurich**. In queste date Europe/Rome ha lo stesso orario. Nessuna nuova run, generazione editoriale/vocale, media o pubblicazione; nessun cambio a codice produttivo, configurazione o servizi. Le sole scritture DB del collaudo riguardano fixture sintetiche nel Mongo temporaneo sulla porta 27018, isolate dalla produzione.

**Esito: configurazione e componenti pronti per l'avvio ordinario del 13 alle 06:45. Rimane un rilievo operativo reale: disconnessioni recenti del tunnel Mongo, recuperate automaticamente. Non è una garanzia sull'esito della futura generazione o sulla disponibilità notturna della rete.**

## Scheduler e codice realmente utilizzato

- Il prodotto letto dal database è abilitato, automatico, `cdaily-v1`, `italia-events-v3`, `productionMode: full`, `textReviewMode: ai`, `siteFirst: true`.
- Prossimo avvio restituito dal produttore: `2026-11-13T05:45:00.000Z`, cioè **06:45** locali. Obiettivo d'uscita 08:15, finestra ordinaria fino alle 08:45; i controlli e l'approvazione non sono saltati per rispettarla.
- Il LaunchAgent caricato esegue ogni 60 secondi il Node 22.21.1 esistente, con `--import tsx`, `.env.local` e `scripts/tg/mac-agent.mjs tick`, dalla working directory `/Users/vins/work/conclavia-meeting-avatar`.
- Il controller avvia nuovi processi TypeScript per la produzione. Il renderer viene compilato dai sorgenti per ciascun lavoro. Il server Next/Redazione compilato non seleziona la versione del codice di generazione; non manca un suo deploy o riavvio per applicare gli stacchi.
- I tre servizi produzione, tunnel e caffeinate sono caricati. Piano salvato su file e piano persistente concordano sull'orario e sul profilo. Cinque letture non rilevano ancora job per il 13, quindi non è stata anticipata o duplicata l'edizione.
- Verifica SSH del VPS: vecchio timer editoriale **inattivo e disabilitato**, publisher statico **attivo**, senza generazione né social. Non risultano due produttori ordinari attivi.

## Contratti del 13 verificati con i componenti effettivi

Le funzioni `narrativeRevisionEnabled`, `dailyEditorialQualityEnabled` e `newsSeparatorsEnabled` restituiscono tutte `true` sul prodotto corrente e sulla data del 13, senza override.

**Stacchi:** `readDailyBookends('2026-11-13')` verifica con successo i byte delle sigle e dell'asset approvato. La configurazione vocale coincide con quella delle sigle. Asset `news-soft-cue-v1.wav`, SHA-256 `4684efe6381fe9035832c649d00302ecf38a206dfdaec88636b345a31d4ea4b1`, durata 0,46 s, gain 1, margini 0,10/0,54 s. L'assemblaggio viene invocato con `newsSeparators: true`; il mixer riceve le posizioni effettive. Master e render richiedono tutti i raccordi, e il controllo locale finale confronta il suono decodificato dall'MP3 e da entrambi gli MP4. Un confine ambiguo o uno stacco assente blocca: nessun ritorno silenzioso a un TG senza stacchi e nessuna nuova sintesi per aggirare il problema.

**Narrazione:** writer → una revisione selettiva con sintesi editoriale → A/B sullo stesso hash. Il revisore mantiene l'istruzione di conservare ciò che funziona e il riferimento di 5:30–6:00 soltanto indicativo. B riceve la bozza originale quando la revisione è applicata e blocca omissioni sostanziali; il fallback torna alla bozza con nuovi controlli normali, senza approvazione implicita. La variante di sintesi numerica respinta rimane fuori: gli hash dei due file di prompt coincidono con quelli precedenti al confronto privato.

**Qualità editoriale e media:** copia pubblica, segmentazione VTT e protocollo finale per controllo risultano attivi dal 12 e quindi anche il 13. Restano i controlli di fedeltà/timing, audio comune e integrità dei file. Il report finale non può approvare rilievi sostanziali o inconclusivi.

**Approvazione:** il produttore impone `TG_MEDIA_REVIEW_MODE=manual` e `TG_PUBLISH_ENABLED=false`. Il testo passa automaticamente dopo A/B; i video restano privati in `needs_review`. Conferma AI-media legata a copione, rapporto e pacchetto esatto, con file fisici verificati. Il publisher separato non genera contenuti e non sostituisce la conferma.

## Verifiche nuove, senza provider simulati presentati come prove reali

- **112 test eseguiti e superati**, zero fallimenti: 103 su stacchi/mix AAC e MP3, sigle, narrazione, A/B, calendario, VTT/controllo finale e testi; altri 3 sul gate manuale AI-media e 6 di integrazione dell'approvazione del testo. I provider nei test sono simulati, mentre mix/codifiche e controlli dei file usano FFmpeg reale.
- I sei test di integrazione erano saltati nel primo comando perché `TG_INTEGRATION_TESTS` non era abilitato. Il Mongo temporaneo è stato poi verificato disponibile: eseguiti separatamente tutti e sei con `MONGODB_URI=mongodb://127.0.0.1:27018` e database `conclavia_e2e_readiness_20261113_recheck_1212`, rimosso dal teardown. Nessuna fixture nel database reale. Il profilo produttivo corrente usa `textReviewMode: ai`.
- Typecheck superato. Lint: zero errori, un warning preesistente su `TgJob` inutilizzato in `workflow-stop-review.test.ts`.
- Bundle Mac ricompilato dai sorgenti correnti. Identità visiva: 17 asset/impostazioni approvati corrispondono. Non è stata ripetuta la build completa Next già validata: il produttore non la usa e i sorgenti protetti sono invariati.
- 23 hash produttivi/configurativi e degli artefatti del 12 coincidono con il riferimento antecedente alla prova numerica. Nessuna rigenerazione dell'edizione del 12.
- Sito tecnico live IT/EN nuovamente collaudato su quattro larghezze: navigazione, filtri, fonti, tastiera, link diretti e lettura senza JavaScript; zero errori browser o richieste esterne.

## Dipendenze operative effettivamente interrogate

**Mongo:** i log contengono timeout, connessioni interrotte e rete irraggiungibile del tunnel SSH. L'ultimo errore del produttore osservato è delle **13:02**, fase `preflight`. Il tick delle **13:03** è riuscito; altri tick successivi e cinque ping/letture consecutive dalle 13:07 alle 13:08 sono riusciti. Il battito del controller è avanzato durante la prova e il job del 12 è rimasto `needs_review`. I servizi esistenti hanno recuperato senza riavvio manuale. Non è stata dimostrata la causa originaria dei distacchi, né eliminato il rischio di ricorrenza: non li si presenta come un problema definitivamente risolto.

**OpenAI:** GET non generativi dei metadati di `gpt-6.1-sol`, `gpt-5.4`, `gpt-5.4-mini` e `whisper-1` tutti HTTP 200 con identità corretta. Questo verifica accesso e raggiungibilità attuali, **non il saldo di generazione o la quota disponibile domattina**. Nessuna chiamata a Responses/TTS/ASR durante il ricontrollo.

**ElevenLabs:** due GET non generativi verificano nome esatto Alex 2 e abbonamento attivo, con **57.184 unità/caratteri residui** dichiarati dal provider al controllo. Modello configurato `eleven_v4`. È una fotografia del contatore, non un preventivo del testo ancora da creare o una promessa di disponibilità futura.

**Mac:** alimentazione AC rilevata, caffeinate caricato con relativa assertion presente, circa 118 GiB disponibili. Deve rimanere acceso, alimentato e con l'utente connesso; questi LaunchAgent appartengono alla sessione utente. Non è stata modificata la gestione energetica.

**Distribuito:** Meeting/Redazione `20261111183115722-40a8e0`, sito pubblico `web-20261112112917114-6d9816`; Meeting, Onboarding e sito sono healthy. Gateway attivo. Nessun deploy o restart in questo ricontrollo. Il produttore corrente è il checkout TypeScript del Mac, distinto da queste release già compilate.

## Evidenze

`.tg-artifacts/readiness-20261113-recheck-20261112/`: stato Mac, LaunchAgent, contratto della data del 13, prove Mongo, metadati provider sanitizzati, hash, test, typecheck, lint, identità e compilazione renderer. I tre status remoti e il collaudo pubblico sono nei repository deploy/web sotto `.local/daily-technical-20261112/`, con suffisso `recheck`.

Nessun blocco tecnico attuale rilevato. Il punto operativo da sorvegliare è la continuità della connessione Mongo; la riuscita e la gradevolezza del TG del 13 potranno essere giudicate solo sui suoi asset effettivi e con i controlli previsti.
