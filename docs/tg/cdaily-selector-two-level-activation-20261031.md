# Catalogo a due livelli — attivazione del 31 ottobre 2026

> Riferimento storico: l’allocazione a circa 200 estratti è stata sostituita l’8 novembre con descrizioni RSS disponibili per tutti i riferimenti. Il contesto più ampio è autorizzato; i tetti provider restano invariati. Stato corrente e limiti: [descrizioni RSS al selettore](cdaily-selector-rss-context-20261108.md).

**Attivato per la produzione ordinaria su richiesta esplicita dell’utente.** Nessuna nuova chiamata API o nuova edizione. La qualità delle scelte sarà valutata sul Daily reale del 1° novembre; il precedente confronto rimane editorialmente misto.

## Modifica circoscritta

- `src/lib/tg/sources.ts`: serializzazione `eventCatalogText`, ricavata dall’esperimento conservato. Riusa `eventCatalogView` e i gruppi esistenti; non modifica acquisizione, deduplicazione, grouping o ammissione al ledger. Comprime meccanicamente date/delimitatori, mantiene tutti gli ID e assegna il residuo a prefissi RSS letterali per circa 200 riferimenti. Il numero di estratti effettivamente ampliati e la loro lunghezza dipendono dal budget; gli altri mantengono anche il testo precedentemente visibile. Nessun punteggio editoriale o nuova quota.
- `src/lib/tg/selection-request.ts`: usa il nuovo testo del catalogo nel profilo `italia-events-v3`. Istruzioni di ranking, schema, storia, modello, effort e numero di chiamate invariati. I profili precedenti mantengono la propria rappresentazione.
- `src/lib/podcast/request-metrics.ts`: la diagnostica esistente riconosce il formato compatto e continua a contare articoli, gruppi e campi. Non verifica né ammette notizie.

Nessuna dipendenza dagli script temporanei: il percorso ordinario importa solo moduli applicativi. Il catalogo strutturato locale conserva originali, URL, attribuzioni e timestamp. Nessun nuovo agente, stato, flag, retry o fallback.

## Verifiche offline

| Snapshot reale | Articoli / gruppi prima e dopo | Estratti effettivamente ampliati | Byte catalogo prima → dopo |
| --- | --- | ---: | ---: |
| 25 ottobre, sottoinsieme conservato | 192 / 181 | 0 | 71.961 → 67.399 |
| 27 ottobre, sottoinsieme conservato | 479 / 464 | 157 | 121.267 → 121.237 |
| 29 ottobre, sottoinsieme conservato | 239 / 228 | 0 | 101.356 → 95.627 |
| 30 ottobre, catalogo presentato | 980 / 963 | 200 | 120.010 → 119.972 |
| 31 ottobre, catalogo presentato | 980 / 969 | 200 | 123.738 → 123.685 |

Zero ID, gruppi, titoli, origini, date o prefissi RSS già visibili persi. Nessun nuovo accorpamento. Nei cataloghi meno affollati, dove il testo era già completo, non è forzato un ampliamento. Per il 25/27/29 non si pretende di ricostruire l’intera acquisizione storica mancante. I gruppi conservativi non equivalgono a un censimento di eventi giornalistici verificati.

La richiesta completa sullo snapshot del 31 coincide **byte per byte** con quella sperimentale, hash SHA-256 `2c78637cec15b390e41da9f9d7156ca7924efa86b85699bcbaf3173103e76cec`. Quella richiesta aveva consumato **48.602 input token**, contro 53.056 della rappresentazione precedente: riferimento già misurato, non una nuova chiamata né una promessa del conteggio esatto con RSS futuri. Budget e tetti non sono stati aumentati. Nel campione il testo RSS visibile passa da 2.028 a 25.299 byte.

**34 test pertinenti superati**, typecheck completo e lint dei file modificati superati. Verificati: roundtrip su giornate reali, caratteri di controllo/Unicode, date con frazioni e fusi diversi, cataloghi vuoti/minimi, prefissi immutati, schema e ranking identici, diagnostica e journal. L’adapter esistente accetta tutte le 14 proposte reali archiviate, comprese tre che referenziano esclusivamente notizie non approfondite. Solo provider simulati nei test: questo non è un nuovo giudizio di corroborazione o A/B. La fixture conserva provenienza e hash dell’esperimento.

Test: `two-level-catalog.test.ts`, `event-catalog-real.test.ts`, `selection-trace.test.ts`, `headline-coverage-real.test.ts`, `reliability.test.ts`. Aggiunti decoder indipendente per i test e fixture reale del 31; adeguate le aspettative dei test che leggevano la vecchia serializzazione JSON. **Costo API di questo intervento: zero.**

## Run ordinaria e alimentazione

Controllo in sola lettura: MongoDB connesso; servizi Mac Mongo/awake/production caricati; profilo attivo `italia-events-v3`; prossimo avvio applicativo **1° novembre 2026 alle 06:45 Europe/Rome**, cioè 05:45 UTC. Il servizio avvia il runner TypeScript da questo checkout a ogni tick: il prossimo job userà automaticamente il nuovo builder, senza reinstallazione o modifica dello scheduler. Conferma manuale e revisione media restano attive; nessuna pubblicazione automatica.

**Condizione energetica ancora anomala:** l’ultima lettura `pmset -g batt` indica `AC Power`, ma batteria **83%, discharging, circa 2:16 residue**. Il calo è persistito durante il lavoro. Non è dimostrata la causa; non è garantita l’esecuzione notturna finché l’alimentazione non mantiene effettivamente acceso il Mac. Nessuna impostazione energetica modificata.

Ricevute e log: `.tg-artifacts/selection-depth/20261031/adoption/` (`offline-validation.json`, `tests.log`, `typecheck.log`, `lint.log`, `operational-status.txt`, `launchd-status.txt`, `power-status.txt`). Job storici, database, configurazione dei provider, modelli, limiti e programmazione non modificati.
