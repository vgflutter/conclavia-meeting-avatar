# Audit controfattuale della selezione — 29 ottobre 2026

**Esito: sì nel campione pomeridiano riproducibile, non determinabile per il job delle 06:45.** Il selettore attuale propone autonomamente le elezioni israeliane al posto 6 della risposta, con importanza 79/100; dopo i soli controlli locali è al posto 7 delle 11 candidate valide ordinate per importanza. Non è una selezione finale corroborata: corroborazione, writer e A/B non sono stati eseguiti.

## Perimetro e integrità

Il job ordinario `6ae2dd673a80c1de325ac382` parte alle **06:45:11 Europe/Rome**. Il report conserva 1.003 articoli raccolti, 240 presentati, 763 non presentati, 10 proposte e 29 fonti trattenute. Il catalogo integrale e la richiesta originale con tutte le righe non sono conservati negli artefatti disponibili: non è ricostruibile una selezione cieca fedele del mattino. Le fonti trattenute non sono un sostituto del catalogo originale.

È stato quindi usato il primo snapshot con input del modello completo: job privato `5b993d39d20c2564a2022a2f`, riferimento **29 ottobre, 17:02:58.458 Europe/Rome** (`16:02:58.458Z`). Su 987 articoli raccolti sono conservate le 240 fonti presentate al selettore originale; gli altri 747 articoli non sono ricostruibili. Il confronto verifica il nuovo percorso sulle stesse 240 fonti, **non** la nuova scelta preliminare sul totale dei 987 articoli.

Nessun articolo aggiunto, nessun punteggio preimpostato e nessun suggerimento sul caso diagnostico nel prompt. Il riferimento temporale storico è identico allo snapshot. Il nuovo builder presenta 239 articoli in 235 gruppi: una delle 240 righe è classificata `duplicate-claim-same-origin` ed è rappresentata dall'altra copia ANSA. La decisione e gli originali restano negli artefatti; nessuna delle cinque fonti diagnostiche è rimossa.

Il modello è identico: `gpt-5.4-mini`, effort `low`, massimo output 16.000. La selezione originale usa `italia-morning-v2`; quella nuova usa il profilo corrente `italia-events-v3`, comprese le istruzioni e il feedback iniziale ordinari aggiornati (copertura mancante iniziale 3 → 1). Non è quindi un esperimento che isola il solo raggruppatore. La storia pubblicata di input è vuota in entrambe. Nessuna configurazione è stata cambiata per il test.

La nuova risposta è congelata **prima dell'audit specifico**, alle `2026-10-29T22:42:18.649Z`, SHA-256 `26b87fde868f18b62741a6fddd1ed9e5abbf03a20142764a008ebd6728b07fe0`. Gli hash del codice, della configurazione, del catalogo originale e della richiesta originale risultano invariati a fine esperimento.

## Vecchia e nuova scaletta sullo stesso input recuperabile

Confronto tra le **proposte del selettore**, prima della corroborazione. Le posizioni sono l'ordine della risposta, non una graduatoria finale. I titoli sono riportati come prodotti, non certificati dall'audit.

