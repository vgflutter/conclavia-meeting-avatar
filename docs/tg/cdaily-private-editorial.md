# Prova editoriale privata con il runner di produzione

## Confrontare una fase del Daily Italia

Per una prova su un'edizione già completata scegliere la fase da valutare.
Sostituire ID e data con quelli della stessa edizione. I due esempi
costruiscono la richiesta localmente e si fermano prima dell'invio.

```sh
npm run daily:test -- --selection-only=ID --date=AAAA-MM-GG --dry-run
npm run daily:test -- --writing-only=ID --date=AAAA-MM-GG --dry-run
```

Togliendo `--dry-run` si esegue al massimo **una chiamata a pagamento**.

* `--selection-only` usa Sol con il catalogo completo, l'ora di raccolta,
  lo storico e le eventuali prime pagine conservate per quel giorno.
  Si ferma alla scaletta.
* `--writing-only` usa Astra con la selezione e il dossier originali
  dell'edizione indicata. Una scaletta sperimentale resta separata.

Per confronti ripetuti a breve distanza sullo stesso materiale aggiungere
`--repeat-prompt` già alla prima prova. In questo caso OpenAI può riutilizzare
il prefisso identico della richiesta. La prima scrittura in cache costa di più.
La scelta vale solo per il singolo comando privato.

La prova verifica data e impronte delle ricevute. Se manca il materiale
si ferma senza sostituirlo con le notizie di oggi. Si esegue su file locali,
senza accesso al database, produzione audio o video, né pubblicazione.
Il risultato e il diario cumulativo delle prove sono in
`.tg-artifacts/private-editorial/AAAA-MM-GG/trial-ID/`. Il budget tiene conto
del diario originale e delle prove registrate in questa cartella. Un invio
ancora privo di esito blocca le prove successive.

## Prova completa con revisione manuale

```sh
npm run daily:test
```

Senza opzioni, avvia una nuova prova con notizie e orario reali. Configurazione editoriale dal backend e modello dal piano corrente, come `daily:agent`. Database operativo usato soltanto in lettura, con auto-creazione/indicizzazione disabilitate; archivio pubblicato letto tramite la funzione ordinaria. Un job privato vive esclusivamente in `.tg-artifacts/private-editorial/AAAA-MM-GG/ID/`, con `session.json`, `isolation.json`, telemetria e dossier.

`production-runner.ts` è condiviso con il worker ordinario per raccolta, selezione, corroborazione, scrittura, correzioni, riserve e verifiche A/B. Dal 30 novembre richieste, token e tentativi sono registrati a fini diagnostici. Gli errori tecnici temporanei possono essere ritentati entro la sessione privata. Il recupero editoriale si ferma per assenza di progresso o quando le verifiche documentano un rilievo sostanziale irrisolto.

Il permesso `privateEditorial` richiede `editorialOnly` e gate manuale. La sessione parte dall’ora reale e dura due ore nel profilo corrente. Eventuali limiti di spesa espliciti e quote effettive del provider continuano ad applicarsi. Il [Daily automatico Italia](cdaily-automatic-release.md) parte alle 06:00 Europe/Rome.

Il lock su file impedisce due prove private simultanee. Una produzione/pubblicazione operativa già attiva impedisce l'avvio; se diventa attiva durante la prova, il controllo periodico interrompe il privato dando priorità alla produzione. `daily:test` si ferma al copione verificato e salva i risultati su file. I gate del publisher rifiutano il checkpoint privato.

Per il Daily automatico in modalità AI, `npm run daily:rehearsal-media -- --verified-daily --source-job=ID --script-sha256=HASH` rende il copione odierno già approvato da A e B. Usa Alex 2, le sigle registrate, i due formati di produzione e il revisore video AI. Il comando conserva l'identità del copione e dello score esaminati, senza generare una conferma umana. Audio, master e rapporto vengono salvati in `.tg-artifacts/verified-daily-media/`; la ripresa riusa gli asset integri. Il rilascio sul sito è un'operazione separata.

