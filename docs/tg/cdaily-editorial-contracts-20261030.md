# Responsabilità editoriali e coerenza — 30 ottobre 2026

Intervento circoscritto su proiezioni dei payload, istruzioni, classificazione e chiave della cache B già esistenti. Nessuna nuova fase, chiamata, verifica, stato, fallback o ciclo. Modelli, effort, budget, selezione, renderer, conferme manuali e orario 06:45 invariati.

## Cause dimostrate, non ipotizzate

1. **Due versioni dei fatti nel payload del writer.** Nel 30 ottobre, il titolo e i `facts` proposti dal selettore descrivono come offerte operazioni diverse; il brief recuperato distingue correttamente offerte e fusione, ma contiene anche una generica etichetta positiva per la formulazione imprecisa. Il writer distingue le operazioni nel parlato e riprende la proposta imprecisa in titolo, descrizione e cartello. Il dato di ingresso non è quindi una formulazione certificata frase per frase: un sì sul fatto centrale non rende corretta ogni sintesi.
2. **Sovrapposizione dei ruoli di B.** B riceve l'intera policy del writer, gli accessori e i fatti ancora proposti dal selettore. Nei tre output reali del 29 contesta anche la mancanza di supporto documentale; nel secondo del 30 inventa una premessa relativa a un «terremoto», assente dal copione, pur citando vere frasi della chiusura. Il primo B dello stesso job giudica invece quella chiusura soltanto stilisticamente migliorabile. I riferimenti testuali validi non dimostrano da soli che una critica semantica sia giusta.
3. **Classificazione troppo fiduciosa nella severity.** Il contratto compatto accetta `blocking` anche per `informationValue` o ritmo; l'adattatore lo trasforma in veto e marca fallite tutte e quattro le dimensioni qualitative. Il 29 contiene proprio un `informationValue` bloccante. Mancanza di utilità e falsità sono responsabilità diverse.
4. **Patch priva del testo corrente di contesto.** La richiesta reale del 30 per il refuso nel titolo include soltanto quel campo e il dossier, non il parlato corrente che distingue già correttamente le operazioni. La patch corregge esclusivamente il cognome; non introduce gli errori negli accessori, che erano presenti prima.
5. **Limite reale del giudizio A.** Il primo A giudica positivi descrizione, cartello e titolo sul bilancio delle vittime; il secondo A contesta quegli stessi testi, rimasti identici. Non è un errore di indice o una patch collaterale: è un'omissione del primo giudizio fattuale. Nessun controllo locale di schema o URL può dimostrare da solo l'implicazione semantica fra fonte e affermazione.
6. **Identità della cache B più ampia del suo lavoro.** La chiave del risultato includeva il dossier web di A pur non essendo parte della lettura narrativa di B. Il riuso positivo già funzionava in diversi casi; la chiave ora coincide con l'impronta della verifica B, senza dipendere anche da quel materiale estraneo.

Le prove del 30 sono nella fixture `tests/tg/fixtures/editorial-contracts-20261030.json`, catturata in sola lettura dal job `6ae42ef23a80c1de325ac39c` e dai sei scambi effettivi con writer/A/B/patch. Gli schemi di trasporto ripetuti e il catalogo operativo non pertinente sono omessi dalla fixture; percorsi, hash e dimensioni originali sono conservati. Le istruzioni, i materiali editoriali e gli output non sono riscritti. Sono riusate anche le fixture del 29 su patch/riferimenti e trasporti/cartello; i test del dossier coprono il caso reale a otto notizie e 54 target.

## Modifiche adottate

