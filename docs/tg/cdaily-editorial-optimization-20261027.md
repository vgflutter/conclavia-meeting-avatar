# Ottimizzazioni editoriali circoscritte · 27 ottobre 2026

Questa modifica riguarda il runner scritto. Nessuna edizione reale, voce, video o pubblicazione è stata generata per validarla. Alex, regia, formati, provider vocali e approvazione manuale restano invariati. Non sono stati cambiati modello o effort.

## Percorso applicativo

Il percorso operativo resta `npm run daily:agent -- run`: controller → worker → `produceTg`. Nel worker:

1. Acquisizione e selezione esistenti, con rapporto derivato dai dati effettivi.
2. Prima stesura esistente; controlli deterministici di copertura, score, copia, riassunto e profondità prima dei giudizi costosi.
3. Un solo snapshot di ricerca/testo/prove, congelato ricorsivamente. A e B lavorano concorrenti, senza ricevere il verdetto del fratello. A mantiene attualità prima dei controlli fattuali. I lotti fattuali indipendenti hanno concorrenza massima tre e risultati riordinati deterministicamente.
4. Tutti i rilievi A/B disponibili sono raccolti prima della correzione. Un massimo di **tre correzioni persistite** nel runner; nessun reset alla ripresa. Gli esiti devono corrispondere allo stesso hash e ai digest preesistenti di testo/score/ricerca. Entrambi devono tornare positivi dopo ogni modifica.
5. Patch `baseSha256 + target + before + after`, non rigenerazione completa: titolo, sintesi, clausole, titoli e cartelli. Introduzione/chiusura, mood, intensità, intenti, ordine, speaker e sourceIds non sono modificabili dalla patch. Massimo sedici campi per correzione. Rifiutati hash vecchio, before errato, doppio target, patch vuota, output fuori contratto o sotto le soglie. Una modifica che richiede nuove fonti, segmentazione o riordinamento non viene improvvisata: arresto sicuro, da valutare separatamente.
6. Esportazione e gate manuale esistenti; nessuna deduzione di un'approvazione dal nuovo comando.

La porta di correzione è additiva: i consumatori precedenti della pipeline restano compatibili. Il worker schedulato usa patch e coppia concorrente; il laboratorio storico mantiene le proprie opzioni esplicite. Il budget di tre è dichiarato in `RUNNER_EDITORIAL_REPAIRS`, non un recupero illimitato.

### Interruzioni e ripresa

Un worker interrotto riprende normalmente dal job e dal lease esistenti. Il controller supporta anche:

```sh
npm run daily:agent -- run --resume-editorial
```

Per un job bloccato recuperabile dello stesso giorno e nella finestra ordinaria: CAS sulla revisione, controllo dei lease di produzione e pubblicazione, copione/fonti/contatori conservati, nessuna nuova raccolta implicita, nessun reset dei tentativi. Il comando forza modalità solo editoriale nel worker. Rifiuta job con media, approvazioni, invii, budget esaurito o tre tentativi tecnici già utilizzati. Non è stato eseguito su un job reale in questa revisione.

Errori delle chiamate e patch non applicabili si fermano in sicurezza; non sono mascherati come successi. Un budget esaurito richiede analisi, non un ciclo successivo o un cambio di contatore.

## Prove e riuso

A/B condividono una sola ricerca aggiornata per snapshot. Il controllo A conserva il requisito di prove recuperate negli ultimi cinque minuti al suo avvio. Le ricerche di raccolta mantengono la memoizzazione esistente di trenta minuti.

Una patch esclusivamente ai metadati può riutilizzare la ricerca effettiva se testo/score delle clausole e digest della ricerca non cambiano e la ricevuta è ancora valida. Si aggiorna solo il binding all'hash del nuovo copione: **gli orari di recupero non avanzano**. Le nuove affermazioni di titoli/sintesi devono comunque essere sostenute dalle prove e superare A/B. Cambiare parlato, fonti oppure superare cinque minuti richiede una nuova ricerca. Alla ripresa del processo la cache in memoria non viene attestata come persistita: il controllo aggiornato riparte. Non è stato indebolito il controllo di attualità prima delle successive fasi esistenti.

