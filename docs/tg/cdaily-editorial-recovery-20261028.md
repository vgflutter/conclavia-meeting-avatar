# Recupero editoriale controllato — 28 ottobre 2026

Implementazione nel runner esistente. Nessun nuovo agente, orchestratore, dipendenza o timer. Nessun cambiamento a modelli, effort, Alex, renderer o orario 06:45 Europe/Rome. Nessun nuovo Daily, chiamata a pagamento o pubblicazione durante il collaudo.

## Decisioni applicative

| Rilievo | Dato effettivo utilizzato | Azione |
| --- | --- | --- |
| Locale nel testo | Chiave della verifica A; clausola e sottoesito B; confronto con ultimo aggiornamento | Patch esatta dei campi interessati, senza rigenerare l'edizione |
| Strutturale / formato | Validatori locali: target, before/hash, caratteri, fonti, score, profondità | Respinge tutta la proposta prima dell'applicazione; contabilizzazione separata e limitata |
| Notizia inutilizzabile | A: stale/duplicate/unverifiable sullo sviluppo; oppure riscontri indipendenti/date non più sufficienti | Riserva già corroborata, altrimenti esclusione entro minimo e composizione |
| Generale | Apertura/chiusura/imparzialità negative; rilievo non attribuibile; hash non corrispondenti; impossibilità di mantenere copertura | Blocco, senza scarti opportunistici per ottenere un sì |

Un dettaglio numerico non verificato non rende automaticamente inutilizzabile tutta la notizia: un `latest.unverifiable` con sviluppo ammesso e i rilievi sulle clausole restano correzioni locali. Un esito A negativo non associabile ai campi controllati o un esito B generale non diventano autorizzazione a eliminare notizie. La classificazione è deterministica sui rapporti esistenti, senza chiamate LLM dedicate.

## Riserve reali, non soltanto nomi nel report

La selezione continua a scegliere le stesse candidate con gli stessi criteri. Conserva ora in `research.reservePool` le riserve qualificate complete: fatti, ID, URL, date, editori, origini indipendenti, esito del source editor e contesto recuperato. I recuperi iniziali di copertura conservano anche le riserve dei giri precedenti; nessuna fonte negativa viene trasformata in positiva. I dati delle riserve non vengono aggiunti al payload ordinario del writer o dei verificatori del copione, finché non viene selezionata una sostituzione.

Il recupero richiede esito originario positivo, verifica conservata non più vecchia di 30 minuti, due origini recenti realmente presenti e citate nei fatti, URL pertinenti, nessuna collisione di ID, nessun candidato già escluso/tentato e nessuna copia esatta dei fatti/sviluppi già presenti. Privilegia l'importanza registrata; non il numero di testate. Controlla prima del writer che la sostituzione mantenga composizione e prevalenza italiana. Un'etichetta `reserve` nel solo report storico non basta e non viene completata con dati inventati.

Solo lo slot della riserva è scritto usando il writer, modello ed effort già configurati, con schema vincolato e sole prove della riserva. Il codice applicativo compone poi il risultato e valida tutto il copione. Se il segmento è invalido, registra il rifiuto e valuta la possibilità di esclusione o un'altra riserva entro il limite. Errori tecnici di provider continuano a seguire la politica tecnica esistente, non diventano esiti editoriali positivi.

Senza riserva adeguata, può escludere la notizia: minimo del profilo invariato (sei per Italia), maggioranza italiana documentata, massimo due eccezioni mondiali e una shared-knowledge scientifica. Non deduce il focus da nomi o lingua delle testate. Senza metadati sufficienti sulla composizione si ferma.

## Coerenza della nuova versione

