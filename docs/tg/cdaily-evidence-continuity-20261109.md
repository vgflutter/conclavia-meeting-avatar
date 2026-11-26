# Continuità delle evidenze — 9 novembre 2026

La correzione riguarda il trasporto delle prove nel flusso esistente. Non cambia selettore, arricchimento, ranking, modelli, budget, regole di corroborazione, recovery, scheduler o gate di approvazione. Nessun nuovo passaggio LLM.

## Difetto e comportamento corrente

Nel caso ex Ilva della sessione privata `589678c979251d08fec0c83b`, il riscontro `006` conteneva l'URL ANSA del 9 novembre sulle offerte Jindal/Arvedi. Il successivo `013` era inconcludente. `014` e `016` non ricevevano più quel passaggio come riferimento citabile; `015` lo usava nel testo. Il primo riscontro non era ancora scaduto al momento di A. Il disco conservava il dato, ma le viste operative potevano sostituirlo.

- `writingEvidence` conserva i diversi riscontri pertinenti, deduplicati per ricevuta, in ordine temporale, invece di conservarne uno solo per notizia. Writer e patch mantengono le rispettive istruzioni.
- `completeAuditEvidence` assembla una vista di lettura per corroborazione e A: riscontro corrente e precedenti integri della stessa notizia, modello e policy, entro la validità già prevista di 5/30 minuti. Non crea una ricevuta. Il brief resta stringa per compatibilità, con `currentCheck` ed `earlierEvidence` serializzati e datati.
- La vista derivata usa l'acquisizione più vecchia dei contributi; non rinnova ricevute e non viene salvata nella cache come risultato del provider. I record originali restano intatti.
- Gli URL dei contributi precedenti devono risultare nelle azioni/annotazioni originali del provider. Le fonti sono deduplicate per articolo; i campi originali non vengono azzerati quando una consultazione successiva omette i metadati. Le divergenze fra passaggi rimangono leggibili, senza una risoluzione automatica applicativa.
- Il requisito delle due origini indipendenti sul medesimo fatto centrale entro 72 ore è invariato. Un passaggio senza data di pubblicazione/provenienza non diventa una nuova origine ammissibile. Uno snippet non viene certificato dalla conservazione.
- La ricerca mirata riceve anche i precedenti passaggi/URL della stessa candidata, come materiale datato da valutare o piste da aprire, non come approvazioni. La richiesta di verifica A mantiene la formulazione precedente e il riuso delle ricevute valide.
- B, soltanto nel profilo corrente `italia-events-v3`, riceve anche fonti e contesto documentale delle notizie selezionate. Non riceve i `proposedFacts`, il giudizio di A o un nuovo ruolo di verificatore fattuale. Sono gli stessi dossier di scrittura, con date e limiti, non una certificazione di ogni dettaglio. Modello, effort, schema, criteri advisory/bloccanti e numero di chiamate rimangono invariati. Il namespace della cache di una nuova richiesta B è aggiornato; un giudizio già valido sullo stesso testo e contesto mantiene il normale riuso.

Le prove scadute restano archiviate e possono spiegare il contesto storico con la data originale. Non diventano un controllo corrente. La scelta fra informazioni incompatibili e la verifica dell'attualità rimangono responsabilità della corroborazione e di A; la correzione di trasporto non garantisce un giudizio positivo.

## Prova della ricerca e decisione

Una sola variante sperimentale ha sostituito le istruzioni di scelta delle azioni web con una formulazione più mirata alle lacune. Stessi articoli/candidate congelati, modello mini, massimo tre azioni per notizia, schema e budget. Sono state eseguite tre ricerche e tre corroborazioni, senza RSS, selettore, arricchimento, writer o media nuovi.

- Banco BPM: il nuovo brief recupera condizioni della proposta già presenti in RSS (premio, dividendo, terzo polo). Non dimostra nuovi benefici accertati per clienti o dipendenti, né che ogni cifra abbia una verifica indipendente.
- Cracovia: conserva la cronologia e i legami familiari ma mantiene divergenze su conteggi e sequenza; non dimostra una ricostruzione risolta.
- Bollette: ancora query procedurali ripetute, nessuna apertura dell'articolo esplicativo Today già disponibile. Il modello propone `admit`, ma il validatore respinge perché una delle due origini citate è fuori dalle 72 ore. Nessun aggiramento del gate.

La formulazione sperimentale NON è adottata: beneficio complessivo ambiguo. Rimane soltanto il passaggio dei precedenti URL/passaggi nella ricerca mirata, giustificato dal difetto ex Ilva. Nessuna riscrittura del prompt del writer. Nessun nuovo copione: non si sostiene un miglioramento narrativo finale non misurato.

Consumi effettivi riportati dalle API: 6 chiamate, 76.538 token input (9.216 cache read), 4.282 output, 8 azioni web, 42,72 secondi. Stima applicativa: 0,1504517 USD, distinta da prenotazioni e fattura. Zero scritture al database. In produzione non si aggiungono chiamate obbligatorie; può crescere l'input quando esistono prove precedenti pertinenti o nel contesto aggiunto a B. Il costo per edizione non è ancora misurato end-to-end.

## Verifiche e limiti

Fixture effettive `006/013/014/015/016`: `tests/tg/fixtures/evidence-continuity-ilva-20261109.json`. I negativi di A e i timestamp originali sono conservati. Le risposte simulate verificano il trasporto/routing, non garantiscono un miglior giudizio giornalistico reale.

Regressioni: `evidence-continuity-real.test.ts`, `research-depth-real.test.ts`, `evidence-dossier.test.ts`, `ilva-superseded-real.test.ts`, `source-extraction-real-20261105.test.ts`; suite TG completa confrontata con la baseline precedente all'intervento. Typecheck e lint separati. Le 33 failure già presenti nella baseline non sono risolte da questo intervento e non vanno dichiarate suite verde.

Artefatti privati, richieste/risposte, consumi e confronto: `.tg-artifacts/evidence-depth-fix-20261109/`. Nessun job storico modificato, nessuna approvazione ereditata per un testo nuovo, nessuna pubblicazione.

Rollback: ripristinare esclusivamente gli hunk di `source.diff` in quella directory e il relativo namespace B, senza usare un reset generale del repository. I file `before/` fotografano la base di questo incarico, già comprensiva dei precedenti interventi. Non toccare dossier o job archiviati.
