# Selettore a due livelli — confronto reale del 31 ottobre 2026

> **Aggiornamento successivo: attivato su richiesta esplicita dell’utente il 31 ottobre.** L’integrazione ha superato i controlli offline e riproduce esattamente la richiesta sperimentale. Il rapporto sotto conserva la decisione prudenziale originaria e i risultati misti, senza trasformarli in una prova di qualità migliorata. Stato corrente e verifiche: [attivazione in produzione](cdaily-selector-two-level-activation-20261031.md).

**Decisione: variante non adottata.** La copertura dell’input è preservata e il contesto RSS aumenta, ma la selezione osservata non migliora abbastanza da giustificare una modifica prima della produzione del 1° novembre. Restano attive le correzioni precedenti: articoli senza descrizione conservati e ordine del ledger rispettato. Nessun codice di produzione, prompt di ranking o configurazione modificati in questo intervento.

Due sole chiamate reali, nessuna nuova edizione, ricerca web, corroborazione, writer, A/B o media. Costo complessivo **0,0843201 USD stimati**, non importo fatturato.

## 1. Perché 980 riferimenti quasi senza descrizione

Il builder ammette prima titoli e metadati entro il budget e il limite strutturale di 980 riferimenti; distribuisce poi il residuo uniformemente fra le descrizioni. Nel campione: 77.751 byte per titoli, 25.480 per date ripetute, 7.012 per ID/origini, 9.480 per struttura; appena 2.028 byte di testo RSS effettivo, due caratteri per articolo. La copertura nominale prevale sulla comprensione.

Il grouping conservativo non elimina questa sproporzione: 980 righe occupano 969 gruppi. Sono **ipotesi di raggruppamento, non 969 eventi giornalistici verificati**. Nel ledger si contano soltanto tre ripetizioni letterali di titolo e otto di descrizione completa: deduplicare quelle copie non libererebbe spazio sufficiente. Non sono stati uniti articoli soltanto tematicamente simili.

## 2. Esperimento neutrale, senza secondo ranking

Snapshot del job privato `282d7730c3607e512cbe2158`, riferimento editoriale **31 ottobre, 20:12:14 Europe/Rome**. Stessi 980 originali, storia, schema, istruzioni, effort `low`, output massimo 16.000 e modello risolto `gpt-5.4-mini-2026-03-17` nei due bracci. Nessun suggerimento su eventi diagnostici aggiunto alle istruzioni. La richiesta cambia soltanto dentro il catalogo non attendibile.

La variante sperimentale:

1. Mantiene tutti i titoli, ID, origini, date e gruppi. Usa celle TAB con escape reversibile e memorizza una volta le parti identiche delle date; secondi e stringhe ISO si ricostruiscono esattamente. URL, attribuzioni e testi integrali restano negli originali locali.
2. Assegna più spazio a **200 rappresentanti** di gruppi già esistenti: un rappresentante con RSS disponibile e datato entro 36 ore, prima di assegnare altro spazio allo stesso gruppo. Non ripete descrizioni esattamente identiche. Alterna le origini nelle code esistenti, senza punteggi, quote geografiche, parole chiave, priorità basate sulla lunghezza o premio per numero di testate.
3. Conserva anche per gli altri riferimenti **tutto l’estratto già visibile prima**. Usa soltanto lo spazio liberato dai metadati per aggiungere prefissi letterali degli RSS, fino all’ultima parola completa. Non genera riassunti o nuove informazioni.

È un’allocazione neutrale di spazio, **non una scelta dei 200 eventi più importanti**. Non posso stabilire affidabilmente l’importanza con queste sole operazioni locali. La rotazione limita il predominio quantitativo di un editore, ma sovrarappresenta relativamente le origini piccole; l’ordine nelle code continua a influire. Il primo membro ammissibile di un gruppo non è necessariamente lo sviluppo più recente o informativo. I diversi sviluppi restano comunque tutti nell’indice, senza nuovi accorpamenti.

Nel campione, ANSA occupa 424/980 righe, ma solo 11/200 approfondimenti; nessuna origine supera 11/200, ossia il 5,5%. **191 approfondimenti riguardano gruppi con un solo articolo nel catalogo completo**: la molteplicità delle fonti non è un requisito per ricevere spazio. Ciò non certifica la rilevanza né l’indipendenza delle fonti.

## 3. Copertura e informazione: controlli offline prima delle chiamate

| Snapshot | Riferimenti identici nei due bracci | Gruppi identici | RSS effettivi prima → dopo, byte | Tabella prima → dopo, byte |
| --- | ---: | ---: | ---: | ---: |
| 25 ottobre, sottoinsieme archiviato | 192 | 181 | 46.962 → 46.962 | 71.961 → 67.399 |
| 27 ottobre, sottoinsieme archiviato | 479 | 464 | 58.081 → 69.836 | 121.267 → 121.237 |
| 29 ottobre, sottoinsieme archiviato | 239 | 228 | 68.839 → 68.839 | 101.356 → 95.627 |
| 30 ottobre, catalogo completo presentato | 980 | 963 | 0 → 23.248 | 120.010 → 119.972 |
| 31 ottobre, catalogo completo presentato | 980 | 969 | 2.028 → 25.299 | 123.738 → 123.685 |

