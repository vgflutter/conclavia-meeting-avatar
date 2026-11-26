# Italia: durata, ampiezza e registro degli scarti

> **Decisione corrente del 7 novembre — massimo otto, durata naturale:** per `italia-events-v3` la selezione giudica rilevanza e valore informativo nella chiamata esistente, senza riempire un obiettivo di 14 candidate. Il bacino tecnico resta più ampio (fino a 18) per prove e riserve; solo candidate che meritano realmente copertura vanno proposte, senza soglie arbitrarie di punteggio. Dopo la corroborazione, `applySourceEditorReview` conserva al massimo le otto prioritarie e mantiene le altre come riserve complete. Cinque notizie valide restano cinque: nessun minimo editoriale o riempimento fino a otto. Eliminati il taglio a 280 secondi e le allocazioni `coverageSeconds` dalle nuove richieste; i campi storici restano leggibili. Il writer sviluppa la scaletta consolidata, con spazio proporzionato alle prove utili e senza target di 650–720/700 parole o cinque minuti. Restano i tetti tecnici di sicurezza già esistenti (master almeno 1 minuto e sotto 10, massimo 1350 parole), A/B sul medesimo hash, recupero, modelli, budget e revisione video finale. Nessuna nuova fase o chiamata. Le indicazioni storiche incompatibili riportate sotto sono superate da questa decisione.


## Contratto unico delle fonti — allineamento del 31 ottobre

Il requisito finale è **due origini editoriali effettivamente indipendenti, datate e pertinenti al fatto centrale**, indipendentemente dal trasporto RSS/web. Le due fonti sono normali record `TgSource`: non esiste una modalità alternativa di approvazione.

La ricerca esistente restituisce nella stessa chiamata il brief e, per i riferimenti pertinenti, pubblicazione originale, estratto e riscontro della paternità/agenzia. Sono conservati i link realmente consultati/citati e la risposta originale; metadati assenti restano assenti. Il momento del recupero non riempie mai `publishedAt`. I metadati sono materiale non fidato: soltanto i riferimenti scelti da un **giudizio positivo del corroboratore**, con data e origine utilizzabili, entrano nel registro comune. Un link nel dossier o una sola fonte primaria non vengono convertiti automaticamente in ammissione. Le origini non risolvibili nei domini già ammessi non stabiliscono una seconda origine.

A riceve i record ammessi e i relativi riferimenti di provenienza, ma deve giudicare nuovamente ogni affermazione del testo finale. Il suo schema di attualità usa gli stessi ID `TgSource`, compresi quelli web: non richiede due articoli RSS. RSS e web condividono il controllo di origine effettiva e famiglia editoriale; due etichette o due URL dello stesso editore non bastano. Una ripresa di agenzia conserva l'origine dell'agenzia, non acquisisce indipendenza dal sito ospitante.

La promozione dei metadati non rinomina l'evento: gli ID web derivati non cambiano la chiave della candidata. Nei merge si può conservare un'origine esplicitamente verificata senza accettare alterazioni di URL, data o testo della fonte. La ricevuta precedente si riusa soltanto quando i fatti originali sono ancora identici, i soli cambiamenti derivano dai metadati approvati della stessa ricevuta e i digest restano verificabili. Contenuto, input originale, modello/policy e scadenze continuano a essere controllati; nessun timestamp viene rinnovato localmente. Gli hash completi di ricerca e copione restano vincolanti per A/B e gate.

| Collaudo offline con contenuti espliciti e provider simulati | Esito |
| --- | --- |
| Due origini RSS indipendenti | `editorial_ready`, A/B sullo stesso hash, attesa manuale |
| Una RSS + una web indipendente con pubblicazione/estratto documentati | Stesso gate, senza ricerche duplicate |
| Una ripresa RSS di agenzia + una web realmente indipendente | Stesso gate; origine corretta conservata anche nei merge |
| Due siti che riprendono la stessa agenzia, risposta simulata erroneamente positiva | Candidata respinta localmente; altre notizie conservate |
| Pubblicazione/paternità mancanti, date vecchie/future/non valide, fonte non citata | Nessuna promozione o ammissione |
| Testo finale non supportato dopo corroborazione positiva | A negativo e gate bloccato; bozza conservata |
| Ricerca/copie/input della ricevuta alterati o prova scaduta | Nessun riuso della ricevuta o del vecchio hash positivo |

