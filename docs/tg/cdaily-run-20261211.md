# Daily dell’11 dicembre: pubblicazione e diagnostica

Edizione italiana `daily-20261211-367fe5`, avviata alle 06:30 CET, produzione completata alle 07:04 CET al primo tentativo. Master di 373,66 s, media e sottotitoli già pronti. Alle 07:58 CET il registro Mac indicava un errore generico nella fase `website-upload`.

Durante la successiva verifica il produttore ha registrato il recupero automatico. **Pubblicata alle 08:14:44 CET** su <https://daily.conclavia.me/edizioni/it/2026-12-11/>, chiave `e48e4f8c5d4eef8b84767878942baf92d3151606a2526dc06cf066338626a39c`. Il controllo diretto delle 08:23 CET conferma indice e release della stessa data/chiave, pagina HTTP 200 e `distribution.eligible=true`. Portrait, landscape e MP3 rispondono a Range con HTTP 206 e dimensioni attese; VTT scaricato integralmente e hash corrispondente. Ricevuta `.daily-agent/run-recovery-20261211/public-verification.json`.

Questa sessione non ha eseguito un upload manuale né rigenerato testo, voci o video: la pubblicazione era stata completata dal produttore quando è stata verificata. Nessuna chiamata provider è stata effettuata dalle ispezioni. Lo spazio remoto era disponibile (oltre 11 GB); non è stata attribuita senza prova una causa a spazio, SSH o quote. I log precedenti non permettono di ricostruire la causa precisa del vecchio errore.

## Correzione della diagnostica

`runMacCommand` prima scartava stderr e il controller salvava soltanto un errore generico. Ora `MacCommandError` distingue uscita, timeout, annullamento e mancato avvio, e `macCommandFailure` espone codice/stato e una coda privata limitata e redatta. Sono rimossi valori sensibili noti dell’ambiente, header di autorizzazione, token, credenziali URI e output PEM; non si aggiungono argomenti o stderr al messaggio pubblico. Il controller registra `commandFailure` nel solo `mac-last-run.json` privato. Il protocollo JSON stdout, la gestione del lock e la terminazione dell’intero gruppo di processi restano conservati.

18 test sintetici di processo, stato del controller e handoff positivi, inclusi riservatezza, limiti diagnostici, timeout e discendenti resistenti. ESLint mirato eseguito sui file modificati. Nessun nuovo provider, controllo di approvazione, scheduler, pubblicazione social o riavvio dei servizi applicativi.

## Recupero automatico del trasferimento

Su ulteriore richiesta dell'utente è stata corretta una lacuna concreta del percorso: ispezione, append e sostituzione dei media non avevano scadenze proprie. Una connessione SSH ancora aperta poteva occupare il lock del produttore fino al timeout esterno di 45 minuti, impedendo ai tick successivi di riprovare. Questo difetto è verificato nel codice precedente; l'errore originale delle 07:58 resta privo di dettagli sufficienti per attribuirgli con certezza questa causa.

Il trasferimento ora usa un unico ricevitore privato protetto da lock e `O_NOFOLLOW`, anche per sostituire un prefisso diverso. Il ricevitore conferma ogni 64 KiB effettivamente scritti. Sessanta secondi senza attività interrompono la connessione; ogni tentativo ha anche un massimo di dieci minuti. Tre tentativi tecnici al massimo riaprono il file dopo verifica del prefisso e proseguono senza ritrasmettere i byte corretti. Dimensioni e SHA-256 completi sono verificati anche a fine trasferimento. Ispezione, preparazione del pacchetto e comandi di rilascio hanno scadenze proprie. Le verifiche editoriali e le chiamate a pagamento restano fuori dal ciclo di retry del trasporto.

Il processo deploy termina il gruppo SSH di sua proprietà prima di restituire l'errore. Gli errori temporanei di trasporto usano un codice distinto; il produttore registra `website-upload-retry-pending`, conserva l'identità del job e lo riprende al tick ordinario successivo, rivalidando il pacchetto. Nessun nuovo calendario o ricomincio della produzione. Errori permanenti e controlli negativi mantengono il blocco ordinario. Copertine e passaggi successivi attendono la verifica positiva della release pubblica. Diagnostica locale/remota con categorie ammesse e senza argomenti, credenziali o output privato grezzo.

Prova **SSH reale privata** dell'11 dicembre alle 12:10 CET: fixture da 262.144 byte, interruzione forzata dopo 65.536 byte, `idle-timeout`, ripresa automatica dal byte 65.536 al secondo tentativo, dimensioni e hash finali identici. Fixture remota eliminata. Ricevuta Deploy `.local/transport-proof-20261211/verification.json`; nessuna chiamata provider, modifica DB o pubblicazione eseguita dalla prova.

Verifica operativa alle 12:16 CET: tre LaunchAgent attivi, database connesso, pubblicazione automatica abilitata e ricevuta corrente `website-published` della chiave pubblica già registrata. Il LaunchAgent legge gli script canonici a ogni esecuzione; il tool deploy legge i nuovi helper a ogni invocazione. Nessun deploy applicativo o riavvio richiesto.

Validazione: 88 test Node Deploy, 83 Python, integrazione Caddy nativa e 26 test mirati del controller/handoff/processi Mac positivi; ESLint positivo. Le prove sintetiche coprono stallo, ripresa, conferma persa, lock concorrente, prefisso alterato, checksum finale, eliminazione dei discendenti e ripresa dello stesso job al tick successivo. La promessa di ripresa al tick è limitata al percorso ordinario dell'edizione corrente; i comandi espliciti sugli archivi non vengono presentati come attività del timer.