Se il revisore video contesta soltanto la descrizione, salva la descrizione aggiornata in `publication-description.txt` nella cartella del lavoro e aggiungi `--recheck-description` al comando. I nuovi controlli conservano il testo parlato, le fonti e tutti gli hash dei media. Il primo rapporto resta disponibile.

L'esito positivo è `editorial_ready`, con A e B legati allo stesso copione. Per le interruzioni avvenute con le vecchie regole, `npm run daily:test -- --resume=ID` completa A su una bozza con B positivo. `--resume-review=ID` completa i controlli sulla bozza originale ripristinata dopo il rifiuto della revisione narrativa. `--resume-corrected=ID` riprende un'interruzione tecnica documentata applicando una correzione locale legata all'hash del copione. I nuovi A/B giudicano il testo risultante. Il comando archivia il checkpoint precedente e conserva il diario e la scadenza della sessione.

File principali: `narration.txt`, `script.json`, `edition-dossier.md`, `selection-report.json/.md`, `editorial-consumption.json/.md`, `provider-calls.jsonl`, `session.json`. Il dossier testuale esiste come approvabile soltanto dopo A/B positivi; in caso negativo, il testo di lavoro eventualmente presente resta nel `session.json`. `isolation-result.json` confronta configurazione/job operativi prima/dopo, hash del piano, assenza del job privato nel database e numero di comandi DB di scrittura osservati. Un esito diverso da invariato va segnalato, non corretto automaticamente.

Collaudo locale del 28 ottobre: suite TG 311 test (280 positivi, 31 integrazioni opzionali escluse), 25 test mirati su Mongo temporaneo positivi, build/typecheck/lint positivi. Le fixture A/B positive sono soltanto prove del flusso tecnico, non giudizi sulla puntata reale. Il comando reale va eseguito solo su richiesta esplicita: usa provider a pagamento con le credenziali private già configurate.

## Dossier unico e A accorpato del 28 ottobre

L'implementazione successiva alla prova reale conserva in `research.dossier` le ricevute integrali delle ricerche sulle candidate, anche quelle poi escluse o mantenute di riserva. Non tronca i briefing a 8.000 caratteri. Ogni ricevuta conserva query, modello configurato, timestamp originale, hash della policy e delle fonti, estratti RSS originali e output effettivamente restituito dal provider; un hash di contenuto protegge la verifica del riuso. Non si dichiara di possedere il corpo completo di una pagina web se il provider non lo ha restituito.

Il runner conserva il dossier cumulativo privato in `evidence-dossier.json`, scritto atomicamente, e lo rilegge nella ripresa ordinaria. Ricerche successive hanno ricevute distinte e non sovrascrivono quelle precedenti. Il writer riceve soltanto i briefing completi delle selezionate; A per notizia riceve soltanto testo, score e fonti pertinenti. B mantiene l'intero copione e tutte le evidenze delle selezionate, senza rapporti di A. Output grezzo e ricevute non sono ripetuti nei prompt quando il loro contenuto è già rappresentato dal briefing e dai cataloghi delle fonti.

Riuso consentito solo con ricevuta integra, stessa notizia e dossier di fonti, policy/modello compatibili, citazioni disponibili e retrieval entro cinque minuti all'avvio dello snapshot A/B. La data originale non avanza. Una parafrasi può riusare la ricerca, ma la sua correttezza viene comunque giudicata da A/B. Dati incompleti, alterati, scaduti o fonti cambiate comportano una ricerca mirata. I vecchi briefing senza ricevuta completa non vengono promossi a prove recenti.

Per la fixture con otto notizie, A esegue **quattro batch a coppie con effort low e un giudizio globale con effort medium**: quest'ultimo unisce il controllo di attualità già esistente a titolo, sintesi, apertura/chiusura, omissioni e duplicazioni tra eventi. Legge le evidenze temporali dell'intera selezione, necessarie al confronto con l'archivio; non riceve candidate escluse o ricevute grezze. I 54 target e gli otto esiti di attualità rimangono obbligatori. Restano i validatori finali di citazioni, coppie indipendenti, cronologia, latest e hash. Le notizie con più target vengono suddivise senza perdere chiavi: cinque chiamate è il caso verificato, non un limite che autorizza omissioni. L'attualità negativa ora emerge nel giudizio globale dopo i batch fattuali: non c'è più il vecchio arresto anticipato prima dei batch.