Regressione: `tests/tg/source-contract.test.ts`, con gli adapter effettivi di ricerca, corroborazione e A/B, il runner e nessuna rete reale. Nei casi positivi: tre recuperi iniziali per tre notizie, una corroborazione e una chiamata per ciascun A/B; nessuna ricerca ripetuta dopo la registrazione della fonte web. Su una risposta storica del 31, i riferimenti web senza pubblicazione verificabile restano ora insufficienti: non vengono integrati retroattivamente per mantenere positivo il vecchio giudizio.

Verifiche finali: **125 test pertinenti superati**, typecheck e lint mirato. Nessuna nuova fase, stato, agente, retry, fallback o chiamata LLM obbligatoria; lo schema della corroborazione resta compatto. Il contratto di output della ricerca porta più metadati, entro gli stessi limiti e nella stessa chiamata. Writer, B, selettore/ranking, modelli/effort, budget, renderer, calendario e approvazioni invariati. **Zero API a pagamento, nessuna nuova edizione reale e nessuna modifica ai job storici.** Il collaudo offline verifica contratti e protezioni, non certifica l'accuratezza delle future estrazioni/decisioni dei provider reali.

## Selezione e corroborazione — verifica offline del 31 ottobre

Intervento circoscritto sul percorso esistente, senza esecuzioni reali o modifiche ai job. Fixture: cataloghi del 25/27/29, input/output esatti dei due selettori del job `6ae5808a3a80c1de325ac3ae`, tre risposte reali del suo corroboratore e dossier spagnolo del 30. Nessuna nuova graduatoria LLM: si riproducono le decisioni archiviate, non si attribuiscono al nuovo prompt scelte mai osservate.

**Cause dimostrate e correzioni.** Nel primo giro del 31, otto proposte erano respinte prima della ricerca per la coppia di riferimenti; alcune citavano già altre origini nei fatti. Il feedback congelato del secondo giro documenta inoltre l'invalidazione globale del primo: `Fonte c3c7ae14887d5114cca9: riscontro testuale insufficiente`. L'estratto «Prezzi +0,9% sul mese» era più corto di 30 caratteri, ma accompagnato dal titolo originale sull'inflazione. Ora la disponibilità testuale considera insieme titolo ed estratto, entrambi immutati: ciò non verifica dettagli assenti né autorizza inferenze sulla pagina non letta.

Nel solo profilo eventi, `sourcePair` identifica ancore realmente citate della proposta, non anticipa il giudizio di indipendenza. È ammessa alla ricerca anche una candidata con una sola origine RSS recente; restano URL consentiti/consultati, date, almeno una fonte nella finestra nuova e controllo dell'archivio. La corroborazione mantiene due origini indipendenti per il fatto centrale. Il limite già esistente di 72 fonti resta invariato: si conserva il bacino in ordine di importanza e si registra l'esclusione tecnica della candidata che non entra, invece di respingere globalmente 75 riferimenti. Nessuna fonte o affermazione viene troncata per farla entrare.

Le istruzioni del corroboratore separano evento centrale e dettagli accessori, versioni temporali/rettifiche, silenzio e smentita, dichiarazione attribuita e verità della dichiarazione. Rimosse da questo componente le quote v2 contraddittorie quando è attivo v3. Schema/risposta compatti invariati, dossier integrale conservato. Writer, A/B e patch non modificati. Eliminati il controllo ridondante su un risultato già prodotto da `flatMap` e i controlli di fonte ripetuti dopo i medesimi errori specifici. Gli originali e i feed restano negli snapshot già archiviati.

| Proposte originali | Proposte | Prima: superano il controllo delle ancore | Dopo: bacino per la ricerca |
| --- | ---: | ---: | ---: |
| 25 ottobre | 12 | 12 | 12 |
| 27 ottobre | 10 | 10 | 10 |
| 29 ottobre | 14 | 13 | 13 |
| 31 ottobre, giro 1 | 14 | 6 | 13 |
| 31 ottobre, giro 2 | 6 | 6 | 6 |

