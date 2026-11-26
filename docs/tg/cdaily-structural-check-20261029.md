# Daily — verifica strutturale offline del 29 ottobre

Seguito successivo: [matcher conservativo e coerenza temporale](cdaily-residual-closure-20261029.md). Le misure sotto descrivono la versione prima di tale intervento.

**Esito: correzioni operative verificate; superiorità editoriale della nuova selezione non dimostrata.** Nessun Daily, provider a pagamento, media o pubblicazione. Modelli, effort, limiti, selezione pubblicabile e orario invariati. Il successo reale precedente (6:12, circa 1,31 USD stimati) resta una misura storica, non un nuovo benchmark di queste modifiche.

## Selezione: cosa dimostrano gli archivi

RSS → URL canoniche → gruppi di titoli identici → catalogo compatto → unico selettore → corroborazione → scaletta. Sono stati confrontati **tutti e tre** i cataloghi della fixture reale preesistente, non giornate scelte dopo aver visto il risultato.

| Raccolta | Articoli disponibili | Vecchio catalogo | Catalogo corrente | Coppie delle proposte archiviate esposte prima/dopo |
| --- | ---: | ---: | ---: | ---: |
| 25 ottobre | 193 | 193 | 192 | 12/12 → 12/12 |
| 27 ottobre | 480 | 240 | 479 | 4/10 → 10/10 |
| 29 ottobre | 240 | 240 | 239 | 14/14 → 14/14 |

Il 27 riappaiono entrambe le fonti originali di sei proposte effettive, fra cui Manovra (94/100), Ex Ilva (90) e attacchi a Kiev (77). I punteggi sono **quelli archiviati**, non nuovi giudizi. Il vecchio limite per editore/taglio complessivo nascondeva una o entrambe le fonti: non era un rigetto fattuale del selettore. Anche famiglie di articoli sul voto brasiliano erano interamente fuori catalogo. Date, testi e origini originali restano conservati. L'ordine inverso degli input dà lo stesso catalogo corrente su tutte e tre le giornate.

Questo prova una minore perdita di **evidenze disponibili**, non la scelta delle migliori notizie. Le nuove scalette AI sugli stessi input non esistono: il confronto non ne inventa una. Sul 25/29 non è misurato un incremento di copertura delle coppie proposte.

Sono state valutate tutte le fixture `evaluation` **non sintetiche** già annotate: 18 e 25 ottobre, 35 articoli e 22 coppie complessive. Il raggruppatore riconosce **0 delle 13 coppie annotate sullo stesso evento**, senza falsi accorpamenti nelle nove coppie negative. Per esempio rimangono separati titoli diversi sulla stessa rielezione di Salvini o sul medesimo Dpcm. Le annotazioni sono dell'analista, non un censimento completo degli eventi. Nel catalogo del 27 nessun gruppo contiene più origini, nonostante esistano articoli sullo stesso fatto: il numero di gruppi non è un numero attendibile di eventi distinti.

Cause residue: equivalenza limitata ai titoli identici, copie parafrasate che occupano spazio, priorità di esposizione basata su data/origine anziché importanza sconosciuta prima della selezione, possibili omissioni ai limiti di byte/riferimenti. Il round-robin limita il predominio delle testate numerose ma non prova imparzialità editoriale. Il profilo corrente non applica quote nazionali/categorie o un conteggio fisso; la separazione tra importanza e verificabilità è preservata. Le vecchie quote avevano realmente lasciato in riserva una candidata mondiale a 68 mentre entrava una a 67. Sono già rimosse; non sono stati alterati ulteriormente selettore o matcher per far passare gli esempi.

Dati completi, motivazioni archiviate e riferimenti: `.tg-artifacts/structural-audit-20261029/selection-offline.json`. Nessuna motivazione editoriale assegnata agli articoli mai valutati.

## Contabilizzazione e riuso

Il privato si fermava con 761.140 input noti + 725.381 di uso sconosciuto + 147.193 della nuova richiesta = 1.633.714 contro 1.600.000. Prenotazioni pendenti zero, 38 richieste senza ID duplicati. Output: 54.898 noti e 50.000 incerti. Non era il limite monetario.

