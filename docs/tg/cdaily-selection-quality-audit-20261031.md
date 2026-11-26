# Selezione Daily — audit reale e modifiche adottate, 31 ottobre 2026

**Esito:** adottate soltanto due correzioni deterministiche nella normalizzazione/presentazione delle fonti. La variante sperimentale del prompt è stata scartata: recuperava Binance, ma perdeva Ex Ilva e produceva un confronto delle alternative inutilizzabile. Non è dimostrato un miglioramento del ranking finale del codice adottato.

Il job `282d7730c3607e512cbe2158` resta `editorial_ready`, 548 parole, A/B positivi sull’hash `0049fefc012d27a9a2ca14127fbab11bb5073f42050c5d3a11f97e523a1f9449`. Nessun suo dato modificato, nessun nuovo Daily, writer, A/B, media o pubblicazione. Una sola chiamata mini alla selezione, **0,0549615 USD stimati**, non fatturato.

## 1. Percorso effettivo e punti di perdita

```text
31 feed in parallelo
  → parseFeed: URL, titolo, estratto, data, origine dichiarata
  → canonicalSources: una riga per URL, varianti conservate
  → sourceEvents: gruppi conservativi, non eventi semanticamente certificati
  → eventSourceCatalog: budget preesistente, titoli prima degli estratti
  → eventCatalogView: tabella compatta, ID s0…s979
  → unica selezione LLM: proposte, importanza, durate, alternative
  → controlli locali di ID, fonti, novità e limite di 72 riferimenti
  → ricerca web per le candidate effettivamente rimaste
  → corroborazione: due origini indipendenti, pertinenza e attualità
  → composizione per importanza e durata stimata → writer
```

Nel job di riferimento: **1.190 elementi RSS grezzi → 106 filtrati → 10 duplicati URL → 1.074 articoli canonici → 980 presentati → 12 candidate → 7 ammesse**.

- I 106 filtri erano: 94 descrizioni mancanti, 8 date non valide, 3 URL non validi, 1 data futura. Nessun feed indisponibile.
- Le 94 righe fuori catalogo NON sono tutte eventi persi: 48 copie dello stesso contenuto/origine e 46 omissioni per il limite dei riferimenti. Su 1.006 gruppi conservativi, 969 erano visibili. I 37 gruppi interamente invisibili contenevano soltanto articoli oltre 36 ore. Sette delle 46 righe tecnicamente omesse erano invece recenti, ma i rispettivi gruppi avevano altre righe visibili.
- La tabella contiene ID, indice dell’origine, pubblicazione, titolo, estratto; URL e testi completi rimangono locali e vengono risolti prima dei controlli fattuali. In questo snapshot il limite dell’estratto è **due caratteri**: la selezione legge essenzialmente titoli.
- Il budget deriva dall’80% dei byte del precedente ledger bilanciato di 240 articoli; restano 980 riferimenti massimi. Non sono aumentati.
- Il catalogo alterna origini e preferisce record recenti; non assegna importanza giornalistica. ANSA occupa 424 delle 980 righe, ma il codice non trasforma tale quantità in punteggio.
- Il matcher richiede combinazioni conservative di data, titolo, entità, azione e contenuto, con compatibilità tra tutti i membri. Restano molti singoli e sviluppi duplicati: i 1.006 gruppi non sono 1.006 eventi distinti accertati.

Il modello assegna direttamente importanza 0–100, senza formula locale o pesi. Il prompt richiede conseguenze, scala, novità e interesse per il pubblico, separando importanza e corroborazione. Non esiste una calibrazione numerica indipendente. Le categorie non hanno quote nel profilo attuale.

Le proposte sono ordinate localmente per importanza. Le fonti devono essere realmente citate nei fatti; una sola origine RSS può già raggiungere la ricerca. Il fatto centrale può arrivare al writer soltanto dopo la corroborazione con due origini indipendenti, anche web.

