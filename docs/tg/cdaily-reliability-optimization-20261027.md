# CDaily — affidabilità e controllo dei consumi, 27 ottobre 2026

## Esito e perimetro

Corretti i due difetti osservati nella [validazione reale](cdaily-real-validation-20261027.md): il credito esaurito non viene più riaccodato e un timeout non fa avanzare la selezione da 240 a 480 articoli. Aggiunti checkpoint tecnici della selezione e misure del payload, senza ulteriori chiamate AI.

Nessun Daily reale, audio/video, approvazione o pubblicazione in questa verifica. Nessuna modifica a configurazione, modelli, effort, limiti ordinari del catalogo, criteri editoriali, due origini indipendenti, A/B o Alex. Nessuna scrittura ai job di produzione o ai precedenti risultati della prova. Le integrazioni usano esclusivamente provider simulati e Mongo temporaneo `127.0.0.1:27018`, database `conclavia_e2e_reliability_20261027`.

## 1. Errori e retry

La classificazione condivisa legge status HTTP, codice del provider e messaggio di quota. Si applica sia alle risposte JSON sia al recupero web OpenAI; nessun retry interno nascosto negli adapter.

| Errore tecnico | Comportamento del worker |
| --- | --- |
| `insufficient_quota` / messaggio esplicito di credito esaurito, anche HTTP 429 | `failed`, nessuna prossima esecuzione automatica. |
| Rate limit temporaneo HTTP 429 | Retry entro il budget tecnico esistente; attende almeno il maggiore fra backoff e `Retry-After`. |
| Timeout locale, HTTP 408/504, timeout di socket | Retry tecnico con lo stesso budget, senza avanzare il giro editoriale. |
| Problema di trasporto o HTTP 5xx | Retry tecnico limitato. DNS/connessione non vengono classificati come errori di credenziali. |
| HTTP permanenti, autenticazione/configurazione provider non valida | `failed`, nessun retry automatico. |
| Cancellazione | Nessun nuovo retry automatico; restano le protezioni esistenti del segnale/lease. |
| Errore tecnico non riconosciuto | Rimane il precedente budget massimo di tre tentativi; categoria esplicita `unknown`. |

`technicalFailure` registra categoria, retry consentito, status/codice disponibili, data e numero del tentativo tecnico. È l'ultimo errore tecnico registrato, non un esito giornalistico. I rilievi `TgEditorialError` conservano il percorso editoriale `blocked`; nessun errore tecnico incrementa `editorialRepairs` o diventa un giudizio positivo.

Nei lotti concorrenti e nella coppia A/B, un credito esaurito prevale su altri errori: un timeout del fratello non può mascherarlo e provocare un nuovo giro. Le operazioni già partite vengono attese; non vengono rilanciate. Il lotto limitato smette di avviare altri elementi dopo un errore. Se fallisce anche il journal, viene preservato l'errore originale per il checkpoint del worker.

Non sono cambiati `claimJob`, il massimo di tre tentativi tecnici, CAS, rinnovo/rilascio dei lease, contatori editoriali/durata, né i gate di pubblicazione. Un job fermato per credito richiede un intervento esplicito successivo; questo intervento non introduce una riapertura automatica.

## 2. Ripresa della selezione

```mermaid
flowchart LR
  R[Giro editoriale N] --> S[Salva catalogo e parametri]
  S --> L[Selettore]
  L --> C[Salva candidate]
  C --> V[Corroborazione]
  V -->|verdetto completo, copertura insufficiente| N[Giro N+1 entro il limite di tre]
  V -->|copertura sufficiente| W[Scrittura e A/B esistenti]
  L -->|timeout o rate limit| T[Retry tecnico limitato]
  V -->|errore tecnico| T
  T -->|catalogo valido, candidate assenti| L
  T -->|candidate già salvate e valide| V
```

