# Prova privata reale del 28 ottobre 2026

**Esito: `failed` per budget input; nessun `editorial_ready`.** Un solo job privato nuovo, `452ccba568b0747a0479d482`, tramite `npm run daily:test`. Nessun intervento sul testo, sui parametri o sui contatori durante l'esecuzione. Un tentativo, zero retry tecnici e zero revisioni editoriali applicate. Nessun media/pubblicazione.

Il comando è ora disponibile e riutilizzabile: [ingresso privato e isolamento](cdaily-private-editorial.md). Worker ordinario e privato chiamano `runProductionJob` e `produceTg` con gli stessi adapter, modelli/effort, recupero, prove e budget. L'unica eccezione temporale è il termine della prova privata relativo al suo avvio, non il clock delle notizie. Configurazione del prodotto preservata.

## Le quattro risposte

1. **Copione autonomo approvabile? Non dimostrato.** Raccolta, selezione, corroborazione e scrittura sono riuscite senza interventi. Il limite dei consumi ha fermato A prima di completare tutti i batch, quindi manca la coppia A/B positiva e l'approvazione manuale non è disponibile.
2. **Tempo reale:** pipeline **10:47,369**, dalle **14:35:35,703 alle 14:46:23,072 Europe/Rome**. Circa 10:49 dalla creazione del job, escluse implementazione/test/preparazione svolti da Codex. È tempo fino al fallimento, non fino a un editoriale verificato.
3. **Costo:** stima **USD 3,5307**, non addebito fatturato. È il costo del tentativo interrotto, non il costo dimostrato di una puntata pronta.
4. **Problema prima di domani:** il lavoro necessario al primo A/B può ancora superare il budget input prima di qualunque correzione. La produzione del 29 usa gli stessi limiti: non c'è evidenza sufficiente per promettere che arriverà pronta. Nessun aumento di budget o ulteriore ottimizzazione è stato applicato dopo questa prova.

## Punto di arresto

Errore persistito, tecnico permanente/non ripetibile:

> Budget tecnico editoriale raggiunto: 32/80 richieste, 805995/800000 input, 72163/150000 output noti; nessun nuovo invio

I due batch già in volo sono terminati: totale finale **833.095 input e 74.628 output**. Il limite ferma i nuovi invii, non annulla le risposte in corso. Nessun retry del budget; né soglie né contatori modificati.

A aveva eseguito la verifica di attualità ed era entrato nei batch fattuali, dei quali sono state completate **7 richieste su 10 previste**, su un piano di **54 target** complessivi. Il giudizio A finale non è disponibile. B ha terminato una risposta strutturata in 1:15,809, ma il relativo verdetto non è conservato nel job perché la funzione di coppia propaga l'eccezione di A prima di restituire i due rapporti. `ok:true` nel diario provider non significa approvazione editoriale. Non sono stati ricostruiti o preimpostati esiti positivi.

Recupero via riserva/esclusione e riuso delle prove tra revisioni **non esercitati in questa esecuzione**: l'arresto precede la prima coppia completa e qualsiasi correzione. Rimangono coperti dalle regressioni locali, non certificati da questo tentativo reale.

## Tempi misurati

| Fase | Durata reale | Esito tecnico |
| --- | ---: | --- |
| Raccolta, selezione e corroborazione | 5:03,045 | completata |
| Scrittura | 1:37,401 | completata |
| Prove aggiornate comuni ad A/B | 1:36,557 | completate |
| A: attualità e batch fattuali | 2:30,353 | interrotto dal budget |
| B, concorrente con A | 1:15,809 | risposta completata, verdetto finale non archiviato |
| Totale pipeline | **10:47,369** | `failed` |

I tempi di A e B non si sommano. Anche i tempi cumulati dei singoli provider nel JSON comprendono concorrenza. Non si deduce un successo rispetto all'obiettivo 10–15 minuti da un fallimento entro quell'intervallo.

