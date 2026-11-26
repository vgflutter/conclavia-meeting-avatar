# Evidenze e sintesi numerica — intervento e prova del 13 novembre

**Decisione:** integrata la correzione del contesto delle evidenze nell'arricchimento già esistente; **non adottata** la variante stilistica. Il job del 13 resta intatto e richiede la correzione del dato scuole prima dell'approvazione. Nessun audio/video generato o rigenerato e nessuna pubblicazione.

## 1. Causa del dato scuole perso

La [nota originale di Palazzo Chigi](https://www.governo.it/it/articolo/riunione-del-comitato-interministeriale-la-sicurezza-della-repubblica/33098) comunicava provvisoriamente **3.778 scuole**. La pagina ANSA citata dalla run ha **3.788 nel titolo** e **3.778 nel corpo**. Il copione usa 3.788.

La ricostruzione degli artefatti effettivi individua la catena:

1. Il catalogo raccolto contiene **1.247 fonti**, compresa la nota Governo.it, ID `0e4e23489082f62bb6b0`, pubblicata il 12 novembre alle 16:39:47 UTC.
2. La presentazione al selettore include **954 fonti**. La nota è registrata `not-presented-budget / context-byte-limit`. Nello stesso gruppo è invece presentato un album fotografico governativo più recente, con uguale titolo ma senza il conteggio. Non sono lo stesso documento e la data dell'album non rettifica i dati della nota.
3. L'arricchimento riceveva soltanto quel sottoinsieme, non tutte le fonti raccolte. Riapplicava inoltre un prefisso di **550 caratteri**: nel testo RSS già acquisito della nota, il 3.778 compare dopo il carattere **825**. Anche reinserire solo l'ID senza il passaggio completo sarebbe stato insufficiente.
4. Il dossier consolidato conserva le fonti citate dalle candidate e quelle ammesse dalla corroborazione. La nota non viene recuperata; il fatto proposto continua a contenere 3.788.
5. Le richieste realmente inviate a writer, A e B non contengono né 3.778 né l'URL della nota. A riceve il dossier della notizia e le proprie evidenze live, non tutto il catalogo di selezione; la sua ricerca non ha recuperato quel documento. Ha approvato un dato non corretto rispetto alla nota originale.
6. B confronta la narrazione con la bozza e giudica comprensibilità/imparzialità/conservazione: non svolge una seconda ricerca fattuale. Il numero errato era già nella bozza e nel dossier condiviso.

Questo identifica una perdita concreta nel trasporto e un mancato riscontro di A. Non attribuisce motivazioni interne ai modelli, né prova che ogni futuro errore fattuale sia eliminato.

## 2. Correzione generale integrata

Il selettore conserva **esattamente** istruzioni, schema, catalogo presentato, ordinamento e chiamata. La sua richiesta del 13 ricostruita dal codice attuale coincide con quella archiviata.

L'arricchimento esistente ora riceve il catalogo completo già raccolto, conservando gli handle del selettore e aggiungendo quelli mancanti. Per questa chiamata viene trasmesso l'intero estratto RSS disponibile, senza il secondo taglio a 550 caratteri. Un estratto RSS resta potenzialmente incompleto: il sistema non dichiara di aver letto il corpo integrale dell'articolo.

Solo i riferimenti effettivamente utilizzati dall'arricchimento entrano nel dossier della candidata, con URL, contenuto, data originale e origine. Non si passano indiscriminatamente tutte le notizie al writer e non si sceglie una nuova scaletta. I fatti iniziali restano proposte; l'arricchimento può esporre il conflitto e aggiungere riferimenti, mentre ricerca, corroborazione, writer e A conservano i loro ruoli.

Nessuna priorità automatica per fonti ufficiali, testi lunghi o aggiornamenti successivi: vengono conservate le prove perché i componenti esistenti valutino cronologia, perimetro e conflitti. Il contenuto dell'album più recente resta accessibile insieme alla nota. Un test separato conserva anche un aggiornamento indipendente successivo su una popolazione diversa, senza sommare i conteggi o scegliere un vincitore tramite codice.

Per cataloghi oltre il limite enum del selettore, il formato di risposta dell'arricchimento mantiene gli stessi handle stringa attraverso un pattern. Ogni handle viene comunque risolto e validato localmente contro il registro effettivo: un ID inventato blocca e non viene scartato silenziosamente. Non cambiano forma dei fatti, modelli, massimo di output, numero di chiamate o guard dei consumi.

È aggiornata l'identità del contesto nella cache degli snapshot, così da non confondere la vecchia preparazione con quella nuova. Nessun giudizio o timestamp storico viene rinnovato. Legacy, selezione delle notizie, priorità, corroborazione e istruzioni writer/A/B restano invariati.

File produttivi: `sources.ts`, `selection-request.ts`, `agents.ts` e `selection-snapshot.ts` in `src/lib/tg/`.

## 3. Replay reale delle evidenze

È stato riutilizzato il selettore congelato del 13, senza una chiamata di selezione. L'adattatore produttivo ha eseguito **una chiamata reale all'arricchimento** con il nuovo contesto.

- Le **16 candidate** sono conservate, insieme a identità, ordine, punteggi e testi dei fatti originali.
- La nota 3.778 viene effettivamente citata e registrata nelle fonti della notizia.
- L'incertezza prodotta segnala esplicitamente che il comunicato indica provvisoriamente 3.778, contro 3.788 riportato dalle agenzie. Il programma non ha sostituito automaticamente un numero con l'altro.
- Il passaggio di 3.778 arriva ai contesti writer e A nei test dell'adattatore; originale e date restano riconoscibili.

Una seconda chiamata reale ha sottoposto ad A il **vecchio copione invariato** con queste evidenze recuperate, allo stesso orologio storico e con le stesse istruzioni. A segnala 3.788 come `unsupported` in `sentence_3`, `context_0` e `description`. I riferimenti di questi tre rilievi sono pertinenti ai rispettivi target.

**Limite esplicito:** la risposta completa di A non è validabile. Contiene citazioni non pertinenti nei campi di freschezza della manovra e dell'accordo sul lavoro. Il validatore le ha respinte; non è stata prodotta una ricevuta A completa accettata né corretta la risposta del modello. Il segnale fattuale sulle scuole è reale, ma non viene presentato come un collaudo integrale A riuscito. Dettaglio in `evidence-A-partial-analysis.json`.

Queste due chiamate sono prove private di trasporto e controllo su materiale congelato, non nuova corroborazione pubblicabile o riproduzione completa del TG. Non sono stati chiamati writer, voce o renderer per rifare l'edizione.

L'input dell'arricchimento passa da **85.995** token nella run originaria a **102.758** nel replay, circa **+19,5% per quella chiamata**. Non è una stima dell'aumento dell'intera edizione. I limiti cumulativi esistenti rimangono invariati: un budget esaurito deve fermare il lavoro, non autorizza un taglio nascosto delle prove o un aumento del tetto.

## 4. Esperimento stilistico isolato

Unica sostituzione sperimentata, mai applicata al file produttivo:

> Conserva le cifre essenziali per comprendere la notizia, comprese soglie, condizioni e confronti determinanti. Quando più numeri accessori appesantiscono il parlato, puoi sintetizzarli o ometterli, purché il messaggio rimanga preciso e completo. Preferisci spiegare il significato dei dati anziché elencarli.

Questa frase sostituisce soltanto «Non sostituire cifre concrete con espressioni generiche». Writer, altre istruzioni, modello, parametri, schema, blocchi sui metadati, A/B e fallback restano invariati. La correzione dell'arricchimento è separata: le richieste stilistiche usano esclusivamente i dossier congelati precedenti alla correzione.

Sono state riusate quattro revisioni di controllo già pagate: quelle dell'8, 10 e 12 dal precedente esperimento e la revisione effettiva del 13. Le quattro richieste di controllo coincidono interamente con quelle ricostruite dal codice produttivo attuale. Sono state generate soltanto le quattro varianti, poi nuovi A/B sul loro hash. B confronta ciascuna variante con lo stesso copione originale congelato, non con un altro writer appena generato.

| Edizione | Controllo attuale | Variante | A variante | B variante |
| --- | ---: | ---: | --- | --- |
| 8 novembre | 737 parole | 732 | Positivo | Positivo, zero omissioni |
| 10 novembre | 958 | 958 | Positivo | Positivo, zero omissioni |
| 12 novembre | 932 | 938 | **Inconclusivo: HTTP 520** | Positivo, zero omissioni |
| 13 novembre | 1.055 | 1.033 | Positivo sul dossier congelato | Positivo, zero omissioni |

Il tentativo A del 12 è conservato e non è stato ripetuto. Sono stati completati gli altri controlli indipendenti previsti. Il materiale del 13 contiene ancora l'errore scuole originale: il suo A positivo in questo esperimento **non corregge o assolve quel dato**. La verifica contro la nota recuperata è descritta separatamente sopra. Le verifiche storiche non attestano freschezza odierna o pubblicabilità.

Il controllo negativo ha sostituito 2,4 miliardi/138 milioni con un'indicazione generica sulle risorse vincolate nel testo del 10. B l'ha respinto, richiedendo il confronto concreto: la protezione delle cifre essenziali non è stata allentata.

### Miglioramenti osservati e limiti

**Istat, 12 novembre.** Il controllo ripeteva lo 0,6% per 2027 e 2025; la variante scrive:

> L’economia italiana crescerà dello 0,9 per cento nel 2026 e rallenterà allo 0,6 per cento nel 2027, tornando al ritmo del 2025.

Evita una ripetizione e conserva il confronto: il ritmo del 2025 è quello appena indicato per il 2027. Inflazione e industria rimangono però nel servizio con gli stessi valori; il carico complessivo migliora poco. Il giudizio è sul testo e B, non su un audio nuovo; A del 12 resta inconclusivo.

**Ex Ilva, 10 novembre.** Il confronto resta esatto e viene esplicitato:

> un massimo di 8.622 dipendenti diretti, contro gli attuali 4.450: quasi il doppio.

È una relazione fedele fra valori dello stesso indicatore, mantenendo la natura di richiesta e il limite massimo. A/B positivi. Non è una somma inventata né una variazione già realizzata.

**Manovra, 10 novembre.** Restano circa 30% di entrate permanenti e il confronto centrale **2,4 miliardi / 138 milioni**, insieme a anticipi, entrate future, assunzioni e disegno di legge ancora in esame. Non si perde la comprensione per togliere cifre.

**Scuole, 13 novembre.** Rimangono tutti e tre i numeri iniziali 3.788, 77 e 36. La variante sposta l'attribuzione in una frase successiva, ma non scioglie l'enumerazione. Reintroduce inoltre «task force» al posto della spiegazione più quotidiana della revisione produttiva.

**Sanità, 13 novembre.** Rimangono 2,36 miliardi, 380 milioni, 300 milioni e 138 milioni, con anni e condizioni corretti nel dossier congelato. Il passaggio sulla disponibilità regionale è più diretto, ma l'elenco non viene sintetizzato.

Gasolio, soglie energetiche, vittime/persone coinvolte, termini contrattuali e condizioni restano conservati. In particolare la variante mantiene sei mesi/entro un mese nel servizio lavoro del 12 e almeno sei mesi/trenta giorni/firma futura nel 13, senza la perdita emersa nel precedente esperimento writer+revisore.

**Decisione stilistica: non adottare.** La conservazione è migliore della precedente prova ampia, ma i benefici sono puntuali e non risolvono i due casi che hanno motivato l'incarico. Non bastano 22 parole in meno sul 13 o tre A positivi. Anche risolvendo il solo errore HTTP, il risultato editoriale disponibile non dimostra il beneficio convincente richiesto.

Il confronto di **tutti i 32 servizi**, con numeri conservati, sintesi/eliminazioni, ragioni e valutazione testuale, più entrambi i testi integrali di ogni servizio, è in [comparison.md](../../.tg-artifacts/isolated-numeric-revision-20261113/comparison.md). Non è stato generato né ascoltato audio nuovo: la naturalezza effettiva della resa vocale non è stata misurata.

## 5. Verifiche, attivazione e conservazione

- **62 test pertinenti superati**, zero fallimenti: acquisizione/contesto delle evidenze, arricchimento, riferimenti oltre il vecchio limite, catalogo, snapshot, A, revisione/fallback e stacchi.
- Quattro nuovi test verificano la nota reale oltre il vecchio prefisso, il passaggio fino a writer/A, aggiornamenti successivi di diversa origine/perimetro, cataloghi oltre l'enum e rifiuto di handle inventati.
- La prima esecuzione ha esposto un'aspettativa obsoleta in `audit-context.test.ts`: pretendeva `facts`, mentre il contratto già operativo usa `proposedFacts`. Aggiornata l'aspettativa conservando tutti i fatti e metadati; nessun cambiamento al comportamento o alle istruzioni A/B. Il log iniziale è conservato.
- Typecheck superato; lint senza errori, un warning preesistente in `workflow-stop-review.test.ts`.
- Il produttore Mac carica il TypeScript da `/Users/vins/work/conclavia-meeting-avatar` a ogni processo. I tre LaunchAgent sono caricati, database connesso, prossimo avvio **14 novembre 2026 alle 06:45 Europe/Rome**, equivalente a Europe/Zurich in questa data. Non servono build/deploy/riavvii di Next o della Redazione per usare la correzione nel generatore.
- Nessuna modifica a scheduler, modelli, budget, numero di chiamate, selezione, scaletta, corroborazione, policy narrative produttive o A/B. Nessuna nuova componente autonoma. Approvazione manuale e assenza di upload/pubblicazione automatica conservate. Gli stacchi obbligatori restano invariati.
- Job del 13 ancora `needs_review`, `updatedAt` invariato a `2026-11-13T06:11:47.031Z`; hash del copione `219481354c3bb16aa73460a5a7de7320d36b6198fc43a28c403239495964a8c1`. MP4, MP3, VTT e manifest coincidono per dimensioni e SHA-256 con il database. Fonti congelate delle quattro edizioni preservate.

**Prima dell'approvazione del 13:** il dato 3.788 rimane nel parlato, nella descrizione e nel cartello. Va corretto rispetto alla nota 3.778, con «dato provvisorio» o un arrotondamento fedele quando opportuno. Gli A/B/media originari non certificano una correzione successiva. In questo incarico non è stata effettuata alcuna riparazione o rigenerazione retroattiva, come richiesto.

## Consumi e riproducibilità

**15 tentativi su 15 autorizzati:** 4 revisioni, 8 tentativi A/B, 1 B negativo, 1 arricchimento reale e 1 A con evidenze recuperate. Il selettore del replay è simulato tramite la risposta congelata: non è una sedicesima chiamata. Nessun retry a pagamento. Le quattro revisioni di controllo sono state riusate senza nuovo invio.

Usage disponibile per 14 richieste: **524.918 token in ingresso, 35.327 in uscita**. Costo stimato dal calcolatore esistente **1,759176 USD per l'usage noto**, non fattura. Il tentativo HTTP 520 non riporta usage e il suo eventuale addebito rimane sconosciuto: non viene dichiarato gratuito o incluso in una cifra totale certa. Prima richiesta 07:58:15 UTC, ultima risposta 08:14:22 UTC, circa 16 minuti comprendendo il lavoro fra le fasi; non è un tempo di produzione del TG.

Evidenze private in `.tg-artifacts/isolated-numeric-revision-20261113/`: manifest/differenza di frase, richieste e risposte, controlli riusati, A/B, controllo negativo, replay reale delle evidenze, analisi della risposta A non valida, confronti completi, usage, preservazione degli archivi e stato Mac. I ricevuti esiti inconclusivi non sono trasformati in positivi.
