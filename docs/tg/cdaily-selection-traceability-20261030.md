# Provenienza della selezione — 30 ottobre 2026

Modifica limitata alla conservazione dei dati già elaborati. Nessuna nuova chiamata, fase, stato, criterio editoriale o modifica alla programmazione delle 06:45.

## Dove cercare

Nella directory privata del job (`jobDirectory`, normalmente `.tg-artifacts/<jobId>/`), il journal esistente `provider-calls.jsonl` contiene record `kind: selection-artifact` con `artifactKind`, percorso relativo, byte, SHA-256 e indicatore di oscuramento dei segreti. I file corrispondenti sono in `selection-trace/`, separati dagli asset pubblicabili. Vale per il runner ordinario e per quello privato che già lo riutilizza, senza nuove variabili obbligatorie.

| Tipo di artefatto | Informazioni conservate |
| --- | --- |
| `rss-feed` | Feed, orario effettivo della raccolta, finestra, stato HTTP, tutte le righe valutate, URL/data originali, titolo ed evidenza utilizzati dal parser, accettazione o primo motivo deterministico di filtro, articoli ammessi. Feed non disponibili esplicitamente segnalati. |
| `rss-collection` | Tutti gli articoli canonici prima della riduzione del catalogo, varianti con URL duplicato, diagnostica e regola effettiva di deduplicazione. |
| `selection-input` | Giro, orario, profilo, catalogo completo con decisioni di raggruppamento/omissione, ledger presentato, mappa handle → fonte originale, snapshot tecnico quando presente. Nel percorso legacy: fonti e inclusioni/esclusioni del ledger. |
| `selector-request` / `selector-response` | Corpo effettivamente inviato, risposta HTTP con corpo originale e payload decodificato, identificatore comune dello scambio. Nessuna intestazione di autenticazione. Conservati anche gli errori HTTP; un errore di trasporto senza risposta non crea una risposta fittizia. |
| `selection-proposals` / `selection-decisions` | Output del modello prima della traduzione degli ID, mappa handle, motivazioni effettive, confronto delle alternative e rifiuti della validazione locale. |

Le successive ammissioni, riserve, esclusioni e motivazioni della corroborazione/composizione restano nei record `selection` già scritti dal runner e nei report del job. Si distinguono quindi proposta del modello, validazione locale e ammissione finale.

Gli articoli conservano i campi effettivamente usati dal sistema, con gli attuali limiti di titolo/estratto: non viene archiviato un corpo completo dell'articolo mai scaricato. La data testuale originale è affiancata a quella normalizzata; non è sostituita con l'orario di acquisizione. Le motivazioni per articoli non proposti rimangono sconosciute se il selettore non le ha espresse.

## Sicurezza e comportamento operativo

La persistenza usa lo scope asincrono della telemetria già esistente, legato al singolo job. File univoci e immutabili: scrittura privata temporanea, rename atomico, poi riferimento nel journal. Directory nuove `0700`, file `0600`; nessun inserimento nel manifest pubblico. I tentativi non sovrascrivono le prove precedenti.

Non vengono salvati ambiente o header. Campi sensibili e valori segreti configurati sono oscurati anche nel corpo testuale JSON della risposta; URL con credenziali vengono ripuliti. Gli input ordinari privi di segreti restano confrontabili con quelli realmente trasmessi.

Gli errori di I/O sono diagnostici: segnale `tg_selection_artifact_unavailable` nei log del servizio, nessun retry API o cambiamento dell'esito editoriale. In caso di disco pieno può quindi restare una lacuna di tracciabilità, esplicitamente segnalata. Nessuna nuova cache, compressione semantica, chiamata AI o politica di retention. La crescita su disco segue il numero di raccolte/tentativi e va gestita con gli artefatti privati esistenti. I vecchi input mancanti non vengono ricostruiti retroattivamente.

## Verifica offline

`tests/tg/selection-trace.test.ts` dimostra:

- Ricostruzione RSS → filtro → duplicati → gruppo → handle nel catalogo effettivo → risposta senza proposta, senza inventare motivazioni.
- Proposte archiviate reali e rifiuti locali identici alla fixture del 29 ottobre; stesso payload del selettore.
- Hash, permessi privati, oscuramento dei segreti, assenza di file parziali e conservazione di scritture concorrenti.
- Runner ordinario collegato automaticamente al salvataggio: provider simulato in errore, raccolta/input/richiesta/risposta presenti nel journal senza variabile diagnostica.
- Un errore del sink non nasconde il risultato e non provoca retry.

26 test pertinenti superati con le regressioni di catalogo reale e affidabilità; typecheck e lint dei file interessati superati. Tutti i fetch sono simulati, con credenziali sintetiche e directory temporanee: nessun Daily reale, chiamata a pagamento o modifica al database operativo.
