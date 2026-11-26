# RSS disponibili al selettore — 8 novembre 2026

## Difetto e seconda verifica

Nel job `6af00c6d3a80c1de325ac3c4`, il ledger presenta 968 riferimenti, di cui 878 con descrizione RSS utile e 90 senza informazioni oltre il titolo (88 marcati HEADLINE ONLY e due descrizioni identiche al titolo). La richiesta archiviata mostra soltanto 200 estratti non vuoti: 678 descrizioni disponibili erano state azzerate dalla vecchia allocazione a circa 200 approfondimenti.

Il conteggio esatto della richiesta archiviata è **768 campi vuoti**, correggendo il precedente riepilogo di 767. Non sono tutti difetti di acquisizione: nella seconda lettura pubblica degli RSS, alle 09:59 Europe/Rome, QN ha 38 descrizioni vuote su 100 item, Libero 25/60, Domani 7/100, TGcom24 8/30 e ANSA home 1/28. Sono campioni successivi alla raccolta mattutina, non una ricostruzione del suo XML. Nei cinque item grezzi conservati non esistono summary/content alternativi ignorati dal parser. Molti casi sono video, ma esistono anche articoli e podcast senza abstract.

Il controllo delle varianti dello stesso URL conservate nella run non trova una descrizione più ricca scartata per i 90 record. Nei raggruppamenti conservativi esistenti un caso ha un altro riferimento con descrizione: questo non autorizza a trasferire il testo fra ID. L’assenza di altri accoppiamenti automatici non prova l’assenza di altri articoli sullo stesso evento.

## Modifica produttiva

In `src/lib/tg/sources.ts`:

- `eventCatalogText` conserva per ogni fonte la descrizione RSS originale fino al limite già esistente di 550 caratteri. Rimossi selezione di 200 approfondimenti, code di rotazione, filtro di recenza per assegnare testo, deduplicazione degli estratti e ricerca del cap che poteva azzerarli. Nessuna sintesi generata o continuazione inventata.
- I record realmente senza informazioni oltre il titolo restano visibili con estratto vuoto, esplicitamente HEADLINE ONLY. Non scartare notizie importanti per la sola assenza di un abstract, non copiare sotto il loro ID la descrizione di un altro articolo e non promuoverli automaticamente a prove sufficienti.
- `eventSourceCatalog` conserva la precedente ammissione di riferimenti, l’ordine, i gruppi e il limite di 980. `excerptLimit` registra 550; `byteLimit` resta il precedente limite di ammissione delle righe, non il nuovo peso totale della richiesta. Eliminata la seconda ricerca del cap degli estratti.
- L’utente ha autorizzato il contesto più ampio nella singola richiesta. Modello, effort, schema, ranking, output massimo, numero di chiamate e tetti effettivi del consumo provider restano invariati. Ricerca, corroborazione, writer e A/B non cambiano.

550 è il limite di rappresentazione già usato dall’applicazione, non una nuova soglia editoriale. Preferito al prototipo a 120 per conservare anche il testo precedentemente visibile nei riferimenti più approfonditi e riutilizzare un solo limite esistente. Gli originali completi restano disponibili alla successiva ricerca/corroborazione. Un prefisso può essere incompleto e non certifica alcuna affermazione.

Regressione reale: ANSA `s722` conteneva «Dopo il vertice i sindacati chiedono chiarimenti. Domenica termine per le offerte». Il vecchio input ometteva l’intera descrizione; il nuovo input la conserva integralmente, con ID, data e origine originali. Il testo di Libero sulla dichiarazione Fumarola resta separato e non riceve quella descrizione. Nessuna regola su ex Ilva, elezioni o altre notizie nel codice produttivo.

## Copertura e consumi

| Snapshot | Riferimenti / gruppi invariati | Byte catalogo prima → dopo |
| --- | ---: | ---: |
| 25 ottobre | 192 / 181 | 67,399 → 67,399 |
| 27 ottobre | 479 / 464 | 121,237 → 173,144 |
| 29 ottobre | 239 / 228 | 95,627 → 95,627 |
| 31 ottobre | 980 / 969 | 123,685 → 287,946 |
| 8 novembre | 968 / 946 | 119,527 → 271,015 |

Sull’8 novembre gli estratti visibili passano da 200 a 878, mantenendo esattamente gli stessi riferimenti e gli stessi originali. L’input cresce da 126,596 a 278,084 byte. Cambia esclusivamente il campo input della richiesta congelata; modello, istruzioni editoriali, schema e parametri restano identici.

Stima per rapporto byte/token della chiamata storica: circa 99,202 input token invece di 45.161, circa **+0,135 USD di input** con le tariffe configurate e cache write. Non è usage misurata né un costo fatturato: il rapporto e la cache possono cambiare. La proposta a 120 caratteri era stimata circa +0,056 USD; non è la variante adottata.

La prenotazione tecnica esistente è di 289,533 token input e 16.000 output, inferiore ai tetti invariati di 1.600.000 input / 150.000 output e 80 chiamate. La prenotazione non è il consumo effettivo. Non modificati contabilità, limiti monetari, calendario, modelli, media o job storici.

## Verifiche e limiti

- 10 test mirati positivi: 980 riferimenti reali, snapshot di più giornate, descrizioni letterali e originali immutati, schema e risoluzione degli ID, XML RSS realmente vuoti, regressione della scadenza, Unicode/date/escaping e testo senza spazi.
- Suite estesa: 28 positivi e cinque fallimenti già riprodotti con sorgente precedente in una copia offline isolata. Riguardano attese storiche mini/Sol, composizione/quote, una rejection ora assente, schema e fingerprint storici. Non corretti o dichiarati irrilevanti in questo intervento. Non c’è un nuovo test fallito nel percorso eseguito; non si dichiara verde l’intera suite.
- Typecheck completo, ESLint dei file modificati senza warning e build Next isolata webpack positivi. Rimosse soltanto le include generate dalla build nel tsconfig, conservando la configurazione preesistente.
- Zero chiamate LLM, zero nuove edizioni, nessun giudizio di corroborazione o A/B simulato come reale. Cinque letture RSS pubbliche per la seconda verifica.

Questa modifica dimostra che il selettore vede le descrizioni disponibili, non che sceglierà necessariamente meglio o includerà ex Ilva. Le scelte e la qualità giornalistica restano da osservare sulle produzioni ordinarie.

Ricevute e diff circoscritto: `.tg-artifacts/selection-depth/20261108/descriptions/` (`offline-verification.json`, richieste prima/dopo, `sources.patch`, log test e build). Fixture piccola con fonti originali e XML: `tests/tg/fixtures/rss-description-real-20261108.json`. I riferimenti storici del catalogo a due livelli sono conservati e marcati come superati.
