# Conclavia Daily — recupero vincolato ai budget, non al numero di revisioni

## Intervento adottato

Nel runner Daily (`productionStandard=cdaily-v1`, privato e ordinario) è eliminato il limite di tre correzioni editoriali. I contatori rimangono cumulativi e diagnostici; nessun reset o modifica di job storici. Restano invariati modelli, giudizi A/B, approvazione manuale, budget monetari/token/richieste, scadenze e tentativi tecnici.

| Controllo precedente | Comportamento adottato |
| --- | --- |
| Costante `RUNNER_EDITORIAL_REPAIRS=3`, passata dal runner | Eliminata; il runner usa i budget esistenti del provider |
| Stop per numero di revisioni prima della patch formale o dopo A/B | Eliminati dal recupero Daily |
| Stop se le notizie da recuperare superano le revisioni residue | Eliminato |
| Massimo richieste patch = revisioni + due | Eliminata la quota derivata; rimane il limite esistente di due patch strutturalmente invalide |
| Massimo due tentativi di riserva, anche su candidate diverse | Eliminato; ogni riserva è già registrata in `triedReserves`, con bacino finito e consumi protetti |
| Stato recupero invalido se oltre due riserve | Eliminata questa condizione numerica |
| Ripresa vietata con tre revisioni, anche con budget residuo | Eliminato; rimangono i tentativi tecnici, lease e protezioni media/approvazione |
| Diagnostica/UI con “correzioni residue” | Rimossa; contatori e storico conservati |
| Quota di revisioni fra i controlli di isolamento privato | Rimossa; isolamento, scadenza e divieto media/pubblicazione invariati |

Il parametro preesistente `maximumEditorialRepairs` resta per il laboratorio legacy **senza** `editorialRecovery`, che può rigenerare il testo: non viene più passato o applicato dal runner Daily. Non è una seconda modalità aggiunta da questo intervento.

## Terminazione senza nuovi stati o cicli

Lo stesso ciclo applica patch locali o recupera le notizie, azzera soltanto i giudizi invalidati dalla modifica e verifica A/B sul nuovo hash. Non ci sono nuovi provider, revisori o chiamate obbligatorie. Le preferenze stilistiche marginali restano advisory secondo il contratto B preesistente, verificato senza modificarlo.

I controlli di progresso sostituiscono le quote editoriali usando il journal `decisions` già presente:

- una patch che cambia soltanto normalizzazione/spazi oppure ritorna a un hash già tentato non viene applicata;
- lo stesso insieme di rilievi, invariato dopo la patch che doveva risolverlo, ferma una nuova correzione inefficace;
- la stessa richiesta di prove per le stesse notizie e lo stesso hash, rimasta irrisolta dopo il recupero mirato, non viene ripetuta;
- il blocco per mancato progresso non è riprendibile sullo stesso hash; una copia effettivamente modificata non eredita quel divieto.

`no-progress` è un'azione diagnostica del journal esistente, non un nuovo stato del job. L'identificazione è deterministica: hash, testo normalizzato e rilievi; non equivale a riconoscere ogni parafrasi semanticamente equivalente. Versioni diverse e contestazioni riformulate possono ancora consumare budget, ma non superarne i tetti.

Restano cause legittime di arresto: giudizi globali non recuperabili; impossibilità di conservare fonti, attualità o composizione ammissibili; patch non applicabili; esaurimento delle risorse o scadenze; errori provider; mancato progresso. Nessun errore fattuale irrisolto diventa approvazione. Un budget negato può terminare tecnicamente in `failed`, secondo il contratto preesistente, e non necessariamente in `blocked`. La bozza rimane conservata.

## Replay della run reale del 3 novembre

Job sorgente: `904cb77bca78cc41981adb54`. Sono stati riprodotti offline tutti i quattro script, i giudizi A/B effettivi e le tre patch archiviate, senza modificarli.

| Giro | Hash (prefisso) | A | B | Esito storico |
| --- | --- | --- | --- | --- |
| 1 | `2cf783cd` | Positivo | Ambiguità su Erminia Manfredi | Prima patch |
| 2 | `33c03aac` | Positivo | Formulazione del voto midterm | Seconda patch |
| 3 | `d50989df` | Positivo | Attribuzione del raid a Qeshm | Terza patch |
| 4 | `35aaa744` | Negativo | Positivo | Stop per tre revisioni |

Il quarto A contesta descrizione e cartello sull'assenza di conferma americana e l'attribuzione ad AP di cifra/data precise del morbillo. Il test mostra che questi rilievi arrivano ora alla quarta patch locale e che il nuovo hash richiede nuovi A/B. La quarta patch è un'applicazione **offline** ai campi autorizzati; non è un output provider archiviato. Il test si arresta esplicitamente prima del quinto giudizio: nessuna approvazione fittizia del job reale e nessuna prova che il quinto A/B sarebbe positivo. Non si certifica retroattivamente la fondatezza di ogni rilievo storico di B; in particolare il secondo resta discutibile.

Contatori reali: 38 chiamate, 686.357 input, 62.694 output. Con gli stessi metadati di prenotazione delle ultime operazioni, il guard esistente ammette una patch, A e B: 41 richieste conteggiate, consumi effettivi invariati, riserve separate dai consumi. Questo dimostra capienza per quelle operazioni, non per ricerche aggiuntive illimitate né un esito editoriale garantito. Tetti invariati: 80 richieste, 1.600.000 input, 150.000 output; soglia di attenzione input 800.000. Eventuali limiti monetari configurati restano applicati dal medesimo guard.

## Verifiche e limiti

- 108 test pertinenti positivi, due integrazioni MongoDB non eseguite (ambiente isolato non attivato).
- Otto regressioni nuove: quattro giri reali, capienza dei budget reali, sei correzioni distinte e sette A/B, rilievo persistente, oscillazione di hash, modifiche cosmetiche, advisory stilistico, rifiuto preventivo per budget.
- Altre regressioni aggiornate per non attendere più un arresto arbitrario alla terza correzione, mantenendo i casi negativi su fonti, hash, formato e giudizi discordanti.
- `npx tsc --noEmit` e lint mirato positivi.
- Quattro test estesi estranei all'intervento falliscono anche sulla copia del codice precedente: due casi di `complete-editorial-regression.test.ts` richiedono un target `change_2` non autorizzato dai contratti attuali; un caso `budget-attention.test.ts` pretende una patch prima di rinnovare una verifica incompleta; un caso `private-local-recovery.test.ts` richiede una formulazione ormai assente del prompt di ricerca. Riprodotti identicamente su baseline isolata, lasciati invariati. Non viene dichiarata positiva l'intera suite del repository.
- Verificati SHA-256 invariati di tutti i 139 file del job sorgente. Zero API, zero consumi e nessuna ripresa del job.

L'intervento non riduce le righe nette: nei quattro file backend il diff circoscritto è +35/-24, per sostituire limiti numerici con i controlli minimi di progresso. Nessun nuovo modulo operativo o stato persistente. La validazione è offline: non dimostra che ogni Daily futuro completerà la verifica o avrà costi inferiori; più correzioni utili possono costare più di prima, sempre entro i limiti già configurati.