Quattro ricerche avevano restituito una risposta ma il rigetto per citazioni insufficienti precedeva la registrazione dell'usage. I vecchi trace non contengono quell'usage: **non è recuperabile**, non è stato ricostruito da byte o azzerato. La quinta richiesta falliva nel trasporto senza risposta utilizzabile: l'incertezza economica resta reale.

Correzioni circoscritte nei moduli esistenti:

- estrazione condivisa dei soli contatori numerici affidabili prima di validare il contenuto; uso conservato anche per risposta incompleta, JSON generato malformato, struttura delle fonti errata, rifiuto/risposta vuota e HTTP negativo con usage disponibile;
- trace web futuri conservano anche usage e modello; il controllo sulle citazioni resta obbligatorio;
- prenotazione riconciliata con l'usage effettivo; se manca realmente, rimane una riserva distinta, anche alla ripresa;
- B positivo ancora valido viene riusato solo con stesso testo, ricerca, policy, modello e periodo di validità. Il cambiamento delle sole prove live di A non richiede un nuovo B. Un testo modificato richiede comunque entrambi i giudizi sul nuovo hash.

Le riserve web sono i byte della richiesta pertinente + 2.048 di overhead + 128.000 per il contesto web, e 10.000 output massimi. **Non sono token misurati.** Non sono state ridotte arbitrariamente: `search_context_size: medium` non stabilisce un numero esatto di token, mentre la documentazione indica una finestra web fino a 128k. Il numero massimo di tool call non prova un limite di pochi migliaia di token. Abbassare questa riserva sulla sola media storica consentirebbe di sottostimare un consumo sconosciuto. [Documentazione ufficiale](https://developers.openai.com/api/docs/guides/tools-web-search).

Nessun risparmio monetario storico viene certificato: le quattro riserve non sono fatture. Nessuna nuova chiamata richiesta nel percorso sano; una ripetizione di B viene evitata nel caso provato di rinnovo del solo A. Nessun nuovo agente, modulo di recovery, stato, ciclo o dipendenza. Cinque file applicativi toccati; due file di test estesi. L'estrazione duplicata dei metadati OpenAI è condivisa nel modulo errori esistente.

## Verifica operativa e limiti

Regressioni mirate: 52 positive, una integrazione opzionale saltata, zero errori. Provider simulati, nessuna rete a pagamento. Il collaudo comprende:

- evento/coppie di fonti persi dal vecchio catalogo e copie dello stesso evento con origini diverse;
- risposta respinta con usage, oppure trasporto/envelope realmente senza usage;
- tetto effettivamente esaurito dopo un copione completo: nessun altro invio, nessun contatore azzerato, bozza scaricabile e hash conservati, stato `failed`, pubblicazione impossibile;
- ripresa della sola verifica fallita senza selezione/writer, patch locale sui rilievi reali e A/B sul nuovo hash fino al gate manuale; giudizi simulati verificano il funzionamento, non approvano nuovamente le notizie storiche;
- B valido riusato quando A deve rinnovare le proprie evidenze; fonti scadute non dichiarate fresche.

Typecheck, lint mirato e build isolata positivi. Log sotto `.tg-artifacts/structural-audit-20261029/`. La build di verifica usa `.next-build-verify`, separata dal server in esecuzione. Il primo tentativo nel sandbox non avanzava ed è stato interrotto; il successivo, fuori sandbox, è terminato correttamente.

Resta un rischio concreto nel caso di verifiche molto lunghe: la cache ammette alcuni comunicati statistici definitivi per 30 minuti, mentre il gate globale dell'attualità richiede un timestamp delle prove entro cinque minuti. Un insieme con ricevute vecchie e nuove può quindi essere respinto prudentemente. Questa regola non è stata allentata né il timestamp rinnovato artificialmente. Anche indisponibilità provider o consumo sconosciuto possono ancora impedire la verifica: la bozza resta disponibile, mai approvata fittiziamente.

Stato Mac letto il 29 ottobre alle 21:57 UTC: MongoDB connesso, tre servizi launchd caricati; prossimo avvio **30 ottobre 05:45 UTC = 06:45 Europe/Rome**. Testo e media manuali, pubblicazione automatica disabilitata. I quattro file originali del job privato corrispondono ancora agli hash conservati. Nessuna ripresa del 29 e nessuna modifica alla programmazione.