La composizione attuale prende le candidate corroborate per importanza e sottrae `coverageSeconds` dal tempo disponibile, con spazio per apertura/chiusura. Le ulteriori valide diventano riserve. Nel caso esaminato le sette ammesse sommano 188 secondi stimati: nessuna corroborata è stata esclusa per composizione. Il recupero della copertura riparte soltanto sotto il minimo configurato, oggi un evento: non cerca automaticamente un rimpiazzo per ogni candidata importante persa.

## 2. Omissioni e decisioni documentate

| Evento | Primo punto documentato | Motivo effettivo / limite dell’evidenza |
| --- | --- | --- |
| Binance | Selettore: alternativa 85, non proposta | «Base disponibile […] troppo fragile», pur proponendo candidate da 70–84. Confusione esplicita tra priorità e profondità dei riscontri RSS. Il catalogo contiene anche un aggiornamento sul reintegro degli asset. Non significa che il fatto fosse già corroborato. |
| Sanzioni USA ad Almasri | Selettore: alternativa 83, non proposta | «Più politico che di sviluppo quotidiano» e «meno profondità documentale». La decisione estera è documentata nei titoli disponibili; la prima motivazione non dimostra una minore rilevanza rispetto alle alternative proposte. |
| Ex Ilva | Corroborazione/validazione dei riferimenti | Proposta seconda, 93. Rilievo locale: riferimenti non pertinenti alla candidata. Sono conservati anche tre URL pertinenti, ma almeno un riferimento restituito non apparteneva al perimetro consentito. Non è uno scarto del ranking né una ricerca senza citazioni. Il grezzo completo della decisione compatta non è disponibile: non attribuiamo un preciso ID errato non registrato. |
| Sciopero/cortei italiani | Corroborazione/validazione delle origini | Proposta 79. La decisione cita una sola origine datata, ANSA, pur avendo tre gruppi disponibili nel materiale. Disponibilità non equivale a pertinenza/indipendenza accertata: il blocco non viene aggirato. |
| Perquisizioni in 23 città | Corroboratore: duplicato | Proposta 74, esclusa come conseguenza accessoria dei cortei. Il riferimento è alla candidata sui cortei poi non ammessa: questo lascia il tema fuori dalla scaletta. È una dipendenza documentata tra scarti, non prova che il provvedimento investigativo fosse poco importante. Corroborazione invariata per vincolo. |
| Scuola e pensioni nella manovra | Pool già sovrapposto | Tre proposte sullo stesso dossier: 96, 80, 77. Pensioni dichiarata duplicata; scuola respinta per riferimenti non pertinenti. La ridondanza occupa ricerca e contesto prima della composizione. |
| Novaya Gazeta | Alternativa non proposta, 78 | Il selettore parla di rilancio senza un nuovo sviluppo. L’articolo Euronews disponibile risale al 30 alle 16:08 UTC, oltre 24 ore prima del job: un nuovo rilancio Rai non prova da solo un evento nuovo. Non è un’omissione certamente erronea. |
| Spagna, sicurezza ferroviaria; stallo politico israeliano; ricerca sanitaria | Nel catalogo, non proposti né motivati individualmente | Esistono titoli pertinenti, ma non una decisione individuale registrata. Un possibile nuovo sviluppo va distinto da ricorrenze, commenti e pubblicazioni di studi non databili dal solo titolo. Nessuna motivazione inventata. |
| COP17; inondazioni in Siria con vittime | Parser, prima del catalogo | Titoli realmente acquisiti ma esclusi per descrizione assente. Non erano visibili al selettore. La loro importanza comparativa e la corroborazione non sono state testate. |

Non è stato dimostrato che prestigio dell’editore o lunghezza del titolo aumentino direttamente i punteggi: influenzano la quantità/qualità del contesto e l’ordine, ma qui non è stata effettuata un’ablazione causale di tali fattori.

## 3. Confronto con altri archivi