Per il 25/27/29 sono disponibili 193/480/240 record storici, non l’intera acquisizione: il builder attuale è applicato allo stesso sottoinsieme in entrambi i bracci. L’eventuale copia esclusa da quel builder precede il confronto e non è una perdita della variante. Non viene ricostruito un RSS mancante.

Roundtrip verificato su tutti i campioni: **zero ID, titoli, origini, date o gruppi persi; zero nuovi accorpamenti; zero prefissi RSS precedenti ridotti**. La prima ipotesi, che svuotava gli estratti dei riferimenti non approfonditi, è stata scartata offline proprio perché peggiorava i cataloghi meno affollati. Le prove preliminari sono conservate separatamente e non hanno effettuato chiamate.

Sul 31 ottobre i 200 approfondimenti contengono mediamente **117 caratteri**, mediana 20 parole, con cap 130; 39 descrizioni sono complete. Gli altri 780 mantengono titoli, data, origine e frammento precedente. È più informazione, ma non un dossier profondo: molti estratti restano incompleti. Nei cataloghi piccoli non viene tolto testo già disponibile.

Esempio concreto: l’RSS ufficiale del PIL passa da `Ne` al periodo completo con variazione congiunturale e tendenziale. La data resta **30 ottobre, 09:20:50 UTC**: un testo più leggibile non autorizza a presentarlo come appena pubblicato.

Il catalogo integrale locale del 31 conta 1.074 articoli e 1.006 gruppi conservativi. I 37 gruppi già non presentati dal builder originale contengono soltanto articoli oltre 36 ore. L’esperimento non aumenta né nasconde queste omissioni preesistenti; non dimostra una copertura semantica completa degli eventi del mondo.

## 4. Le due selezioni reali

Posizioni ordinate per il punteggio restituito, come nell’adapter applicativo. I punteggi non sono calibrati fra le chiamate. Si tratta di **candidate**, non notizie già corroborate o ammesse.

| Evento | Controllo: rango / punti | Due livelli: rango / punti |
| --- | --- | --- |
| Proteste / provvedimenti investigativi italiani | 1 / 88 | 1 / 88, più centrata sulle perquisizioni |
| Iran–USA | 2 / 86 | Non proposta né motivata individualmente |
| Polonia, crisi costituzionale | 3 / 84 | Non proposta né motivata individualmente |
| Manovra, scuola | 4 / 83 | 2 / 87, insieme alle pensioni |
| Francia, proteste | 5 / 82 | 6 / 79 |
| Ex Ilva | 6 / 81 | 3 / 84 |
| Manovra, pensioni | 7 / 80, candidata separata | Dentro la manovra |
| Oleshky | 8 / 79 | 4 / 82 |
| Bosnia, indagini | 9 / 77 | 7 / 78 |
| Germania, proteste | 10 / 74 | Non proposta né motivata individualmente |
| Binance | 11 / 73 | 11 / 72 |
| Albania | 12 / 72 | 10 / 73 |
| Novaya Gazeta | Non proposta né motivata individualmente | 5 / 81 |
| Allerta attentato a Mosca | Alternativa / 66 | 8 / 77 |
| Almasri | Non proposta né motivata individualmente | 9 / 76 |
| Google, dimostrazione di IA in orbita | Non proposta né motivata individualmente | 12 / 70, una sola origine |
| Inflazione | Non proposta né motivata individualmente | 13 / 68 |
| PIL | Non proposta né motivata individualmente | 14 / 66 |

**Guadagni credibili:** maggiore priorità all’ex Ilva, manovra raccontabile come dossier unico, recupero di Almasri. La variante propone inoltre **Almasri, Novaya e Binance usando soltanto riferimenti non approfonditi**: la panoramica è realmente selezionabile, non un archivio formalmente presente ma inaccessibile. La dimostrazione Google mostra che una singola origine non viene esclusa preventivamente; non dimostra che quella notizia sia prioritaria.

**Regressioni e incertezze:** spariscono Iran e Polonia, mentre entrano eventi con novità meno dimostrata. La shortlist diagnostica parziale già congelata nell’audit precedente copre dieci famiglie principali: il controllo ne propone nove, la variante otto. È un riferimento umano parziale, non una quota obbligatoria o un gold standard. L’assenza di una motivazione individuale non consente di inventare perché un evento sia stato ignorato.

Le alternative non diventano sistematicamente migliori: controllo 6, variante 6; una voce del controllo riassorbe ex Ilva già proposta. Nella variante una voce sull’Albania cita riferimenti già usati per la candidata; quella sulle pensioni esplicita correttamente che il tema è già incluso nella manovra. Questi due casi non sono equivalenti.

## 5. Pertinenza e novità: riscontri concreti, non solo conteggi