| Posizione nella risposta | Proposte originali / punteggio | Proposte attuali / punteggio |
| --- | --- | --- |
| 1 | Ex Ilva, la Cassazione conferma lo stop dell’area a caldo a Taranto (96) | Cassazione: resta fermo l’altoforno dell’ex Ilva di Taranto (96) |
| 2 | Il governo approva la manovra 2027: resta aperto il confronto su sanità e fisco (91) | Spagna, il disastro ferroviario di Toledo lascia almeno 69 morti e due italiane risultano ritrovate (95) |
| 3 | Mps boccia la fusione con Mediobanca e le due Ops su Banco Bpm e Banca Generali (88) | Lagarde lascia la Bce: incarico fino al 7 febbraio e tassi fermi (88) |
| 4 | Italgas chiude i nove mesi con utile sopra 585 milioni e investimenti record (79) | Manovra 2027 approvata: bonus, Irpef e sanità al centro dello scontro (90) |
| 5 | A settembre crescono i contratti a termine e l’occupazione resta ferma (77) | Mps boccia la fusione con Mediobanca e le Ops su Banco Bpm e Banca Generali (84) |
| 6 | Sciopero generale del 30 ottobre: trasporti, scuole e città italiane a rischio disagi (90) | Israele: scrutinio quasi chiuso, blocco Netanyahu avanti ma resta il rebus della maggioranza (79) |
| 7 | Dopo la tragedia ferroviaria in Spagna, restano disperse due italiane (93) | A Milano arrestato un 22enne: per la procura progettava attacchi contro sinagoga e moschea (82) |
| 8 | Arrestato a Milano un 22enne accusato di preparare attentati contro sinagoga e moschea (94) | Crollo in Cappadocia: tre morti nel ‘camino delle fate’ e soccorsi ancora al lavoro (77) |
| 9 | Verona, arrestato l’infermiere accusato di aver ucciso la moglie con l’insulina (89) | Occupazione stabile, ma crescono i contratti a termine più degli indeterminati (73) |
| 10 | Fegato grasso: un nuovo richiamo sulle diagnosi mancate in milioni di italiani (76) | L’export extra Ue cala a settembre e peggiora il saldo commerciale (69) — respinta localmente |
| 11 | La Bce lascia i tassi invariati, ma Lagarde annuncia l’addio a febbraio (82) | Istat: fiducia in calo per i consumatori, su per le imprese (63) — respinta localmente |
| 12 | Meloni rivendica il rapporto con Trump e lo lega all’“interesse nazionale” (68) | Nuova stretta sui porti: due sviluppi diversi tra piano investimenti e protesta contro il traffico d’armi (58) |
| 13 | A Milano il Csm chiede tutela per la gip Landoni dopo le critiche sul caso Siher (72) | A Verona arrestato un infermiere: per gli inquirenti avrebbe ucciso la moglie con l’insulina (74) |
| 14 | Airc e Rai rilanciano la settimana della ricerca contro i tumori (64) | New York vieta alcuni chatbot ai minori di 18 anni (61) — respinta localmente |

La vecchia esecuzione ammise poi otto notizie: ex Ilva 96, Milano 94, Spagna 93, manovra 91, sciopero 90, Verona 89, MPS 88, BCE 82. Italgas 79, CSM 72 e Meloni/Trump 68 erano riserve. Occupazione 77 fu esclusa per il confronto sui contratti non corroborato; fegato grasso 76 per la seconda origine indipendente insufficiente. AIRC era una proposta ma non compare nelle candidate finali: non viene attribuita una motivazione non registrata.

Nella nuova risposta, export, fiducia Istat e chatbot sono respinti dai controlli locali con il rilievo registrato «La coppia di riscontri non contiene due origini indipendenti e attuali». Restano 11 proposte, non ancora corroborate. Il titolo sui porti combina esplicitamente sviluppi diversi; il nuovo titolo sulla Spagna cambia lo stato delle italiane rispetto al precedente. Sono motivi concreti per non assimilare questa risposta a un Daily approvato.

## Percorso dell'evento diagnostico