## Chiamate, token e costo

Tutte le 32 risposte indicano **`gpt-5.4-2026-03-05`**. Effort invariati: selezione/corroborazione/batch fattuali `low`; writer/B/attualità `medium`; ricerca web senza effort esplicito nel payload. Nessuna richiesta superiore a 272.000 token input.

| Operazione | Chiamate | Input | Cached, parte input | Output | Reasoning, parte output | Tool web | USD stimati |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Selezione | 1 | 57.168 | 0 | 4.810 | 1.417 | 0 | 0,2151 |
| Recupero prove | 20 | 369.202 | 80.640 | 34.595 | 7.734 | 51 | 1,7705 |
| Corroborazione | 1 | 95.140 | 0 | 5.020 | 1.542 | 0 | 0,3132 |
| Writer | 1 | 32.201 | 0 | 8.163 | 4.183 | 0 | 0,2029 |
| B | 1 | 45.490 | 0 | 5.137 | 3.661 | 0 | 0,1908 |
| A — attualità | 1 | 50.067 | 0 | 9.278 | 5.099 | 0 | 0,2643 |
| A — batch fattuali parziali | 7 | 183.827 | 0 | 7.625 | 1.778 | 0 | 0,5739 |
| **Totale** | **32** | **833.095** | **80.640** | **74.628** | **25.414** | **51** | **3,5307** |

