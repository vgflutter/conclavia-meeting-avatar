# Conclavia Daily — recupero unico e prova dello spazio narrativo, 14 novembre 2026

## Decisione operativa

**Deduplicazione integrata nella working copy canonica del produttore Mac. Writer invariato.** La variante privata è più compatta, ma non supera A/B: non viene attivata. Nessun nuovo job, audio, video, approvazione o pubblicazione. I cinque job del 10–14 novembre sono stati confrontati integralmente in sola lettura con gli snapshot: identici, compresi hash, media, revisioni e contatori. Il 14 resta `needs_review`, revisione 33, copione da 1.102 parole e master da 454,78 secondi.

La diagnosi di partenza resta [il rapporto sulla durata](cdaily-duration-analysis-20261114.md). Questa prova non ripete la ricerca né modifica la produzione archiviata.

## A. Difetto e correzione indipendente del recupero

Il B originale conteneva **una sola omissione strutturata** per il servizio sui farmaci innovativi. L'adattatore di compatibilità ne proiettava il motivo su entrambi i segmenti 15 e 16; il classificatore trattava poi le due proiezioni come due rilievi locali. La richiesta di patch ripresentava così il medesimo inserimento sotto entrambi i target. Il provider lo eseguiva due volte.

Il recupero ora usa direttamente quell'omissione strutturata, legata a hash del copione, versione della verifica, hash delle evidenze, identità della notizia, contenuto integrale, motivazione e riferimenti alle fonti. Le proiezioni esatte generate dall'adattatore vengono tolte dai motivi dei segmenti, conservando qualsiasi altro difetto indipendente. Non si confrontano importi, nomi o somiglianze fra frasi per decidere che due fatti siano uguali. In assenza di un'identità affidabile non si inventa una fusione.

La patch riceve il fatto **una sola volta**, separato dalla lista dei target: i segmenti sono punti alternativi d'inserimento. Ogni identità deve essere risolta una sola volta, nello stesso servizio, tramite `resolves`; identità duplicate, sconosciute, mancanti o assegnate ad altro servizio sono respinte localmente. Per il solo recupero di un fatto lo schema consente una sola sostituzione. Una sostituzione può integrare più fatti distinti, ciascuno con la propria identità. La valutazione semantica resta ai normali A/B obbligatori sul nuovo hash; dichiarare un'identità risolta non certifica la correttezza del testo.

**Prova reale privata:** un solo segmento modificato, 15; segmento 16 e resto del copione identici. Una sola menzione dei **tre miliardi del Fondo inutilizzati in nove anni**. Conservati intervallo **100–400 giorni**, media **165**, estremi Aifa→aggiudicazione regionale e precisazione che non sono attese misurate per ciascun paziente. **A positivo, B positivo**, nessuna omissione sostanziale rispetto alla bozza o al dossier. Hash comune `9259bdfae3bfd8e68146f758f02a144bd033bd0653b268693e441d56b2125c10`.

La copia privata ha 1.090 parole: +24 sulla bozza, −12 sul finale archiviato. La differenza non equivale semplicemente a togliere le 23 parole duplicate: questa patch conserva anche la precisazione procedura/paziente che il vecchio recupero aveva sostituito. Stima circa 7:30, nessun audio generato. B suggerisce, senza veto, di avvicinare quella precisazione ai tempi cui si riferisce e rendere più diretto il raccordo sui fondi. Non sono state fatte ulteriori riscritture.

Implementazione: `editorial-patch.ts`, `editorial-recovery.ts`, inoltro del contesto in `pipeline.ts` e `production-runner.ts`, richiesta della patch in `agents.ts`. Nessun cambiamento a giudizi, prompt o schema di B, revisione narrativa, selettore o limiti produttivi. Le chiamate ordinarie restano le stesse.

## B. Unica variante privata del writer

Sono state verificate le istruzioni attive del profilo `italia-events-v3`, comprese le tre formulazioni che escludevano un riferimento complessivo e il richiamo ad usare il materiale utile residuo. La sola proposta sperimentata le sostituisce con una politica coerente di **distribuzione dello spazio narrativo**: circa 6:15–6:30 / 900–945 parole complessive per otto notizie ordinarie, sigle incluse; riferimento flessibile, spazio diseguale secondo importanza e complessità, un messaggio centrale e dettagli che giustificano il proprio tempo d'ascolto. Nessuna quota per servizio, troncamento, eliminazione di notizie, accelerazione o nuova fase LLM.