Il compositore conserva esattamente le clausole delle altre notizie, con speaker, mood, intensità, intent e sourceIds. Rimuove/aggiunge soltanto lo slot, il relativo titolo e cartello; filtra le fonti e il contesto non più usati; ricompila la sintesi dai titoli esatti rimasti. Non inventa riassunti fattuali né tronca titoli. La scaletta e lo score derivano dal nuovo copione. Il registro conserva la motivazione effettiva dell'esclusione, la riserva promossa e gli hash prima/dopo.

I rilievi locali raccolti nello stesso A/B vengono conservati e rimappati sulle nuove posizioni delle frasi: eliminare Gimbe non deve spostare la correzione Lancet sulla frase sbagliata. Eventuali problemi di profondità entrano nella stessa patch locale, con richiesta di contesto supportato e senza riempitivi. Le formule di apertura/chiusura e le clausole non coinvolte restano protette. La validazione locale non certifica la verità o la qualità narrativa: **A/B indipendenti devono riesaminare il nuovo hash**. Qualsiasi esito negativo blocca media e pubblicazione; l'OK manuale non viene creato dal recupero.

## Budget persistenti

- **Tre revisioni editoriali applicate**, stesso tetto del runner. Una sostituzione o esclusione consuma una revisione; una patch la consuma soltanto dopo validazione e applicazione atomica dello script con il nuovo contatore.
- **Al massimo cinque richieste di patch** e **due proposte invalide complessive**, senza reset dopo un successo o un riavvio. Una proposta respinta non consuma una revisione contenutistica; consuma comunque il budget delle richieste e degli invalidi. L'ultima proposta valida non autorizza altre revisioni oltre tre.
- **Due richieste di segmento di riserva**, con ID tentati conservati. Non prova indefinitamente nuove formulazioni dello stesso candidato.
- Il limite tecnico dei claim resta tre. Nessun contatore del job storico viene reinterpretato o rimborsato retroattivamente. Un testo già respinto sullo stesso hash e con revisioni esaurite non richiede altri A/B a pagamento.
- La finestra ordinaria non viene estesa. Il runner verifica il termine prima dei recuperi e dopo A/B. Nessun lavoro tardivo viene dichiarato pronto.

`editorialRecovery` è un campo opzionale persistente nel modello esistente, serializzato, salvato sotto lease e incluso nel dossier. Contiene richieste, invalidi, riserve tentate, decisioni e avviso di blocco. Il percorso ordinario `cdaily-v1` lo abilita nel worker; i port dei vecchi collaudi conservano la compatibilità. Non è stata aggiunta una pipeline parallela.

## Avviso di blocco

Al blocco registra immediatamente motivo, notizie non contestate dall'ultimo controllo, possibilità residua, secondi alla chiusura, tentativi e revisioni rimanenti. Le notizie non contestate sono esplicitamente **non approvate**, non una certificazione di pubblicabilità.

- Visibile nella redazione privata con titoli delle notizie e residui al momento del blocco.
- Conservato nel privato del job come `editorial-block.json`; il dossier positivo include `editorial-recovery.json`.
- Il medesimo runner Mac chiede una notifica locale macOS, deduplicata per esito. Nessun nuovo timer o invio email/social. Un problema di notifica lascia una ricevuta privata e non rilancia produzione o provider.
- La logica di notifica è collaudata con un notifier simulato; la visualizzazione reale dipende dalle autorizzazioni/impostazioni notifiche di macOS e non è stata certificata visivamente in questa prova. GUI e JSON rimangono il canale verificabile anche quando macOS silenzia i banner.

## Collaudo sul caso reale, senza toccare il job

Fixture catturata in `tests/tg/fixtures/editorial-recovery-20261028.json`, con provenienza e SHA del file originale. I dati conservati provengono dal job `6ae18be33a80c1de325ac369`; non sono stati sostituiti da nuove ricerche.