Tariffe standard verificate il 28 ottobre: input GPT‑5.4 **$2,50/M**, cached **$0,25/M**, output **$15/M** ([scheda ufficiale del modello](https://developers.openai.com/api/docs/models/gpt-5.4)); **$0,01 per invocazione web search**, contenuto ricercato tariffato ai prezzi token del modello ([prezzi ufficiali tool](https://developers.openai.com/api/docs/pricing)).

Calcolo distinto: input non cached 752.455 → **$1,88114**; cached 80.640 → **$0,02016**; output 74.628 → **$1,11942**; 51 invocazioni web → **$0,51**. I token reasoning non sono aggiunti di nuovo all'output e il contenuto ricercato non è sommato di nuovo all'usage input. Il costo di eventuali condizioni contrattuali, sconti, imposte o supplementi dell'account non è disponibile; nessuna fattura è stata consultata. Nessuna chiamata fallita con usage mancante; le richieste negate dal guard non sono conteggiate come inviate.

Le 20 ricerche provider sono 12 per le candidate e otto per il parlato effettivo: sono due verifiche con contenuti/finalità diversi, non duplicazioni dimostrate. Non si può verificare l'identità byte per byte di ogni prompt dai soli hash disponibili (l'impronta completa è registrata per il selettore); non viene dichiarata un'assenza assoluta di duplicati. Nessuna terza ricerca o nuova stesura.

## Selezione e qualità osservabile

Raccolti **999 articoli**, presentati **240**, **759 fuori catalogo senza giudizio individuale**. Dodici candidate, otto selezionate, tre escluse e una riserva. Gruppi di eventi non misurati: il grouping shadow non è in produzione. Fonti mantenute: 29, più gli otto brief per le selezionate.

| Selezionata | Punteggio |
| --- | ---: |
| Siher: mancata convalida del fermo e reazione politica | 95 |
| Consiglio dei ministri previsto alle 15: manovra ed energia | 90 |
| Incidente ferroviario in Spagna: italiani a bordo | 88 |
| Taglio delle accise sul gasolio | 84 |
| Mattarella, vaccini e iter del ddl sanitario | 83 |
| Operazione anti-'ndrangheta nel Cosentino | 79 |
| Istat: fatturato di industria e servizi | 78 |
| Aggiornamento sulle condizioni di Davide Iacopini | 68 |

Sono decisioni registrate del selettore/corroboratore, **non notizie qui dichiarate definitivamente verificate**. Sette slot italiani e uno estero con impatto italiano esplicito; la maggioranza italiana è rispettata. Contesto utile nel testo su misure cautelari, iter del ddl, payback e periodo dei dati Istat. Rimangono formule di cautela ripetute in più chiusure; senza il verdetto B archiviato non si può dire che la qualità narrativa sia stata approvata.

Esclusioni effettive:

- **Ostia, 72:** discrepanza 38/39 anni e puntura di ragno ancora ipotesi, non causa accertata.
- **Israele/Netanyahu, 70:** conteggi della candidata superati da nuovi aggiornamenti; mancata corroborazione della formulazione numerica proposta. Questo ha favorito l'ingresso di una notizia con punteggio inferiore: non si deduce che l'evento internazionale fosse irrilevante.
- **Prezzi alla produzione, 67:** manca una seconda origine indipendente sulle stesse cifre; il link ANSA fornito riguarda un altro evento.
- **Mario Adinolfi, 61:** riserva per budget/ampiezza, non bocciatura fattuale registrata. Non utilizzata.

Non è dimostrato che siano le otto notizie migliori fra tutti i 999 articoli. Le fonti sono tracciate e il corroboratore ha ammesso le coppie, ma A non ha completato la verifica di tutte le affermazioni. La bozza resta **757 parole**, stima circa **4:14–5:05** a 180–150 parole/minuto più due secondi di pausa; nessun audio misurato. Nessuna opinione dell'AI è stata aggiunta.

## Confronto con il job originale del 28

| Misura | Originale | Prova nuova |
| --- | ---: | ---: |
| Richieste provider | 36, una fallita senza usage | 32, tutte completate |
| Input disponibili | 922.381 | 833.095 (**−9,68%**) |
| Output disponibili | 107.949 | 74.628 (**−30,87%**) |
| Cached input | 126.976 | 80.640 |
| Tempo attivo complessivo | 12:08,636 fra tre esecuzioni | 10:47,369, un'esecuzione |
| Revisioni editoriali | 3 | 0 |
| Stato | `blocked` | `failed`, budget tecnico |
| `editorial_ready` | no | no |

**Non è un benchmark equivalente:** mattina contro pomeriggio, raccolta 973 contro 999 articoli, dieci contro dodici candidate, selezione/parlato diversi, cache diversa. L'originale aveva riprese assistite e due A/B con attualità negativa senza batch fattuali; il nuovo ha una sola stesura e arriva a sette batch fattuali prima del limite. Il risparmio del 40–60% non è dimostrato, né è stato misurato il costo di una puntata approvata.

## Problemi concreti e isolamento

1. **Consumo ancora incompatibile col completamento di questo giro.** Prima di qualsiasi correzione sono serviti oltre 800.000 input. Le prove web pesano 369.202 input; A complessivo parziale 233.894. I due batch globali del piano A inviano ancora l'intero dossier, anche per una chiusura non giornalistica: insieme **112.653 input**, oltre il 61% dei soli batch già eseguiti. È lavoro osservabile, non una stima di nuovi risparmi; non è stato modificato durante o dopo il test.
2. **Visibilità dei verdetti incompleta quando un fratello fallisce tecnicamente.** La risposta B completata non è disponibile come rapporto nel job dopo l'eccezione di A. Non è possibile consegnare esiti A/B completi, né inventarli dai log di successo provider.
3. **Avviso di recuperabilità troppo ottimistico.** Il notice mostra ancora due tentativi e tre correzioni residui e `recoverable:true`, ma il budget token è esaurito e l'errore tecnico è permanente: entro i limiti attuali questa prova non è riprendibile. Nessun tentativo è stato avviato per verificarlo consumando altri crediti.

`isolation-result.json` conferma **zero comandi DB di scrittura osservati**, configurazione/job operativi invariati, job privato assente dal database e piano invariato. SHA del piano `343f889ecf3b82956107393e2a962c37884d33c129ccea949cca3a4b7ebe2eed`; snapshot e diario del job originale conservano gli hash precedenti. Programmazione del 29 ottobre alle **06:45 Europe/Rome** preservata. Nessuna nuova prova dopo il fallimento.

Artefatti privati: [metriche complete](../../.tg-artifacts/private-editorial/2026-10-28/452ccba568b0747a0479d482/validation-report.json), [selezione](../../.tg-artifacts/private-editorial/2026-10-28/452ccba568b0747a0479d482/selection-report.md), [bozza integrale NON approvata](../../.tg-artifacts/private-editorial/2026-10-28/452ccba568b0747a0479d482/draft-narration-not-approved.txt), [isolamento](../../.tg-artifacts/private-editorial/2026-10-28/452ccba568b0747a0479d482/isolation-result.json). Il diario `provider-calls.jsonl` rimane originale; le analisi successive non ne modificano i dati.

Implementazione circoscritta: estratti dal worker gli adapter di produzione e la diagnostica comuni in `src/lib/tg/production-runner.ts`; aggiunti adapter file `src/lib/tg/private-editorial.ts` e comando `scripts/tg/private-editorial.ts`/`daily:test`; permesso privato in `pipeline.ts`/`types.ts`, rifiuto nei gate `review.ts`, termine corretto nei notice. Nessun cambio a modelli, effort, prompt, selezione, budget, Alex, renderer o pubblicazione ordinaria. Collaudo prima del pagamento: 280 test TG positivi, 31 opzionali esclusi; 25 test mirati su Mongo temporaneo positivi; typecheck/lint/build positivi.

## Intervento successivo sul budget A del 28 ottobre

Questa sezione descrive la correzione autorizzata **dopo** la prova sopra: solo collaudo offline, nessuna nuova edizione o chiamata a pagamento. Il job e il diario originali restano immutati. [Misure riproducibili dei dieci batch](cdaily-audit-budget-measurements-20261028.json).

I batch delle notizie ricevono il proprio parlato con gli indici originali, titoli, cartelli, score, fonti RSS integrali e briefing pertinente completo. Non ricevono più il parlato delle altre notizie né cataloghi di URL già presenti nelle prove. Gli enum di URL identici sono condivisi con `$defs`, mantenendo gli stessi riferimenti ammessi e lo stesso contratto di risposta.

Dentro A, le otto verifiche delle notizie rimangono concorrenti con limite tre; seguono i due batch globali già esistenti. Questi leggono l'intero copione e gli esiti fattuali di A, associati ai target e alle citazioni: ogni affermazione della sintesi deve essere sostenuta dai passaggi controllati, conservare attribuzioni/qualificazioni e coprire tutte le notizie. Un fatto aggiuntivo o più ampio è non verificabile. Nessun esito di B entra in A. Le motivazioni positive non sono reinviate ai globali; quelle negative restano visibili e tutte le motivazioni originali sono conservate nel rapporto finale. Soltanto una chiusura identica alla formula registrata riceve il proprio testo/score senza dossier giornalistico. Una modifica fattuale alla chiusura riattiva il contesto dei fatti. **Dieci batch e tutti i 54 target conservati**; validazione finale, attualità, indipendenza delle fonti e gate invariati.

| Materiale strutturato, inclusi schema e prove | Prima | Dopo | Riduzione |
| --- | ---: | ---: | ---: |
| Otto batch per notizia | 297.855 byte | 147.201 byte | 50,6% |
| Due batch globali | 317.724 byte | 52.418 byte | 83,5% |
| Totale | 615.579 byte | 199.619 byte | 67,6% |

**Limite della misura:** i briefing finali di verifica A non erano stati salvati dal vecchio runner. Il confronto usa gli stessi briefing prewriter conservati sui due lati, senza tagliarne il contenuto, e ricevute di esito sintetiche esclusivamente per misurare il trasporto. Non è un confronto di richieste provider reali né un risparmio monetario certificato. Le istruzioni fisse non sono incluse nella tabella. Per riprodurre: `node --conditions=react-server --import tsx scripts/tg/measure-audit-budget.ts`; nessun caricamento di credenziali o accesso di rete/DB.

### Ricerca e diagnostica

Le 20 richieste web reali corrispondono a 12 candidate prima della scrittura e otto notizie dopo. Le ultime otto pesano 153.689 input e 22 dei 51 tool web. Nessuna delle 23 clausole giornalistiche coincide esattamente con un fatto della raccolta; i briefing iniziali salvati non hanno la ricevuta della query esatta. Questo **non prova che ogni ricerca fosse indispensabile**, ma non consente di certificare ricerche eliminabili: **zero invocazioni dimostrabilmente evitabili su questo giro**. Non sono stati accreditati risparmi ipotetici.

Il riuso esistente continua a richiedere query e fonti identiche, prove di verifica tracciate e anzianità massima di cinque minuti per singola notizia. È corretto il caso in cui la data minima dell'intero pacchetto faceva scartare anche una prova individuale più recente: si aggiorna solo ciò che è scaduto. Il test dell'adapter reale con provider simulato evita **una richiesta** in tale scenario, senza rinnovare le date delle prove riusate; non è una misura di risparmio del job storico. Una prova della sola raccolta non diventa automaticamente prova finale A.

Un B completato e validato sullo stesso hash viene ora salvato anche se A fallisce tecnicamente. Il job resta fallito, senza approvazione complessiva. Un errore tecnico non ripetibile, compreso il budget esaurito, produce `recoverable:false` anche se esistono tentativi nominalmente residui. Contatori e cronologia non sono azzerati.

### Sufficienza del budget e verifiche

La parte realmente misurata prima dei batch fattuali pesa **649.268 input**. Usando i rapporti input/byte osservati (0,272–0,318), allargati prudenzialmente a **0,30–0,42**, e includendo istruzioni più 4 KB di margine per batch, il nuovo A fattuale è stimato a **101–142 mila input**. Primo A/B completo: **750–791 mila input**. Sono proiezioni del materiale ricostruito, non token misurati; briefing reali più lunghi, rilievi numerosi o chiamate in volo possono ancora superare 800.000.

Una correzione locale con nuova verifica A/B completa, anche senza nuove ricerche, porta indicativamente a **962 mila–1,06 milioni input**: include B e attualità ai consumi osservati e una quota patch non misurata di 15–35 mila. **Il budget invariato non garantisce un recupero completo.** Non è stato aumentato. La latenza va rimisurata: A ora ha una dipendenza interna fra notizie e globali, mentre A/B restano indipendenti e concorrenti; l'obiettivo 10–15 minuti non è ancora validato da un nuovo giro reale.

Collaudo: **288 test TG positivi**, 31 integrazioni opzionali saltate nella suite base; **25 test mirati positivi** su Mongo temporaneo `127.0.0.1:27018`, database `conclavia_e2e_audit_budget`, nessuna scrittura operativa. Typecheck, lint e build Meeting con `.next-build-verify` verificati. Le regressioni coprono conservazione delle prove/score/target, schema degli URL equivalente, esiti globali mancanti o negativi, chiusura alterata, conservazione di B sul runner e stop budget senza reset. La qualità semantica delle nuove risposte LLM richiede una prova reale autorizzata: i mock non la certificano.

File interessati: `audit-context.ts`, `agents.ts` (solo A), `editorial.ts` (schema A), `evidence-cache.ts`, `verification-pair.ts`, `production-runner.ts`, `editorial-recovery.ts`; test e fixture privata, misuratore offline e documentazione. Modelli, effort, writer, selezione, criteri editoriali, Alex, renderer e programmazione **29 ottobre 06:45 Europe/Rome** invariati. Piano SHA `343f889ecf3b82956107393e2a962c37884d33c129ccea949cca3a4b7ebe2eed` verificato.
