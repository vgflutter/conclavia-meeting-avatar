# Contesto del selettore — confronto controllato, 31 ottobre 2026

**Decisione: non adottare la rappresentazione sperimentale.** È possibile mostrare più RSS conservando tutti i riferimenti e il budget, ma questa prova non dimostra una selezione complessivamente migliore. Restano attive entrambe le correzioni precedenti: conservazione dei record solo titolo e ordine del ledger rispettato nella presentazione dei gruppi. Nessun codice di produzione modificato in questo intervento.

Due sole chiamate reali al selettore, nessuna ricerca, corroborazione, writer, A/B o nuova edizione. Costo complessivo **0,1101618 USD stimati** da usage e tariffe configurate, non importo fatturato.

## Perimetro riproducibile

Snapshot del job `282d7730c3607e512cbe2158`, riferimento editoriale `2026-10-31T19:12:14.549Z` (20:12 Europe/Rome). Sono mantenuti esattamente i **980 riferimenti archiviati**, con i loro estratti RSS completi disponibili localmente. Entrambi i bracci utilizzano l’ordine corretto attuale, gli stessi **969 gruppi conservativi**, 21 origini dichiarate, titoli, date, storia pubblicata, istruzioni editoriali, schema, modello e limiti.

Non è una nuova acquisizione né un replay del parser sui 94 record precedentemente scartati: la correzione del parser rimane nel prodotto, mentre qui si isola la rappresentazione dello stesso catalogo archiviato. Nessun fatto o suggerimento relativo a eventi diagnostici viene aggiunto al prompt.

Modello risolto in entrambi i casi: `gpt-5.4-mini-2026-03-17`; effort `low`; massimo output 16.000. La shortlist editoriale parziale dell’audit precedente era già congelata, rimane fuori dal prompt e non è una lista obbligatoria di notizie. Le due chiamate sono nuove; il controllo non è la risposta storica del job.

## 1. Dove va il contesto attuale

Tetto della tabella: **124.743 byte**. Rappresentazione attuale effettiva: **123.738 byte**.

| Componente | Byte dei valori JSON | Quota della tabella |
| --- | ---: | ---: |
| Titoli | 77.751 | 62,8% |
| Date complete ripetute | 25.480 | 20,6% |
| ID e indici delle origini | 7.012 | 5,7% |
| Estratti, comprese le virgolette JSON | 4.015 | 3,2% |
| Struttura, delimitatori, dizionario e legenda | 9.480 | 7,7% |

L’estratto uniforme è lungo **due caratteri**. Il contenuto RSS effettivamente visibile, senza virgolette/delimitatori, è appena **2.028 byte**, contro **211.227 byte** di descrizioni RSS disponibili nei record locali: meno dell’1%. Non si tratta di corpi web integrali.

Il comportamento deriva dall’allocazione esistente: vengono prima ammessi quanti più titoli possibile nel budget e nel limite di 980 riferimenti, quindi lo spazio residuo è ripartito uniformemente fra gli estratti. Sì: questo favorisce la copertura nominale rispetto alla profondità. Il modello deve giudicare soprattutto titoli e pubblicazioni, non il contesto delle descrizioni già acquisite.

### Duplicazioni realmente misurabili

- 980 righe in 969 gruppi: il grouping comprime poco e non è un censimento degli eventi semanticamente distinti.
- Nel ledger presentato: **3 ripetizioni esatte di titolo**, **8 ripetizioni esatte di estratto completo**, **3 ripetizioni esatte della coppia titolo/estratto**. Non basta rimuoverle per ottenere centinaia di descrizioni complete. Date e provenienze vanno comunque preservate.
- Nei 1.074 record canonici di partenza il catalogo aveva già escluso 48 copie con identico contenuto/origine. Questa esclusione esistente non viene ripetuta né ampliata.
- Famiglie tematiche: 41 articoli sulla manovra in 40 gruppi; 17 su elicottero/Bosnia in 16; 56 su scioperi/cortei/perquisizioni in 55. Questi numeri indicano frammentazione, **non dimostrano** che ogni riga parli dello stesso evento o sviluppo. Non sono stati accorpati sulla base di parole chiave.

## 2. Variante più informativa, senza ridurre la copertura

Esperimento soltanto negli artefatti privati, senza cambiare il builder di produzione:

1. Tabella testuale con campi separati da TAB e blocchi che mantengono esattamente i gruppi esistenti; escape reversibile di backslash e caratteri di controllo.
2. Parti identiche delle date memorizzate una volta: prefisso `2026-10-` e suffisso `.000Z`. La cella mantiene il resto della data. La concatenazione ricostruisce **la stessa stringa ISO originale**, senza arrotondare secondi o spostare timestamp.
3. Spazio liberato assegnato uniformemente a prefissi letterali degli RSS, fino al limite preesistente di 550 caratteri; in questo campione il budget consente **31 caratteri**, interrompendo il testo all’ultima parola completa. Nessun riassunto, estrazione semantica, ranking o classificazione aggiuntiva.