- **28 ottobre, privato `35ad…`:** 982 articoli, 240 presentati. La Spagna a 92 fu proposta e poi esclusa per bilanci e coinvolgimento italiano non stabilmente corroborati. Non è un’omissione della selezione iniziale; il catalogo completo non è conservato.
- **29 ottobre, privato `044768…`:** 1.011 articoli, 240 presentati. Riserve e scelte erano ancora soggette alle quote del profilo legacy, compreso il massimo estero. Non attribuire al ranking attuale quegli scarti. La proposta `it12` fu respinta perché gli ancoraggi non erano citati nei fatti. Nessun replay completo della raccolta originaria è possibile dai soli 240 record.
- **31 ottobre, `e9ba…`, 09:56 locali:** una candidata Oleshky fu persa prima della ricerca per il tetto di 72 fonti già impegnate dalle candidate più alte. La decisione è nel journal `selection-decisions`, anche se il job non arrivò a conservare un report finale completo. Nessun limite aumentato.
- **31 ottobre, `5cee…`, 10:41:** 1.148 articoli, 980 presentati, 14 proposte, 9 ammesse. Binance 84 arrivò alla ricerca e fu respinta per indipendenza insufficiente; Ex Ilva 78 fu ammessa. Le cause sono diverse dal campione serale, non un miglioramento/peggioramento del modello dimostrato su input identici.
- **31 ottobre, `f977…`, 18:18:** 14 proposte, 13 dopo i controlli locali e 12 ammesse. Etna fu esclusa per assenza di fonti nuove nella finestra; la proposta sull’Iran conteneva una decisione di attacco non corroborata. Questi sono scarti temporali/fattuali, non prove di scarsa importanza degli argomenti.

Gli snapshot hanno orari e notizie diverse: nessun confronto tra mattino e sera viene presentato come benchmark del solo ranking.

## 4. Prova del prompt: risultato misto, variante scartata

Shortlist umana congelata prima della prova: dieci famiglie di eventi con forte interesse plausibile e quattro alternative condizionali. Non è un gold standard oggettivo né un numero obbligatorio di notizie. Contiene anche portata, novità e incertezza delle evidenze. Non è stata inclusa nelle istruzioni del modello.

Sono stati preparati due snapshot, ma **è stata eseguita una sola nuova selezione**, sul catalogo serale. Baseline: risposta originale archiviata; la richiesta precedente è riprodotta byte per byte. Stessi 980 articoli, ordine, estratti, date, storia pubblicata, schema, modello mini, effort low e 16.000 output massimi. Cambiavano soltanto le istruzioni, alleggerite dal testo destinato al prodotto finale e rese più esplicite su importanza, prove e sovrapposizioni.

| Evento / dossier | Baseline: rango per punteggio | Variante: rango per punteggio |
| --- | --- | --- |
| Manovra | 1 · 96 | 4 · 81 |
| Ex Ilva | 2 · 93 | Non proposta, nessun motivo registrato |
| Oleshky | 3 · 91 | 6 · 78 |
| Bosnia | 4 · 88 | 1 · 87 |
| Iran | 5 · 87 | 2 · 84 |
| Francia | 6 · 84 | 7 · 76 |
| Polonia | 7 · 82 | 3 · 82 |
| Scuola, proposta separata | 8 · 80 | Nel dossier manovra |
| Cortei italiani | 9 · 79 | 5 · 80, con le perquisizioni |
| Pensioni, proposta separata | 10 · 77 | Nel dossier manovra |
| Perquisizioni, proposta separata | 11 · 74 | Nel dossier cortei |
| Albania | 12 · 70 | 9 · 68 |
| Binance | Non proposta; alternativa 85 | 8 · 73 |
| Allerta attentato a Mosca | Non proposta; alternativa 72 | 10 · 64 |
| Almasri | Non proposta; alternativa 83 | Non proposta, nessun motivo registrato |