- Un giro `started` viene ripreso con lo stesso numero, anche se è il terzo. Non viene aggiunto un giro soltanto perché il processo precedente si è interrotto.
- Prima del provider si salvano ledger ordinato, istante di selezione, archivio precedente, feedback, target, modalità parziale e impronte di prodotto/configurazione. Gli handle, lo schema e il prompt sono ricostruiti deterministicamente. Modello/effort restano quelli configurati.
- Il retry riusa questo snapshot per massimo **30 minuti**, entro la finestra del job. Un cambio di prodotto/configurazione o una scadenza impone una nuova acquisizione nello **stesso** giro, con evento esplicito; nessun reset dei contatori o del primo istante di avvio. Il formato dello snapshot è versionato.
- Dopo una risposta valida, le candidate vengono salvate **prima** del recupero/corroborazione. Un'interruzione successiva non richiede un altro selettore mentre lo snapshot è valido. Le candidate non sono ancora notizie approvate.
- Un giro con verdetto effettivo insufficiente continua ad ampliare normalmente il bacino: restano i limiti 240/480/720 e 24/48/72 per origine. Restano conservate candidate valide, esclusioni fattuali e motivazioni.
- I vecchi job senza snapshot riprendono il loro ultimo giro incompleto con una nuova acquisizione, senza inventare il catalogo passato. Non vengono corretti retroattivamente i contatori storici già consumati dal vecchio bug.

La scadenza tecnica non estende le finestre giornalistiche. Corroborazione, requisiti temporali e controllo finale A rimangono obbligatori e usano il tempo corrente.

## 3. Da dove vengono i 101.307 token input

Dato reale del selettore riuscito: **101.307 input, 4.193 output, 0 cached input**, durata 77,093 secondi, catalogo archiviato di 480 articoli. Il corpo HTTP originale non era salvato; i 101.307 token non erano suddivisi per componente.

È stato estratto un builder puro che mantiene le istruzioni e il contratto esistenti. Lo strumento offline `scripts/tg/analyze-selection-payload.ts` ricostruisce la richiesta dal ledger e dallo stato privati, senza `.env`, database o rete. La data è approssimata con l'avvio del giro; l'archivio `[]` è coerente con la precedente verifica del pubblicato vuoto. **Queste sono misure esatte della ricostruzione, non la prova dell'esatto corpo storico.**

| Componente | Byte UTF-8 serializzati nella ricostruzione |
| --- | ---: |
| Catalogo, inclusi tag ed escape JSON | 313.846 |
| Istruzioni, incluse virgolette JSON | 9.344 |
| Schema strutturato | 24.721 |
| Archivio precedente | 53 |
| Feedback dei giri precedenti | 509 |
| Altre istruzioni nell'input | 3.490 |
| Delimitatori della stringa input | 2 |
| Altri campi/struttura della richiesta | 225 |
| **Totale** | **352.190** |

Il catalogo pesa **89,11%**, lo schema **7,02%**. Non emerge un secondo catalogo completo nel payload. Il catalogo contiene **0 URL duplicate**, due titoli ripetuti e un estratto ripetuto: questi soli doppioni non spiegano il volume. Nei 550 caratteri di estratto effettivamente inviati, 92 articoli contengono anche il titolo completo; non sono stati eliminati automaticamente, perché il contesto potrebbe essere utile.

Valori dei campi del catalogo, prima degli escape dell'intero input e senza nomi/separatori: evidenze **122.941 byte**, URL **55.694**, titoli **41.336**, date **12.480**, gruppi d'origine **6.746**, editori **6.041**, feedId **4.760**, handle **2.770**. Sono 480 righe, 21 editori/origini e 31 feed. Non sommare questi valori al totale HTTP: sono un'altra vista dello stesso contenuto.

Lo schema ha 940 valori nelle enumerazioni, di cui 455 ripetuti, e 441 riferimenti `$ref`. La ripetizione degli handle tra fatti e coppia indipendente è funzionale ai vincoli, non un catalogo narrativo duplicato. I `$defs` raggruppano già gli ID per origine. Non è stato allentato lo schema per risparmiare token.

