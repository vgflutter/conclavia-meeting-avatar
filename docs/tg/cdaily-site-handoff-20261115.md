# Daily: pagina per edizione e consegna economica al job social

> Decisione successiva della stessa giornata: l'utente ha rimosso la conferma manuale per il sito. [Configurazione AI effettiva e tentativo di rilascio del 15](cdaily-automatic-site-20261115.md). Il resto di questo documento conserva le prove del precedente intervento.

Richiesta del 15 novembre 2026. Si riusa il sito e il VPS esistenti: nessun nuovo servizio, database, abbonamento o invio AI. Non è un'approvazione dei video già prodotti.

## Percorso operativo

1. Il Mac completa l'edizione e si ferma in `needs_review`.
2. L'operatore controlla entrambi i formati e conferma quel pacchetto nella Redazione locale. La conferma esistente mantiene A/B, controllo finale, hash, freschezza e finestra; porta il job a `ready`.
3. Il timer Mac già installato prepara e trasferisce soltanto portrait, landscape, MP3 e VTT. Il preparatore e il ricevitore verificano nuovamente il pacchetto. Non riavvia produzione o renderer per un job pronto.
4. Il publisher crea la pagina `https://daily.conclavia.me/edizioni/it/AAAA-MM-GG/`, con player, sottotitoli, copione e fonti. Media e `release.json` sono immutabili sotto il relativo `publicationKey`; l'indice JSON è il segnale di commit.
5. Un job social legge `https://daily.conclavia.me/edizioni/it/latest.json`, segue il `releaseUrl` della data corrente e usa file e testi già preparati. Non deve rigenerare il contenuto o ricevere il dossier privato. Date/finestre, checksum, deduplicazione per URL e riconciliazione delle risposte incerte restano nel [contratto Work](cdaily-work-publication-task.md).

Il blocco generale nel controller Mac tratteneva anche `ready`/`publishing` quando `TG_MEDIA_REVIEW_MODE=manual`. Ora l'handoff ammette questi stati, sempre attraverso il preparatore verificato; `needs_review` e gli altri stati restano privati. Nessuna approvazione viene creata dal controller. Una ricevuta non confermata non diventa successo.

## Rilascio e prove

- Publisher remoto precedente `site-1794419968412-195c036a`, privo del protocollo editoriale dal 15 novembre; aggiornato tramite il tool esistente alla release **`site-1794731114391-2a1d392b`**. Bundle remoto SHA-256 `2a1d392b938e1306723089500d5ab1fb5ab492ba68e80c17b08eddcacc1a4a13`, uguale a quello locale. Il publisher contiene i validatori attuali ma non generatori o credenziali AI, voce o social.
- Sei nuovi test handoff positivi: arresti privati, trasferimento validato, fallimento del preparatore, ricevuta già esistente, identità/data errate, risposte incerte senza retry interno. Otto regressioni reali dei moduli di approvazione manuale, routing Mac e sito positive, inclusi hash alterati, revoca, scadenza, commit atomico e idempotenza.
- Typecheck e lint riusciti; resta il precedente warning unused `TgJob` in `workflow-stop-review.test.ts`. Bundle publisher riuscito. Deploy: 69 test Node, 63 Python e test Caddy nativo positivi. Il primo tentativo Caddy nel sandbox non poteva aprire la porta loopback; lo stesso test è passato con accesso consentito.
- Checksum delle unità service/timer e del catalogo pubblico identici prima/dopo. I quattro container persistenti Meeting, Onboarding, gateway e sito non sono stati riavviati. Un container transitorio del publisher era visibile durante il controllo, come previsto dal timer esistente.
- Sei job dal 10 al 15 novembre identici, confrontati tramite hash dei documenti Mongo completi in sola lettura. Nessuna approvazione, media o puntata pubblicata. Zero chiamate provider aggiuntive.
- Stato Mac effettivo: tre LaunchAgent caricati, produzione 06:45 e uscita 08:15 invariate, revisione media `manual`, upload dopo approvazione disponibile, pubblicazione social dal Mac disabilitata.

## Costo e limiti ancora effettivi

Il trasferimento non richiede nuove chiamate LLM. Per il 15 novembre i quattro file pubblicabili occupano complessivamente **125.939.185 byte**, circa 126 MB: trenta edizioni analoghe richiederebbero circa 3,8 GB oltre agli artefatti privati. Storage e traffico consumano le risorse del VPS esistente; nessuna nuova tariffa o gratuità illimitata è presunta. Non è stata misurata una nuova fattura di hosting.

Metricool espone il brand `CDaily · Conclavia Daily` (7268673), fuso `Europe/Zurich`, con Instagram `conclavia.me`, Facebook e YouTube collegati. Questo non dimostra accesso TikTok/Spotify, compatibilità di ogni durata o pubblicazione riuscita. Nessun post è stato inviato. Il prompt Work è pronto e corretto per la conferma manuale, ma non è disponibile evidenza di ID/esecuzione di una task social salvata: **non dichiararla già attiva**.

Il 15 novembre rimane `needs_review`, 399,02 secondi, non approvato né sul sito; l'indice pubblico restituisce ancora `kind=waiting`. Alle verifiche successive alle 09:15 locali la finestra ordinaria, chiusa alle 08:45, è già scaduta: la richiesta sul flusso futuro non la estende né autorizza un rilascio tardivo. Nessun controllo è stato allentato per pubblicare oggi.

Evidenze private: `.daily-agent/site-handoff-20261115/` (snapshot sorgenti precedenti, hash job, snapshot server, stato Mac e verifica finale). Non sono file da distribuire pubblicamente. GUI locale preservata sulla build già in uso; la GUI remota non è stata aggiornata da questo intervento. Il percorso completo con un episodio realmente approvato e un post social resta da osservare: le prove eseguite non lo simulano come già avvenuto.