- **Variante, PIL (`s13`):** dice «diffuso oggi», ma l’RSS Istat `s56` è del 30 ottobre. La seconda fonte `s111` parla di fragilità economica delle famiglie: non corrobora il dato PIL. Le cifre sono leggibili e presenti nel dossier, ma la novità dichiarata e la coppia di fonti non sono dimostrate.
- **Variante, Novaya (`s10`):** presenta come odierna una conferma della chiusura; `s467` e `s432` la annunciavano già il 30 ottobre, prima della finestra mobile di 24 ore del confronto. Il rilancio Rai del 31 non dimostra da solo un nuovo sviluppo.
- **Controllo, Germania (`st10`):** una citazione, `s310`, riguarda gli studenti francesi. È un riferimento esistente ma non pertinente al fatto tedesco. La variante evita quella candidata, ma questo non basta a compensare le altre perdite.
- **Entrambi, Binance:** gli anchor `s612` e `s460` appartengono alla stessa origine ANSA. Il pool cita anche un altro editore sul furto; il recupero del 90% richiederebbe comunque corroborazione pertinente. La selezione non equivale all’ammissione.

Entrambe le risposte rispettano lo schema. L’adapter reale eseguito offline sulle risposte conservate accetta 12/12 e 14/14 proposte, con 60 e 46 fonti uniche e nessun ID sconosciuto. Questo verifica il contratto tecnico, **non** la correttezza delle affermazioni. Non sono state eseguite ricerche o corroborazioni per trasformare queste candidate in un Daily.

## 6. Token, durata e costo

| Misura reale | Controllo | Due livelli |
| --- | ---: | ---: |
| Input token, cache inclusa | 53.056 | 48.602 |
| Di cui cached | 52.864 | 4.864 |
| Output token, reasoning incluso | 5.118 | 5.336 |
| Di cui reasoning | 1.312 | 1.297 |
| Durata chiamata | 24,727 s | 24,670 s |
| Costo stimato con cache effettiva | 0,0271398 USD | 0,0571803 USD |
| Costo ipotetico senza cache | 0,062823 USD | 0,0604635 USD |

Input ridotto di **4.454 token, 8,4%**, entro il riferimento 50–53 mila. Prima delle chiamate la verifica era un tetto in byte e una stima empirica circa 48–53 mila token, non un conteggio di tokenizer. I valori in tabella sono invece usage reali del provider. Il costo maggiore della variante in questa prova dipende dalla cache quasi integrale del controllo, non da un aumento del payload.

Totale: **49,397 secondi di chiamate**, 101.658 input, 57.728 cached inclusi nell’input, 10.454 output, 2.609 reasoning inclusi nell’output. Nessun retry, tool web o consumo sconosciuto. Tariffe standard verificate: 0,75 / 0,075 / 4,50 USD per milione di input / cached / output nella [documentazione ufficiale GPT-5.4 mini](https://developers.openai.com/api/docs/models/gpt-5.4-mini). La stima esclude imposte e non è una ricevuta di fatturazione. Non è una stima del costo dell’intera puntata.

## 7. Decisione e produzione del 1° novembre

La rappresentazione preserva le opportunità di input, ma **non dimostra una selezione giornalistica complessivamente migliore**. Una sola chiamata per braccio risente della variabilità del modello; il confronto cambia anche il formato dei metadati, non soltanto la distribuzione degli estratti. Non si può attribuire con certezza ogni differenza alla profondità.

**Nessuna modifica produttiva adottata.** Nessun nuovo layer, dipendenza, stato, chiamata ordinaria o regola editoriale. I checksum di `sources.ts`, `selection-request.ts` e `config/tg/daily-agent.json` sono invariati durante l’esperimento. Non sono state ripetute suite complete sul codice invariato. La proposta rimane un esperimento privato, non una variante attiva.

Verifica effettiva in sola lettura: MongoDB **connesso**; servizi `daily-mongo`, `daily-awake`, `daily-production` caricati; tick launchd ogni 60 secondi, ultimo exit code 0. Prossimo avvio applicativo **1° novembre 2026, 05:45 UTC = 06:45 Europe/Rome**. Conferma manuale del testo e revisione dei video attive, upload automatico disabilitato. Il job ordinario del 31 rimane fallito e separato; nessuna ripresa o alterazione. Questa disponibilità operativa non garantisce preventivamente l’esito editoriale o i crediti del provider domattina.

Osservazione ambientale: `pmset -g batt` segnala **AC Power**, ma contemporaneamente batteria **90%, discharging, circa 2:56 residue**, dopo un precedente 95%. Non è una prova della causa né dell’autonomia notturna: la configurazione applicativa è pronta, mentre va verificato che l’alimentazione mantenga effettivamente il Mac acceso fino al mattino. Nessuna impostazione energetica modificata.

Artefatti privati: `.tg-artifacts/selection-depth/20261031/`. Contengono protocollo congelato, originali, richieste/risposte integrali delle due chiamate, selezioni, usage, roundtrip multi-giornata, ispezioni dell’adapter, risultato e stato operativo. `experiment.cjs` e `inspect-offline.cjs` conservano il metodo riproducibile; non sono importati dal runner ordinario. Le cartelle preliminari adiacenti contengono soltanto diagnostica offline, zero chiamate provider.