Il trasporto della richiesta privata applica soltanto questa sostituzione; modello, schema, generazione e dossier restano identici. Il codice produttivo del writer non è stato modificato: confronto esatto della funzione `writeEdition` e di `format.ts` con il checkpoint iniziale. L'editing selettivo attivo è stato eseguito senza modifiche; toglie cinque parole, relative a due attribuzioni di testata nel servizio COP31.

| Misura del 14 | Originale | Variante privata |
| --- | ---: | ---: |
| Bozza writer | 1.066 | 936 |
| Dopo editing narrativo | 1.066 | 931 |
| Finale dopo recupero storico | 1.102 | nessun recupero della variante |
| Durata | 7:34,78 misurati sul finale | **circa 6:25 stimati**, variante da 931 parole |

Il writer risparmia **130 parole (12,2%)** nella prima bozza. Il confronto 1.102→931 vale **171 parole (15,5%)**, ma comprende anche un fatto essenziale mancante e quindi non è un risparmio interamente accettabile. La stima temporale usa il ritmo dinamico reale del 14 (147,205 parole/minuto), con sigle e montaggio invariati: `454,78 + (931 − 1102) × 60 / 147,205`. Non è la durata di un take prodotto.

| Servizio | Bozza originale | Finale storico | Variante dopo editing | Valutazione concreta |
| --- | ---: | ---: | ---: | --- |
| Ucraina | 148 | 148 | 148 | Restano squadra, Italia/Polonia, ruolo USA e assenza di un accordo. Nessuna riduzione; alcune cautele restano ridondanti. |
| Voli USA | 142 | 142 | 125 | Restano quattro ore, causa, ripresa e disagi. Tolto il caso Dallas; rimane il filone accessorio della richiesta di 50 miliardi. Il mancato legame con Microsoft è raccontato nel servizio Microsoft. |
| Manovra/scuola | 132 | 132 | 102 | Restano annuncio distinto da norma approvata, spiegazione attribuita a Meloni, CGIL e data dello sciopero. Tolti sviluppi sanitari e correttivi generali poco collegati al fatto centrale. |
| Allarmi bomba | 139 | 139 | 106 | Conservate serialità e condizione degli ulteriori indizi concreti; restano richiesta dei presidi e informazione alle opposizioni. Tolto il filone locale procura/Linate. |
| Microsoft | 105 | 105 | 99 | Ridotti repertori di prodotti, Paesi e istituzioni. Conservati ripristino dichiarato dall'azienda, scala internazionale e causa attribuita. Scompare anche la durata di 18 ore: perdita informativa da valutare, non automaticamente un taglio virtuoso. |
| COP31 | 123 | 123 | 110 | Restano contrasto sui fossili, soglia di 1,5 gradi, avvertimento attribuito a Guterres e negoziato aperto. Tolti meccanismo del consenso, quasi 200 Paesi e finanziamenti per l'adattamento. Rimane un dettaglio sui leader che evitano il tema: la selettività non è ancora ottimale. |
| Farmaci innovativi | 128 | 164 | 100 | Conservati 100–400/165 giorni, estremi della procedura e distinzione dal tempo del singolo paziente. **Manca il dato essenziale dei fondi inutilizzati**, già assente nella bozza storica e recuperato nel finale. |
| Sanità privata | 105 | 105 | 97 | Restano proposta/non legge, rinnovi senza nuove gare, gare per nuovi fabbisogni e contestazione sindacale. Le condizioni sui rinnovi sono contestate dal nuovo A. |

Otto servizi nello stesso ordine, apertura e chiusura conservate, niente nuove ripetizioni sostanziali segnalate da B. Il testo è generalmente scorrevole; B segnala «certificato l'accettazione» come formulazione burocratica. Mancano prove d'ascolto della variante, perché audio e video erano esclusi dall'incarico.

### Esiti che impediscono l'adozione

- **B negativo:** non è giustificato omettere i tre miliardi inutilizzati nel servizio oncologico. È una lacuna del writer, non della revisione: confronto con la nuova bozza senza perdite sostanziali introdotte dall'editing. B ha distinto correttamente questa omissione dai dettagli accessori legittimamente esclusi.
- **A negativo:** tre target (parlato, cartello e descrizione) sono contestati per la copertura delle condizioni su requisiti, verifiche e standard nei rinnovi sanitari. È un unico punto fattuale proiettato sui tre supporti. Il nucleo della frase era già nel finale storico giudicato positivamente; la divergenza dei verdetti, da sola, non dimostra una nuova falsità causata dalla pianificazione. Resta comunque un controllo non superato, senza sostituzione manuale del giudizio o allentamento.

