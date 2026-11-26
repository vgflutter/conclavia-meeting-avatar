# Conclavia Daily validazione della selezione shadow

## Esito e raccomandazione

Implementato un percorso **offline e isolato dalla pubblicazione**, con indice eventi/sviluppi, confronto del budget, codec lossless e registro delle decisioni osservabili. Il worker, il selettore pubblicabile e A/B restano invariati; nessun nuovo Daily o chiamata provider.

**Mantenere il raggruppatore in shadow.** Evita gli accorpamenti errati nei piccoli campioni annotati, ma riconosce troppo pochi eventi nei veri RSS: sui campioni reali del 18 e 25 ottobre manca tutti i **13 collegamenti positivi annotati**. La conservazione dei dati è riuscita; il miglioramento della selezione non è dimostrato. Separatamente, il codec riduce il payload ricostruito del **14,79%**, senza omettere estratti.

## Implementazione e isolamento

Entrypoint: `npm run daily:shadow -- --snapshot=archivio.json --at=ISO`. Nessun caricamento di `.env.local`, database, acquisizione web o provider; `fetch` è negata. Output esclusivamente sotto `.tg-artifacts/shadow`, file privati, niente sovrascrittura. Argomenti di pubblicazione non esistono. Il percorso pubblicabile non importa questi moduli.

L'indice conserva ogni articolo originale e le versioni precedenti, anche quando una stessa URL/source ID cambia contenuto. Distingue:

- `same-event`: identità documentale esplicita comune, ma contenuti/sviluppi non equivalenti;
- `same-development`: identità comune e testo attribuito integralmente coincidente;
- `new-development`: cambiamento riconoscibile di stato sullo stesso riferimento; **candidato non fact-checked**, non una certificazione cronologica;
- `thematically-related`: tema comune o identità esplicitamente diverse; nessuna fusione;
- `uncertain`: attori/linguaggio condivisi senza prova sufficiente dell'identità; nessuna fusione o cancellazione.

Le identità forti considerate sono numeri di documenti con autorità emittente, identificativi di trial, partite con avversari e data esplicita, oppure coincidenza integrale di un testo sufficientemente esteso. Un riepilogo con più trial non unisce i trial fra loro. Una pubblicazione più recente o un numero diverso non bastano a dichiarare uno sviluppo nuovo. Nomi, paesi, categorie e somiglianza non producono da soli un accorpamento.

Le origini restano **dichiarate**, mai certificate indipendenti dal raggruppatore. Tutti i punteggi d'importanza dell'indice sono `null`: aggiungere copie non genera un bonus editoriale. Nessuna preferenza Italia/World o condizione di ammissibilità viene cambiata. Tutte le date originali rimangono disponibili ai controlli esistenti.

## Copertura misurata

| Archivio disponibile | Articoli nel budget attuale | Articoli conservati nello shadow | Gruppi provvisori dell'algoritmo |
| --- | ---: | ---: | ---: |
| 27 ottobre, 480 articoli | 240 | 480 | 479 |
| 25 ottobre, 193 articoli | 193 | 193 | 192 |

Sul 27 il solo accorpamento multiplo riconosciuto riguarda due righe ANSA con titolo/estratto coincidenti su Giorgetti e manovra: stessa origine, non due riscontri indipendenti. Restano 2.206 relazioni incerte. I 479 gruppi **non sono una stima degli eventi veri**; l'algoritmo è troppo restrittivo. Il suo conteggio di zero gruppi con due origini non significa che nel catalogo manchino riscontri.

Per rendere leggibile il problema del budget è stato anche riprodotto il riferimento esplorativo della [proposta precedente](cdaily-event-grouping-proposal-20261027.md), senza fornirlo al matcher: 340 famiglie/singleton, 185 visibili nel sottoinsieme 240, 155 assenti; 22 delle 43 famiglie con due origini dichiarate scendono sotto due visibili. È annotazione già osservata sul 27, **non holdout né conteggio di sviluppi certificati**.

Esempi dal riferimento: Ex Ilva e aiuti italiani a Kiev passano da quattro origini dichiarate a una visibile; Microsoft da tre a una; la famiglia Galliani non ha membri nel sottoinsieme. Tutte le URL, date ed evidenze rimangono nello shadow, ma il matcher attuale non sa ancora ricostruire automaticamente queste famiglie. Entrambe le viste globali mantengono 21 origini: il bilanciamento per testata non garantisce la presenza dei riscontri **per evento**.

Una regressione sintetica riproduce esattamente questo rischio: un documento con due origini perde quella del primo editore per il limite di 24 articoli, mentre l'indice completo conserva entrambi i membri e registra il taglio come budget. Non è una verifica di indipendenza fattuale.

