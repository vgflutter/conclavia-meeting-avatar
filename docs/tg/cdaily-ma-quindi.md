# Ma quindi? · Archivio

Dal 13 dicembre 2026 la rubrica è fuori dalla produzione automatica.
Il Mac ha `TG_MA_QUINDI_ENABLED=false`. Il produttore delle 06:00 e il
recupero delle 07:00 non avviano la rubrica, anche con una configurazione
precedente. Lo stato del Daily omette sia la rubrica sia il suo flag.

Non consultare il vecchio indice per le nuove consegne a Work. L'ultima
ricevuta separata può restare datata al 13 dicembre, con esito `absent`.
Non viene pubblicato un nuovo stato quotidiano. Le puntate già uscite,
le prove dei consumi e i checkpoint in `.daily-agent/ma-quindi/AAAA-MM-GG/`
rimangono disponibili per lo storico.

## Funzionamento storico

Il selettore considera la puntata pubblica del giorno e i due giorni precedenti, a condizione che i riscontri restino attuali e indipendenti. Confronta la domanda con i copioni completi, con gli estratti già registrati nelle copertine ufficiali e con le risposte delle ultime puntate. Quando Work deve ancora scegliere un estratto, il copione completo comprende comunque il passaggio da cui potrà essere ricavato. Un esito negativo conserva il motivo nel checkpoint e mostra `absent` all’esterno.

La preparazione sceglie prima **una domanda interessante**, poi svolge un riscontro mirato e soltanto dopo scrive. La domanda deve chiarire una conseguenza concreta, una sorpresa comprensibile o un equivoco diffuso per una persona comune. Il piano registra `whyInteresting`, la risposta aggiunta in `whatAdds` e la ricerca necessaria in `researchQuestion`. Non bastano nuova aritmetica, una distinzione specialistica o un confronto artificioso per riempire lo slot. Si escludono le risposte già date, anche riformulate; lo stesso tema può sostenere una domanda diversa.

Il pianificatore legge fatti e titoli dei candidati, insieme ai copioni già pubblicati, senza ricevere tutti i dossier completi. Sul servizio scelto il Mac riusa il riscontro Daily esistente, con al massimo tre azioni web: cerca la fonte primaria e il meccanismo mancante prima di chiedere il copione. I nuovi passaggi conservano ricevuta e hash; le nuove fonti effettivamente consultate e citate hanno il proprio ID. Un contesto senza data mantiene la data vuota e non può sostenere la coppia di riscontri attuali. Il writer conserva domanda e servizio scelti. Tre minuti sono indicativi: nessun minimo di 290 parole obbliga ad allungare una spiegazione già completa. La clip resta verificata sui suoi 30–60 secondi misurati.

`preparation/initial` e `preparation/alternative` conservano piano, ricerca e copione con identità e impronte dei risultati. Ogni passaggio completato viene riusato al riavvio; una sola ripresa tecnica è ammessa dopo interruzioni o errori temporanei, conservando il possibile addebito incerto. Quota, autenticazione, input alterati e negativi editoriali non attivano ripetizioni. `provider-observations.jsonl` registra i metadati effettivi. `already-explained` può attivare l'alternativa già prevista, con domanda e risposta diverse; non chiude interi temi. Nella stessa chiamata B, `rubric.interesting`, `rubric.newAnswer` e il motivo esplicito distinguono interesse e novità dai difetti fattuali. Se A è positivo ma la prima proposta non mantiene una promessa interessante o ripete una risposta, il Mac usa una sola volta il percorso alternativo già esistente. `interest-rejection.json` conserva lo scarto, `reviews.json` la prima coppia A/B e `reviews-alternative.json` la seconda. Un altro negativo conclude la valutazione senza loop. Nessuna proposta arriva alla voce senza i suoi A/B positivi. Il Daily resta indipendente e già pubblico.

Anche un precedente `absent/already-explained` della giornata corrente può completare questo unico tentativo nel normale tick. `recover-alternative.json` conserva il digest del pacchetto originale; il publisher accetta soltanto la successiva puntata completamente approvata, legata allo stesso Daily e alla ricevuta originale. Non sostituisce una puntata già pronta. Le edizioni storiche non vengono riaperte automaticamente.

