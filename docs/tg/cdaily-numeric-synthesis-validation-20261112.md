# Sintesi numerica nel parlato — confronto privato del 12 novembre 2026

**Decisione: non adottare la variante.** Il problema indicato dall'ascolto è concreto, ma questa modifica non lo risolve con sufficiente affidabilità. Writer, revisione, A/B e configurazione produttiva restano invariati. Il contratto degli stacchi già integrato per le edizioni dal 13 novembre resta attivo; nessuna edizione completata è stata rigenerata.

## Diagnosi e intervento provato

Il writer già seleziona i fatti utili, conserva i confronti essenziali e distingue il dossier da un elenco da leggere integralmente. La revisione già consente sintesi selettiva, ma contiene anche «Non sostituire cifre concrete con espressioni generiche»: una formulazione assoluta che non distingue dati determinanti da serie accessorie. B già richiede le cifre essenziali senza pretendere ogni dettaglio accessorio.

Nel processo privato si sono sostituiti due passaggi, senza aggiungere componenti:

- Writer: priorità al significato dei numeri, valori determinanti precisi con unità, periodi e basi; serie accessorie omissibili o sintetizzabili fedelmente; nessun aggregato inventato, indicatore mescolato o quota numerica.
- Revisione: protezione delle cifre **essenziali**, consentendo omissione o sintesi fedele dei valori accessori, con gli stessi vincoli su basi, periodi e approssimazioni.

I testi esatti sono in `manifest.json` e `candidate-not-applied.patch`, nell'area privata di prova. I due file produttivi non sono stati modificati. Politiche A/B, schema, selezione, corroborazione, ordine, modelli e limiti sono rimasti identici.

## Confronto controllato

Tre dossier congelati, otto notizie ciascuno: 8, 10 e 12 novembre. Per ciascuno una generazione con le istruzioni produttive attuali e una con la variante; poi una revisione per ciascun braccio. Le richieste del writer attuale sono state catturate dal componente effettivo, senza usare un vecchio prompt come controllo. Ogni coppia differisce soltanto nei due passaggi sopra descritti. Nessuna ricerca, chiamata vocale o produzione media.

| Edizione | Copione archiviato | Controllo attuale, revisionato | Variante, revisionata | A variante | B variante |
| --- | ---: | ---: | ---: | --- | --- |
| 8 novembre | 765 parole | 735 | 746 | Positivo | Negativo |
| 10 novembre | 949 parole | 978 | 983 | Positivo | Negativo |
| 12 novembre | 944 parole | 967 | 1.011 | Positivo | Negativo |

Conteggio sul solo testo pronunciato, suddiviso per spazi, inclusi apertura e chiusura. Non è una misura della durata o del carico cognitivo. In tutte le coppie la variante è più lunga del controllo, rispettivamente di 11, 5 e 44 parole. Numero e ordine delle notizie, apertura e chiusura rimangono uguali. È consentito riorganizzare i passaggi all'interno del servizio.

I nuovi A/B attestano gli hash finali della variante. Il controllo attuale serve al confronto editoriale: non gli sono state dedicate altre sei chiamate A/B. Per il riferimento archiviato sono conservate le ricevute precedenti. Non è quindi un collaudo completo A/B di entrambi i bracci, né una stima statistica della frequenza degli errori.

## Risultati editoriali

Sono stati letti i 24 servizi di ciascun braccio, confrontando anche writer e revisione. Undici casi densi erano stati identificati prima della lettura delle risposte in `protected-meaning.json`; non sono regole o classificatori aggiunti alla produzione.

**8 novembre, cronaca.** La variante conserva sei vittime in piazza e altri tre corpi nell'abitazione, ma perde che questi ultimi sono padre, madre e sorella dell'assalitore. Non è una sintesi numerica utile: elimina la dimensione familiare della vicenda. Il controllo attuale la conserva. La perdita è già nella risposta del writer; la revisione non la introduce e non la ripristina. B la segnala.

Restano corretti il quorum di 61 parlamentari e il carattere ancora previsto dell'incarico in Israele, i 4,9 centesimi al litro IVA compresa e il periodo dello sconto sul gasolio, e la distinzione fra 700mila persone e circa 70mila tende attribuita a Repubblica. Non emerge una riduzione convincente dello sforzo di ascolto.

**10 novembre, energia e bilancio.** Il servizio Bollette è leggermente più compatto e conserva la distinzione determinante fra 15 euro/MWh di riduzione annunciata sull'elettricità e 58,9 euro/MWh come soglia del gas, senza inventare un risparmio per famiglia. Il finanziamento rimane però tecnicamente impegnativo. Il confronto sanitario 2,4 miliardi/138 milioni è conservato.

Scompare invece il 30% di entrate permanenti, sostituito da «la maggior parte» riferito a quelle temporanee o anticipate. B segnala anche la perdita del contesto dei raid e degli ucraini senza elettricità. **Entrambe queste omissioni compaiono anche nel nuovo controllo attuale:** il confronto non permette di attribuirle causalmente al nuovo prompt. Mostra comunque che la variante non protegge sistematicamente i dettagli richiesti. Nell'ex Ilva rimangono il massimo di 8.622 dipendenti contro 4.450 e le condizioni di Arvedi; la variante non esplicita più che le offerte sono vincolanti.

