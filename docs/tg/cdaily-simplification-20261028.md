# Conclavia Daily — semplificazione e consumi, 28 ottobre 2026

Intervento sul worker applicativo esistente. Nessuna edizione reale, chiamata a pagamento, voce, rendering o pubblicazione. Il job del 28 resta bloccato con tre tentativi e tre correzioni: nessun reset o nuova approvazione. Orario 06:45 Europe/Rome, modelli, effort, selezione, fonti e componenti audiovisivi invariati.

## Modifiche concrete

Il percorso rimane: raccolta/selezione → corroborazione → writer → A/B indipendenti → correzione locale coordinata e nuovi A/B → approvazione manuale → media. Nessun nuovo revisore, orchestratore o stato.

1. **Una proiezione delle prove condivisa.** Eliminata la funzione locale duplicata negli agenti. A/B e corroborazione usano `reviewEvidence`; nei batch A non vengono più replicati report di selezione e riserve non pronunciate. Fonti, estratti, date, fatti e incertezze pertinenti restano integrali. Il report di selezione completo resta nel database e nel dossier. Il selettore vede lo stesso catalogo, schema, numero di articoli e criteri; eliminata soltanto una copia temporanea del catalogo per ricostruire gli handle.
2. **Patch con dossier limitato ai campi autorizzati.** Riutilizzata `factBatchContext`, mantenendo l'intero copione per il contesto e soltanto le prove degli slot coinvolti. Una modifica globale alla sintesi, al titolo dell'edizione o a tutte le notizie mantiene tutte le prove. Nessun troncamento degli estratti. Restano applicazione atomica, hash base, vincoli per campo, titoli bloccati se non coinvolti e validazione finale dell'intero script.
3. **Prove delle notizie invariate riutilizzate.** Nel worker standard una correzione locale rinnova la ricerca soltanto per query cambiate o prove scadute. L'impronta comprende tutte le affermazioni pronunciate della notizia, i candidati fonte con estratti/date, lo sviluppo, le incertezze, il modello di ricerca, domini e policy. Sono riutilizzabili solo prove del precedente controllo di verifica, entro i cinque minuti esistenti; non la semplice ricerca iniziale. Nessuna data viene avanzata. Prove legacy senza impronta, modificate o scadute vengono ricercate di nuovo. Ogni nuovo script riceve comunque entrambi i nuovi giudizi sull'intero testo e sullo stesso hash. Rimossi dal worker i precedenti campi `key/at/script` e il ramo separato di riassociazione per sole modifiche ai metadati; il recupero per notizia gestisce anche quel caso.
4. **Invii web limitati a tre concorrenti.** Riutilizzato `mapLimited`: dopo un errore non partono le notizie ancora in coda; si attendono quelle già avviate. Non cambia il numero di fonti/candidate né il budget dei tool della singola ricerca. Questo limita sprechi dopo un 429 definitivo; può aumentare la latenza del primo recupero rispetto all'avvio simultaneo di tutte le ricerche, da misurare realmente.
5. **Eliminato il doppio score nel payload B.** Testo, mood, intensità, intenti e riferimenti rimangono nelle frasi strutturate; la copia equivalente in markup non viene reinviata. La validazione dello score resta locale e il rapporto B mantiene score e hash previsti dal contratto.
6. **Durata flessibile.** Target circa cinque minuti, intervallo editoriale indicativo 4–6. Rimossi minimo globale di 780 parole e target crescente di 145 parole per notizia. Il writer pianifica circa 850 parole complessive e usa soltanto il contesto necessario. Restano anti-titoletti per notizia (90 parole nella principale, 45 nelle altre), minimo sei notizie, maggioranza italiana e A/B su completezza, naturalezza e ripetizioni. Il minimo PCM del profilo Italia passa da 4:30 a 4:00: era una policy, non un limite tecnico del renderer. Restano tetto scritto 1.350 parole e limite tecnico del master strettamente sotto dieci minuti. Nessun cambio alla sintesi o al renderer. La durata scritta non certifica quella audio.
7. **Dossier writer più esplicito, senza altro revisore.** Restano fatti con fonti, brief recuperato, sviluppo e incertezze. Le istruzioni richiedono di trattare i fatti proposti dal selettore come affermazioni da limitare alla corroborazione, conservare attribuzioni e periodi/comparatori effettivamente documentati, omettere o qualificare i dettagli non verificati. Nessuna inferenza deterministica inventa un elenco di fatti approvati; i brief restano prove, non istruzioni. Il dossier non contiene avvisi e contatori operativi.

