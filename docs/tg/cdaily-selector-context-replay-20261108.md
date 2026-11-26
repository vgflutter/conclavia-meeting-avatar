# Contesto citato dal selettore — prova controllata dell’8 novembre 2026

## Decisione

**Proposta non adottata.** Il replay reale raggruppa le conferme dell’annuncio e aggiunge la dichiarazione ANSA sul veto, ma non recupera il risultato delle midterm e l’insediamento del Congresso. La modifica non chiude il difetto editoriale specifico; `selection-request.ts` e la relativa identità in `selection-snapshot.ts` sono ripristinati byte per byte alla versione precedente a questa prova. Restano tutte le correzioni anteriori, compresa la rimozione dei precontrolli RSS24/36 prima della ricerca.

## Input e isolamento

Fonte: job privato `fb6d77df645c2b92cd3eaef3`, raccolta originale `2026-11-08T09:37:02.891Z`. Sono riutilizzati i **967 riferimenti originali** e il corpo HTTP originale della richiesta del selettore. Modello Sol, effort low, schema, `max_output_tokens=16000`, istruzioni generali, ordine e testo del catalogo, orario di riferimento e tutti gli altri parametri sono identici. La sola differenza è il paragrafo sulle citazioni dei fatti, sostituito nell’`input`.

Per isolare questa variabile, il replay conserva anche il precedente requisito RSS24 contenuto nella richiesta storica: la correzione temporale applicata dopo quel job non viene introdotta come seconda variabile. Non è una nuova edizione né una verifica di attualità corrente. Avvio reale della prova `2026-11-08T15:45:41.262Z`; risposta completata `15:46:54.285Z`. Il Mac era al 96% di batteria, non in carica; `caffeinate -ims` temporaneo ha protetto questo breve replay. Nessun servizio o modifica energetica permanente.

La proposta chiedeva, negli stessi `facts/sourceIds`, di riunire le conferme equivalenti del fatto centrale e conservare altri fatti per antecedenti, ruoli, confronti o conseguenze documentate con riferimenti propri. Nessun nome, Paese, articolo o risposta desiderata inseriti nell’istruzione sperimentale. Nessun campo, stato, fase, modello o chiamata obbligatoria aggiunto.

## Risultato USA

| Prima | Dopo |
| --- | --- |
| Importanza 90; due fatti, QN e TGcom24, entrambi sull’annuncio e sull’accusa di estorsione | Importanza 89; tre fatti: annuncio Repubblica/QN; accusa attribuita a Trump da TGcom24; annuncio ANSA sul veto e prosecuzione del programma |
| Nessun riferimento al risultato Camera/Senato o all’insediamento del Congresso | Ancora nessun riferimento a quei due elementi |

I nuovi riferimenti effettivi sono `s352` (Repubblica), `s500` (QN), `s224` (TGcom24), `s296` (ANSA). Il fatto aggiunto sul veto è sostenuto dal titolo e dall’estratto ANSA presenti nel catalogo: è un’aggiunta concreta, ma non risolve la lacuna oggetto della prova.

Restano non citati:

- `s502`, ID originale `96bc035c83f5a87d25c7`, manifesto del 6 novembre alle 23:07:51 UTC: l’estratto riporta il risultato Camera/Senato; 34,49 ore all’istante della raccolta.
- `s91`, ID originale `705a5968ecf51bf0b96f`, Punto Informatico del 7 novembre alle 17:23:26 UTC: l’estratto colloca all’inizio del 2027 l’insediamento del Congresso e parla di possibili indagini sulle aziende tecnologiche.

Questi sono passaggi disponibili da valutare, non informazioni automaticamente corroborate. Non vengono aggiunti artificialmente alla risposta del modello e non diventano una seconda conferma del fatto centrale per la sola pertinenza politica.

Il replay propone ancora 13 candidate. Altri punteggi, riferimenti e proposte variano: per esempio non ripropone il mercantile nel Golfo di Oman, preferendo i raid precedenti in Iran. Queste differenze non sono una nuova scaletta corroborata e una sola risposta non consente di attribuirle tutte causalmente all’istruzione. Nessuna nuova ricerca/corroborazione è avviata per farle passare.

## Parte deterministica

Il vero output appena ottenuto è ripassato **offline** in `researchEdition`, con lo snapshot storico originale e provider intercettato. Zero riferimenti strutturalmente respinti. Tutti gli ID effettivamente citati nel candidato USA sono conservati con URL, data ed estratto originali.

La costruzione effettiva di `retrieveAuditEvidence` è poi intercettata prima di inviare il traffico: la sua richiesta include tutti e quattro i riferimenti e il fatto ANSA sul veto. `sourceReviewContract` li riceve nel materiale; `writingEvidence` li espone come fonti e proposte. Non vengono simulati un nuovo giudizio fattuale, una ricerca riuscita o un’approvazione A/B. Il fatto che un’informazione arrivi alla proiezione del writer non implica che sia già stata ammessa per la pubblicazione.

Se il modello cita un riferimento di contesto, **il codice lo conserva già**. Se non lo cita, il codice non associa autonomamente articoli politici a una candidata. Questa prova esclude una perdita successiva dei riferimenti aggiunti; non trasforma un’associazione semantica in una funzione deterministica.

Sei regressioni diagnostiche permanenti conservano: omissione originale; contratto produttivo che già ammette contesto citato; trasporto di citazioni controllate senza agganciare articoli non citati; query della ricerca e proiezione writer senza inventare un nuovo briefing; replay originale senza contesto; rifiuto di ID sconosciuti e distinzione fra ammissione centrale e proposte accessorie. Gli scenari controllati sono esplicitamente tali: non sono nuove decisioni reali del selettore o del corroboratore.

## Consumo e verifiche

**Una chiamata reale**, **73,011 s** di latenza provider, **85.935 token input** (85.932 cache-write, già compresi nell’input), **5.915 output**, zero cache-read. Stima applicativa **0,273986 USD**, non fattura certificata; confronto originale circa 0,267959 USD. Nessuna prenotazione residua. Il paragrafo sostituito aggiunge 257 byte alla richiesta e in questa generazione l’input aumenta di 43 token. Il costo dipende anche dalla diversa risposta generata.

Un errore locale iniziale di compilazione dell’harness è stato corretto **prima di qualsiasi invio**: non ha creato marker né richiesta provider e non è un retry LLM. Il diario contiene una sola chiamata. Le prove offline successive non usano la rete.

Regressioni pertinenti: 38/38 positive prima e dopo il ripristino, con typecheck e lint finali. Nessun Daily completo, writer, ricerca web, A/B, media, approvazione o pubblicazione. Gli hash del job storico e del piano operativo sono verificati separatamente e conservati.

## Conclusione verificabile

La modifica proposta non dimostra il recupero richiesto: non viene promossa in produzione. L’omissione avviene nella scelta generativa dei fatti/riferimenti del selettore; la ricerca storica, già esaminata, non l’aveva colmata. Il nuovo test conferma che sostituire quella singola istruzione non basta. Non dimostra che il selettore ometterà sempre il contesto, che ogni omissione abbia questa causa o che un altro modello la risolverebbe.

Artefatti completi: `.tg-artifacts/selector-context-fix/20261108/`, inclusi richiesta prima/dopo, manifest, risposta grezza, usage, output normalizzato, cattura offline della query, confronto, copie della proposta e verifica di integrità. Nessun altro esperimento avviato dopo questo esito.