Sul 31 si rimuovono otto esclusioni premature; una precedente proposta da 65/100 resta fuori per il tetto tecnico: 13 candidate e 69 fonti, anziché 14 e 75. Fra le proposte recuperate **per la verifica**, non ammesse automaticamente: Manovra 96/100, ex Ilva 88/100, Bosnia 86/100. Il primo giro storico era stato poi invalidato dall'estratto breve: non aveva realmente portato quelle sei alla ricerca. Il riferimento non citato nei fatti del 29 (`it12`) resta escluso. I punteggi sono quelli archiviati, non nuovi giudizi.

**Ammissioni e divergenze.** Riprodotti i tre output reali del corroboratore del 31: quattro candidate ammissibili, Bosnia con quattro URL ANSA ancora insufficiente e Ucraina ancora non supportata per il fatto centrale proposto. Nessuna seconda fonte aggiunta artificialmente; l'isolamento dei problemi locali già implementato conserva gli altri giudizi. Per la Spagna del 30 restano distinti i due riscontri originali, compresa la rettifica 74 → 69 e la qualifica di provvisorietà: il writer invariato riceve il brief più recente. Questo dimostra conservazione/trasmissione della cronologia, **non** che il nuovo prompt risolverà correttamente ogni divergenza. Nuove ammissioni erronee e qualità del nuovo ranking non sono misurabili senza nuovi giudizi reali.

**Limite rilevato in questa verifica, poi corretto dall'allineamento descritto sopra:** il contratto finale richiedeva due ID RSS datati. Ora una fonte web esplicitamente corroborata può essere rappresentata nello stesso registro datato, senza inventare la pubblicazione dal momento del recupero. Questa prima verifica non dimostrava ancora quel percorso end-to-end; il successivo collaudo offline lo esercita con i medesimi gate.

**Impatto misurato.** Rispetto alla richiesta reale archiviata del primo selettore: catalogo identico 121.286 byte, schema identico 8.587, massimo output invariato 16.000; istruzioni+input aumentano di 513 byte. Nel corroboratore, rispetto all'inizio di questo intervento, dati e schema invariati (52.478 e 1.168 byte sul bacino reale da sei). Nessuna chiamata/fase obbligatoria aggiunta. Più candidate effettivamente ricercate possono aumentare le ricerche: nessuna promessa di risparmio netto o ranking migliore. Tetti, modelli/effort e calendario restano invariati. Consumo API dell'intervento: **zero chiamate, zero token, 0 USD**; byte ricostruiti non equivalgono a usage provider.

**Verifiche:** 44 regressioni pertinenti, typecheck e lint mirato superati. Log e misure: `.tg-artifacts/selection-corroboration-20261031/`. Nuove fixture e regressioni: `tests/tg/selection-corroboration-real.test.ts`, `fixtures/selection-20261031.json`, `fixtures/corroboration-temporal-20261030.json`; riusate le fixture precedenti. Nessun test completo a pagamento, media, pubblicazione, nuovo agente, stato, retry o ciclo. Raggruppatore e catalogo non modificati; restano rischi di omissione per copertura dei feed, limiti di contesto e associazioni conservative. Non si dichiara risolta l'affidabilità editoriale sulla sola base delle prove offline.

## Regola corrente e verifica del 29 ottobre — `italia-events-v3`

**Verifica residui del 29 ottobre:** il matcher conservativo passa da 0/13 a 6/13 coppie positive reali, con 0/9 falsi accorpamenti annotati. Nessuna fonte presentata persa nei tre cataloghi. La maggiore struttura del catalogo non dimostra un ranking migliore. [Misure, limiti e coerenza temporale](cdaily-residual-closure-20261029.md).

Questa sezione sostituisce le quote storiche riportate sotto per le **future edizioni**. Non migra o riseleziona i job v2 congelati. Circa cinque minuti, numero e pesi delle notizie variabili: nessuna percentuale italiana, limite alle notizie mondiali/scientifiche o quota di categoria. Pubblico italiano generalista; conseguenze, portata, persone coinvolte, novità, significato politico/economico/sociale/internazionale e valore informativo guidano l’importanza. La solidità delle prove resta un’ammissione indipendente, non un premio alle notizie facili da verificare.