La legenda di decodifica è dentro il catalogo non attendibile. Tutto il testo esterno a quel catalogo, incluse le istruzioni editoriali e lo schema, è identico. Gli URL e gli originali integrali restano nel medesimo ledger e vengono risolti prima della corroborazione.

| Misura | Attuale | Variante |
| --- | ---: | ---: |
| Riferimenti visibili | 980 | 980 |
| Gruppi conservativi visibili | 969 | 969 |
| Origini dichiarate | 21 | 21 |
| Righe, gruppi o fonti persi per la rappresentazione | — | **0** |
| Byte tabella | 123.738 | 124.298 |
| Byte richiesta HTTP completa | 156.385 | 154.836 |
| Limite estratto | 2 caratteri | 31, a fine parola |
| Testo RSS effettivo | 2.028 byte | 25.988 byte |
| Estratti RSS interamente mostrati | 0 | 13 |

Il budget non è aumentato: la variante usa parte del margine già disponibile sotto 124.743 byte; anche la richiesta completa è più piccola. Il roundtrip offline verifica tutte le 980 righe: stessi ID, gruppi, ordine, origini, titoli e date; ogni estratto è un prefisso esatto del testo originale. Le informazioni originali non vengono sostituite o cancellate.

### Più testo non equivale ancora a sufficiente contesto

Esempi reali del testo mostrato:

| RSS | Prima | Dopo |
| --- | --- | --- |
| Spegnimento ex Ilva | `Ac` | `Acciaierie d’Italia prepara le` |
| Dettagli della manovra sulla scuola | `Ri` | `Risparmi per 252 milioni` |
| Attacco informatico a Binance | `Ru` | `Rubati 6,3 miliardi. Sospetti` |
| Retribuzioni Istat | `L’` | `L’indice delle retribuzioni` |

Il miglioramento materiale è reale, ma 967 estratti rimangono incompleti. La cifra dei risparmi è finalmente leggibile, però il periodo cui si riferisce rimane fuori dal frammento. Un frammento non autorizza il modello a completare anni, confronti, cause o conseguenze. La sola compressione dei metadati non rende profondo un catalogo di quasi mille righe.

## 3. Scelte ottenute sugli stessi dati

Le graduatorie sotto sono **candidate prima della ricerca/corroborazione**, ordinate secondo i punteggi restituiti. Non sono edizioni ammesse né valutazioni A/B. I punteggi non sono calibrati fra le due chiamate.

| Evento | Controllo attuale: rango / punteggio | Variante: rango / punteggio |
| --- | --- | --- |
| Polonia, crisi della Corte | 1 / 92 | 7 / 79 |
| Manovra | 2 / 90 | 1 / 92 |
| Iran–USA | 3 / 88 | 5 / 83 |
| Francia, proteste | 4 / 84 | 6 / 80 |
| Oleshky | 5 / 82 | 4 / 84 |
| Allerta attentato a Mosca | 6 / 79 | 12 / 74 |
| Binance | 7 / 78 | 13 / 73 |
| Cortei e perquisizioni italiani | 8 / 76 | 2 / 88 |
| Almasri, misure statunitensi | 9 / 74 | Non proposta; nessuna ragione individuale registrata |
| Bosnia, indagini | 10 / 73 | 3 / 86 |
| Ex Ilva | Non proposta; nessuna ragione individuale registrata | 8 / 78 |
| Scuola, capitolo separato della manovra | Dentro la manovra | 9 / 77, ulteriore candidata |
| Morte di un bambino a Roma | Alternativa non proposta / 58 | 10 / 76 |
| Incidente stradale al Cairo | Non proposta né motivata | 11 / 75 |
| Protezioni ChatGPT per minori | Non proposta né motivata | 14 / 68 |

**Guadagni plausibili:** Ex Ilva raggiunge il pool; manovra e provvedimenti successivi ai cortei hanno più peso rispetto all’allerta di Mosca. Si tratta di un miglioramento plausibile su quei confronti, non di un esito giornalistico certificato.

**Perdite e regressioni:**

- Almasri scompare, senza una motivazione registrata. Non attribuiamo l’omissione al formato come causa certa né inventiamo ragioni.
- La scuola torna candidata separata pur essendo già esplicitamente presente nella manovra: più pool non significa più eventi distinti utili.
- Due fatti di cronaca circoscritta salgono nel pool. Non sono automaticamente inammissibili, ma non dimostrano maggiore utilità per un Daily di cinque minuti rispetto all’alternativa diplomatica omessa.
- La proposta sulle protezioni per minori usa come secondo ancoraggio un articolo sull’uso dell’IA per leggere notizie, e aggiunge fonti su un’indagine britannica relativa a Meta. Quei riferimenti non corroborano il medesimo annuncio centrale. Gli ID sono validi, la pertinenza fattuale non lo è automaticamente.
- Nella novità della Bosnia la variante scrive «dopo il disastro di ieri». Nello stesso ledger è presente il lancio ANSA sull’incidente già pubblicato il **29 ottobre alle 23:04 UTC**: non è coerente presentare l’incidente come avvenuto il 30 nel riferimento del 31. È un problema della proposta corrente, non una ragione per ripetere A/B del job originale.
- Il confronto delle alternative peggiora: nel controllo nessuna alternativa riusa riferimenti delle proposte; nella variante due voci li riusano, e una dichiara esplicitamente che il fatto è già incluso. Una riguarda un omaggio alle vittime della Bosnia, quindi può rappresentare uno sviluppo distinto considerato meno importante; l’altra ripropone esattamente il caso del bambino di Roma già candidato. Il confronto non è quindi una lista pulita di alternative non proposte.