La nuova telemetria `requestPayload` in `provider-calls.jsonl` registra separatamente byte, lunghezze JavaScript UTF-16, hash, componenti, campi e duplicazioni, anche quando la richiesta fallisce. Non registra chiavi, prompt, URL o testo degli articoli. `tokenCount:null` è intenzionale: i token effettivi continuano a provenire dall'usage del provider; non è disponibile una loro attribuzione esatta ai singoli componenti.

## 4. Consumi evitabili e proposte

**Già corretto:** l'ampliamento provocato dal timeout. Un confronto controllato, ricavando 240 elementi con lo stesso bilanciamento dal catalogo archiviato, misura **194.899 byte** contro 352.190: **157.291 byte in meno, −44,66%**. Non è il catalogo del primo timeout, mai archiviato. Non equivale a −44,66% di token o fattura; non è stata eseguita una nuova chiamata per dimostrarlo.

**Già corretto:** un risultato del selettore salvato non viene pagato una seconda volta per un semplice errore della fase successiva. Le fixture dimostrano una sola chiamata al selettore attraverso un'interruzione della corroborazione. I 101.307 token/77,093 secondi storici sono il riferimento di una chiamata riuscita, non un risparmio reale già ottenuto da questo intervento.

**Già corretto:** non viene accodato il retry successivo al credito esaurito. Nella prova precedente quel terzo tentativo era già stato cancellato dall'operatore: non gli si possono attribuire token effettivamente consumati o risparmiati. I consumi delle due richieste fallite restano sconosciuti, non zero.

Riduzioni ulteriori **solo proposte**, non applicate al payload di produzione:

1. Omettere `feedId` soltanto dall'input del selettore, conservandolo nel ledger locale e nel report: la simulazione sul catalogo 480 risparmia **11.480 byte HTTP (3,26%)**. Non è evidenza giornalistica, ma va comunque verificata la stabilità delle selezioni prima dell'adozione.
2. Conservare una sola copia letterale di `BROAD_ITALIA_SCOPE`, presente nelle istruzioni e nell'input: **955 byte** di testo ripetuto. Beneficio piccolo; richiede una verifica editoriale del prompt risultante, senza eliminare regole.
3. Valutare un dizionario senza perdita per metadati ripetuti di editori/origini. Non rimuovere URL, date, titoli, evidenze o gruppi necessari a rilevanza/corroborazione; nessuna stima di risparmio token disponibile. Cambierebbe la rappresentazione e richiede una proposta e fixture dedicate.

Nessuna deduplicazione per evento, sintesi semantica, cambio modello/effort o riduzione del numero ordinario di articoli è stata implementata.

## 5. Verifiche

Regressioni riproducibili in `tests/tg/reliability.test.ts` e `reliability.integration.test.ts`, più aggiornamento dell'aspettativa precedente che saltava erroneamente al giro successivo:

- Quota riconosciuta da codice oppure messaggio, rate limit con attesa, timeout/trasporto, HTTP permanenti e limite dei tentativi.
- Entrambi gli adapter OpenAI fanno una sola richiesta simulata e conservano la categoria nei log; nessun segreto o testo privato nella telemetria.
- Timeout → stesso giro, catalogo e payload HTTP identici, anche con nuovo orologio/feedback del chiamante; nessuna espansione a 480.
- Interruzione della corroborazione → candidate persistite, nessun nuovo selettore; snapshot scaduto → aggiornamento nello stesso giro; terzo giro recuperabile senza un quarto.
- Verdetti negativi reali continuano al giro successivo; prove respinte, scadenze e controlli delle fonti rimangono bloccanti.
- Errori concorrenti e journal non possono mascherare il credito esaurito.
- Worker effettivo e Mongo temporaneo: `attempts` 1→2, `editorialRepairs` fermo a 2, `durationRepairs` fermo a 1; timeout `queued` → quota `failed`, terzo avvio non acquisibile. Snapshot identico nel database, lease rilasciato normalmente, nessun copione/media/approvazione. Provati anche rate limit e HTTP 400 attraverso il vero catch del worker.
- Controllo A/B, CAS/lease, gate manuale, worker schedulato e sorgenti coperti dalle suite esistenti.

