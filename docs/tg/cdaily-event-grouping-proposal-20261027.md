# Conclavia Daily proposta di selezione per eventi

Il raggruppamento prima del taglio può migliorare la copertura e rendere visibili i riscontri dello stesso evento. **Non basta però a ridurre il payload:** nel confronto offline, aggiungere gruppi mantenendo la rappresentazione attuale aumenta i byte del 3,64%. Una tabella reversibile, con gruppi e tutti i dati attualmente inviati, li riduce del **17,03%**. Eliminare estratti produce ulteriori risparmi, ma può nascondere sviluppi o qualificazioni fondamentali.

La proposta è un indice locale di eventi, con sviluppi distinti e riferimenti agli articoli originali, seguito dall'attuale selettore. Nessun nuovo revisore, framework o passaggio LLM. **Nessuna implementazione nella pipeline in questa analisi.**

## Catalogo e confronto offline

Usato lo snapshot da **480 articoli**, 21 origini dichiarate, della [validazione reale del 27 ottobre](cdaily-real-validation-20261027.md). I 988 articoli disponibili dopo la seconda acquisizione sono documentati nei contatori, ma il loro contenuto completo non è in questo snapshot: non posso contare gli eventi dei restanti 508. Anche il catalogo del primo timeout non era stato archiviato.

Due confronti locali, senza rete, modelli o nuove dipendenze:

| Metodo | Risultato | Significato |
| --- | --- | --- |
| Somiglianza lessicale TF-IDF, soglia 0,36, collegamento completo e intervallo massimo 36 ore | 449 gruppi, di cui 25 multipli con 56 articoli | Recupera poche corrispondenze e contiene errori. |
| Riferimento ragionato sugli estratti archiviati | **340 gruppi di lavoro: 46 famiglie con 186 articoli, più 294 singleton provvisori** | Famiglie di evento/episodio; alcune contengono più sviluppi o contesto. |

I **140 articoli oltre il primo delle 46 famiglie non sono 140 duplicati eliminabili**. Per esempio, udienza e facoltà di non rispondere appartengono allo stesso procedimento, ma sono sviluppi distinti. I 294 singleton non sono certificati come eventi tutti diversi: possono esserci ulteriori accorpamenti. Il numero 340 è una classificazione esplorativa riproducibile, non una stima statistica del numero vero di eventi né un risultato di un algoritmo pronto per produzione.

Il prototipo lessicale usa titolo ed estratto, normalizzazione HTML/accenti, pesi TF-IDF, almeno due parole comuni nel titolo e similarità minima fra **tutte** le coppie di un gruppo. Non impiega embedding o traduzioni automatiche. Cambiare soltanto la soglia non risolve i problemi:

| Soglia | Gruppi | Articoli in gruppi multipli | Coppie proposte non coincidenti con il riferimento esplorativo |
| --- | ---: | ---: | ---: |
| 0,28 | 419 | 107 | 13 su 78 |
| 0,36 | 449 | 56 | 3 su 37 |
| 0,44 | 466 | 27 | 2 su 15 |
| 0,52 | 472 | 15 | 2 su 9 |

Il riferimento è stato annotato sullo stesso catalogo: queste cifre descrivono il confronto, **non** una precisione o un richiamo generalizzabili. Le famiglie ampie non sono etichette di equivalenza fattuale.

Esempi controllati leggendo gli estratti, senza rivalidare le notizie sul web:

| Caso del catalogo | Decisione ragionevole |
| --- | --- |
| Sassuolo–Lazio e Roma–Cagliari | Separare: il prototipo le unisce per il template «orario, probabili formazioni». L'errore rimane anche a soglie alte. |
| Previsioni meteo e oroscopo del 27 | Separare: data e parola «previsioni» non identificano un evento. |
| Siher, udienza e scelta di non rispondere | Stesso procedimento; mantenere distinti richiesta cautelare, avvio dell'udienza e comportamento dell'indagato. |
| Auto sulla folla vicino Hannover | Stesso incidente, ma titoli con quattro e cinque feriti. Conservare entrambi; non decidere il numero dalla sola data di pubblicazione. |
| Piano Microsoft | Conservare la distinzione fra licenziamenti e incentivi all'esodo volontario, presente negli estratti. |
| Gimbe e rapporto BES | Separare i rapporti: il comune tema sanitario non corrobora lo stesso indicatore. |
| Documenti sull'incontro Meloni–emiro del Kuwait | Una sola origine governativa, con traduzioni, foto e dettagli diversi; non tre origini e non una notizia nuova del 27. |
| Sinner | Coach, intervista sull'infortunio e annuncio del ritorno sono sviluppi diversi; il nome comune non basta. |