- **Writer e patch:** `writingEvidence` distingue `proposedHeadline/proposedFacts` dal brief corroborato, senza perdere fatti, fonti o qualificazioni e senza cambiare la ricerca persistita. La policy condivisa prescrive parlato prima, accessori derivati dallo stesso resoconto; confronto di azione/soggetto/oggetto, numeri, cronologia e incertezze. Un'etichetta positiva generica non prevale sulle concrete qualificazioni delle prove.
- **A:** istruzioni più specifiche sul testo realmente contestato, evidenze pertinenti, formulazioni prudenti e confronto fra ogni accessorio e il parlato. Raccogliere insieme tutti i target coinvolti. Copertura e requisiti delle citazioni invariati; la chiave della risposta viene versionata per non riusare un giudizio del precedente contratto come se fosse quello nuovo.
- **B:** rimossi istruzioni da writer, proposte fattuali e accessori dal suo input. Legge tutte le frasi con score, identità registrata e ID ordinati delle notizie; non riceve il verdetto A. `comprehension/impartiality` descrivono i problemi sostanziali; le altre categorie diventano consigli, anche se il modello le etichetta impropriamente `blocking`. Un'omissione o una ripetizione che alteri davvero la comprensione deve essere spiegata come tale. Per le contraddizioni deve citare tutte le premesse reali. Nessuna esenzione automatica per la chiusura: un vero conflitto sostanziale resta bloccante.
- **Report B:** eliminata la moltiplicazione di un singolo rilievo in quattro valutazioni qualitative negative. I riferimenti inesistenti/non univoci continuano a non autorizzare modifiche né a produrre un'approvazione. I rapporti legacy non vengono rietichettati automaticamente.
- **Patch:** aggiunto soltanto il contesto corrente pertinente in `readOnlyContext`, escluso dai target modificabili. Nel caso della sintesi globale serve la vista delle notizie coinvolte; nessun nuovo permesso di cambiare campi. Hash, atomicità, limiti e validazioni esistenti restano attivi.
- **Runner/cache:** B usa l'impronta esistente di testo/fonti/policy e modello; il dossier web di A non viene aggiunto nuovamente alla chiave. Il motore di stati e correzioni non è modificato.

## Misure offline sullo stesso materiale

Dimensioni UTF-8 delle sole istruzioni + input, **non token fatturati né costi reali**:

| Componente | Prima | Dopo | Nota |
| --- | ---: | ---: | --- |
| Writer | 92.752 byte | 93.485 byte | +733; istruzioni e nomi più espliciti, stessi fatti e fonti |
| A | 113.062 byte | 113.907 byte | +845; tutti i 42 target reali del 30 preservati |
| B | 23.992 byte | 12.399 byte | −48,3%; rimossi incarico da writer e materiale concorrente |
| Patch sui quattro campi contestati | — | +5.202 byte di contesto non modificabile | Non confrontabile direttamente con la vecchia patch, che correggeva un solo refuso |

Il numero di chiamate resta una per writer, una A e una B per passaggio, una patch quando necessaria e nuovi A/B sul nuovo hash entro i limiti esistenti. Due invocazioni A identiche usano una sola risposta conservata nel test; rinnovare solo le prove A non ripete un B positivo ancora valido. Nessuna riduzione del numero di passaggi garantita: dipende dai rilievi effettivi. La misura precedente 6:12 / circa 1,31 USD **non è stata rieseguita** e non viene presentata come risultato di questa modifica.

## Regressioni ed esito

58 test pertinenti superati: nuovi test dei contratti reali, narrativa, B, patch del 29, risoluzione dei dettagli, payload A e dossier. Typecheck e lint dei file interessati superati. Tutti i provider sono simulati; nessuna chiamata a pagamento o nuova edizione.

I test riproducono risposte negative reali, non soltanto giudizi finali perfetti: quattro errori A restano bloccanti; citazioni mancanti/non pertinenti restano insufficienti; un rilievo B con frase inesistente non consente una patch vicina; l'errore editoriale locale viene corretto in quattro campi lasciando intatto tutto il parlato. Dopo la patch i vecchi A/B non approvano il nuovo hash. Il writer continua a salvare la bozza prima delle verifiche e il blocco non la cancella.

**Limite residuo esplicito:** rimandando al nuovo adattatore il vecchio falso positivo semantico del 30, questo resta negativo. Non viene convertito in approvazione per una regola su nomi o formule testuali. Il nuovo input e le istruzioni eliminano cause di confusione, ma l'efficacia sul giudizio reale successivo non è dimostrabile senza eseguirlo. Anche A può ancora mancare una discrepanza alla prima lettura. Nessun nuovo revisore viene aggiunto per promettere il contrario.

Il job produttivo del 30 è stato solo letto: stato `blocked`, tentativi 2, correzioni applicate 1 al momento della cattura. La bozza resta disponibile. Il runner con i rapporti storici si ferma ancora sul rilievo globale di B senza consumare altri giri: non è stato rilanciato, sbloccato manualmente o approvato. Nessun media o pubblicazione.

