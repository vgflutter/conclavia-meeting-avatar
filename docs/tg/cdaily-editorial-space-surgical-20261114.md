# Conclavia Daily — correzione chirurgica del 14 novembre 2026

**Decisione: correzione tecnica integrata; pianificazione narrativa non attivata.** Le patch private sono tecnicamente valide e A è positivo, ma B continua a segnalare omissioni rispetto al definitivo originale. Il prerequisito per le prove sulle altre edizioni non è soddisfatto: non sono state avviate e non si dichiara riuscito il rollout.

## Causa generale e correzione delle identità

La richiesta mista registrata nel seguito precedente assegnava lo stesso identificativo a `description`, `sentence_11`, `sentence_15`, `sentence_17` e `context_7`. Lo schema **autorizzava tutti gli identificativi in ogni target**, mentre il validatore locale li ammetteva soltanto nei segmenti pertinenti e una sola volta. Il modello ha quindi prodotto un output compatibile con lo schema HTTP ma non con il contratto locale. Le istruzioni lasciavano inoltre una formula generica sui campi da restituire non coerente con il binding richiesto.

`editorialPatchSchema` usa ora la medesima associazione notizia/target del validatore: ogni alternativa espone solo gli identificativi pertinenti; un campo estraneo impone `resolves: []` tramite `maxItems: 0`, senza enum vuoti. Il payload dichiara gli stessi `resolvesAllowed`; le istruzioni richiedono i campi previsti dallo schema, senza invitare a copiare identità estranee. L’assenza di omissioni conserva lo schema legacy.

Il controllo locale globale rimane **identico**: respinge ancora identità sconosciute, duplicate, mancanti e spostate fra servizi. Un identificativo disponibile su due segmenti alternativi non può essere dichiarato risolto su entrambi. Non si correggono automaticamente gli identificativi della risposta pagata respinta; quell’artefatto rimane intatto.

Le modifiche produttive sono limitate a `editorial-patch.ts` e alla costruzione della richiesta di patch in `agents.ts`. Nessun nuovo agente, chiamata ordinaria, modello, tolleranza o budget.

## Copioni privati e controlli

Il testo sperimentale da 938 parole è riutilizzato senza nuova generazione del writer. Le integrazioni richieste dall’utente sono patch locali esplicite, legate all’hash esatto, alle evidenze congelate e alle omissioni B conservate; schema, binding e normale applicazione della patch sono verificati. Non si riabilita retroattivamente la vecchia patch respinta.

| Copia | Parole | Durata stimata | Tecnica | A | B |
| --- | ---: | ---: | --- | --- | --- |
| Originale storico | 1.102 | **7:34,78 misurati** | archivio invariato | originale | originale |
| Prima correzione chirurgica | 954 | circa 6:34 | positiva | positivo | negativo |
| Ultimo recupero locale | 996 | circa 6:52 | positiva | positivo | negativo |

La prima patch modifica soltanto i segmenti 15–17: ripristina esplicitamente requisiti, verifiche periodiche, obblighi contrattuali e standard di qualità per i rinnovi; distingue condizioni della proposta e opposizione sindacale. Separa i tempi dei farmaci dal dato sui fondi, conservando 100–400 giorni, media 165, distinzione dal tempo del singolo paziente e tre miliardi inutilizzati in nove anni, pronunciati una sola volta. Voce, fonti, regia, numero/ordine delle notizie e altri campi sono identici.

B sulle 954 parole richiede inoltre il confronto Cisl/Uil-Giorgetti sulla manovra e il rapporto fra piena innovatività, accesso previsto ai farmaci e ostacoli amministrativi. Un ultimo recupero locale di questi due punti porta a 996 parole, senza nuova chiamata al writer e senza modificare gli altri segmenti.

**L’ultimo A è positivo, senza rilievi. L’ultimo B è negativo per:**

1. Sviluppo giudiziario su minacce alle scuole e Linate: fascicoli della procura di Milano e qualificazione che non viene contestato il terrorismo.
2. COP31: posizione di Unione europea, Regno Unito e piccoli Stati insulari a favore del rientro sotto 1,5 gradi. Nel compatto restano i produttori contrari e l’appello di Guterres, ma manca il fronte contrapposto fra parti del negoziato.

