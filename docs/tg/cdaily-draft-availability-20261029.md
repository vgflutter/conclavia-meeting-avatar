# Conclavia Daily — verifica privata e disponibilità delle bozze · 29 ottobre 2026

## Esito della verifica privata autorizzata

La verifica è stata completata tecnicamente ma **A e B sono entrambi negativi**. Nessuna approvazione, ricerca aggiuntiva, voce, video o pubblicazione. Non è stato avviato un nuovo Daily. Non sono state effettuate altre chiamate dopo questo esito.

Copione completo: `.tg-artifacts/private-editorial/2026-10-29/1dead870836a6d9d649790cc/completion/priority1/narration.txt`; versione strutturata, score e fonti: `script.json` e `research.json` nella stessa directory. Sette notizie, 587 parole. Hash finale comune A/B: `10e09448418274395b39bf1cc18dce79cdb9e9aed28db6ed39afff936633eb56`.

La verifica usa esclusivamente l’istantanea autorizzata delle **11:36 Europe/Rome** (`2026-10-29T10:36:45.433Z`). Non dichiara rinnovata l’attualità corrente. È una ripresa privata assistita, non la dimostrazione di un ciclo mattutino autonomo.

### Correzione Prysmian già salvata

Nel parlato è ora esplicito il calo dell’utile netto, attribuito a Today e al confronto con il 2025 influenzato da una partita straordinaria. Ricavi/EBITDA/utile riportati da QN mantengono l’attribuzione. Gli obiettivi 2028 sono qualificati come margine operativo rettificato e flussi di cassa. Rimossa la frase superflua sui data center. Le altre notizie e le fonti sono conservate.

### Rilievi rimasti, senza forzare un esito positivo

- A ha valutato tutti i **52 target**. Contesta il titolo Prysmian nella sua formulazione congiunta «margini record / utile netto in calo» rispetto alle evidenze web ammesse al titolo; il dato del calo resta nel parlato. Contesta inoltre la spiegazione generale del ruolo della BCE nel cartello e nella frase 6, priva di supporto direttamente citabile nel materiale della verifica.
- B ha valutato **29 clausole**. Naturalezza, assenza di ripetizioni e valore informativo sono positivi. Contesto e copertura non superati: nel blocco MPS il rapporto con Intesa e il significato della scalata non risultano sufficientemente spiegati.
- Le motivazioni integrali sono in `priority1/reports.json`. Nessun rilievo è stato eliminato o trasformato in approvazione. La bozza e i risultati sono conservati; non sono state avviate nuove correzioni a pagamento.

### Tempi e consumi reali di questa verifica

| Misura | Valore |
| --- | ---: |
| A | 148,638 s |
| B, eseguito in parallelo | 120,983 s |
| Tempo A/B trascorso | 2:28,638 |
| Chiamate provider | 8 |
| Input | 123.589 token |
| Di cui cached input | 24.832 token |
| Output, incluso reasoning | 27.069 token |
| Di cui reasoning | 13.324 token |
| Ricerche web | 0 |
| Retry in questa esecuzione | 0 |
| Stima aggiuntiva | 0,6591355 USD |

GPT-5.4 configurato invariato; risposta effettiva `gpt-5.4-2026-03-05`. La risposta globale A, ora dimensionata a 20.000 output token, è riuscita utilizzandone 9.170; effort medium invariato. I dati sono misure del provider, il prezzo è una **stima**, non una fattura: input 2,50 USD/M, cache 0,25 USD/M, output 15 USD/M. Riferimenti: https://developers.openai.com/api/docs/models/gpt-5.4 e https://developers.openai.com/api/docs/pricing.

Cumulativo originario + completamenti: 43 chiamate, 942.204 input noti e 136.052 output noti. Stima dei consumi noti 4,368386 USD; resta distinta la riserva del writer originario con usage non restituito: 111.605 input / 12.000 output, 0,4590125 USD stimati. Totale prudenziale **4,8273985 USD**, sotto i 6 USD autorizzati; nessuna riserva azzerata. Il tetto output 200.000 è stato applicato soltanto a questa verifica privata autorizzata: configurazione ordinaria 150.000 invariata.

## Garanzie operative introdotte, senza altre chiamate reali