**Cause osservate:** il parser tagliava prima della validazione data dopo 100 elementi; il catalogo alternava feed/editori con massimo 24 articoli per editore e 240 complessivi, spostando gli articoli vecchi soltanto dopo il taglio. La deduplicazione URL non eliminava le copie su URL differenti e conservava l’ultima versione per ordine di feed, non necessariamente la più recente. Due catture reali della stessa URL, datate 17:37 e 15:57, riproducono il rischio; ora si conserva il record più recente con spareggio deterministico e si archiviano tutte le altre versioni in `sourceVariants`. Nessuna data o contenuto è fabbricato. Dopo la corroborazione venivano applicati maggioranza italiana, massimo due notizie mondiali, una scientifica e scambio di categoria anche a punteggio inferiore. Nel report storico del 29 una candidata a 68/100 è riserva per il limite mondiale mentre una a 67/100 è selezionata: prova dell’effetto della regola, non una nuova verifica di quei fatti.

**Percorso:** RSS (limite XML/risposta 1 MB e date/URL validati, niente taglio ai primi 100) → URL uniche → gruppi conservativi entro 24 ore su titoli identici oppure combinazioni concordanti di entità/luoghi, azioni e contenuto; compatibilità richiesta fra tutti i membri → varianti di estratto mantenute distinte → vista tabellare entro il precedente budget di contesto → selettore esistente → corroborazione → scaletta per importanza e tempo utile → writer → A/B indipendenti → eventuale patch locale e nuovi A/B → conferma manuale. Nessuna chiamata LLM o fase aggiunta. Nomi, categorie e somiglianza generica non causano accorpamenti. Un estratto differente non prova da solo un nuovo sviluppo.

Gli originali completi (URL, editore, origine dichiarata, data, testo e feed) sono salvati nello snapshot **prima** della selezione. Al modello arrivano handle, origine, data, titolo e un estratto adattato al budget; URL e testi integrali sono risolti localmente prima della corroborazione. Le copie con stesso titolo/estratto/origine non moltiplicano il contesto. Le origini non vengono dichiarate indipendenti dal raggruppatore: restano i controlli delle due origini sul medesimo fatto, delle copie di agenzia e dell’attualità.

Il selettore confronta le alternative ammissibili nella stessa chiamata e restituisce importanza, motivazione e stima dello spazio utile; registra fino a sei alternative effettivamente considerate, senza inventare motivazioni per le altre. La composizione non applica quote nazionali o di categoria; le riserve sono distinte dagli scarti fattuali. Almeno un evento utilizzabile, massimo 18 candidate e 980 riferimenti distinti sono limiti tecnici, non una scaletta da riempire. Master almeno 1:00 e sotto 10:00. Nessun minimo di parole.

`selection-report.json` conserva originali, gruppi, varianti, riferimenti presentati e omessi, motivi tecnici (`context-byte-limit`, `schema-reference-limit`, `identical-claim-same-origin`), proposte, punteggi, decisioni della corroborazione e riserve. Nessuna spiegazione editoriale retroattiva per articoli non valutati. I riferimenti dello schema sono condivisi una volta; nel profilo eventi le ancore RSS della proposta sono validate localmente, mentre le due origini del fatto centrale restano obbligatorie in corroborazione e nei controlli finali. La telemetria riconosce la tabella e non inventa duplicati URL quando le URL restano locali.

### Confronto offline sugli stessi input reali

Richieste **ricostruite** con le policy versionate, non consumi provider. I gruppi sono associazioni conservative e singleton: **non** un censimento semantico certificato degli eventi.

| Archivio | Originali disponibili | Gruppi visibili prima → dopo | Byte HTTP prima → dopo | Variazione |
| --- | ---: | ---: | ---: | ---: |
| 25 ottobre | 193 | 190 → 190 | 144,979 → 91,652 | -36.8% |
| 27 ottobre | 480 | 239 → 479 | 195,130 → 145,399 | -25.5% |
| 29 ottobre | 240 | 238 → 238 | 200,158 → 121,758 | -39.2% |