Il catalogo da 480 è tutto il contenuto disponibile in quello snapshot, non l'intera acquisizione da 988 documentata nei contatori. Il sottoinsieme 240 è ricostruito con la funzione attuale, non il catalogo non archiviato del primo timeout. **Più articoli visibili nello shadow non equivale a una selezione editoriale migliore a parità di budget.**

## Validazione separata dallo sviluppo

Fixture versionate in `tests/tg/shadow-fixtures`, senza provider. Sviluppo: 26 sintetico. Prima valutazione: 28 sintetico e 25 archiviato. È stato corretto un difetto di parsing dei prefissi maiuscoli `Studio`/`Rapporto`; gli esiti iniziali sono conservati. Dopo il fix il matcher è stato congelato, quindi valutato sui nuovi set finali del 29 sintetico e 18 archiviato, **senza successivo tuning delle regole**.

| Set | Articoli / coppie annotate | Collegamenti evento riconosciuti / attesi | Falsi accorpamenti evento | Coppie di sviluppi distinti fuse |
| --- | ---: | ---: | ---: | ---: |
| Sviluppo 26, sintetico | 12 / 7 | 2 / 2 | 0 | 0 |
| Prima valutazione 28, sintetico, dopo il fix | 17 / 12 | 6 / 6 | 0 | 0 |
| Archivio 25 | 20 / 13 | 0 / 8 | 0 | 0 |
| Holdout finale 29, sintetico | 9 / 6 | 3 / 3 | 0 | 0 |
| Holdout finale 18, archivio | 15 / 9 | 0 / 5 | 0 | 0 |

Nel holdout finale non risultano falsi accorpamenti sulle **sette coppie negative** annotate. I due nuovi sviluppi sintetici del 29 sono riconosciuti; i cinque collegamenti reali del 18 sono tutti mancati. Il dato sintetico dimostra il funzionamento delle regole quando gli identificativi sono espliciti, non la loro efficacia giornalistica generale. Le annotazioni sono dell'analisi sugli estratti, non un gold standard certificato da revisori indipendenti. Il set 28, dopo il fix che ha contribuito a individuare, non viene presentato come nuova prova cieca.

Nessun articolo perso in tutti i set. Zero fusioni errate di sviluppi nelle coppie annotate; **non** zero sviluppi mancati: restano non riconosciute sei coppie reali dello stesso sviluppo fra 18 e 25. Il contenuto è conservato, ma il collegamento semantico manca. Le metriche sono per coppie annotate, non percentuali sull'intero universo RSS.

Controlli concreti: partite diverse e giorni diversi rimangono separati; stesso numero di provvedimento con Comune/Tribunale diverso non basta; meteo e oroscopo non si fondono; nomi comuni producono incertezza; richiesta cautelare e misura disposta restano sviluppi separati; dati discordanti e licenziamenti/esodi volontari mantengono il conflitto, senza scegliere il titolo più recente. La principale criticità reale resta il richiamo: per esempio rielezione di Salvini e notizia oncologica sul tumore gastrico non vengono collegate in assenza degli identificativi richiesti.

## Rappresentazione lossless e consumi

Codec con colonne, dizionari per metadati ripetuti e forme delle righe, per conservare anche campi opzionali assenti, `null`, attribuzioni, campi JSON non previsti, Unicode e ordine delle proprietà. Checksum e validazione bloccano alterazioni; input non rappresentabili vengono rifiutati, non convertiti silenziosamente.

| Misura sul 27 | Originale | Compatto | Variazione |
| --- | ---: | ---: | ---: |
| Catalogo completo, estratti originali | 323.673 byte | 270.233 byte | −16,51% |
| Richiesta ricostruita, schema e istruzioni costanti, indice incluso | 351.593 byte | 299.580 byte | **−14,79%** |

Il roundtrip recupera esattamente tutti i campi dei 480 originali. Per il corpo della richiesta si confrontano separatamente i campi realmente inviati oggi, con handle e taglio preesistente a 550 caratteri; il manifest e il codec completo conservano gli estratti più lunghi. Non è stato introdotto un tetto di rappresentanti.

Il riferimento HTTP differisce dai precedenti 352.190 byte perché usa lo stesso contesto controllato nei due rami, senza feedback storico e con target identico. Non è il corpo originale della vecchia chiamata. Istruzioni di decodifica supplementari eventualmente necessarie al modello non sono ancora collaudate.

Token **solo stimati**: circa 88–117 mila per il riferimento, 75–100 mila per il compatto, usando l'euristica 3–4 byte HTTP/token. Non è tokenizer, intervallo di confidenza o consumo fatturato. L'unico dato reale rimane quello storico di 101.307 input della vecchia chiamata. Un formato reversibile per il software non garantisce che il modello lo interpreti altrettanto bene.