Se il generatore spezza una frase tra segmenti, il produttore chiede una riscrittura mirata sulla stessa domanda prima di A e B. Se si interrompe la domanda iniziale, il produttore la riformula una volta e aggiorna solo il titolo e la prima riga del parlato. Il controllo fattuale A e quello editoriale B devono approvare lo stesso copione prima della sintesi. B legge anche l’intervallo testuale della clip e il confronto con le edizioni precedenti. Il produttore usa la voce e lo studio del Daily, misura entrambi i formati e sottopone il video alla revisione finale. Controlla la clip sui confini misurati del parlato, decodifica l’audio e il video e verifica il testo e i tempi dei sottotitoli. Le copertine riusano il renderer esistente e riportano il nome della rubrica.

La clip è un passaggio continuo della puntata. Tre minuti sono l’obiettivo editoriale dell’integrale. La durata effettiva segue il parlato misurato, fino a cinque minuti, e la clip dura da 30 a 60 secondi. Nessun segnaposto o riassunto generico entra nel manifest pronto. Il checkpoint conserva selezione, A/B, traccia misurata, media, esito video e ricevuta di consegna. A viene riconfermato se la verifica di attualità scade durante la produzione. Se A chiede un riscontro mirato sul servizio approvato perché l’aggiornamento resta inconclusivo, il produttore conserva il rapporto e svolge quel riscontro prima di registrare l’esito. La versione immutabile lega fonti, domanda, copione, selezione, master, clip e copertine. Un copione o un media differente richiede i normali controlli prima di una nuova approvazione.

Prima della sintesi, il produttore fa verificare titoli, descrizioni e crediti rispetto al copione approvato. Se la prima descrizione viene respinta, la ricava dai passaggi esatti del copione e la sottopone a un secondo controllo. Il checkpoint conserva entrambi gli esiti e lega il testo approvato al copione, alle fonti e al passaggio della clip. La release espone l’impronta dell’approvazione in `review.publicationCopySha256`.

## Manifest storici

L’indice della rubrica è `https://daily.conclavia.me/edizioni/it/ma-quindi/latest.json`. È disponibile anche `/edizioni/it/ma-quindi/AAAA-MM-GG/status.json` per ricostruire una data. Gli stati sono `absent`, `preparing` e `ready`. La release immutabile ha `kind: ma-quindi` e ogni asset espone URL, byte e SHA-256. I video e le copertine riportano le dimensioni. `episode` e `clip` indicano le chiavi da leggere in `assets`. Il publisher controlla gli hash prima di rendere visibile lo stato `ready`. Il registro Daily e i manifest delle sue copertine restano autonomi.

Per un recupero autorizzato in giornata, il produttore archivia la ricevuta `absent/review` e riprende la stessa puntata. `recover-review.json` conserva lo SHA-256 del pacchetto originale in `priorDigest`. Se il verdetto originale contesta soltanto i testi di pubblicazione, il produttore li rivaluta e riusa i media già verificati dopo aver ricontrollato attualità e integrità. Il verdetto originale resta nello storico. Il comando esistente `daily-site ma-quindi --bundle=PATH --recover-review=SHA256` verifica la ricevuta già sul VPS e accetta il nuovo stato `ready` dopo i normali controlli su data, Daily di origine, approvazione e file. Un secondo invio dello stesso pacchetto riusa la release.

## Prova locale su archivio

Il comando di prova `node --conditions=react-server --import tsx scripts/tg/mac-agent.mjs tick --ma-quindi-proof=ARCHIVIO.json` esegue il raccordo dopo la conferma Daily usando un archivio isolato sotto `.tg-artifacts/ma-quindi-proof/`. Il replay usa la voce locale del Mac, tempi di prova e risposte A/B e video simulate. Verifica i file effettivi col renderer e con il ricevitore del sito in una directory locale. Il manifest di replay dichiara `review.mode: replay` e `distribution.eligible: false`, e il ricevitore produttivo lo respinge.