1. `writeEdition` consegna subito il copione completo al checkpoint, prima di score/validazione locale. Il job lo conserva anche se la validazione successiva fallisce; le verifiche non vengono considerate positive.
2. Il runner esporta una bozza privata a ogni checkpoint e ne conserva le versioni per hash. I tre file `draft-*` non richiedono la costruzione del pacchetto approvato e sopravvivono anche a errori di score o riferimenti. La diagnostica aggiorna stato, problemi ed esiti A/B. Il database rimane la copia consultabile anche se un’esportazione su disco fallisce.
3. La Redazione mostra esplicitamente la bozza non verificata, apre il copione e offre i download autenticati. Un job fallito è nella scheda Attenzione; un retry tecnico accodato è in In preparazione. Nessun nuovo stato.
4. Attivato il port di riuso già esistente dei singoli risultati A; conservato anche B quando completato. I risultati non vengono passati al revisore indipendente. Identità della copia, dossier, fonti, configurazione e integrità del file sono controllate prima del riuso. Prove scadute richiedono aggiornamento, non una nuova data artificiale.
5. Per writer/A/B, una risposta strutturata definitivamente troncata può ripetere soltanto quella richiesta **una volta**, a parità di contenuto/schema/modello/effort: writer 20k → 30k; A fattuale 9k → 18k; A globale 20k → 30k; B 12k → 20k. Ogni chiamata passa la prenotazione e rimane nel journal. Non si aumenta il budget cumulativo. Quota, content filter, cancellazione e budget negato non attivano questo tentativo. I timeout mantengono il retry del worker già esistente, al massimo tre tentativi di job e gli stessi lease.
6. Dopo un errore ulteriore restano la bozza e i rilievi. Solo A/B positivi sul testo finale consentono il gate editoriale ordinario; approvazione manuale e gate di pubblicazione invariati.

### File coinvolti

- `src/lib/tg/agents.ts`: cap specifico A, checkpoint anticipato del writer, opt-in recupero troncamento, identità dei risultati A.
- `src/lib/tg/production-runner.ts`: uso del port di conservazione A, risultato B, export della bozza ai checkpoint e diagnostica.
- `src/lib/tg/edition-text-files.ts`: export bozza e storico per hash, distinto dal pacchetto editoriale.
- `src/lib/podcast/llm-provider.ts`: un tentativo opt-in soltanto su `max_output_tokens`, ogni richiesta osservata/prenotata separatamente; gli altri utilizzatori restano invariati.
- `src/app/api/tg/editions/[id]/texts/route.ts`, `src/components/tg/TgNewsroom.tsx`: download privati e bozza visibile.
- Test in `tests/tg/evidence-dossier.test.ts` e `tests/scripts/podcast-engine.test.mjs`; istruzioni in `cdaily-quick-start.md`.

## Verifiche offline e limiti

- Suite TG completa: 324 passati, 33 integrazioni che richiedono un database temporaneo saltate; nessun fallimento. Inclusa l’invalidazione A/B dopo cambio del copione.
- Provider/podcast: 39 test passati. Copertura di troncamento recuperato, secondo troncamento terminale, budget che nega il secondo invio, quota esaurita, rifiuto e timeout. Usage della risposta troncata conservato.
- Regressione runner reale con provider simulato: timeout di A globale, bozza e B conservati, contatori e journal intatti; ripresa con **una sola chiamata**, senza RSS/writer/web o ri-esecuzione delle quattro verifiche fattuali e di B. Stesso hash finale, gate manuale, zero media.
- Copione completo ma con riferimento fonte invalido: salvato prima del rigetto locale; nessuna chiamata A/B spesa per approvarlo. Test dell’identità: riuso a input invariati; dopo un cambio del parlato tutte le cinque richieste A e B sono realmente rieseguite offline.
- Regressioni end-to-end del 29 con patch locale e A/B finale positiva/negativa: superate, nessun cambiamento ai gate.
- Typecheck, lint senza warning e build separata `.next-build-verify`: superati; server corrente preservato.

Non sono una promessa di approvazione editoriale al prossimo giro: provider indisponibili, budget esaurito, fonti non verificabili o testo negativo possono ancora fermare la verifica. Il risultato completo già ottenuto deve però restare disponibile. Il riuso dei risultati evita lavoro ripetuto soltanto se i materiali sono ancora identici e utilizzabili: una prova scaduta o un testo modificato richiedono legittimamente nuovi controlli. Una risposta incompleta non contiene un copione completo da salvare.

Il file della programmazione è identico allo snapshot precedente; avvio delle 06:45 non modificato. Sessione privata originale `session.json` immutata (SHA-256 `5ced7c93285afbf2fd9bc42136ce4fb4d2fa1615b67e85e58cdc7b30911c2b8c`); lock privato rilasciato. Nessun accesso in scrittura al job produttivo del 29, nessuna nuova edizione o prova completa a pagamento.