**Verdetto:** adottate le correzioni di responsabilità/payload/classificazione/cache, verificate offline su più esecuzioni. Miglioramento semantico in produzione ancora da osservare; nessuna dichiarazione di soluzione definitiva basata sui test.

## Completamento reale successivo — 30 ottobre, 09:13 Europe/Rome

Su successiva richiesta esplicita è stato corretto soltanto il vincolo orario: la finestra resta obbligatoria per nuove edizioni, mentre completamento, conferma e media di un job iniziato possono proseguire nella stessa giornata. Restano attualità, scadenze private, budget, lease e gate di pubblicazione. Venti test mirati, typecheck e lint superati; nessuna modifica alla programmazione.

Il medesimo job `6ae42ef23a80c1de325ac39c` è stato ripreso tramite `daily-agent run --resume-editorial --editorial-patch=…`, senza nuova raccolta, selezione o writer. Una patch assistita, validata atomicamente, corregge MPS/accessori, rettifica spagnola e «due italiane disperse» e integra contesto dal dossier: 666 parole, fonti, ordine e score conservati. A/B reali positivi sullo stesso hash `0e872808f7626a987a240d09d72275f8b17aa52591a5805de8090bbd3a4ec3f2`; stato `editorial_ready`, nessun rilievo bloccante. B conserva due consigli non bloccanti sulla pesantezza di un periodo e sulla ripetizione nel blocco Ilva.

Ripresa: 68,798 secondi; otto chiamate (sei aggiornamenti delle prove scadute, A e B), 151.498 input inclusi 22.400 cached, 11.147 output, dodici invocazioni web. Stima incrementale standard del journal: 0,39345925 USD, non fattura. Artefatti privati: `.tg-artifacts/6ae42ef23a80c1de325ac39c/narration.txt` e `completion-result.json`.

**Impedimento residuo effettivamente verificato:** tentativi worker 3/3, correzioni editoriali 2/3. `createManualTextApproval` rifiuta la conferma con «Tentativi tecnici esauriti»; anche il claim successivo non è consentito. L’editoriale è verificato e consultabile, ma i media non sono accodabili tramite il gate ordinario entro questi contatori. Nessun reset, aumento del limite, conferma manuale simulata, media o pubblicazione è stato effettuato. Non presentare `editorial_ready` come prova che il successivo avvio multimediale sia già consentito.

### Correzione successiva del passaggio ai media, richiesta esplicitamente

Rimosso il controllo dei tentativi dal pulsante e dalla conferma manuale. Il claim riconosce il primo passaggio esplicitamente approvato: acquisisce lease e stato `voicing` con CAS, senza modificare `attempts`; lo sweep dei tentativi esauriti avviene dopo il claim. Un claim concorrente o la scadenza successiva del lease non autorizzano un quarto retry tecnico. Il percorso media e la revisione video riutilizzano A/B del pacchetto esatto valido al momento della conferma, senza modificarne i timestamp né ripetere l’editoriale. Il gate di pubblicazione resta basato sulle condizioni correnti.

Verifiche offline: 27 test mirati positivi, inclusi cinque test con MongoDB temporaneo su 27018 (mai sul database reale), typecheck e lint. Provider simulati, zero chiamate a pagamento. Il job reale resta invariato a revisione 20, tentativi 3 e correzioni 2, senza conferma o media.

Verifica reale della UI: il server 3107 serve una vecchia build priva del modulo di conferma; la UI aggiornata è disponibile su `http://127.0.0.1:3000/podcast/tg/redazione?job=6ae42ef23a80c1de325ac39c`. Non è stata spuntata né inviata la conferma. **Resta un vincolo distinto:** le prove di attualità originali scadono fra le 09:17:17 e le 09:17:29 Europe/Rome. Alle 09:32 il server rifiuta la conferma per attualità, non per il contatore. Nessun rinnovo a pagamento o allentamento di questa regola, esclusi dall’incarico. Diagnostica: artefatto privato `approval-media-preflight.json`.

### Correzione semantica successiva del gate temporale

Su ulteriore richiesta esplicita, la conferma e il percorso media distinguono validità del giudizio già completato e riuso temporale delle prove per una nuova verifica. Il controllo condiviso nel modulo `review` ricalcola i controlli esistenti ai rispettivi istanti originali di A e B, verificando hash, completezza, contesto, assenza di rilievi bloccanti e prove valide allora. Nessun timestamp è modificato. I controlli correnti usati durante nuovi A/B e prima della pubblicazione restano invariati; non viene dichiarata fresca una ricevuta scaduta. La Redazione usa il medesimo esito server come proiezione di sola lettura, non persistita nel job.

