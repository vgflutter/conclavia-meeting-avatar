# Indice editoriale shadow

Esperimento applicativo locale, fuori dal percorso pubblicabile. Il worker, il controller, il selettore effettivo e A/B non lo importano. Non contiene provider, database, media, approvazioni o distribuzione. `daily:shadow` non carica `.env.local`, nega `fetch` e scrive solo sotto `.tg-artifacts/shadow`.

- `index.ts`: identità documentali con autorità emittente, identificativi di trial, incontri sportivi con data esplicita, oppure coincidenza integrale del contenuto attribuito. Nomi e similarità producono relazioni incerte/tematiche, mai fusione. Le transizioni di stato sono candidate non fact-checked, non certificazioni di attualità. Nessun articolo viene eliminato.
- `compact.ts`: codec versionato reversibile per tutti i campi JSON originali, compresi campi non noti, attribuzioni e presenza/assenza degli opzionali. Valori non JSON sono rifiutati, non convertiti silenziosamente.
- `coverage.ts`: confronto con la vera funzione di budget esistente, log delle decisioni locali e importazione opzionale di esiti osservati legati all'hash del catalogo. I motivi non disponibili restano assenti. Le origini sono dichiarate, non automaticamente indipendenti. Il riferimento annotato è usato soltanto per valutare la copertura.
- `evaluate.ts`: fixture/etichette separate dal raggruppatore. Le metriche misurano coppie annotate, non una stima della precisione su tutte le notizie.
- `payload.ts`: confronto offline del corpo serializzato, mantenendo prompt/schema output costanti. Il nuovo formato non è ancora stato valutato da un LLM. Nessun consumo token misurato.

Fixture di sviluppo: 26 ottobre sintetico. Prima valutazione: 28 sintetico e 25 da archivio. Corretto un difetto del prefisso maiuscolo `Studio`/`Rapporto`, poi congelato il matching prima dei set finali 29 sintetico e 18 da archivio. I set finali non sono stati usati per modificare le regole. Date sintetiche indicate nei file, mai usate come Daily reali. Etichette dell'analisi sugli estratti, non un gold standard certificato da revisori umani.

Le versioni sono preservate anche se una stessa source ID/URL cambia contenuto fra snapshot. Per confrontare un archivio precedente usare `--previous`; nessun accesso automatico all'archivio di produzione.

Esempio, senza avviare un Daily:

```sh
npm run daily:shadow -- --snapshot=archivio-catalogo.json --at=2026-10-27T09:54:10.944Z
```

Opzioni: `--job` legge soltanto il prodotto da un job archiviato per il confronto del payload; `--fixture-dir` valuta fixture locali; `--decisions` importa `{catalogSha256,report}` già osservato; `--coverage-reference` confronta `{catalogSha256,groups:[{label,sourceIds}]}` annotato. `--out` deve rimanere nel privato `.tg-artifacts/shadow`, senza sovrascrivere file esistenti. Nessuna opzione di pubblicazione.

Il richiamo sul testo RSS reale è insufficiente: mantenere il modulo shadow. Non usare gli eventi/sviluppi provvisori come conteggio affidabile degli eventi veri e non introdurre tetti agli estratti in base a questi raggruppamenti.