Il recovery già implementato resta: riserva corroborata oppure esclusione entro copertura/composizione; rilievi locali insieme, due proposte invalide al massimo, tre revisioni applicate al massimo. Non sono stati introdotti ulteriori cicli. La doppia validazione delle patch nell'adapter e nel runner è conservata: controlla anche eventuali alterazioni dei metadati da parte delle porte applicative, non è una chiamata AI duplicata.

## Consumi reali di riferimento

Fonte: diario privato del job `6ae18be33a80c1de325ac369`, 36 record provider, di cui uno fallito senza usage. I 57 record complessivi includono anche fasi e selezione. Non tutte le richieste completate equivalgono a un esito editoriale positivo.

| Operazione | Richieste | Input reali | Output reali |
| --- | ---: | ---: | ---: |
| Selezione | 2 (una fallita) | 53.694 | 3.742 |
| Recupero web | 26 | 498.778 | 47.948 |
| Corroborazione | 1 | 73.761 | 3.685 |
| Writer | 1 | 31.958 | 8.929 |
| Patch | 2 | 72.080 | 8.897 |
| B | 2 | 93.643 | 13.882 |
| A, attualità | 2 | 98.467 | 20.866 |
| **Totale disponibile** | **36** | **922.381** | **107.949** |

Cached input: **126.976**, già compresi negli input. Nessuna chiamata ai batch fattuali A: entrambi i giri si fermarono prima sull'attualità. Nessun costo monetario effettivo disponibile. I 26 recuperi web sono richieste provider, non il numero interno di tool/query, non conservato integralmente nei vecchi log.

Tempo attivo delle tre esecuzioni registrate: **12:08,636 fino al blocco**, non fino all'approvazione. Tempo tra primo avvio e ultimo arresto: **1:38:05,636**, incluse attese per ricarica/intervento. I tempi A/B concorrenti non vanno sommati. Questo non è un benchmark dopo le modifiche.

## Misure offline prima/dopo

Snapshot congelato `assisted-resume-result.json`, SHA-256 `3602000f946d7994802f52a42ee794ca5b6781e573001f87dea0d5f8db399ea6`. Copione SHA-256 `7980e98456a41c18e5cf8e890be193cf96dfb6bdd3688eead059c00e7ba8a67a`.

Misura: `Buffer.byteLength(JSON.stringify(materiale))`. Stessi testi/fonti per entrambi i lati. Il live evidence è ricostruito dai brief conservati: non è una copia del payload originale completo. Istruzioni, schemi ed envelope non sono inclusi nei numeri sotto; la loro dimensione viene ora registrata separatamente nelle nuove chiamate. [Dati e fasi in JSON](cdaily-simplification-measurements-20261028.json).

| Materiale confrontato | Prima, byte UTF-8 | Dopo | Riduzione |
| --- | ---: | ---: | ---: |
| Dossier writer | 86.669 | 86.083 | 0,68% |
| Materiale B senza score duplicato | 130.181 | 122.755 | 5,70% |
| Totale materiale dei 13 batch A sullo script completo | 918.179 | 610.118 | 33,55% |
| Patch locale Lancet, medesimi campi autorizzati | 101.973 | 25.362 | 75,13% |

Per i batch A si eliminano 308.061 byte del report di selezione ripetuto. È un beneficio futuro sui batch, **non un risparmio ottenuto retroattivamente nel job storico**, che non li eseguì. Una patch globale conserva invece tutto il dossier: non si assume quel 75% per ogni correzione.

Solo stime token, usando l'euristica ampia byte/5–byte/3, senza tokenizer: circa **61.612–102.687** input evitabili nei 13 batch A; **15.322–25.537** nella patch locale ricostruita; **1.485–2.476** nel materiale B. Non sono consumi reali, costi addebitati o valori sommabili al risparmio di ricerche senza una prova equivalente.

Nella fixture positiva con cinque notizie, la prima verifica fa cinque ricerche; dopo il cambio di una sola notizia, la seconda ne fa **una**: quattro invii evitati, nessuna fonte tagliata. Le correzioni ai soli metadati riusano tutte le prove ancora valide. Scadenza, cambi alle fonti e dossier non verificati obbligano invece il rinnovo. Tempi e usage di questi provider sono simulati: non provano il target 10–15 minuti o il risparmio reale del 40–60%.

## Budget e diagnostica nel worker