B segnala anche, come consiglio non bloccante, la ripetizione ravvicinata di «Gli oncologi segnalano» dopo i recuperi. Non è una seconda menzione del dato sui fondi.

Il fronte negoziale alla COP31 riguarda l’equilibrio sostanziale del racconto. Il filone giudiziario era stato considerato accessorio nella diagnosi della sintesi, ma il controllo attuale lo giudica materiale. Questa divergenza e il progressivo emergere di ulteriori rilievi impediscono di sostenere che la strategia abbia già dimostrato una sintesi affidabile. Non si è ottenuto un positivo alleggerendo B, cambiando il riferimento o nascondendo un verdetto negativo.

I due round usano lo stesso dossier e il definitivo da 1.102 parole come riferimento esplicito di conservazione. A usa la normale richiesta produttiva, senza il factoring del trasporto privato usato nei precedenti confronti. Nessuna modifica alle policy o ai validatori A/B. Le ricevute sono legate ai rispettivi nuovi hash.

La copia da 996 parole risparmia **106 parole, 9,6%**, circa 43 secondi stimati sul master originale. La durata usa il ritmo dinamico reale di Alex (147,205 parole/minuto), sigle e montaggio invariati: `454,78 + (996 − 1102) × 60 / 147,205`. Nessuna nuova sintesi o valutazione d’ascolto: 6:52 è una stima, non una durata verificata su PCM.

## Artefatti da leggere

Nella cartella privata `.tg-artifacts/editorial-space-surgical-20261114/lettura/`:

- `copione-996-parole.txt`: ultima versione integrale, marcata con il B negativo.
- `copione-954-parole.txt`: prima correzione chirurgica integrale.
- `confronto-affiancato.html`: originale e ultima copia per ciascun servizio, con annotazioni e link alle due versioni.
- `rapporto.txt`: dettaglio dei recuperi, dei rilievi e dei consumi.

Le directory dei due round conservano patch, schema, binding, prove di immutabilità degli altri campi, richieste/risposte e report. `result.json`, il diario append-only, il manifest e i checkpoint del codice permettono di ricostruire lo stato senza azzeramenti.

## Verifica e consumi

- 12 test sulle omissioni e sul caso misto reale positivi. Il fixture pagato respinto passa il vecchio schema ma fallisce il nuovo; la stessa risposta rimane respinta dal validatore locale. Test positivi e negativi per target estranei, metadati, campi della stessa notizia ma non pronunciati, fatti distinti, binding duplicati e compatibilità legacy.
- Suite mirata: **110 positivi, zero fallimenti, quattro Mongo opzionali saltati**; altri cinque test sul budget positivi. Nessun provider pagato nei test di regressione.
- **Typecheck positivo; lint zero errori**, un warning preesistente per import inutilizzato. **Build Webpack isolata positiva**, server sulla porta 3000 preservato.
- **Quattro chiamate aggiuntive**, soltanto A/B sui due hash; zero retry, writer, ricerca, TTS o ASR. Input **271.558**, output **12.443**; cache read **22.024** e cache write **102.993**, entrambe parti dell’input.
- Tempo provider aggiuntivo cumulato **160,361 secondi**. **0,807796 USD aggiuntivi stimati**, **2,281672 USD cumulativi** su 14 richieste. Stime del precedente estimatore del repository, cache comprese, non importi di fattura.
- Tetto cumulativo conservato: **14/18 richieste**, 1.600.000 input e 150.000 output come limiti; nessun contatore o diario azzerato, nessun addebito incerto. Il blocco è editoriale, non esaurimento dei crediti.

La verifica Mongo finale in sola lettura confronta integralmente i cinque job del 10–14 con gli snapshot. Il 14 resta `needs_review`, revisione 33, quattro tentativi storici, hash e master originali invariati, senza approvazione o pubblicazione.

La correzione tecnica delle patch sarà letta dal produttore Mac nella prossima esecuzione del TS canonico. Il writer, `format.ts`, il controllo B, la revisione narrativa, voce, scaletta, raccolta/corroborazione e scheduler restano invariati. **Nessuna attivazione della pianificazione narrativa, nessuna produzione o pubblicazione.**