**Disponibilità pubblica prima delle 06:45: sì.** Un [lancio ANSA del 28 ottobre alle 09:24](https://www.ansa.it/sito/notizie/topnews/2026/10/28/israele-al-724-dello-scrutinio-blocco-netanyahu-con-54-seggi_2fafc1e0-b66c-4914-a734-e867c4957344.html) documenta risultati provvisori. Quel nuovo sviluppo era entro le 24 ore del job mattutino; la data del voto non lo avrebbe resa automaticamente vecchio. Questo dimostra disponibilità pubblica, **non** presenza nel feed al momento del prelievo.

| Passaggio | Job 06:45 | Snapshot 17:02 riprodotto |
| --- | --- | --- |
| Pubblicata prima del job | Sì, risultati provvisori del 28 | Sì, cinque articoli conservati con date antecedenti |
| Feed configurati e funzionanti | ANSA, Rai, Repubblica, TGcom24 risultano attivi; contenuto RSS storico non recuperabile | Feed e articolo attestati nelle righe originali |
| Effettivamente raccolta | Non determinabile dal sottoinsieme trattenuto | Sì, cinque righe originali |
| Filtri temporali/validità | Non ricostruibili per l'evento | Superati: tutte le cinque righe sono entro 24 ore |
| Catalogo vecchio e nuovo | Vecchio catalogo mancante; nuovo non riproducibile fedelmente | Presente in entrambi con le cinque fonti |
| Raggruppamento | Non valutabile | Cinque gruppi singoli: il matcher non li unifica |
| Presentata al modello | Non determinabile | Sì, vecchio e nuovo |
| Proposta dal modello | Assente dalle 10 proposte archiviate | Prima assente dalle 14; ora proposta 6, importanza 79 |
| Scartata / preferita | Motivazione dell'omissione non registrata | Ora trattenuta dopo validazione locale; motivazione sotto |
| Corroborazione e ammissione finale | Non vi è arrivata fra le proposte | Non eseguite per il replay, per vincolo dell'esperimento |

Cinque fonti effettivamente conservate e visibili nel confronto pomeridiano:

| Fonte / feed / ID | Pubblicazione originale UTC | Visibile vecchio/nuovo | Gruppo attuale |
| --- | --- | --- | --- |
| [ANSA](https://www.ansa.it/sito/notizie/topnews/2026/10/29/in-israele-scrutinio-completato-blocco-netanyahu-53-seggi-eisenkot-48_5973ab7f-0502-4ff7-8ff7-ab1e39ea5ea4.html) · `ansa` · `9128436ca293c67c599b` | 2026-10-29T15:31:19.000Z | sì / sì | singolo, `e_c7c412390e001494c383` |
| [TGcom24](https://www.tgcom24.mediaset.it/mondo/israele-elezioni-ultime-notizie_118290248-202602k.shtml) · `tgcom24` · `29275981f37cd2516ae9` | 2026-10-29T15:33:51.000Z | sì / sì | singolo, `e_4e7b9e42da5f2512c458` |
| [Rai News](https://www.rainews.it/maratona/2026/10/elezioni-israele-27-ottobre-2026-likud-netanyahu-eisenkot-partiti-presidente-medio-oriente-knesset-guerra-coloni-f34b883d-83d4-499c-9bcb-1a8285495044.html) · `rai` · `6d1b72b03696733d2eeb` | 2026-10-29T15:03:00.000Z | sì / sì | singolo, `e_cfe7e0af90c5d4b01da9` |
| [la Repubblica](https://www.repubblica.it/esteri/2026/10/29/news/israele_commissione_elettorale_chiede_inchiesta_soldi_qatar_elettori_arabi-425684091/) · `repubblica` · `12a3aad6ca41a33aaa2e` | 2026-10-29T10:58:09.000Z | sì / sì | singolo, `e_b37967aa8dddd6ca2652` |
| [Domani](https://www.editorialedomani.it/politica/mondo/israele-elezioni-scrutinio-likud-eisenkot-governo-sionista-partiti-arabi-notizie-oggi-29-ottobre-xcgeuovb) · `domani` · `02768660a5a76ea94a42` | 2026-10-29T07:18:00.000Z | sì / sì | singolo, `e_1fbccbddd664eedd6774` |

Sono tutte successive alle 06:45 del 29: non sono prove del contenuto raccolto al mattino. Le pagine live aggiornate successivamente non vengono trattate come copie del vecchio feed.

Il selettore attuale associa ANSA e TGcom24 come coppia, con origini configurate distinte; riferisce ulteriori fatti a Rai e Repubblica. I controlli locali convalidano riferimenti e requisito di coppia, **non** l'indipendenza delle singole ricostruzioni giornalistiche o tutti i fatti centrali: ciò richiederebbe la corroborazione esclusa dal test.

Motivazione effettiva del modello per la proposta: «È un passaggio politico rilevante per Israele e per gli equilibri regionali, ancora senza esito definitivo».

Il registro delle alternative tratta inoltre l'inchiesta sulle interferenze come sviluppo già rappresentato nella stessa proposta, con importanza 79. Questa è una motivazione di mancata duplicazione nella **nuova** risposta, non la spiegazione dell'omissione originale.

## Diagnosi e portata generale

Sul catalogo delle 17:02 il **primo punto documentato di perdita originale è la proposta del selettore**: l'evento era già nel contesto del vecchio modello. Non è un'assenza dai feed dimostrata e non è un rifiuto della corroborazione. Il vecchio output non registra perché preferisca gli altri 14 eventi: attribuire l'omissione con certezza a quote, ranking o affollamento sarebbe un'invenzione.

Il nuovo campione recupera l'evento, ma **non dimostra che il raggruppamento l'abbia recuperato**: le cinque fonti restano separate e già prima erano visibili. Cambiano istruzioni editoriali e rappresentazione; inoltre una sola risposta LLM non garantisce identiche scelte future. Non è misurata qui l'efficacia del nuovo catalogo sui 747 articoli preesclusi.

Le cause generali osservabili sono: omissioni di proposta possibili anche con un evento visibile; riconoscimento incompleto di titoli eterogenei relativi allo stesso evento; impossibilità di diagnosticare il mattino quando mancano gli input integrali. Possono riguardare qualsiasi grande evento. Il numero di testate non viene usato come prova dell'importanza.

**Proposta minima, non applicata:** conservare con gli artefatti esistenti il catalogo completo prima del taglio e l'esatta richiesta inviata al selettore per ciascun job. Consentirebbe di distinguere copertura dei feed, taglio del catalogo e omissione del modello. Questo audit non giustifica ancora una modifica ulteriore del ranking né regole per nomi propri.

## Tempi, consumi e artefatti

Una sola chiamata Responses al selettore: modello risolto `gpt-5.4-mini-2026-03-17`, effort `low`, **33.565 token input**, **5.836 output** (di cui 1.611 reasoning), cache 0, retry 0. Durata provider **38,294 secondi**; percorso sperimentale **38,579 secondi**.

Costo stimato della sola chiamata **0,05143575 USD**: input 0,02517375 + output 0,026262. Calcolo dai token effettivi e dai [prezzi ufficiali del modello](https://developers.openai.com/api/docs/models/gpt-5.4-mini) ($0,75/M input, $4,50/M output); non è un importo fatturato. Massimo prudenziale prima dell'avvio 0,165441 USD, sotto il tetto autorizzato di 0,50 USD. Nessuna prenotazione pendente o consumo sconosciuto al termine. Nessun altro modello chiamato.

La consultazione pubblica ex post è separata dalla chiamata del selettore: nessuna ricerca aggiunta al suo input e nessuna ricerca del provider applicativo eseguita. Nessun Daily completo, writer, A/B, media, pubblicazione o aggiornamento di job/database; nessuna modifica di codice, prompt, configurazione o programmazione.

Artefatti privati in `.tg-artifacts/selection-counterfactual-20261029/`:

- `phase1-result.json`: manifest, hash, tempi e costi.
- `new-selection-raw-frozen.json`: nuova scaletta grezza congelata prima dell'analisi del caso.
- `new-selection.json`: proposte dopo le validazioni locali esistenti.
- `original-selection.json`, `original-admissions.json`: proposta e ammissioni originali.
- `current-request.json`, `sent-request.json`, `current-catalog.json`: input esatto e decisioni del catalogo.
- `phase2-audit.json`: percorso delle cinque fonti e confronto macchina leggibile.
- `provider-calls.jsonl`, `provider-trace/`: ricevuta, richiesta e risposta reali.

**Verdetto:** recupero osservato della proposta sullo snapshot pomeridiano; esito del controfattuale delle 06:45 e ammissione finale non determinabili con le prove disponibili. Nessuna correzione al sistema adottata durante l'esperimento.