Esiti finali, senza provider reali:

| Comando | Esito |
| --- | --- |
| `npm run test:tg` | 244 test: 216 passati, 28 integrazioni opzionali saltate, 0 falliti; 6,59 s. |
| Integrazioni Mongo sotto indicate | 11/11 passate; 6,34 s. Il test del worker con le quattro condizioni tecniche dura 1,84 s con provider simulati. |
| `npm run test:podcast` | 61/61 passati. Verifica anche gli adapter condivisi con Podcast. |
| `npm run typecheck` | Superato. |
| `npm run lint` | Superato, nessun warning. |
| `NEXT_DIST_DIR=.next-build-verify npm run build -- --webpack` | Superata: compilazione 9,7 s, TypeScript 6,2 s e prerender completato. |
| `git diff --check` | Superato. |

Questi tempi sono di collaudo locale, **non** tempi di produzione editoriale. Le altre integrazioni facoltative della suite generale non sono state eseguite implicitamente.

```sh
TG_INTEGRATION_TESTS=true MONGODB_URI=mongodb://127.0.0.1:27018 \
MONGODB_DB_NAME=conclavia_e2e_reliability_20261027 \
node --conditions=react-server --import tsx --test --test-concurrency=1 \
 tests/tg/reliability.integration.test.ts \
 tests/tg/coverage-recovery.integration.test.ts \
 tests/tg/editorial-resume.integration.test.ts \
 tests/tg/text-approval-action.test.ts tests/tg/scheduled-worker.test.ts
```

Misure e log finali sono conservati nel privato [reliability-optimization](../../.tg-artifacts/validations/2026-10-27/reliability-optimization). L'analisi degli archivi si riproduce con:

```sh
node --conditions=react-server --import tsx scripts/tg/analyze-selection-payload.ts \
 --trace=.tg-artifacts/validations/2026-10-27/real-editorial-59c9e765/research-trace/1793094928048-catalog-it.json \
 --job=.tg-artifacts/validations/2026-10-27/real-editorial-59c9e765/job-after-worker.json \
 --model=gpt-5.4
```

Il comando serve a leggere archivi esistenti, non ad avviare o recuperare una giornata. `--model` etichetta soltanto la ricostruzione offline e non cambia la configurazione applicativa.

## 6. File interessati e limiti residui

- Errori/consumi: `src/lib/podcast/provider-failure.ts`, `provider-telemetry.ts`, `request-metrics.ts`, `llm-provider.ts`.
- Ripresa: `src/lib/tg/coverage-recovery.ts`, `selection-snapshot.ts`, `selection-request.ts`, `technical-retry.ts`, `agents.ts`.
- Concorrenza e persistenza: `parallel.ts`, `verification-pair.ts`, `types.ts`, `store.ts`, `src/models/tg/TgRun.ts`, `scripts/tg/worker.ts`.
- Analisi offline, regressioni e handoff: `scripts/tg/analyze-selection-payload.ts`, test sopra, test coverage esistenti, questo documento e `cdaily-quick-start.md`. Non sono state modificate le altre ottimizzazioni già presenti nel working tree.

Restano aperti: misura reale successiva di tempi/token; checkpoint persistente delle singole prove web (oggi il memo è di processo, quindi dopo riavvio la ricerca può essere ripetuta); gestione conservativa degli errori tecnici sconosciuti. Le richieste già in corso al momento della quota non possono essere annullate retroattivamente né dichiarate gratuite. Una risposta arrivata al provider ma persa per timeout può essere già stata elaborata: questo intervento non promette esecuzione exactly-once lato provider. Lo snapshot è versionato; future modifiche al builder/schema devono invalidarne la versione/impronta.

Non si dichiara raggiunto il target di 10–15 minuti: in questo intervento non è stato prodotto alcun editoriale reale completo.
