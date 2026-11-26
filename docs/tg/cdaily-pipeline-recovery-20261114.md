# Conclavia Daily: verifica del recupero ordinario

Seguito tecnico: [contratto completo delle omissioni](cdaily-recovery-contract-v2-20261114.md). La correzione generale è integrata e verificata offline; il recupero reale richiede una nuova patch e due A/B, con una sola chiamata da autorizzare oltre le due residue. I risultati precedenti sotto restano conservati come evidenza del difetto.

## Esito conclusivo dopo l'autorizzazione dei cinque invii

**Rollout non attivato.** La prova ha seguito il fallback ordinario, eseguito nuovi A/B e inviato una sola patch. La risposta della patch, HTTP 200, viola il contratto del recupero: ripete l'identità dell'omissione meteo su due segmenti e non risolve l'omissione sanitaria. Il validatore l'ha respinta integralmente. Il blocco riguarda l'affidabilità della patch restituita, **non una nuova perdita introdotta dalla sintesi**.

Il copione conservato del 12 è la bozza compatta da **880 parole**, hash `34c200a55812b9ae1205f312807cc5280341cdb2b9bf51e9da0128af6ee327ed`, circa **5:55,90 stimati** al ritmo storico di Alex. Non esiste un copione finale recuperato e validato. Testo leggibile: `.tg-artifacts/daily-pipeline-recovery-20261114/lettura/copione-12-conservato-non-validato.txt`.

- **A dopo il fallback: positivo.**
- **B dopo il fallback: negativo**, per il confronto sanitario 138 milioni/oltre due miliardi e per l'estensione dell'allerta rossa a Liguria ed Emilia-Romagna secondo il dossier congelato. Questo secondo rilievo non è stato verificato su un testo corretto da A.
- **Una patch inviata:** restituisce `sentence_8` identica all'originale con l'identità meteo e `sentence_9` modificata con la stessa identità; nessuna modifica ai segmenti sanitari e nessuna risoluzione della relativa identità.
- **Patch non applicata.** Anche eliminando soltanto la riga identica, manca ancora l'informazione sanitaria: non è una risposta recuperabile tramite una mera normalizzazione locale del contenitore.
- **A/B finali non eseguiti:** non c'è un nuovo testo validamente corretto. Nessuna informazione recuperata è stata promossa nel copione conservato.

Il normale ciclo avrebbe tentato una seconda patch di formato. Il vincolo privato **senza retry** l'ha fermato prima dell'invio. La traccia in memoria conserva due richieste di patch registrate, ma **una sola chiamata provider per la patch**; nessun contatore è stato corretto o azzerato per nascondere quel passaggio.

Consuntivo dell'estensione: **tre invii effettivi su cinque**, 159.515 token input e 5.870 output, usage completo, nessun retry inviato. Due invii destinati agli A/B finali restano inutilizzati e non vengono riallocati a nuove generazioni. Costo aggiuntivo **stimato 0,424546 USD**, non fatturato. Cumulativo preservato: **29/31 invii**, 1.659.503 input, 73.278 output, **4,859911 USD stimati**. Riserve private 2 milioni input/150.000 output e limiti produttivi invariati.

Le richieste, le risposte native e i rilievi sono conservati. `patch-rejection-analysis.json` registra causa precisa e verifica del contratto; `live-consumption.json` contiene uso effettivo e stime separate. Nessuna modifica a prompt, writer, B, validatori o altri sorgenti produttivi durante questa prova. Nessuna approvazione, ricerca, voce, video o pubblicazione. La verifica Mongo conclusiva conferma i cinque job storici identici agli snapshot.

**Decisione sul prodotto:** la sintesi resta promettente e non viene scartata per l'omissione preesistente. In questa prova il recupero ordinario non completa il lavoro al primo tentativo; il risultato end-to-end necessario all'attivazione non è quindi dimostrato. Writer e B precedenti restano produttivi, con deduplicazione e controlli rigorosi già attivi. Il candidato rimane spento. Verifica conclusa: nessun altro esperimento o invio.