29 test mirati positivi (inclusi sei sul MongoDB temporaneo), typecheck e lint. Riprodotti A/B alle 09:12 con conferma successiva alle 09:17, modifiche al testo, A/B incompleti, contraddizioni documentate, prove già scadute all’istante del giudizio, nuova verifica con prove scadute, claim concorrenti e blocco della distribuzione. Nessuna nuova chiamata provider.

Alle 09:43 Europe/Rome il gate reale del job del 30 è positivo anche con l’archivio pubblicato effettivo: stato `editorial_ready`, revisione 20, tentativi 3, correzioni 2 e hash invariati. A delle 09:12:29 e B delle 09:12:30 conservati. Il pulsante reale si è abilitato compilando soltanto i campi locali di prova; modulo poi svuotato, nessuna conferma inviata. Nessun audio/video o pubblicazione avviati; diario fermo a 24 chiamate preesistenti. Diagnostica privata aggiornata: `approval-time-semantics-check.json`.

### Recupero locale e durata — 1° novembre 2026

Caso reale `6ae6d2193a80c1de325ac3b6`, conservato come fixture di sola lettura. I due rilievi erano del validatore locale di attualità: il provider A aveva restituito tutti i target supportati e `new/current` per entrambe le storie. Il classificatore leggeva soltanto questi stati, quindi ricadeva sul blocco globale senza utilizzare le tre correzioni disponibili.

Modifiche circoscritte:

- Il controllo esistente risolve anche gli URL **esplicitamente citati** da A sugli originali già ammessi e associati alla stessa storia. Non prende automaticamente tutte le fonti del dossier e non cambia le date. Sul caso Bosnia questo riconosce l’ANSA del 31 ottobre alle 19:19, già citata come URL ma omessa dagli ID; rimangono obbligatorie pertinenza, indipendenza, data e associazione alla storia. URL non citato, altra storia, stessa agenzia o pubblicazione scaduta continuano a non bastare.
- Il classificatore assegna i rilievi temporali con ID riconosciuto alla singola storia, anche se il modello aveva etichettato il fatto `new/current`. Il recupero esistente può quindi usare una riserva corroborata o escludere la notizia. Un’anomalia temporale non attribuibile resta globale, anche insieme a un errore locale. Nessun nuovo stato, controllo o giro.
- Il writer corrente ha un centro di circa 700 parole totali e riferimento 650–720, coerente con Alex intorno a 140 parole/minuto. Rimossa l’indicazione duplicata più bassa nel payload. Nel job reale erano state richieste 612 parole di corpo, ma il modello ne aveva restituite 359, più 38 di apertura/chiusura; 3.577 output token su 20.000 disponibili e risposta completa escludono un troncamento tecnico. Il profilo non ha un minimo meccanico di parole e B aveva approvato la comprensibilità: nessun completamento veniva attivato dalla sola brevità. Non si introduce ora un contaparole bloccante o un nuovo giro automatico per allungare il testo; l’effetto narrativo delle istruzioni aggiornate richiede una futura verifica reale.

Nel dossier reale non c’erano riserve già corroborate. Polonia/manovra e altre candidate erano state respinte: non vengono promosse artificialmente. Il controllo corretto della stessa risposta A lascia soltanto la notizia di Roma fuori finestra; le altre sette rimangono disponibili. Le prove non vengono rietichettate come fresche e il job operativo non viene ripreso o approvato da questa regressione.

Verifiche: 56 test pertinenti positivi, uno MongoDB saltato perché richiede l’istanza temporanea; altri quattro test del catalogo a due livelli positivi; typecheck e lint positivi. La regressione usa le risposte negative reali, prova la risoluzione locale delle citazioni e l’esclusione mirata, poi esercita hash/gate con verificatori esplicitamente simulati. **Non è una nuova approvazione A/B reale né una dimostrazione di una puntata di cinque minuti.** Riprodotto anche un ultimo A negativo: bozza conservata, nessuna approvazione al limite. Zero chiamate API, zero nuova edizione, nessun cambio a budget, selezione, catalogo, calendario o media.