## Selezione e rapporto

Nessuna chiamata LLM aggiuntiva per produrre il report. `selection-report.json` e `.md` accompagnano ogni pacchetto scritto. I giri mantengono il rapporto anche dentro `coverageRecovery.rounds`.

Dati: conteggi raw dei feed riusciti, scarti aggregati del parser, elementi oltre il limite per feed, duplicati per URL, articoli distinti raccolti e considerati, candidate proposte, bocciature della validazione, punteggi, esito del revisore, selezionate, riserve e regole locali di composizione. I conteggi degli articoli non equivalgono a eventi. Il registro per giro è storico; gli ID pronunciati finali sono elencati separatamente, senza riscrivere retroattivamente le decisioni precedenti.

Un articolo fuori catalogo o non proposto non riceve una motivazione individuale inventata. I gruppi di eventi prima della riduzione sono **null/non misurati**. Le esclusioni RSS sono aggregate: non vengono attribuite a eventi mai valutati.

Una preferenza di rilevanza del revisore non diventa più un veto fattuale: una candidata italiana corroborata e fresca compete nel ranking locale anche se il revisore preferiva un altro argomento. Rimangono obbligatori fonti, indipendenza, attualità, prevalenza italiana e limiti di composizione. Duplicati e fuori ambito rimangono esclusi. Le preferenze e le motivazioni originali sono conservate nel rapporto; non sono riscritte dal modello.

Lo stato delle prove distingue `pair-present` (due gruppi recenti presenti, **non attestazione di correttezza**), `primary-awaiting-corroboration` per fonte primaria istituzionale riconosciuta e `insufficient-corroboration`. Nessuno di questi stati sostituisce il gate del revisore. Una sola fonte primaria non abilita la scrittura/pubblicazione. Il catalogo di candidate oggi richiede già una coppia: scoprire sistematicamente eventi con una sola fonte e mantenerli in attesa richiede la proposta sotto, non un aggiramento della coppia.

## Osservabilità

File privato per job: `provider-calls.jsonl`, scritto incrementalmente anche prima della riuscita della pipeline. Le righe `provider` registrano operazione/schema, modello risolto dalla configurazione e modello restituito dal provider quando disponibile, effort esplicito, inizio/fine, durata, successo e token quando disponibili. OpenAI JSON/web includono input/output e cache/reasoning quando restituiti. Effort web omesso significa non specificato, non `low`. `attempt=1` indica assenza di retry interni; `workerAttempt` identifica le riprese tecniche. Gli errori registrano classe e codice HTTP quando ricostruibile, senza il corpo del messaggio. Errori senza usage non hanno token inventati.

Le righe `phase` misurano selezione, scrittura, recupero prove, A, B, patch, export e totale. Le fasi concorrenti si sovrappongono: non sommarle per ottenere il tempo totale. Le righe `evidence-reuse` preservano l'orario originale. Nessun prompt, copione, chiave o testo degli errori provider viene scritto dalla telemetria.

I rapporti di selezione restano fuori dai prompt del writer/revisori: non si duplicano metadati amministrativi né si promuovono preferenze a prove fattuali.

## Verifiche e limiti delle misure

Fixture riproducibili in `tests/tg/editorial-optimization.test.ts`: patch locale con testo/score/fonti invariati, raccolta congiunta dei rilievi, nuova validazione dell'hash finale, blocco A e B, budget di ripresa, snapshot congelato, selezione/riserve/scarti, telemetria e riuso senza modificare le date. Test Mongo in `editorial-resume.integration.test.ts`: due richieste concorrenti, un solo CAS ammesso, claim reale, correzione tramite pipeline, contatori conservati, nessun media. Database consentito solo `127.0.0.1:27018/conclavia_e2e_*`.

Benchmark sintetico con nove operazioni simulate da 30 ms: circa 280–293 ms sequenziali contro 94–95 ms con concorrenza tre. A/B simulati da 60/45 ms: circa 107 ms sequenziali contro 61 ms concorrenti. Stesso numero di risultati/verifiche. Sono misure del meccanismo, non della qualità editoriale o della latenza dei provider.