Le sezioni seguenti conservano la diagnosi offline e il piano precedenti all'autorizzazione; il consuntivo e la decisione correnti sono quelli sopra.

La lacuna sanitaria del 12 novembre è **preesistente**, non una perdita introdotta dalla sintesi. La valutazione produttiva deve riguardare writer → revisione → A/B → eventuale recupero/fallback → nuovi A/B. Un negativo recuperabile non è da solo una bocciatura della pianificazione. Questa precisazione aggiorna la lettura della [decisione precedente](cdaily-editorial-product-20261114.md), senza cambiare i verdetti registrati.

## Percorso effettivamente verificato offline

Riprodotto `produceTg` con copione privato del 12 da 877 parole, bozza conservata da 880, report reali A positivo/B negativo e orologio storico. Nessun report riscritto; rete e provider vietati. Il candidato è abilitato soltanto in una copia temporanea del sorgente, eliminata alla fine; produzione invariata.

Il confronto 138 milioni utilizzabili/oltre due miliardi aggiuntivi manca sia nel copione storico sia nel nuovo writer. B non segnala omissioni della revisione (`substantialOmissions` vuoto), ma presenta lo stesso tema in due forme: un rilievo autonomo di comprensione e una omissione strutturata del writer. Per questo `onlyWriterOmissions` è falso.

Il percorso ordinario, senza deroghe, è:

1. Riutilizza il negativo esistente soltanto sul suo hash.
2. Esegue il fallback alla bozza privata da **880 parole**, senza tornare allo storico da 944 e senza rigenerare il writer.
3. Invalida i giudizi del testo precedente e richiede **nuovi A/B sulla bozza**. B sul fallback confronta direttamente il dossier, senza `originalNarration` di una revisione ormai abbandonata.
4. Dopo quei giudizi, una lacuna locale recuperabile entra nella patch ordinaria, poi richiede A/B sul nuovo hash.

Il replay si è fermato esattamente al punto 3, prima di qualsiasi invio. Non ha sostituito quei giudizi mancanti con positivi simulati. Contatori, hash e tentativi conservati; zero patch inviate, zero media e nessuna approvazione.

## Inserimento unico e compatibilità

Il report reale produce **una sola identità strutturata di recupero**, legata a copione/evidenze e al servizio sanitario, con due punti autorizzati (`sentence_12`, `sentence_13`). Il rilievo autonomo non viene cancellato tramite somiglianza testuale: restano due rilievi locali, entrambi della stessa notizia, uno dei quali richiama il fatto già identificato.

Una prova strutturale con l'informazione restituita da B verifica che il binding accetti l'inserimento una volta nel punto autorizzato, lasciando identici tutti gli altri campi. Identità ripetuta su due inserimenti o impiegata in un'altra notizia respinte. Questa è una fixture del validatore: **non un copione corretto dal provider, né un nuovo positivo semantico**. Non viene salvata come variante editoriale pronta.

Il payload della patch esistente è stato costruito offline: contiene una sola richiesta strutturata di inserimento e mantiene il rilievo autonomo. Per sapere se il modello produrrà effettivamente una sola integrazione naturale e se B la giudicherà completa occorre la chiamata reale. Non si può prometterlo sulla sola base del binding o dei test del caso farmaci.

Le prove precedenti di integrazione restano pertinenti: patch di un fatto, nuovi A/B, fallback su perdita reale e conservazione del gate manuale. Sul codice produttivo non è stato cambiato nulla in questo seguito; modelli, prompt, classificazione dei verdetti e numero di fasi restano quelli esistenti.

## Evidenze editoriali riutilizzate