## Rappresentazione proposta

```mermaid
flowchart LR
  A[RSS e fonti originali] --> B[Indice locale di eventi e sviluppi]
  B --> C[Budget per evento e visibilità delle prove]
  C --> D[Selettore esistente]
  D --> E[Corroborazione esistente]
  E --> F[Scrittura e controlli A e B esistenti]
  B --> R[Registro delle decisioni effettive]
  C --> R
  D --> R
  E --> R
```

Tre livelli distinti:

1. **Articolo immutabile:** ID e hash, URL originale, editore, origine dichiarata, attribuzione originale quando riscontrata, date, titolo ed estratto originali, feed e istante di acquisizione. Rimane integralmente disponibile localmente. La data dell'articolo non viene trasformata nella data dello sviluppo.
2. **Evento e sviluppo:** attori, oggetto, luogo, azione/stato, riferimenti a procedimento/documento/studio quando presenti; collegamenti `same-development`, `updates`, `background`, `disagrees`, `uncertain`. Un articolo riepilogativo può riferirsi a più sviluppi senza fonderli. Nel confronto numerico ogni articolo ha una famiglia principale per non contarlo due volte.
3. **Vista per il selettore:** gruppi e tabella dei singoli articoli, con ID stabili e campi dichiarati. Nessun riassunto generativo che sostituisca le prove. Le frasi dei singoli editori rimangono attribuite, senza trasformare il titolo di un rappresentante in un fatto condiviso da tutti.

Il raggruppamento proposto combina identità di attori/luogo/documento e azione con la similarità lessicale. Coppie di squadre, identificativi di studi, organi giudiziari e fasi procedurali sono vincoli utili. Le entità sono segnali, non sufficienti da sole. Dove non c'è una corrispondenza robusta si mantiene un singleton o una relazione incerta. Vietate le catene che collegano eventi diversi tramite un riepilogo; i collegamenti incerti non autorizzano l'eliminazione di estratti. Queste protezioni sono **da sviluppare e validare**, non già dimostrate dal prototipo.

Due URL nello stesso gruppo non diventano automaticamente due prove indipendenti. Si conserva la catena delle attribuzioni: una ripresa ANSA conta come ANSA; una traduzione governativa rimane la stessa origine. Origini dichiarate e indipendenza effettivamente verificata restano campi e giudizi distinti. La corroborazione deve sostenere lo **stesso sviluppo e la stessa affermazione**, non il solo argomento.

## Copertura prima del limite di 240 articoli

Nel sottoinsieme ricostruito con l'attuale `balancedSourceLedger(...,240,24)` a partire dai 480 archiviati:

- Sono rappresentati **185 dei 340 gruppi di lavoro**; 155 sono assenti. Questo non significa che tutti gli assenti siano notizie da pubblicare.
- **22 delle 43 famiglie con almeno due origini dichiarate nel catalogo completo** scendono sotto due origini visibili. Non equivale a perdere 22 coppie già certificate come indipendenti o pertinenti alla stessa affermazione.
- Ex Ilva passa da quattro origini dichiarate a una, aiuti italiani a Kiev da quattro a una, Microsoft da tre a una. Nel confronto mancano interamente entrambe le righe sulla candidatura Galliani e quelle sulla conferma del viaggio del Papa.

È una prova controllata del rischio del taglio per articolo. Il sottoinsieme **non è il catalogo originale del timeout** e non dimostra una decisione editoriale realmente presa su quelle notizie.

La proposta per la produzione futura è indicizzare **tutta l'acquisizione disponibile prima del taglio**, poi allocare un budget di byte e visibilità per eventi/sviluppi, anziché consumare posti con molte copie dello stesso annuncio. Se esistono riscontri pertinenti da origini indipendenti, vanno tenuti insieme. Un evento importante con una sola fonte primaria rimane visibile come `pending_evidence`, non escluso dal solo raggruppatore e non pubblicabile senza i riscontri richiesti.