Verifica finale in sola lettura: stato `blocked`, revisione **21**, tentativi **3**, revisioni editoriali **3**, hash copione `7980e98456a41c18e5cf8e890be193cf96dfb6bdd3688eead059c00e7ba8a67a`, stessa cronologia (SHA `922f2b170ca5a7ec3f5d1e9d4fd75d473cac6947214dfe9911e4f6f0ed8f0a71`). Nel diario reale restano 36 record provider, ultimo completamento `2026-10-28T07:23:13.909Z`: **zero nuove chiamate** per questo collaudo.

Dimostrato sui dati catturati:

1. Gimbe classificata come notizia non utilizzabile per attualità; Lancet come correzione locale sulla clausola numerica.
2. Esclusione di Gimbe da testo, cartelli, titoli, fonti usate e score; tutte le altre clausole e relative proprietà preservate.
3. Rimozione puntuale della baseline Lancet non corroborata, senza riscrivere le altre notizie.
4. La riserva del vecchio report, priva dei dati completi nel vecchio snapshot, **non viene inventata né promossa**.
5. Il job catturato con budget esaurito si ferma senza nuovi provider, reset, sostituzioni o revisioni applicate.

**Limite concreto del testo originale:** esclusione Gimbe più correzione Lancet producono sette notizie e **696 parole**, sotto il minimo di profondità attualmente configurato. Non si dichiara quella bozza pronta: occorrerebbe una riserva completa o contesto pertinente documentato entro il budget. Non sono state abbassate le soglie di parole o del master per far passare il caso.

Il replay end-to-end positivo è pertanto un **collaudo tecnico controfattuale separato**, con budget iniziale disponibile, lunghezza sintetica esplicitamente segnalata e A/B simulati: verifica orchestrazione, vincoli, conservazione degli altri slot e nuovi giudizi sullo stesso hash. Non dimostra che un modello reale approverebbe un nuovo testo o che il Daily storico sia stato completato. Il testo di padding delle fixture non è destinato alla produzione. I test negativi di A e B dimostrano il blocco anche dopo il recupero.

## Verifiche eseguite

- Suite TG: **298 test, 267 superati e 31 integrazioni opzionali saltate**, nessun errore.
- Suite d'integrazione mirata su MongoDB **127.0.0.1:27018**, DB `conclavia_e2e_editorial_recovery`: **23 superati**, provider simulati. Verifica anche che due richieste (una invalida) persistano sotto lease come una sola revisione applicata.
- Avvisi locali: **due test superati**, con deduplicazione e gestione del notifier non disponibile senza rilancio.
- Typecheck finale sequenziale, lint e build Meeting verificati; output di build separato dal server locale. Una prima esecuzione parallela del typecheck ha incontrato file generati temporaneamente rimossi dalla build: controllo rieseguito dopo la build. Corrette anche le annotazioni TypeScript mancanti nel mock HTTP della nuova fixture, senza esclusioni o modifiche alle regole per aggirare errori.
- Nessuna modifica al kit condiviso, quindi nessuna nuova build richiesta a Onboarding. Nessun nuovo audio/video o pubblicazione.

Riferimenti di implementazione: `src/lib/tg/editorial-recovery.ts`, `pipeline.ts`, `editorial-patch.ts`, `selection-review.ts`, `coverage-recovery.ts`, adattatore del writer in `agents.ts`; persistenza in `types.ts`, `store.ts`, `TgRun.ts`; worker, stato/GUI e avvisi nel runner Mac esistenti. Nessuna modifica al calendario del 29.

## Aggiornamento successivo: durata flessibile

L’intervento [semplificazione del 28 ottobre](cdaily-simplification-20261028.md) elimina il minimo globale di 780 parole nel profilo Italia, senza eliminare i controlli per notizia o A/B. La composizione offline con sette notizie e correzione locale Lancet non richiede più padding per quel vincolo. Questo non modifica il job storico, i suoi tre tentativi/correzioni esauriti, né rende positivi i verdetti registrati; il master reale deve ancora durare almeno quattro minuti. Le precedenti osservazioni sulla soglia sono la diagnosi storica precedente alla decisione dell’utente.