Il journal esistente alimenta un limite di **80 richieste editoriali, 800.000 input noti, 150.000 output noti per job**, riprese comprese. Le prenotazioni concorrenti delle richieste contano immediatamente; i token solo quando restituiti. Raggiunta una soglia non partono nuovi invii editoriali. È un errore tecnico permanente tramite la classificazione esistente, non un rilievo A/B e non una revisione da consumare. Un journal corrotto, o assente alla ripresa, impedisce nuovi invii: non si ricomincia da zero. Nessuna modifica a lease o CAS.

**Limite dichiarato:** non è un tetto monetario preventivo. Le risposte già in volo possono superare la soglia token; usage non restituito e richieste interrotte prima della registrazione non permettono una contabilizzazione economica completa. Restano limiti di concorrenza, tool, output e tentativi. Non vengono alterati eventuali marker di richieste incerte.

Il worker produce `editorial-consumption.json` e `.md` nel dossier privato a successo o blocco, con fasi, tempi concorrenti, input/cached/output per operazione, tentativi worker e revisioni, errori ripetibili, motivo del blocco e attesa manuale. Gli errori ripetibili non sono dichiarati retry realmente eseguiti. Le osservazioni delle nuove richieste includono byte di istruzioni/input/schema e numero reale di invocazioni `web_search`. I log precedenti con dati mancanti rimangono espliciti; il costo monetario resta `null` senza prezzi/addebiti attendibili. Un problema nell'esportazione dei consumi non sopprime l'avviso editoriale di blocco.

## Verifiche

- Suite TG: **305 test, 274 superati, 31 integrazioni opzionali escluse, zero errori**.
- Suite mirata con Mongo temporaneo `127.0.0.1:27018`, DB `conclavia_e2e_simplification`: **23 superati**, provider simulati. Il primo tentativo nel sandbox ha incontrato `EPERM` sul loopback; riesecuzione autorizzata sullo stesso DB isolato, senza dati reali.
- Typecheck, lint e build Meeting webpack nella sola `.next-build-verify`: superati; `.next` del servizio locale preservata. Nessuna modifica al kit condiviso o al renderer; non sono necessarie ulteriori build dei consumer.
- Nuove prove: riuso selettivo/expiry/hash query/fonti; rifiuto delle prove di ricerca o legacy come verifica; quota ferma la coda dopo i tre invii già partiti; dossier locale senza perdita; budget recuperato dal journal e richieste concorrenti; arresto permanente prima del provider; dati corrotti/assenti senza reset; periodi concorrenti e costi mancanti espliciti.
- Fixture reale del 28: Gimbe esclusa, confronto Lancet corretto soltanto nel campo coinvolto, sette notizie conservate, circa 696 parole senza padding e nessun errore di profondità locale. **Non è una nuova verifica A/B giornalistica**; lo storico resta immutato/esaurito. Le prove esistenti verificano nuovi A/B sullo stesso hash, indipendenza dei giudizi, gate manuale e blocco dei media con uno dei due negativo.
- Tracciabilità e selezione: regressioni esistenti su indipendenza, fonti marginali, attualità, catalogo e rapporti incluse nella suite; nessun criterio, articolo o riscontro originale eliminato. Nulla dimostra nuove prestazioni di selezione su provider reali: il selettore è intenzionalmente invariato.

## File dell'intervento e limiti aperti

Codice applicativo: `src/lib/tg/agents.ts`, `audit-context.ts`, `narrative-policy.ts`, `evidence-cache.ts`, `script-depth.ts`, `editorial-profile.ts`, `format.ts`, **`consumption.ts` nuovo**, `scripts/tg/worker.ts`; telemetria: `src/lib/podcast/provider-telemetry.ts`, `llm-provider.ts`.

Test: `tests/tg/simplification.test.ts` nuovo; aggiornati `editorial-profile.test.ts`, `natural-production.test.ts`, `script-review.test.ts` per le decisioni esplicite sulla durata e la rappresentazione unica dello score. Documentazione: questo rapporto/JSON, quick start, standard editoriale, nota recovery e richiamo relativo in `AGENTS.md`. Le altre modifiche già presenti nel checkout precedono questo intervento.

Eliminata duplicazione nei payload e nel recupero in memoria; **il totale delle righe aumenta** per il limite operativo, il riepilogo richiesto e le regressioni. Non si dichiara una riduzione generale del codice o del costo non misurata. I principali limiti restano i token interni al tool web, il costo di nuovi giudizi completi obbligatori e il rinnovo dopo cinque minuti. L'aggregazione per evento e modifiche ai contratti/schema dei verificatori rimangono proposte, non implementazioni. Nessun cambio di modello/effort. Servirà un singolo confronto reale autorizzato ed equivalente per certificare consumi e durata dopo le modifiche; questa attività non lo avvia.