A può restituire gli ID che necessitano di ulteriori riscontri. Il runner usa la **patch già prevista**, prima della quale aggiorna solo quelle prove; poi ripete A/B sul nuovo testo. Non aggiunge retry o revisioni, non resetta contatori e non può approvare con un controllo negativo. Una richiesta di ricerca costituisce un rilievo bloccante anche se gli altri esiti risultano positivi. Nessun giudizio di A è passato a B.

Confronto offline sullo stesso copione, briefing conservati e fonti: **11 → 5 chiamate A**, tutti i **54 target e otto controlli di attualità**; corpo delle richieste **474.986 → 366.771 byte (−22,8%)**, input testuale **295.755 → 249.859 byte (−15,5%)**. È un confronto dei JSON effettivamente costruiti dagli adapter con provider simulati; non misura token, latenza o denaro. La baseline viene dalla copia del codice precedente congelata prima dell'intervento, non da richieste reali ricostruite come se fossero originali. [Misure, chiavi, effort e complessità](cdaily-evidence-dossier-measurements-20261028.json).

Riproduzione: `node --conditions=react-server --import tsx scripts/tg/measure-evidence-dossier.ts`. Il comando sostituisce fetch, usa credenziali sintetiche temporanee nel processo e non carica `.env.local`; nessuna chiamata reale. I test dimostrano anche un ciclo runner completo da dossier già disponibile senza ricerche ripetute, un riscontro mirato con patch e nuovo A/B, conservazione delle candidate escluse e integrità delle ricevute. Gli esiti sintetici validano il flusso, non la qualità giornalistica della puntata storica.

Non sono cambiati modelli, configurazioni degli effort, budget, approvazione manuale, stati o orario **06:45 Europe/Rome**. Non è stata eseguita alcuna nuova prova reale: la prossima singola `npm run daily:test` richiede l'autorizzazione separata dell'utente. I tempi e il costo di un editoriale completato restano da misurare.

Collaudo finale di questo intervento: **293 test TG positivi**, 31 integrazioni opzionali saltate nella suite base; **26 regressioni mirate positive** sul MongoDB temporaneo `127.0.0.1:27018`, database `conclavia_e2e_evidence_dossier`. Typecheck, lint e build Meeting con `.next-build-verify` positivi. Verificati gli hash immutati del job privato originale, del suo diario, del diario del job ordinario bloccato e del piano delle 06:45.

Complessità: nessun modulo di produzione, stato o ciclo di recovery aggiunto; rimossa la richiesta separata di attualità, accorpati i batch/globali, riunite le chiamate duplicate degli adapter A/B, eliminato il vecchio rebind privo di utilizzatori di produzione e la scorciatoia dedicata alla chiusura singola, ormai compresa nel controllo globale. Saldo sui sette file di produzione interessati: **+27 righe**, per conservazione delle ricevute, integrità e aggiornamento mirato. Non è una riduzione dichiarata delle righe: la semplificazione misurata riguarda il percorso e le richieste.

Sullo stesso materiale conservato della fixture (otto notizie), i soli JSON del materiale corroborazione scendono **108.415 → 94.725 byte**, quelli di B **121.589 → 107.899 byte**; il writer resta a **87.274 byte**. Questi valori escludono istruzioni/schema/HTTP e non sono sommabili al confronto HTTP di A. I nuovi briefing completi possono rendere il writer più grande rispetto al vecchio taglio: non sono ricostruiti testi che la prova storica non aveva conservato.

## Correzioni locali dopo la prova privata `35ad6a77905d4f61a85892a7`

La prova reale ha impiegato 12:48,951, completato due A/B e una patch, poi bloccato la puntata. Il fixture privato di regressione conserva testo, fonti, rapporti e contatori originali con hash di provenienza. Nessuna modifica del job storico e nessuna nuova chiamata reale per il collaudo seguente.

