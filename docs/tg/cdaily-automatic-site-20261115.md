# Daily: rilascio sul sito senza conferma manuale

> Decisione successiva: anche la chiusura delle 08:45 è stata eliminata. [Calendario aperto attivo dal 15, verifiche e stato attuale](cdaily-open-schedule-20261115.md). Il seguito conserva la cronologia del tentativo precedente alla rimozione del cutoff.

Decisione esplicita successiva dell'utente, 15 novembre 2026: «carica comunque non serve l'approvazione manuale». Il requisito precedente di conferma dei due video è rimosso per il rilascio sul sito.

## Configurazione effettiva

Il produttore Mac impone ora `TG_MEDIA_REVIEW_MODE=ai`. Il percorso ordinario già esistente passa al controllo finale AI e crea la ricevuta AI per `ready`, senza attestazioni umane inventate. L'handoff verificato al sito resta attivo. `TG_PUBLISH_ENABLED=false` conserva il blocco degli invii social diretti dal Mac; il job social continua a consumare soltanto release effettivamente pubblicate sul sito.

La verifica delle 11:57 locali mostra tutti e tre i LaunchAgent caricati, database collegato, `mediaReviewMode=ai`, `websiteAutoPublishing=true`, produzione 06:45 e uscita 08:15 invariate. Nessun cambio scheduler o deploy remoto ulteriore è necessario: il produttore carica il sorgente corrente a ogni processo e passa l'ambiente al worker. Il publisher remoto è già aggiornato alla release `site-1794731114391-2a1d392b`.

## Tentativo sul video del 15 già completato

È stato tentato il rilascio tramite `createAiApproval`, usando il job `6af947163a80c1de325ac6a6`, senza writer, patch, ricerca, voce, render o chiamate provider.

Esito effettivo: **non pubblicato**. Alle 11:56 locali:

- A/B e controllo finale risultano positivi; A/B sono correttamente vincolati agli input all'ora originaria. Il controllo finale è ancora riferibile ai media.
- `freshnessIsCurrent=false` e `auditIsCurrent=false`: l'attualità è stata verificata alle **06:50:44 locali**, non rinnovata dalla produzione dei video o dal cambio di modalità. L'inviluppo del controllo di attualità ha durata massima di un'ora e le ricevute delle singole ricerche hanno limiti propri più stretti.
- La finestra di rilascio si è chiusa alle **08:45 locali**. Nessuna finestra straordinaria è stata creata, nessun orario retrodatato, nessuna tolleranza ampliata.
- Il validatore comune ha respinto il rilascio. Il messaggio generale menziona la revisione AI; la diagnosi distinta mostra che il controllo finale dei media è ancora valido e il blocco riguarda attualità e finestra.
- Nessuna ricevuta di approvazione è stata salvata. Documento Mongo identico prima/dopo, revisione 16, stato `needs_review` conservato. Gli altri job non sono stati selezionati o aggiornati.

Il cambio elimina il requisito umano; non trasforma controlli scaduti in controlli attuali. Per il rilascio tardivo del 15 restano necessari il rinnovo dell'attualità e un percorso straordinario esplicito compatibile con le finestre. Non si dichiara già operativa una pubblicazione completa futura finché il pacchetto non supera anche questi controlli.

## Verifiche

14 regressioni su controllo finale, approvazione AI, sito e routing Mac, più sei test handoff, tutte positive. In particolare l'automatismo arriva a `ready` senza passaggio umano solo dopo esiti validi, e si ferma su negativi, controlli mancanti o scaduti. Typecheck e lint dei file operativi riusciti.

Zero chiamate provider aggiuntive, zero media generati, zero puntate o post pubblicati. Il budget privato dei precedenti esperimenti rimane 32/32 esaurito. Evidenze separate in `.daily-agent/automatic-site-20261115/`: sorgenti precedenti, esito del tentativo e stato Mac. Non ripetere generazioni già riuscite e non chiedere nuovamente la conferma manuale rimossa dall'utente.