Il numero di gruppi può comunque superare il budget. Occorre registrare esplicitamente gli eventi non presentati e usare le ricerche integrative esistenti per il recupero: il raggruppamento non garantisce da solo che nessun evento importante resti fuori. Un indice sottile degli eventi non espansi è una possibilità da dimensionare; non è incluso nei byte misurati qui.

Italia rimane prevalente nella scaletta finale; grandi eventi mondiali restano valutabili anche senza impatto italiano documentabile, secondo le eccezioni attuali. Nessun filtro locale rigido per paese, categoria o numero di testate deve sostituire queste regole. L'eventuale priorità locale del budget deve essere spiegabile e sottoposta al confronto con la selezione completa.

**La copertura mediatica non è il punteggio di importanza.** Numero di articoli e origini sono segnali separati di disponibilità/prove; non aggiungono automaticamente punti editoriali. Il selettore mantiene la valutazione di conseguenze pubbliche, novità e pertinenza. Una fonte primaria e molti articoli derivati non devono battere una notizia nazionale poco ripresa solo per volume. Il confronto deve includere casi in cui la quantità di copie aumenta senza cambiare i fatti: il rango atteso deve rimanere stabile.

## Sviluppi nuovi e registro delle decisioni

Il raggruppamento distingue una copia da un aggiornamento tramite cambiamenti **attribuiti** di stato, decisione, risultato, numero, luogo/tempo del fatto o documento. Data più recente, titolo riscritto o articolo ripubblicato non bastano. Una variazione numerica può essere una correzione o una contraddizione: rimane visibile finché il controllo delle fonti non ne stabilisce la cronologia. Un articolo con parole diverse può contenere lo stesso fatto; uno quasi identico può aggiornare un numero essenziale.

Il registro proposto conserva impronte del catalogo e del raggruppatore, membership, collegamenti, versione dello sviluppo e decisioni dei singoli stadi:

| Stato | Motivazione ammessa nel registro |
| --- | --- |
| Indicizzato, non presentato | Regola effettiva di budget/allocazione; nessun giudizio giornalistico inventato. |
| Presentato, non proposto dal selettore | «Non proposto; motivazione individuale non disponibile» se la chiamata non l'ha fornita. |
| In attesa di riscontri | Quale sviluppo manca di seconda origine/prova pertinente; nessuna eccezione per pubblicarlo. |
| Selezionato o riserva | Punteggio effettivo del selettore e criterio applicato dalla composizione successiva. |
| Escluso | Rilievo realmente prodotto: fattuale, temporale, fuori ambito, ripetizione dello stesso sviluppo o composizione. |

La chiamata attuale non spiega ogni evento non proposto. Per ottenere alcune esclusioni individuali motivate si può estendere **la stessa risposta** con codici sintetici per gli eventi effettivamente valutati, senza un'altra chiamata. Scrivere centinaia di motivazioni avrebbe però un costo di output: non lo propongo come obbligo. Punteggi o spiegazioni mancanti restano assenti. I registri di questo esperimento contengono annotazioni dell'analista e regole locali, **nessuna scelta di un nuovo selettore LLM**.

Questa vista per eventi e l'eventuale riferimento esplicito all'evento nella risposta richiedono una revisione del contratto di selezione. Non è un semplice cambio di soglia da applicare automaticamente. I controlli successivi continuerebbero a ricevere articoli originali e source ID risolti, con gli stessi requisiti A/B e manuali.

## Byte misurati e token stimati

Confronto sul corpo HTTP ricostruito: istruzioni, schema output, modello e parametri mantenuti costanti; cambia soltanto la rappresentazione del catalogo. Il nuovo formato non è stato sottoposto a un LLM e necessita di istruzioni/contratto dedicati prima dell'uso. Restano le approssimazioni della [ricostruzione precedente](cdaily-reliability-optimization-20261027.md): il corpo originale non era salvato.