Sul 27: 21 origini dichiarate preservate; fra 46 famiglie annotate precedentemente, visibilità 42 → 46 e famiglie con due origini visibili 21 → 43. Non è una nuova annotazione cieca o una prova di indipendenza. Su 9 coppie negative annotate dei RSS reali del 18/25: zero accorpamenti erronei; i 13 collegamenti semantici positivi restano non riconosciuti. Non nascondiamo il richiamo basso del grouping: la copertura cresce perché la vista compatta espone più titoli entro lo stesso contesto.

Limiti dei dati: del 27 restano 480 articoli dopo un precedente taglio; del 29 soltanto 240 rispetto ai 1.011 raccolti. Sul 29 i contatori documentano 1.265 elementi grezzi, 125 tagliati prima dell’esame, 113 filtrati e 16 URL duplicate. I feed originali completi non sono archiviati: non è dimostrabile quali eventi contenessero i 125 elementi esclusi. Nessuna selezione LLM nuova è stata eseguita; **qualità della nuova graduatoria e scaletta finale non misurate**. L’adapter offline riproduce le vere proposte storiche e conserva anche il reale scarto per coppia non citata nei fatti.

**Prestazioni e costi:** circa 0,25–1,1 s locali per questi cataloghi, non durata provider. Stesse chiamate, modelli, effort e massimi output; nessun risparmio monetario certificato. Sul 27, euristica 3–4 byte/token: circa 47–62 mila input prima e 35–47 mila dopo, non tokenizer né usage reale; l’input mini evitabile vale soltanto circa 0,009–0,012 USD alle tariffe del calcolatore esistente, prima dell’eventuale output aggiuntivo. Il riferimento reale economico resta 1,314 USD per la precedente edizione completa, non una promessa sul nuovo profilo. Gli estratti del 27 diventano 130 caratteri nella vista iniziale: contesto meno dettagliato è un rischio concreto, mitigato dal recupero degli originali prima della corroborazione, non una garanzia di ranking migliore.

### Edizione privata del 29 e operatività

Il copione corretto da 625 parole resta in [narration.txt](../../.tg-artifacts/private-editorial/2026-10-29/044768db5a2d86ead00ff45e/narrative-final-current/narration.txt), hash `959879045d6ef9bb9c4b5a4d5dbefc9bd1922182a02e4630e9bb25d5380b64d1`. Ripresa circoscritta con adapter esistenti, nessuna raccolta/selezione/writer: la prima richiesta ha avuto un errore di trasporto senza risposta HTTP; conservata la riserva, la seguente è stata respinta prima dell’invio dal tetto input. Il nuovo hash **non** ha A/B completi e non è `editorial_ready`. Il precedente A/B positivo si riferisce alla diversa versione da 640 parole e al suo dossier storico.

Contabilità cumulativa conservata: 761.140 input e 54.898 output noti, 725.381 input e 50.000 output riservati per cinque richieste con uso sconosciuto; 38 richieste registrate. Stima nota 1,62045 USD, prudenziale 2,53948 USD, tetto autorizzato 4 USD. Non è un importo fatturato. La nuova ripresa aggiunge zero token/costi **noti**, ma una riserva di circa 0,18554 USD. Restano 113.479 input sotto il tetto tecnico di 1,6 milioni, insufficienti per la nuova riserva di 147.193: nessun reset, aumento o ulteriore tentativo. Copione, prove e marker conservati; nessun media/pubblicazione. [Diagnostica](../../.tg-artifacts/private-editorial/2026-10-29/044768db5a2d86ead00ff45e/narrative-final-current/completion-4usd/result.json).

Profilo futuro aggiornato nel file e nel backend con il comando applicativo `daily:agent -- configure`: soltanto `editorialProfile` cambia. Servizi Mac produzione/awake/Mongo caricati, database connesso; prossimo avvio effettivo 30 ottobre 2026 06:45 Europe/Rome (05:45Z). Il job ordinario del 29 resta identico. Controllo DB in sola lettura: nessun job futuro già congelato sul vecchio profilo e nessun lease attivo incompatibile. Nessuna nuova edizione o media avviati. Modelli economici, effort, budget e calendario invariati. Il diario ordinario è per job/edizione pubblica e distinto dai test privati; 800.000 input restano attenzione, 1,6 milioni sicurezza, 150.000 output e 80 richieste.