La variante restituisce 10 candidate; tutte passano schema e adapter locali con 51 fonti uniche, contro 62 riferimenti iniziali. Questo **non certifica fatti o indipendenza**: non sono stati avviati ricerca, corroborazione o A/B.

Il risultato non giustifica l’adozione: recupera un evento importante ma ne perde un altro; la shortlist parziale copre otto famiglie su dieci sia prima sia dopo. Inoltre **6/6 alternative** sono in realtà eventi già proposti, esplicitamente descritti come tali: il confronto richiesto non è stato eseguito correttamente. La riduzione delle sovrapposizioni è utile, ma non dimostra una migliore graduatoria complessiva. Il prompt originale è stato ripristinato esattamente.

I punteggi non sono calibrati tra esecuzioni: 85 e 73 per Binance non misurano una perdita oggettiva di importanza. Un solo campione non separa effetto delle istruzioni e variabilità del modello. Una metrica preliminare per intersezione delle citazioni è stata scartata perché confondeva ancoraggi e tutti i riferimenti e aveva una collisione lessicale; gli errori sono documentati, non usati per dichiarare miglioramenti.

| Misura della sola selezione | Originale | Variante scartata |
| --- | ---: | ---: |
| Byte della richiesta | 156.385 | 147.717 |
| Token input reali | 53.056 | 51.490 |
| Input cache | 0 | 0 |
| Output reali | 4.547 | 3.632 |
| Durata chiamata | 21,989 s | 18,048 s |
| Costo stimato | 0,0602535 USD | 0,0549615 USD |

Una chiamata nuova, zero retry e zero tool web. Le quattro chiamate inizialmente predisposte sono state respinte dalla revisione automatica, che applicava il precedente limite una chiamata/0,50 USD; non sono state eseguite. Un errore di nome dell’export nello script temporaneo si è verificato prima di qualunque fetch; è conservato separatamente e non ha consumato API. Nessun risultato economico incerto è stato ripetuto.

## 5. Due modifiche adottate, senza modificare il criterio di ranking

Solo `src/lib/tg/sources.ts`:

1. **Titolo senza descrizione:** estesa a tutti i feed l’indicazione già esistente `HEADLINE ONLY; no article body retrieved`. Titolo, URL, data e autore/origine presenti nell’XML restano trattati dalle regole esistenti. Un titolo non diventa un corpo articolo e non prova dettagli assenti. Rimangono rifiutati URL, titoli e date non validi, date future e record fuori finestra. Nessuna ammissione automatica e nessuna modifica al contratto delle due origini.
2. **Ordine della tabella:** i gruppi vengono presentati secondo il loro primo riferimento nell’ordine già costruito dal catalogo. Prima il traversal cronologico crescente del matcher ribaltava tale ordine: nel campione finale **100/100 delle prime righe** erano oltre 36 ore, contro zero nel ledger. Dopo: **0/100**, e 0/200 contro 175/200. Stessi 969 gruppi, stesse righe, stessi contenuti e **123.738 byte in entrambi i casi**. Il matcher e l’appartenenza ai gruppi non cambiano. Non è un nuovo ranking o filtro.

Misura offline della conservazione dei titoli:

| Snapshot | Canonici prima → dopo | Record titolo recuperabili | Nuove righe visibili | Vecchi ancoraggi delle proposte persi | Byte tabella prima → dopo |
| --- | ---: | ---: | ---: | ---: | ---: |
| 30, 06:45 | 1.144 → 1.223 | 79 | 78 | 0 | 120.010 → 119.628 |
| 31, 10:41 | 1.148 → 1.228 | 80 | 71 | 0 | 125.267 → 123.026 |
| 31, 20:12 | 1.074 → 1.168 | 94 | 93 | 0 | 123.738 → 121.363 |