L'analisi locale finale dei 480 articoli, fixture comprese, ha richiesto circa **0,35 secondi**, esclusa scrittura finale/process startup. Non misura il tempo di produzione di un Daily né quello del provider.

## Registro delle decisioni

Ogni articolo ha hash e decisione derivata dalla vera funzione `balancedSourceLedger`: nel replay 240 presentati e 240 fuori budget. La motivazione è il limite applicato, non un giudizio di scarsa rilevanza. Gli eventi/sviluppi elencano esattamente i membri visibili e non presentati.

Importate inoltre **le dieci proposte effettive** dalla risposta del selettore archiviato, legate all'hash del catalogo e della traccia. Nessun nuovo selettore eseguito. Il vecchio job non raggiunse il verdetto di corroborazione: quindi **zero esiti finali inventati**, nessuna promozione a selezionato/escluso. Per gli altri gruppi: «non proposto, motivazione individuale non disponibile». La mappatura per source ID non viene spacciata per un verdetto semantico sull'intero evento.

L'importatore accetta anche rapporti esistenti con decisioni selezionato/riserva/escluso, conservando punteggi e motivi effettivi; rifiuta hash incompatibili e riferimenti a fonti fuori catalogo. È collaudato con fixture. Nessuna chiamata aggiuntiva per spiegare retroattivamente una mancata selezione.

## Regressioni e file

- Nuovi moduli: `src/lib/tg/shadow/{index,types,compact,coverage,evaluate,payload}.ts`, README; CLI `scripts/tg/shadow-selection.ts`; solo aggiunta del comando `daily:shadow` in `package.json`, senza dipendenze nuove.
- Test: `tests/tg/shadow-selection.test.ts`, cinque fixture con provenienza e split. Roundtrip, checksum/tampering, campi opzionali, versioni della stessa URL, transizioni, conflitti, ponti fra trial, invarianza del grouping all'ordine, copie senza importanza, budget e registro osservato, isolamento del CLI.
- `npm run test:tg`: **256 test, 228 passati, 28 integrazioni opzionali saltate, zero falliti**; 12 regressioni shadow incluse. `typecheck` e lint superati. `NEXT_DIST_DIR=.next-build-verify npm run build -- --webpack` superata: compilazione 8,7 s, TypeScript 1,68 s, 34 pagine prerender completate. `git diff --check` superato.
- Impronte dei nove file monitorati di pipeline/configurazione invariati; matching invariato dopo il freeze finale. A/B, Alex, media, gate manuale, job e pubblicazione non modificati. Nessuna connessione al database.

Artefatti privati: [.tg-artifacts/shadow/2026-10-27](../../.tg-artifacts/shadow/2026-10-27), con freeze iniziale/finale, primo esito prima del fix, `verified/report.json`, catalogo compatto, riferimento annotato, proposte storiche e postflight. La documentazione di uso è nel [README shadow](../../src/lib/tg/shadow/README.md).

## Passo successivo proposto

**Grouping:** nessuna adozione e nessun confronto LLM motivato da questi risultati, finché il richiamo reale non migliora. Servono identità di episodio più robuste e un corpus separato più ampio; non basta abbassare una soglia di similarità. Proporrei prima almeno tre giorni e 150 coppie annotate, zero fusioni critiche, obiettivo ≥80% collegamenti evento e ≥95% riconoscimento dei cambiamenti importanti, misurati separatamente dai campi conservati. Sono soglie proposte, non risultati raggiunti.

**Codec:** il risparmio meccanico giustifica, dopo consenso, una coppia controllata di chiamate al solo selettore, su un archivio congelato: rappresentazione attuale contro compatta, senza usare il grouping per tagliare o classificare notizie. Stessi modello, effort, fonti, schema output e limiti; nessun Daily, media o pubblicazione, nessun nuovo passaggio A/B.

Preventivo tecnico indicativo: **due chiamate**, circa **163–217 mila input token complessivi stimati**, massimo 16.000 output per chiamata mantenendo il limite corrente. L'input non è un tetto garantito; cache e uso reale vanno misurati. Il costo monetario è `input × tariffa input + output × tariffa output` del modello configurato, da verificare prima dell'avvio. Non è stato speso in questa sperimentazione.

Criteri per quella prova: 100% riferimenti/dati ricostruiti; nessuna perdita di eventi prioritari o sviluppi rispetto al riferimento revisionato; nessun peggioramento di pertinenza/indipendenza dei riscontri, prevalenza italiana o grandi eccezioni mondiali; tutti gli output passano i validatori esistenti; obiettivo ≥10% di riduzione degli **input token reali** senza peggioramento editoriale. Una sola coppia sarebbe un pilot, non prova sufficiente per l'adozione generale.