Il checkpoint salva la bozza completa prima di validazioni/A/B; rimangono cache e recuperi locali esistenti, hash e giudizi indipendenti, nessun consenso monetario ripetuto per attività già autorizzate nei limiti configurati. La conferma manuale di testo e media resta obbligatoria nella configurazione corrente. La verifica offline non garantisce l’esito giornalistico della prossima produzione reale.

### Verifiche e rischi residui

Fixture reali: `tests/tg/fixtures/event-catalog-real-20261029.json`, provenienza e SHA degli archivi inclusi. Regressioni: conservazione originali e binding, budget in byte, limite enum, invarianza all’ordine, coppie negative reali, quote rimosse soltanto nel nuovo profilo, reale coppia respinta ancora respinta, adapter compatto simulato senza rete, parser oltre posizione 100 e versioni realmente archiviate della stessa URL, indipendenti dall’ordine dei feed. Gli altri test del runner verificano bozze, stop manuale, A/B, hash, budget, riserve e recupero. Esiti finali: **343 passati, 34 integrazioni facoltative saltate, zero falliti (377 totali)**; typecheck, lint dei file toccati e build isolata `.next-build-verify` superati. Collaudo completo simulato del nuovo profilo fino al gate manuale, con patch circoscritta, A/B sullo stesso hash e riuso delle prove; nessun provider reale nei test. Log e impronte: `.tg-artifacts/selection-policy-20261029/verification.json`.

Rischi: eventi assenti dalle fonti o oltre il budget non possono essere valutati; grouping conservativo con richiamo semantico basso; estratti più corti possono ridurre il contesto iniziale; indipendenza reale richiede sempre corroborazione; qualità/costi della nuova graduatoria restano da misurare nella produzione ordinaria. Nessuna preferenza per un evento storico è codificata. Nessun agente, stato, ciclo o verifica LLM aggiunto.

---

## Decisione storica del 25 ottobre (snapshot legacy)

Decisione del 25 ottobre 2026, successiva al primo collaudo serale. Il profilo `italia-morning-v2` sostituisce le precedenti indicazioni di durata e copertura **per le nuove edizioni**. L'identità video `cdaily-v1`, Alex 2 e la regia approvata restano gli stessi. Snapshot, contatori e giudizi dei giri precedenti non vengono riscritti.

## Soglie

- Obiettivo editoriale: **5–7 minuti** inclusi saluto datato, pausa e chiusura.
- Minimo **6 notizie distinte**, normalmente 6–8; massimo tecnico 9.
- Il master misurato deve durare **almeno 4:30 e meno di 10:00**. Non significa che nove notizie debbano avere lo stesso spazio o arrivare a dieci minuti.
- Stima iniziale: circa 800–1.150 parole. Il filtro locale respinge meno di 780 o più di 1.350 parole; non certifica da solo la durata audio.
- Se il testo è corto, sviluppare contesto riscontrato o cercare altre notizie. Vietati ripetizioni, rallentamenti, musica e silenzi per superare il minimo.

Una prova ridotta di quattro notizie può servire come prova tecnica dichiarata, ma **non soddisfa il formato dell'edizione ordinaria**.

## Ricerca prima della selezione finale

Il problema del primo giro non era dimostrare che in Italia esistessero soltanto quattro notizie: il selettore restituiva già pochi elementi e i successivi filtri riducevano ulteriormente la copertura.

Il nuovo profilo ricerca un bacino di riserva: obiettivo 14 candidate, massimo 18, tutte con una coppia di origini attuali sul medesimo fatto. Poi ricerca web, verifica delle fonti, accorpamento dei duplicati e selezione delle 6–8 migliori. Le candidate corroborate oltre il budget restano **riserve**, non diventano notizie false o vecchie. Se non restano almeno sei notizie solide **non si ferma l’edizione al primo giro**: parte subito la ricerca integrativa descritta sotto, senza abbassare le soglie. Il bacino non è una certificazione e non passa direttamente alla scrittura.