| Variante offline | Byte HTTP | Variazione dal riferimento | Estratti non inviati | Token input stimati |
| --- | ---: | ---: | ---: | ---: |
| Catalogo attuale ricostruito | 352.190 | riferimento | 0 | 88–117 mila |
| Gruppi con oggetti articolo invariati | 365.000 | +3,64% | 0 | 91–122 mila |
| Tabella compatta di tutti gli articoli, senza gruppi | 287.294 | −18,43% | 0 | 72–96 mila |
| **Tabella compatta con gruppi e tutti i campi attuali** | **292.197** | **−17,03%** | **0** | **73–97 mila** |
| Tabella con tre estratti per famiglia | 274.179 | −22,15% | 69 | 69–91 mila |
| Tabella con due estratti per famiglia | 268.337 | −23,81% | 94 | 67–89 mila |
| Tabella con tutti gli estratti, URL risolti solo localmente | 235.163 | −33,23% | 0 | 59–78 mila |

**Unico consumo reale noto:** 101.307 token input della vecchia chiamata da 480. Tutti gli altri numeri di token sono euristiche, non consumi: intervallo illustrativo byte HTTP divisi per 4 e per 3, senza tokenizer locale né nuova risposta del provider. Non è un intervallo di confidenza. Il JSON di confronto include anche la proiezione basata sul rapporto storico token/byte; per la variante lossless con gruppi sarebbe circa 84 mila, ugualmente non misurati. Escape JSON, schema e diversa densità degli ID impediscono di equiparare percentuali di byte e token.

La tabella compatta usa intestazioni esplicite e dizionari per editore/origine/feed; la decodifica recupera esattamente ogni campo inviato oggi, compresi URL e estratti già limitati dal codice a 550 caratteri. Il manifest locale conserva anche gli estratti originali più lunghi e gli ID originari. La riduzione del 17% deriva dalla rappresentazione reversibile, **non da una comprovata eliminazione di eventi ripetitivi**.

Il tetto di due estratti nasconde 94 testi e migliora solo di altri 6,78 punti percentuali rispetto alla variante lossless. È troppo presto per preferirlo: può eliminare l'unico aggiornamento sostanziale o una qualificazione. Anche il terzo estratto non offre una garanzia. La variante con URL locali conserva gli indirizzi nel manifest, ma li toglie dalla vista del selettore: va approvata e valutata separatamente, non è equivalente a lasciare tutti i campi visibili.

## Proposta da valutare

Procederei, dopo accordo, con un confronto in ombra del raggruppatore **prima del taglio**, senza cambiare le scelte pubblicabili, e con una rappresentazione reversibile che mantenga tutte le prove visibili. Rimanderei il tetto di rappresentanti e gli URL solo locali.

Prima dell'adozione servono un campione annotato separato per giorno e argomento, controlli su falsi accorpamenti e sviluppi persi, invarianza rispetto a copie aggiunte, corrispondenza esatta delle fonti e confronto di copertura rispetto al catalogo completo. Un futuro confronto con il selettore reale dovrà misurare qualità, token e tempi: questo esperimento senza LLM non li dimostra.

## Verifiche e riproduzione

Gli artefatti sono in [event-grouping-proposal](../../.tg-artifacts/validations/2026-10-27/event-grouping-proposal): prototipo standard library `compare.py`, annotazioni `reference.json`, confronto `payload-comparison.ts`, `comparison.json`, manifest con tutti i 480 originali/hash, note dei casi controllati e ricevuta `postflight.json`.

```sh
python3 .tg-artifacts/validations/2026-10-27/event-grouping-proposal/compare.py
node --conditions=react-server --import tsx \
 .tg-artifacts/validations/2026-10-27/event-grouping-proposal/payload-comparison.ts
```

Verificati: roundtrip esatto della rappresentazione lossless; 480 ID presenti una sola volta nella membership principale; tutti i campi dei 480 articoli originali invariati nel manifest; impronte invariate dei sei file di produzione pertinenti monitorati. Nessuna modifica al codice di produzione, configurazione, job, snapshot di ingresso, approvazione, audio/video o pubblicazione. Zero chiamate provider. Non sono state rieseguite build e suite della pipeline perché non è cambiato il suo codice; le verifiche riguardano esclusivamente il confronto offline.