**12 novembre, economia e contratti.** Istat conserva sei variazioni percentuali, distribuite tra PIL, inflazione e produzione industriale. Elimina il confronto storico del PIL 2025, ma aggiunge una definizione del PIL e continua a passare attraverso tre indicatori. La comprensibilità testuale non migliora abbastanza da giustificare la modifica; i valori mensili e annuali dell'industria restano distinti e non vengono inventate medie o tassi.

Nel servizio sui contratti il controllo dice:

> richieste presentate sei mesi prima, risposta entro un mese e avvio immediato della trattativa.

La variante elimina questi tempi e la natura obbligatoria della tutela in caso di ritardo, conservando invece «sicurezza, formazione e partecipazione». È un impoverimento concreto: sostituisce condizioni comprensibili con un elenco di temi. La perdita nasce già nel writer e viene mantenuta dalla revisione. B la blocca.

Il servizio Ebola conserva oltre undicimila casi e 5.387 morti, senza calcolare tassi di letalità; aggiunge però informazioni su vaccini e trattamenti. Gli altri servizi del 12 tendono ad aggiungere dettagli dal dossier, ad esempio l'incontro delle 08:30, un passaggio in Irlanda e le regioni in allerta. Non sono nuove ricerche, ma consumano spazio senza risolvere il sovraccarico numerico.

## A/B e controllo negativo

A è positivo su tutte e tre le varianti, usando le stesse prove congelate. La freschezza è valutata all'orologio storico della verifica archiviata, preservando le date delle prove: **non è una certificazione di attualità odierna o di pubblicabilità**. Il trasporto compatto della richiesta A conserva materialmente prove e schema; la prova di equivalenza è salvata per ogni edizione.

B usa le istruzioni produttive invariate. Per questo esperimento confronta la variante finale con il copione archiviato completo: un confronto deliberatamente più ampio del normale controllo di conservazione tra revisione e propria bozza. I negativi non simulano perciò il verdetto completo di un futuro job; rendono visibili anche omissioni nate nel nuovo writer.

B considera sostanziale anche il PIL 2025 allo 0,6%. Questa valutazione è discutibile: se il messaggio scelto è il rallentamento 2026→2027, il precedente storico può essere accessorio. Un rilievo del modello non è una prova automatica di indispensabilità. La decisione resta negativa anche accettando quell'omissione: i tempi dei rinnovi sono persi e il servizio Istat rimane denso. Non si è allentato B per ottenere un positivo.

Un controllo negativo separato ha sostituito nel copione archiviato del 10 il confronto 2,4 miliardi/138 milioni con «quasi tutte le risorse aggiuntive sono vincolate». B lo ha rifiutato e ha richiesto entrambi gli importi. Il test dimostra la sensibilità a quella perdita concreta, non l'infallibilità del revisore.

## Costi, tempi e conservazione

**19 chiamate effettive su 19 autorizzate:** 6 writer, 6 revisioni, 3 A, 3 B e 1 B negativo. Nessun retry o altra generazione. Usage restituito dai provider: 595.755 token in ingresso e 55.657 in uscita. **Costo stimato 2,120008 USD**, calcolato con l'estimatore esistente del progetto; non è un importo di fattura o una verifica del saldo. Dalla prima richiesta all'ultima risposta: circa 11 minuti e 57 secondi, includendo i passaggi manuali fra le fasi. Le due generazioni di ciascuna coppia erano parallele; la somma dei tempi delle richieste non è il tempo trascorso.

Tutti i 23 hash protetti coincidono: 13 file produttivi/configurativi, compresa la correzione degli stacchi, e 10 artefatti dell'edizione del 12. Coincidono anche gli hash delle sorgenti congelate delle tre edizioni. Nessuna scrittura ai job, nuova media, pubblicazione o modifica dello scheduler. Non sono necessari build, deploy o riavvii della pipeline per una variante non adottata.

## Evidenze riproducibili

Cartella privata: `.tg-artifacts/numeric-synthesis-validation-20261112/`.

- `manifest.json`, richieste/risposte e usage: differenze di istruzioni e modelli/parametri effettivi.
- `2026-11-{08,10,12}/comparison.md`: testi integrali archiviato, controllo e variante, mantenuti privati.
- `A-report.json`, `B-report.json`, `audit-transport-proof.json` per edizione e `2026-11-10/negative-B-report.json`.
- `provider-calls.jsonl`, `usage-summary.json`, `conservation-proof.json`.

Nessun audio è stato generato o ascoltato per questo confronto. La valutazione della facilità d'ascolto è editoriale sul testo, non una prova con ascoltatori. Il beneficio necessario per l'attivazione non è dimostrato: dalla prossima run rimangono le istruzioni già operative, senza questa variante.