L'Italia comprende politica, giustizia, economia, lavoro, salute, società, cultura, scienza e sport nazionale di rilievo. Non servono una nuova legge o un effetto economico per rendere significativo un risultato sportivo italiano. Nessuna quota obbligatoria, calendario sportivo ordinario o gossip per riempire spazio. Una dichiarazione esperta può essere notizia, purché attribuita: non diventa per questo una previsione certa o una decisione pubblica.

Estero: conseguenze italiane documentate o evento mondiale eccezionalmente importante. Al massimo due eccezioni mondiali e maggioranza stretta di notizie italiane; le ulteriori candidate valide restano in riserva. Tra candidate forti già ammesse, una sezione mancante può avere spazio a scapito di una sezione già molto rappresentata. È ammessa **al massimo una notizia scientifica/sanitaria di conoscenza condivisa**, appena divulgata e ben riscontrata, anche senza un effetto italiano specifico. Deve mantenere popolazione, comparatore e limiti; uno studio congressuale non è una terapia disponibile a tutti. Non inventare un collegamento italiano per ammetterlo.

## Recupero automatico del minimo

Decisione successiva del 25 ottobre: la continuità quotidiana è un requisito operativo. Quattro notizie valide sono materiale da completare, non il motivo per abbandonare immediatamente la puntata.

1. Primo giro: bacino di riserva, verifica e selezione. Se sono almeno sei, proseguire.
2. Se sono meno di sei, **secondo giro immediato nello stesso job**: conservare le candidate valide e cercare soltanto nuovi sviluppi per colmare il deficit, con un margine di riserva. Esempio: quattro valide → mancano due → ricerca integrativa → nuova verifica dell'insieme → almeno sei.
3. Se il secondo non basta, terzo giro automatico più ampio sulle sezioni meno rappresentate. Il bacino locale espone progressivamente fino a 240/480/720 articoli, con massimo 24/48/72 per editore e bilanciamento fra sezioni. Più URL della stessa agenzia restano una sola origine. I feed vengono acquisiti una volta nel ciclo, le ricerche identiche riusano la cache valida.
4. Riscontri e selezione dell'insieme impediscono di contare due volte lo stesso evento. Candidate respinte senza modifiche non vengono riproposte alla ricerca di un sì. Scarti e giudizi precedenti restano nel rapporto.
5. `coverageRecovery` conserva i giri iniziati/completati, le candidate trattenute e i giudizi nel job. Un'interruzione o un cambio di lease riprende il budget salvato; non ricomincia da zero. Una richiesta manuale esplicita di nuova selezione archivia il ciclo precedente in `coverageRecoveryHistory` prima di aprirne uno nuovo; non lo riusa come ricerca fresca. Le candidate parziali non sono salvate come ricerca finale o come notizie trasmesse.
6. Soltanto dopo almeno sei notizie: scrittura completa, titoli/cartelli, sintesi social, A, B e il flag manuale già previsto. Il recupero non autorizza voce, video o pubblicazione.

Tre giri sono un budget operativo, non un permesso di inventare la sesta notizia o di spendere senza limite. Un risultato inferiore a sei è classificato come **anomalia della raccolta o della selezione**, non come una giornata senza abbastanza notizie. Se dopo tre giri manca ancora il minimo, il job rende esplicita questa anomalia nella redazione privata, con disponibilità dei feed, articoli nelle finestre 24/36 ore e motivi dei filtri: serve una correzione tecnica/editoriale. Un errore tecnico di credenziali, quota o provider si propaga subito, senza essere interpretato come poche notizie e senza un ciclo di richieste identiche. Restano la finestra di uscita, la freschezza, le due origini, il focus italiano e i controlli A/B. Non promettere una pubblicazione in presenza di un servizio indisponibile o della conferma manuale mancante.

Il comportamento è comune al worker Mac e al laboratorio privato. Il laboratorio salva la ripresa solo nei propri file, senza registrare prove nell'archivio del pubblicato.

