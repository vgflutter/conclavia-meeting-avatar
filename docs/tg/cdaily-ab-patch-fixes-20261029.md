# Conclavia Daily — riferimenti A/B e patch, 29 ottobre 2026

Intervento offline sui quattro difetti dell'ultima prova reale `5b993d39d20c2564a2022a2f`. Nessuna chiamata a pagamento, nuova edizione, modifica del job storico, media o pubblicazione. Modelli, effort, budget, approvazioni e calendario delle **06:45 Europe/Rome** invariati.

## Cause e correzioni

| Difetto osservato | Correzione circoscritta |
| --- | --- |
| B citava la frase corretta ma assegnava indici errati: 7 anziché 6; 3/9 anziché 2/8; 12 anziché 10. | Il nuovo output contiene passaggi testuali, senza indici del modello. La risoluzione locale richiede una corrispondenza univoca con il copione; controlla anche eventuale disaccordo tra passaggio e citazione nel motivo. Ambiguità o mancata corrispondenza non autorizzano altre frasi. |
| La patch riceveva anche l'intero copione, ripeteva `before` nell'output e poteva essere indirizzata su un campo adiacente; l'ultima proposta conteneva una sostituzione nulla. | Payload limitato ai campi autorizzati, originali esatti, rilievi pertinenti per campo e prove contestuali. Output `target/after`; `before` viene associato localmente allo snapshot. Restano hash, validazione integrale prima dell'applicazione, atomicità, divieto di no-op e limiti per campo. Nessuna autorizzazione generale a tutte le frasi in assenza di un riferimento. |
| A aveva confuso spiegazione positiva vuota con citazioni vuote; nel primo rapporto 43 target positivi erano senza citazioni. L'ultimo rapporto conservava inoltre sei carenze di riscontro web centrale. | ID brevi delle prove, catalogo originale conservato e risoluzione URL locale. Lo schema dei target fattuali positivi richiede almeno una prova; il validatore continua a respingere prove assenti, sconosciute o non pertinenti. Restano i riscontri web centrali, l'indipendenza delle origini e l'attualità. Le citazioni già valide vengono risolte e riusate senza un'altra verifica identica. |
| Il writer mini aveva prodotto 406 parole. | Target esplicito 650–750 parole **totali**, con corpo al netto delle formule registrate, solo se il materiale corroborato permette contesto utile. Nessun minimo bloccante e nessun riempitivo. |

## Regressioni sui dati reali

Fixture congelata: `tests/tg/fixtures/ab-patch-real-20261029.json`, contenente copione, dossier, veri A/B negativi e proposte respinte. Hash originale: `77fc3dae8b61478f7ebb005b091e598406c55eb858dd8b768dc99473cda38bd4`.

I sei test di `tests/tg/ab-patch-real.test.ts` verificano:

1. Ricostruzione dei riferimenti B corretti e blocco di riferimenti ambigui o discordanti.
2. Riproduzione delle patch realmente respinte: originali errati, campi sbagliati e no-op restano respinti senza modifiche parziali. Le sostituzioni registrate, associate ai campi corretti, preservano altre frasi, fonti e score.
3. Andata/ritorno delle citazioni A realmente disponibili; le citazioni mancanti non vengono inventate. Una ripetizione identica del controllo riusa la risposta conservata: una sola richiesta A simulata.
4. Esclusione coerente della notizia con attribuzione controversa mediante la composizione già esistente, conservando le altre sette. Nessuna modifica al job reale.
5. Accettazione del copione breve salvato nonostante il nuovo obiettivo del writer; salvataggio della bozza invocato.
6. Flusso dal vero A/B negativo alla patch circoscritta di tre frasi, poi A/B sullo stesso hash finale e gate manuale, senza raccolta, writer o ricerche. I giudizi finali sono **simulati per verificare il contratto**, non una nuova approvazione fattuale. Il controllo negativo originario continua a bocciare l'attribuzione contestata.

Verifica pertinente complessiva: **55 test superati, zero fallimenti, uno saltato** perché richiede MongoDB di test dedicato. Comprende checkpoint della bozza prima di un errore locale, conservazione dopo timeout, riuso delle prove e gate finali. Typecheck, lint dei file interessati e build isolata `.next-build-verify` superati.

## Semplificazione e disponibilità del risultato

Eliminati l'invio duplicato dell'intero copione alla patch (10.073 byte nella richiesta storica misurata), l'eco di `before` nel suo output e la riclassificazione ripetuta dei quattro riepiloghi compatibili di B. Nessun nuovo modulo, stato, revisore o ciclo. Non si dichiara una riduzione netta delle righe: sono necessarie verifiche locali dei riferimenti. I byte rimossi non sono una misura monetaria.

Il percorso ordinario continua a salvare il copione completo al checkpoint del writer **prima** della verifica locale e di A/B. Bocciatura e timeout non cancellano la bozza: resta consultabile in Redazione con il suo stato; i test privati rimangono nei propri artefatti. Questo presuppone che il writer restituisca una risposta completa e che la persistenza sia disponibile; non garantisce testo in caso di risposta incompleta o guasto del supporto di salvataggio.

Il file `session.json` dell'ultima prova è identico alla fixture originale. SHA-256 della configurazione persistente, invariata: `dcacb5d4e5c35d17d660df99233f00ec0e3249e4d985399980b8ed61fd663e71`.

## Rischi residui

Il collaudo dimostra la correzione dei difetti di contratto osservati, non la qualità di una futura risposta reale. Affermazioni ancora controverse, riferimenti ambigui, crediti esauriti o risposte incomplete possono bloccare l'approvazione entro i limiti esistenti. Il target di parole non garantisce cinque minuti esatti. Il Daily storico resta bloccato e non approvato; nessun tentativo o contatore è stato azzerato. Nessuna nuova spesa per questo intervento.