- **12:** 944→877 parole, A positivo e B negativo per un confronto già assente nello storico. Il fallback porta alla bozza nuova da 880, non annulla la strategia di pianificazione.
- **13:** 1.055→919 parole, circa 6:16 stimati, A/B positivi sul congelato; preservati confronto sanitario 2,36 miliardi/138 milioni, condizioni negoziali e stato provvisorio dei contratti. La notizia Gaza non si accorcia e Nvidia si allunga: nessuna quota uniforme.
- **14:** testo compatto già validato da 941 parole, circa 6:29 stimati, condizioni dei rinnovi, confronto farmaci/fondi e posizioni contrapposte preservati. È una prova del testo recuperato, non una nuova generazione o una dimostrazione autonoma della frequenza di successo del writer.
- I negativi reali sul 30% delle entrate permanenti, offerte ex Ilva vincolanti e condizioni dei rinnovi restano bloccati dal candidato B. Nessun indebolimento per ottenere il tempo desiderato.

Il problema scuole **3.788/3.778 del 13 è distinto**: l'estratto corretto non è presente nel dossier congelato qui usato. Il positivo A/B non certifica l'assenza di quel difetto storico rispetto alle evidenze recuperate successivamente. Non si aggiorna il dossier, non si corregge il job storico e non si attribuisce la lacuna alla nuova sintesi.

## Verifica minima ancora necessaria

Il recupero è tecnicamente previsto e i suoi vincoli sono verificati. **Il risultato completo sul caso reale non è ancora dimostrato.** Con il report attuale servono almeno **cinque nuovi invii privati**, non tre:

| Passaggio ordinario | Invii | Modello già configurato |
| --- | ---: | --- |
| A/B sulla bozza da 880 raggiunta dal fallback | 2 | A `gpt-5.4`, B `gpt-6.1-sol` |
| Una patch locale sui rilievi effettivamente restituiti | 1 | `gpt-5.4-mini` |
| A/B sul solo hash corretto | 2 | Come sopra |

Stima aggiuntiva **circa 0,80–1 USD**, usando l'estimatore del repository e l'uso già registrato delle coppie A/B. Non è un costo fatturato o un massimo monetario garantito. Nessun nuovo writer, revisore narrativo, ricerca, media o ciclo di ottimizzazione. Una sola patch, nessun retry e nessuna correzione ulteriore dopo la coppia finale. Se il flusso non può proseguire correttamente nei cinque invii, si ferma con quanto effettivamente ottenuto.

Il budget resta **26/26 esaurito**. Piano preparato ma non autorizzato: richieste cumulative 31; riserva privata input 2 milioni e output 150.000 invariati; budget produttivi invariati. Guard e diari preservati. In questo seguito: **zero invii provider e zero nuovi costi provider**.

Questi cinque invii verificano un recupero che sarebbe necessario anche al vecchio copione sottoposto allo stesso controllo rafforzato. Non sono cinque nuove chiamate fisse da aggiungere alla produzione ordinaria. L'invarianza economica non si dimostra confrontando il vecchio B con evidenze ridotte e quello corrente completo: occorre distinguere costo base, scoperta di difetti preesistenti e recuperi provocati da nuove perdite.

## Decisione sul prodotto

Le prove supportano una sintesi più selettiva senza imporre servizi uniformi. **Il miglioramento non viene scartato per il negativo preesistente del 12.** Rimane da verificare che il percorso ordinario completi proprio quel recupero con un'integrazione unica, A/B finali positivi e nessuna perdita nuova. Con il budget attuale non è lecito eseguire i cinque invii o dichiarare quel risultato già ottenuto.

Fino alla relativa autorizzazione, rollout non attivo. Se questa prova limitata riesce, il criterio di adozione è la pipeline completa: riutilizzare le evidenze del 13/14, verificare contenuto e costo effettivi del recupero, quindi attivare writer e B dalla prima edizione futura non ancora prodotta, con fallback e approvazione manuale invariati. Nessun nuovo prompt o altra generazione esplorativa.

Artefatti: `.tg-artifacts/daily-pipeline-recovery-20261114/`, con replay della funzione produttiva, vincoli di inserimento, payload costruiti senza invio, impronte dei diari e piano minimo. Gli esiti e i consumi precedenti non sono stati alterati.