## Criteri separati nel rapporto

1. **Riscontri:** il fatto centrale non è sostenuto da due origini distinte, le fonti parlano di eventi diversi oppure un dettaglio non è verificabile.
2. **Attualità:** manca un nuovo sviluppo nelle ultime 24 ore. Data della pagina e data dell'evento sono cose diverse; ieri può essere ancora nella finestra.
3. **Duplicazione:** stesso evento già pubblicato senza evoluzione oppure due slot della stessa edizione. Un tema importante può tornare con un fatto nuovo verificato.
4. **Rilevanza:** fatto vero e fresco, ma non abbastanza significativo per questa puntata. Questo giudizio non va mascherato come errore fattuale.
5. **Budget:** candidata valida lasciata in riserva per dare il giusto spazio alle altre.

Il controllo delle fonti conserva esito, motivazione e URL. I giudizi negativi precedenti restano disponibili. A verifica poi il testo effettivo, ogni titolo/cartello e la sintesi; B rilegge autonomamente quel medesimo testo e lo score. Il minimo di notizie non può forzare un sì dei verificatori. Nessun audio prima dell'OK manuale sul testo corrente.

## Che cosa è successo nella prova privata del 25 ottobre

Questo è un resoconto diagnostico dei rapporti conservati, non una nuova approvazione delle candidate e non un archivio pubblico di puntate.

| Candidata | Esito e criterio effettivo | Valutazione della regola |
| --- | --- | --- |
| Aggiornamenti dell'inchiesta Siher | Mantenuta al controllo delle fonti; accuse e ipotesi restano attribuite | Coerente |
| Congresso Lega / rielezione Salvini | Mantenuta; distinguere posizione del partito da decisione del governo | Coerente |
| Arresti/cortei collegati | Esclusa come slot ridondante rispetto all'inchiesta | Accorpare lo sviluppo utile; non contare due volte |
| Smentita vaticana sulle cure | Esclusa per minore novità sostanziale rispetto al precedente annuncio sulle cure | La smentita può essere nuova, il contenuto ripreso non lo diventa automaticamente |
| Risultato Antonelli ad Austin | Il rapporto dava riscontri, freschezza e focus italiano positivi, ma escludeva per limitata conseguenza pubblica | **Filtro troppo restrittivo**: lo sport italiano significativo è ammissibile; ricontrollare i fatti e le evoluzioni prima di scrivere |
| Studio oncologico presentato a ESMO | Dopo la chiarificazione sugli estratti RSS, il rapporto dava fatto centrale, coerenza e freschezza positivi; escludeva per assenza di impatto italiano specifico | **Filtro troppo restrittivo**: valutare nella singola eccezione scientifica, mantenendo tutti i limiti e i nuovi controlli |
| Ucraina, vecchio riferimento ai negoziati | Sviluppo diplomatico antecedente alla finestra | Scarto temporale motivato; non riproporlo cambiando il titolo |
| Ucraina, attacchi | Nell'ultimo testo il controllo temporale non riusciva a collocare con sufficiente precisione lo sviluppo nelle ultime 24 ore | Non inventare l'orario e non confondere numeri locali e aggregati; servono prove migliori |
| Voto dei magistrati per il CSM | Mantenuta: apertura del voto come sviluppo, distinta dal precedente calendario e dal successivo voto parlamentare | Coerente; non anticipare risultati |
| Ballottaggio in Brasile | Mantenuta come eccezione mondiale, con apertura delle urne confermata; nessun impatto italiano inventato | Coerente; non anticipare il vincitore |
| Allarme degli economisti sul welfare | Mancava una seconda origine giornalistica indipendente: l'altro testo riprendeva il materiale degli organizzatori | Non spacciare una ripresa del comunicato per riscontro indipendente; la sola assenza di una nuova legge non basterebbe a scartarlo |

Le quattro candidate passate al filtro delle fonti non equivalevano a un copione completo con entrambi i controlli A/B superati. La prova allargata conserva uno spazio privato separato: non scrive nell'archivio dei fatti trasmessi e non esclude quelle notizie dalla raccolta di domani.
