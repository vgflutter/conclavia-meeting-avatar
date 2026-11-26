# Daily: avvio mattutino senza scadenza di completamento

Decisione dell'utente del 15 novembre 2026: eliminare il controllo delle 08:45, mantenere la produzione al mattino presto e non introdurre altre scadenze di palinsesto.

## Comportamento attivo

Per il Daily `cdaily-v1`, driver `chatgpt-work`, `siteFirst`, dalle edizioni del **15 novembre 2026**:

- Avvio **06:45 Europe/Rome**, obiettivo di uscita **08:15**. Quest'ultimo non è una scadenza.
- Nessun `closesAt` nel calendario corrente. Il controller e il worker possono avviare o completare l'edizione anche dopo le 08:45, al pomeriggio o alla sera.
- Recupero produttivo senza una deadline oraria; contatori, tentativi e budget rimangono effettivi.
- Ricevuta AI e sito non rifiutano più il pacchetto per il superamento dell'ora di uscita. Il trasferimento non ricava più il proprio timeout dalle 08:45; mantiene soltanto un timeout tecnico di rete di 15 minuti.
- Le nuove release espongono `distribution.window="open-ended"`, conservano `notBefore` e omettono `notAfter`. Il prompt di consegna al job social è aggiornato: nessun blocco alle 08:45 o orario limite sostitutivo. Non è prova che una task social sia salvata o configurata per ripetere le proprie esecuzioni.
- La data del job rimane l'identità dell'edizione: il controller non seleziona una vecchia edizione aperta al posto di quella odierna. Un riavvio tardivo usa sempre il job unico del giorno; non crea copie.

`TG_MEDIA_REVIEW_MODE=ai` rimane attivo per decisione precedente dell'utente: nessuna conferma manuale dei media necessaria. `TG_PUBLISH_ENABLED=false` conserva l'esclusione degli invii social diretti dal Mac, non dell'upload sul sito.

La validità di fonti e verifiche, la corrispondenza A/B al testo, il controllo finale e gli hash dei file **non sono deadline di palinsesto** e non sono stati rimossi. Le prove private conservano i propri permessi temporali espliciti. Gli archivi precedenti e i prodotti estranei al Daily mantengono il comportamento congelato.

## Rilascio effettivo

Produttore Mac letto in sola lettura alle 16:20 locali: tre LaunchAgent caricati, Mongo collegato, modalità AI, avvio 06:45, target 08:15, `hasCutoff=false`. Il sorgente viene caricato da `tsx` a ogni processo; nessun cambio ai plist o al calendario del timer.

Publisher remoto aggiornato con il tool esistente alla release **`site-1794755889997-c82f6aeb`**, bundle remoto uguale a quello locale verificato. Checksum delle unità service/timer e del catalogo pubblico invariati. Meeting, Onboarding, gateway e sito non riavviati. Sei documenti Mongo dei job dal 10 al 15 identici prima/dopo; copioni, artefatti, contatori e ricevute conservati.

La GUI è verificata con build isolata Webpack riuscita. La build Turbopack iniziale era rimasta nella compilazione senza avanzamento ed è stata fermata; soltanto quel processo è stato terminato. La Redazione locale continua a usare la build precedente già in esecuzione e non è stata riavviata da questo intervento. I testi aggiornati del calendario sono nel sorgente e nella nuova build isolata; la GUI remota non è stata ridistribuita. Il comportamento operativo Mac/publisher è invece già attivo.

## Verifiche

- **58 test TG positivi**, un Mongo opzionale saltato: avvio/calendario, recupero crediti, prove private, approvazione AI, publisher, recupero editoriale e quattro nuovi test sul calendario aperto.
- **9 test script positivi**, incluso il nuovo avviso «nessuna scadenza oraria», senza zero minuti o NaN.
- Nuova prova positiva offline: pacchetto sintetico completo con verifiche correnti approvabile e pubblicabile nel pomeriggio. Negativi su A, B, controllo finale, verifiche scadute e file alterati restano bloccanti. I limiti delle prove private e i tre tentativi tecnici non vengono azzerati.
- Typecheck e lint riusciti; il lint conserva il warning preesistente `TgJob` non usato in `workflow-stop-review.test.ts`. Build Webpack isolata riuscita; build del publisher riuscita.
- Deploy: **69 Node, 63 Python e test Caddy nativo positivi**.
- Il vecchio `full-product-rehearsal.test.ts` resta escluso dal risultato positivo: dipende dalla configurazione corrente ma si aspetta il precedente gate manuale. Forzando solo quel dato nella fixture emerge anche l'aspettativa del vecchio modello mini rispetto al Sol corrente. Queste assunzioni precedono l'intervento sugli orari, che non cambia gate o modelli; il test è stato lasciato nel suo stato iniziale, senza mascherare il problema modificando la produzione.

Evidenze private in `.daily-agent/open-schedule-20261115/`: copie precedenti dei sorgenti, log dei test, hash job, snapshot server, stato Mac e verifica finale. Le aggiunte automatiche dei percorsi di build temporanei a `tsconfig.json`/`next-env.d.ts` sono state rimosse in modo mirato, preservando le altre modifiche e la build locale attiva.

## Edizione del 15

Controllo in sola lettura alle 16:22 locali: `hasCutoff=false`, `closedByClock=false`. A/B e controllo finale originari rimangono positivi e vincolati al pacchetto al momento delle verifiche, ma le ricevute di attualità e del controllo finale non sono più correnti. La rimozione del limite delle 08:45 non rinnova quei timestamp. Il job rimane `needs_review`, senza nuova approvazione o pubblicazione; non è stata invocata la revisione manuale rimossa dall'utente.

Zero nuove chiamate provider, zero audio/video generati, zero post o puntate pubblicati. I limiti produttivi **80 richieste / 1,6M input / 150k output** restano invariati; il precedente budget privato **32/32 esaurito** non è stato riaperto.