La maggiore compattezza non soddisfa la condizione d'adozione. **Nessuna seconda variante, patch del candidato, replica A/B o ulteriore generazione sulle altre date.** La verifica privata non è proseguita come campagna di ottimizzazione.

Per il 10, 12 e 13 si riusano confronti ed esiti archiviati e si verifica offline il contratto della proposta: stessa identica evidenza, stesso modello/schema/impostazioni, tutte le otto notizie e loro ordine. Non si attribuiscono nuovi A/B o qualità semantica a copioni alternativi mai generati. Il 10 (949 parole, 6:29,92) e il 12 (944, 6:21,52) restano riscontri esistenti della plausibilità del riferimento; non sono prove che il nuovo writer funzioni su quelle date.

## Test e limiti della verifica

- **8 nuovi test**: caso reale, proiezione doppia→fatto unico, riferimenti in ordine diverso, fatti distinti con stesso importo/fonti, periodo diverso, negazione e diversa notizia, hash/evidenze scaduti, difetto indipendente sul medesimo segmento, binding mancante/duplicato/sconosciuto/trasversale, conservazione esatta degli altri campi, payload reale e pipeline fino al cancello editoriale con nuovi A/B sul nuovo hash.
- Suite mirata finale: **50 positivi, 0 fallimenti, 4 test Mongo opzionali saltati**. Nessuna chiamata pagata nei test di regressione. Una fixture legacy del test writer è stata adeguata con direzione vocale sintetica esplicita, richiesta dal contratto corrente; testo ed evidenze archiviati non cambiano.
- Suite estesa: **116 positivi, 3 fallimenti, 4 saltati**. Gli stessi tre fallimenti sono riprodotti con i file antecedenti all'intervento, in copia isolata: indice assoluto del vecchio saluto in `editorial-contracts-real`, attesa della vecchia versione cache A v7, istruzione storica del writer «pool non obbligatorio» in `editorial-losses-real`. Non sono regressioni nuove; restano aperti e documentati, senza cambiare le politiche per farli passare.
- **Typecheck positivo. Lint: 0 errori**, un warning preesistente per import inutilizzato in `workflow-stop-review.test.ts`.
- **Build isolata Webpack positiva**. La prima build Turbopack è rimasta senza avanzamento né CPU; arrestato soltanto quel processo e usato il percorso Webpack documentato. Server attivo sulla porta 3000 preservato.

Le prove A usano il trasporto privato lossless già disponibile: identità del materiale ricostruito e dello schema espanso verificate e salvate. Nessuna nuova politica o compressione delle evidenze entra nel codice produttivo.

## Consumi, tracciabilità e prossima run

**7 richieste private HTTP concluse**, zero retry e zero usage incerti; tetto registrato 18, non esteso. **339.467 token input**, di cui **203.771 cache write**, **18.649 output**; nessuna ricerca web, TTS o ASR. Tempo provider cumulato **199,607 secondi**; non equivale al tempo complessivo di lavoro. **1,074837 USD stimati** dall'estimatore già presente nel repository (tariffe standard documentate il 4 novembre, cache write comprese), non un addebito di fattura comunicato dal provider.

Nella prossima run del produttore Mac sarà attivo **solo il recupero con omissioni uniche**. Il writer resta quello precedente; questo incarico non ha dimostrato una sua variante più compatta adottabile. Revisione selettiva, controlli A/B, modelli, chiamate ordinarie, fonti, scaletta, voce, pause, budget, scheduler e media archiviati sono invariati. Approvazione media manuale e pubblicazione sito/social disabilitata restano quelle del runtime canonico.

Evidenze private: `.tg-artifacts/editorial-space-20261114/`, con manifest, checkpoint dei file iniziali, provenienza congelata, invio registrato prima di ogni chiamata, richieste/risposte, diario usage, risultati A/B, stime, log, confronto della baseline e verifica integrale Mongo. Il file `2026-11-14/variante-writer-NON-ADOTTATA.txt` è chiaramente distinto dal copione storico definitivo. Il fixture di regressione è in `tests/tg/fixtures/omission-repair-20261114.json`.