- Prima di A/B si controllano presenza della sintesi, titoli e schede. La sintesi punta a 100–150 parole, con flessibilità fino a circa 180 e nessun minimo obbligatorio; la sola lunghezza non attiva correzioni né blocca il copione. I fatti e le attribuzioni della sintesi restano soggetti ad A/B. Il writer può consegnare campi testuali riparabili al medesimo ciclo di patch; riferimenti, tipi, score e struttura non sicura falliscono comunque. La patch e l'ingresso A/B validano sempre l'intero copione in modo stretto.
- Una bocciatura di copertura esclusivamente per lunghezza della sintesi diventa un rilievo su `description` solo se la violazione è confermata localmente e non ci sono altri rilievi sostanziali. Omissioni, bias e problemi non attribuibili restano globali. Il rilievo A su una singola frase e i difetti formali vengono riuniti nella patch esistente quando legati allo stesso hash. Nessun titolo, ID o mood può essere cambiato incidentalmente.
- Nel caso reale tutte le otto ricevute erano oltre cinque minuti alla seconda verifica: non è lecito saltare otto controlli di attualità. Ora un dossier integro entro il preesistente orizzonte di cache di 30 minuti può conservare il proprio contesto; la stessa ricerca esistente controlla soltanto aggiornamenti e tutte le affermazioni attuali. Il prompt non ripassa il vecchio briefing né chiede di ricostruire le definizioni. A/B ricevono contesto originale datato e riscontro corrente separatamente etichettati. Nessuna ricevuta scaduta viene rietichettata come appena recuperata senza nuova ricerca. Prove alterate, fonti cambiate, richieste esplicite di riscontri mancanti o contesto più vecchio richiedono ricerca completa. Sullo stesso fixture, input delle otto richieste: **52.402 → 43.350 byte, −17,3%**; non sono token o risparmi monetari misurati, né una riduzione del numero di controlli web obbligatori.
- Il guard esistente riserva l'input delle chiamate pendenti usando byte UTF-8 e 2.048 di margine; per il web aggiunge una riserva conservativa di 128.000 token di contenuto, e per l'output il massimo già configurato della richiesta, reasoning incluso. Nessun parametro inviato al provider cambia. Se manca spazio solo per riserve pendenti, l'ammissione attende la loro riconciliazione senza polling, retry o nuove chiamate. Se anche una richiesta da sola non rientra nel residuo, il job si ferma tecnicamente. Usage assente mantiene la riserva, anche alla ripresa. I conti fatturabili restano esclusivamente quelli restituiti dal provider.