Il budget resta invariato: le righe recuperate sostituiscono altre righe nel contesto, non vengono aggiunte oltre il tetto. Gli estratti passano rispettivamente 0→0, 5→3 e 2→0 caratteri. Nel 31 nessuna precedente riga entro 36 ore scompare. Nel 30 scompare un video recente sull’elicottero, ma rimangono gli ancoraggi delle proposte e altre fonti sul medesimo evento. Nessun corpo articolo già conservato viene sostituito da un marcatore solo titolo.

I gruppi conservativi visibili scendono 964→946, 970→963 e 969→954: non viene nascosto questo effetto. Sono sostituite prevalentemente vecchie righe con nuovi titoli, alcuni relativi a eventi già presenti. Il conteggio dei gruppi non equivale alla copertura semantica. Non è dimostrato un aumento di eventi prioritari nella scaletta finale.

Limite metodologico: i record esclusi conservano titolo, URL e data, non l’XML e la byline integrale. Il replay ricostruisce soltanto quei campi; non ricostruisce prove di indipendenza. In produzione il parser continua a leggere i metadati dall’XML reale. Le quantità di gruppi di questa simulazione non certificano nuove origini indipendenti.

## 6. Verifiche, complessità e rischi residui

- **29 test pertinenti passati**, zero fallimenti: 253 titoli reali dai tre snapshot; conservazione di estratti reali, URL e date; sicurezza dei record; copie della stessa agenzia ancora respinte; ordine e byte dei gruppi; sorgenti e ancoraggi; tracciabilità di una notizia non selezionata.
- Typecheck e lint dei file toccati superati. Nessun cambiamento condiviso dell’avatar, quindi nessuna build dei consumer necessaria. Nessun nuovo agente, stato, modulo di recovery, dipendenza, configurazione, chiamata o round della pipeline.
- L’ordinamento aggiunge un sort nella serializzazione esistente; elimina il riordino involontario rispetto al ledger. Un campione offline misura 1.217 contro 1.226 ms: non è una regressione produttiva statisticamente misurata né un beneficio di velocità dichiarato.
- Il controllo prematuro sulla presenza della descrizione è stato rimosso riusando il formato già esistente. Modelli, effort, limiti, corroborazione, writer, A/B, timer 06:45 e approvazioni invariati.
- **Il ranking del codice adottato non è stato nuovamente misurato con un LLM.** La sola chiamata pagata riguarda la variante di prompt scartata. I benefici dimostrati delle modifiche adottate sono visibilità dei titoli e ordine coerente, non una nuova scaletta certificata.
- Restano: contesto quasi privo di estratti; forte esposizione alle riscritture di eventi non raggruppati; confronti LLM non sempre rispettati; esclusioni di corroborazione per citazioni mal riferite; nessun recupero di qualità sopra il minimo tecnico; impossibilità di giudicare eventi assenti dai feed o di motivare retroattivamente tutti i non proposti.

**Verdetto:** due difetti di ingresso/presentazione corretti con poche righe; nessuna nuova strategia di punteggio adottata. La selezione del prodotto non è dichiarata definitivamente migliorata sulla base di un campione misto. Non sono state aggiunte ricerche o approvazioni per compensare questo limite.

## Artefatti

Directory privata: `.tg-artifacts/selection-quality/20261031/`.

- `reference-protocol.json`, `*-frozen.json`: input e shortlist congelati prima della prova.
- `experiment-protocol.json`, `execution-plan.json`: preparazione e reale perimetro di una chiamata.
- `*-after-request.json`, `*-after-response.json`, `*-after-selection.json`, `provider-calls.jsonl`: richiesta, risposta e consumo effettivi.
- `comparison.json`, `evaluation-errata.json`: confronto e limiti delle metriche.
- `headline-coverage.json`, `order-preservation.json`: misure offline delle due modifiche adottate.
- Fixture versionata: `tests/tg/fixtures/headline-coverage-20261031.json` con riferimenti e SHA degli artefatti reali; test `headline-coverage-real.test.ts` ed estensione di `event-catalog-real.test.ts`.