Baseline reale del 27: 91:18 dalla prenotazione all'export, con circa 37:31 fra recuperi guidati da Codex e 40:52 nei recuperi. Non esiste una misura reale successiva alle modifiche: non sono state fatte chiamate reali per questo collaudo. L'obiettivo 10–15 minuti resta da validare; nessuna garanzia massima.

## Proposte da discutere prima di implementare

### Raggruppamento degli eventi prima dei 240 articoli

1. Conservare il ledger completo e immutabile degli articoli validi, con date, ID e attribuzioni.
2. Calcolare localmente gruppi *proposti*, tramite entità/luoghi/date e similarità dei titoli, con identificatori e versione dell'algoritmo. La somiglianza serve al recupero, non prova che due articoli corroborino lo stesso evento.
3. Ridurre a 240 scegliendo prima i gruppi, preservando in ciascuno pluralità, recenza e possibili primarie; tenere un indice di gruppi/articoli fuori budget.
4. Passare i gruppi al selettore esistente, che può separare aggregazioni sbagliate. Il revisore conserva la verifica dello stesso fatto e delle origini indipendenti.
5. Collaudo su ledger congelati: recall delle principali notizie, falsi accorpamenti, aggiornamenti di uno stesso evento, copie di agenzia. Nessuna soglia irreversibile senza confronto.

Non implementato: modifica sostanziale della selezione. Nessun embedding, provider o framework aggiunto.

### Bacino di attesa e cambiamenti più ampi

Proposta: ammettere nella *lista di ricerca*, non nel copione, una candidata importante con una sola primaria riconosciuta; cercare la seconda origine nel passaggio web esistente. Solo la candidata corroborata entra nel writer. Richiede un contratto distinto fra proposta di ricerca e notizia ammissibile: non introdotto automaticamente.

Da valutare anche: estendere automaticamente fonti e sourceIds di una patch con nuove prove, variazione dei limiti mondiali/scienza, recupero della selezione quando A scarta interi eventi, cache persistente di prove tra processi. Questi cambiamenti hanno rischi maggiori rispetto alle patch testuali e non sono inclusi. Nessun cambio automatico di modello/effort.

## Esito del collaudo locale

- Suite TG: **207 passati, 27 saltati, zero errori** (234 casi; i casi di integrazione sono disattivati nella corsa offline).
- Corsa mirata con Mongo temporaneo: **10/10 passati**, comprese ripresa concorrente, recupero della copertura, worker schedulato e gate manuale.
- TypeScript, ESLint sui file interessati e `git diff --check`: positivi.
- Build separata `.next-build-verify`: webpack positivo, compilazione circa 7,6 secondi più controlli e prerender. Il primo tentativo Turbopack era rimasto fermo; è stato interrotto soltanto il processo della build di verifica, senza fermare il server esistente.
- Benchmark sintetico dell'ultima suite: lotti 285 ms → 96 ms; A/B 107 ms → 62 ms. Nessuna misura reale post-modifica sui provider.

File interessati:

- Runner: `scripts/tg/daily-agent.ts`, `scripts/tg/worker.ts`, `src/lib/tg/pipeline.ts`, `editorial-patch.ts`, `verification-pair.ts`, `parallel.ts`, `store.ts`.
- Selezione e pacchetti: `src/lib/tg/sources.ts`, `selection-review.ts`, `selection-report.ts`, `coverage-recovery.ts`, `types.ts`, `edition-text-files.ts`.
- Chiamate/prove: `src/lib/tg/agents.ts`, `evidence-cache.ts`, `narrative-policy.ts` (solo esclusione del report amministrativo dal payload), `src/lib/podcast/llm-provider.ts`, `provider-telemetry.ts`.
- Verifica e documentazione: `tests/tg/editorial-optimization.test.ts`, `tests/tg/editorial-resume.integration.test.ts`, questo rapporto e `docs/tg/cdaily-quick-start.md`.

I dossier delle edizioni 26/27 già presenti nel worktree non sono stati rigenerati o modificati da questa attività.