Anche il controllo ha limiti: l’omissione di Ex Ilva non è spiegata; alcune alternative aggregano fatti diversi sotto una sola motivazione. Non viene assunto come scaletta ideale.

Entrambe le risposte passano lo schema e l’adapter locale esistente: 10/10 candidate e 52 fonti nel controllo; 14/14 e 65 fonti nella variante. Nessun limite di 72 fonti raggiunto. Questo verifica la struttura e i riferimenti, **non** l’indipendenza o il supporto di ogni affermazione.

La shortlist umana parziale non dà un successo netto: un evento significativo recuperato e uno perso. Il numero 14 anziché 10 non è un indicatore sufficiente di qualità. Inoltre Ex Ilva è ottava: l’ingresso nel pool non garantisce l’inclusione nel tempo finale dopo la corroborazione.

## 4. Selezione e corroborazione rimangono problemi distinti

Nel job originale `282d…`, Ex Ilva era stata proposta **seconda a 93** ed era stata respinta per riferimenti non pertinenti nella corroborazione. Non era un errore del ranking. Nel nuovo controllo mirato, invece, non viene proposta: è un’altra chiamata al selettore, con un esito diverso.

Non sono state eseguite nuove ricerche o corroborazioni per dichiarare ammesse le nuove proposte. Il contratto delle due origini indipendenti resta invariato. Corpi RSS conservati localmente e ID esistenti non trasformano le citazioni tematicamente estranee in prove valide.

## 5. Tempi, token e costi effettivamente misurati

| Misura | Controllo | Variante |
| --- | ---: | ---: |
| Durata chiamata | 21,776 s | 21,412 s |
| Token input, cache inclusa | 53.056 | 48.752 |
| Input cached | 0 | 4.864 |
| Output, reasoning incluso | 3.919 | 4.323 |
| Reasoning, già incluso nell’output | 758 | 220 |
| Costo stimato | 0,0574275 USD | 0,0527343 USD |

Totale: **2 chiamate, 101.808 input, 8.242 output, zero web tool, zero retry, circa 43,2 secondi di chiamate seriali**. Tutti gli usage sono disponibili, senza riserve pendenti o consumi sconosciuti.

La variante usa l’8,1% di input token in meno, ma produce più output. Parte della differenza economica deriva dalla cache: senza cache la sua stima sarebbe 0,0560175 USD, non 0,0527343. Né i byte liberati né il risultato di una singola chiamata costituiscono un risparmio garantito nelle produzioni future.

## Verdetto e artefatti

**Nessuna modifica adottata.** Sono dimostrati il predominio dei titoli/metadati, la conservazione completa della copertura nella variante e l’aumento dei prefissi RSS visibili. Non è dimostrato un miglioramento complessivo della qualità delle scelte. Non viene introdotta una codifica più elaborata nel renderer del catalogo soltanto per ridurre byte o recuperare una notizia specifica.

Limiti: un solo snapshot, un campione per braccio, possibile variabilità del modello e ordine delle chiamate; quasi tutti gli estratti restano molto brevi; il raggruppamento semantico ha basso richiamo, ma comprimerlo aggressivamente rischierebbe di cancellare sviluppi. Nessuna affidabilità statistica o migliore scaletta finale dichiarata. Le precedenti correzioni restano, come pure modelli, budget, timer, job, writer, A/B e media.

Artefatti privati: `.tg-artifacts/selection-context/20261031/`:

- `frozen.json`, `protocol.json`: catalogo, riferimento storico, hash, configurazione e verifica del roundtrip.
- `current-request.json`, `informative-request.json`: richieste effettive, identiche fuori dalla rappresentazione del catalogo.
- `*-response.json`, `*-selection.json`, `*-metrics.json`: risposte, proposte e consumi reali.
- `current-inspection.json`, `informative-inspection.json`: replay offline dei due output negli adapter esistenti, senza altre API.
- `informative-catalog.txt`, `offline-metrics.json`, `result.json`, `provider-calls.jsonl`: contenuto sperimentale e misure.

Gli script dell’esperimento sono temporanei, nessun nuovo comando o percorso applicativo permanente. Il job reale rimane `editorial_ready` sul suo hash già verificato; nessuna approvazione, audio, video o pubblicazione avviati.