`tests/tg/private-local-recovery.test.ts` dimostra sul fixture la singola patch di frase e sintesi, A/B completi sul nuovo hash (58 target A, 32 clausole B), arresto manuale, blocco con A finale negativo, integrità del contesto, aggiornamenti reali simulati, attesa concorrente e rifiuto dell'ultima richiesta che nel job aveva prodotto l'overshoot. Le citazioni ammesse al controllo di attualità sono solo quelle del nuovo riscontro (`latestSourceUrls`, protetto dall'hash del contenuto); le vecchie fonti restano disponibili per il contesto fattuale. Un test prova che il validatore rifiuta una vecchia fonte come prova di aggiornamento. Sono test tecnici con provider simulati, non nuove approvazioni giornalistiche. Restano tre revisioni applicate e i precedenti limiti di richieste, invalidi e riserve. Il job reale ha già consumato 847.191 input: queste modifiche non ne azzerano il budget e non ne autorizzano una ripresa.

Rischi residui: la riserva conservativa può anticipare un arresto o ridurre il parallelismo; un confronto di attualità può ancora richiedere ricerca completa; il contesto conservato e gli aggiornamenti possono aumentare l'input di A/B. Nessuna promessa di risparmio netto o riuscita di una nuova edizione senza una successiva misura reale autorizzata. Modelli, effort, selezione, media e calendario delle 06:45 invariati.

Verifica offline: 300 test TG superati, 31 integrazioni opzionali saltate, nessun fallimento; typecheck, lint e build Meeting isolata `.next-build-verify` superati. Il primo tentativo di build nel sandbox non avanzava ed è stato interrotto; la build con permessi locali e provider disabilitati è riuscita. `next-env.d.ts` ripristinato. Hash di job, diario provider e piano delle 06:45 invariati.

Budget dal 29 ottobre: 800.000 input noti è una soglia di attenzione, non un blocco. Tetto di sicurezza predefinito 1.600.000 input (`TG_EDITORIAL_INPUT_HARD_LIMIT`), invariati 80 richieste e 150.000 output. Token riportati, prenotazioni pendenti e riserve per uso sconosciuto sono distinti; una risposta libera la prenotazione e registra l’uso effettivo. I limiti interni sono distinti dalla quota provider. Il tetto stimato aggiuntivo USD esplicitamente autorizzato mantiene la prima base registrata per tutto il job, compresi i tentativi tecnici successivi; non riparte da zero se il worker viene ripreso. Vedi la sezione Budget operativo nel quick start.

## Regressione completa prima della prova reale — 29 ottobre

```sh
node --conditions=react-server --import tsx --test tests/tg/complete-editorial-regression.test.ts tests/tg/budget-attention.test.ts
```

Il test usa `runProductionJob` e la persistenza privata ordinaria in una directory temporanea. Carica copione/dossier reali del 29 senza alterare il job operativo esaurito; simula i provider e il clock al riferimento esplicito `2026-10-29T07:24:00Z`. Le ricevute originali mantengono i propri orari, URL e contenuti. Non è un nuovo verdetto giornalistico né una verifica dell'attualità odierna.

Sequenza verificata: A/B negativi per trasporti e cartello Istat → una patch di tre soli campi → un riscontro aggiornato richiesto da A sulla notizia dei trasporti, riuso delle altre sei ricevute ancora valide → A/B indipendenti completi sul medesimo nuovo hash → controllo di attualità e `editorial_ready` senza approvazione. Nessuna nuova selezione/scrittura, nessuna coppia A/B duplicata sullo stesso hash. Per ogni versione restano 49 target A, sette controlli di attualità e 27 clausole B. Una seconda variante con B finale negativo si arresta a `blocked`; la patch non implica approvazione.

Esito del 29: entrambi gli scenari superati, 16 chiamate simulate per scenario, nessuna chiamata API reale e costo API zero. Token e latenze dei mock non sono misure dei provider. Il riepilogo macchina è `.tg-artifacts/regressions/2026-10-29-complete-editorial/offline-validation.json`; preflight privato accanto. Il test monetario dimostra anche conservazione della base e del consumo dopo una ripresa, rifiuto di un aumento implicito e conservazione prudenziale dell'uso sconosciuto. Nessun nuovo recovery o stato.

La fase reale ha ricevuto consenso esplicito per un solo nuovo job, massimo stimato complessivo 6 USD: `TG_EDITORIAL_ADDITIONAL_USD_LIMIT=6 npm run daily:test`. È un tetto contabile prudenziale prima degli invii, non una promessa di completamento o un importo fatturato. Prezzi standard di riferimento: GPT-5.4 input 2,50 USD/M, cached 0,25 USD/M, output 15 USD/M; web search 0,01 USD per chiamata. Il calcolo gestisce anche il sovrapprezzo per richieste con più di 272.000 input. Fonti: [modello](https://developers.openai.com/api/docs/models/gpt-5.4), [strumenti e prezzi](https://developers.openai.com/api/docs/pricing).

### Esito reale del 29 ottobre: arresto al writer

Job privato `1dead870836a6d9d649790cc`, avvio `2026-10-29T10:30:52.036Z`, arresto `10:39:03.237Z`. Il runner ha lavorato senza interventi manuali; nessuna seconda esecuzione. Database operativo invariato, zero comandi DB di scrittura, job privato assente dal DB, calendario invariato, lock privato rilasciato. Il job operativo del 29 conserva le sue 43 chiamate e i propri contatori. Prossimo avvio ordinario: 30 ottobre 06:45 Europe/Rome.

| Fase | Durata reale | Esito |
| --- | ---: | --- |
| Raccolta, selezione, corroborazione | 353,238 s | 8 notizie selezionate |
| Writer | 137,794 s | risposta incompleta `max_output_tokens` |
| A/B e correzioni | non avviati | nessun verdetto |
| Runner complessivo | 491,041 s, circa 8:11 | `failed`, nessun copione approvabile |

Acquisizione: 1.247 elementi grezzi, 1.016 URL dopo i filtri dichiarati, 813 entro 24 ore e 21 origini. Primo giro: catalogo 240, 14 proposte, sei candidate effettive e quattro ammesse. Il secondo giro previsto estende il catalogo a 480, conserva le ammesse e arriva a otto; non è un retry di trasporto. Sono conservate 12 ricevute per 12 story ID distinti. Il riuso durante A/B e dopo una patch non è valutabile in questo test, che si è fermato prima.

Selezionate: incidente ferroviario in Spagna/italiana ritrovata (92), annuncio Lagarde/BCE (90), assemblea MPS (85), indagine minorile a Ragusa (81), conti Prysmian (81), indagine sull’IA nelle PMI (73), scoperta a Pompei (68), Antonelli/Messico (68). Sono punteggi e giudizi del selettore/corroboratore, **non esiti A/B finali**. Esempi di esclusione registrata: chiusura aeroporto Napoli senza nuovo sviluppo nella finestra; dettagli operativi sulle targhe personalizzate non corroborati; modifica Ryanair già annunciata; due diverse misure economiche sull’energia erroneamente accostate nella candidata. Rapporti originali per ogni giro nel `session.json` e in `validation-report.json`; nessuna motivazione inventata per gli articoli non valutati individualmente.

Consumi noti su 16 delle 17 chiamate: 493.955 input, di cui 44.800 cached; 35.627 output, di cui 9.096 reasoning; 32 invocazioni web. Costo standard stimato noto **1,9884925 USD**: input 1,1228875, cache 0,0112, output 0,534405, web 0,32. Il writer fallito è la diciassettesima chiamata: usage non conservato dal codice precedente. Riserva prudenziale distinta 111.605 input/12.000 output, equivalente a **0,4590125 USD**; totale noto più riserva 2,447505 USD. Non sono importi fatturati, e i token riservati non sono consumo misurato. Nessun retry, nessuna revisione editoriale, nessun blocco causato dal budget.

Correzioni circoscritte successive, soltanto offline: il writer Daily ha ora un massimo per richiesta di 20.000 output anziché 12.000, perché il tetto comprende ragionamento e JSON completo. Modello, effort medium, prompt, limiti complessivi (150.000 output) e timeout restano invariati; l’invio prenota il nuovo massimo prima di spendere. Il margine aggiuntivo è una correzione di capacità, non una riuscita dimostrata con un secondo test reale. Un errore di risposta incompleta ora conserva usage/modello risolto nel diario quando presenti, mantenendo il rifiuto e l’assenza di retry automatici. Non si ricostruiscono retroattivamente i token perduti di questo job. [Contratto OpenAI sul massimo output](https://developers.openai.com/api/reference/python/resources/responses/methods/create).

Collaudo dopo le correzioni: 321 test TG superati, 33 integrazioni opzionali saltate, zero fallimenti; 37 test podcast engine superati; typecheck, lint e build separata positivi. Il loader VM dei test podcast include esplicitamente `Buffer`, richiesto dalla telemetria reale. Nessun provider pagato in questi test.

Artefatti privati: `.tg-artifacts/private-editorial/2026-10-29/1dead870836a6d9d649790cc/{session.json,selection-report.json,provider-calls.jsonl,editorial-consumption.json,validation-report.json,isolation-result.json}`. Il percorso `daily:test` esistente non riapre un job privato terminale: nessuna modifica del file sessione, nessun nuovo recovery e nessun riavvio da zero sono stati usati. Il dossier resta conservato, ma il test non dimostra ancora autonomia fino a `editorial_ready`, costo di una puntata verificata o il target di 10–15 minuti. Nessun media o pubblicazione.
