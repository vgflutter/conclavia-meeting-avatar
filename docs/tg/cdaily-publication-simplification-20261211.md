# Daily: storia dei blocchi e semplificazione del rilascio — 11 dicembre 2026

## Esito e perimetro

La cronologia documenta tre famiglie diverse: problemi reali del contenuto o dei media, indisponibilità tecniche, e recuperi che trasformavano un difetto locale o già superato in un arresto generale. La semplificazione utile consiste nel separarle e nel far giudicare a ciascun controllo le proprie prove. Non consiste nel considerare positivi i controlli negativi.

L'audit iniziale legge i documenti del consumer, `AGENTS.md` e il percorso locale del publisher, senza chiamate provider, letture o scritture del database, SSH, generazioni, approvazioni o pubblicazioni. Le successive correzioni, verifiche e distribuzione del bundle sono registrate separatamente sotto, con il relativo grado di conferma. Nessun budget o tentativo incerto viene riaperto. Alcuni incidenti riguardano prove private: la tabella non è un censimento delle esecuzioni produttive e **non permette di stimare una frequenza statistica dei blocchi**.

**L'errore `website-upload` delle 07:58 dell'11 dicembre non ha una causa precisa ricostruibile.** Il vecchio processo scartava stderr. La vulnerabilità del trasferimento senza scadenze proprie è stata dimostrata nel codice e corretta, ma non è una prova retroattiva della causa di quell'errore. Il Daily è stato verificato pubblico alle 08:14:44 CET; un vecchio esito negativo non va presentato come stato corrente. [Ricevuta e limiti della diagnosi](cdaily-run-20261211.md), righe 3–7 e 17.

## Autorità e regole correnti

Le decisioni successive superano i requisiti incompatibili conservati nei documenti storici:

- Avvio del Mac alle **06:30 Europe/Rome**, uscita del sito appena i controlli sono positivi. L'obiettivo orario non è un divieto di rilascio anticipato o tardivo nella stessa data.
- Dal 15 novembre il Daily automatico sul sito non richiede la conferma manuale dei media. `TG_MEDIA_REVIEW_MODE=ai` e `TG_PUBLISH_ENABLED=false` distinguono il sito dagli invii social del Mac.
- Il cutoff delle 08:45 è stato rimosso per il percorso automatico a calendario aperto. Restano la data dell'edizione e le scadenze esplicite delle prove isolate.
- Dal 3 novembre il numero delle revisioni editoriali non è un limite autonomo del runner Daily. Si conserva il controllo del progresso.
- Dal 28 novembre i tentativi e le richieste del Daily automatico sono telemetria; dal 30 novembre lo sono anche in `daily:test`. I vecchi tetti 3/80 dei rapporti di ottobre e metà novembre non descrivono automaticamente i blocchi correnti. Restano eventuali limiti monetari o dell'incarico espliciti, disponibilità e credito dei provider, contabilità cumulativa e marker incerti.
- Il numero desiderato di notizie e la durata indicativa non autorizzano riempitivi. La guida corrente prevede ricerca integrativa e conservazione dei servizi verificati quando non si raggiunge l'obiettivo; non ripristinare i vecchi minimi meccanici di parole come prova di qualità.
- Copertine, Short e distribuzione social hanno esiti propri. L'integrale non deve attendere un derivato fermo.

Il [contratto breve del rilascio automatico](cdaily-automatic-release.md) riassume il comportamento corrente. Questo documento conserva la storia e il dettaglio delle prove.

Riferimenti: `AGENTS.md`, righe 51, 59, 63–65 e 211–213; [produttore Mac](cdaily-mac-producer.md), righe 25–29, 62–67 e 144–161; [revisioni](cdaily-revision-budget-20261103.md), righe 5–32; [calendario aperto](cdaily-open-schedule-20261115.md); [derivati](cdaily-distribution-covers.md), righe 3–7 e 58. Le righe sono quelle osservate durante l'audit; i documenti collegati conservano il contesto.

## Cronologia delle cause dimostrate

| Data / ambito | Causa documentata | Risoluzione e limite della conclusione |
| --- | --- | --- |
| 25 ottobre, primo ciclo Mac | Due articoli della stessa testata presentati come origini indipendenti; una fonte estranea al fatto. Due richieste sperimentali troncate. Infine 404 parole respinte dalle soglie di profondità allora attive, prima della voce. | Schema e identificativi migliorati. I successivi contratti hanno eliminato il riempimento e i minimi rigidi del vecchio profilo. Le candidate non erano ancora notizie approvate. [Dossier](cdaily-first-mac-cycle-20261025.md), righe 5–7 e 15–21. |
| 27 ottobre, prova reale | Timeout del selettore; ripresa che consumava un giro editoriale e ampliava il catalogo; poi HTTP 429 con credito esaurito, erroneamente riaccodato come temporaneo. | Classificazione quota/rate limit e ripresa dello stesso giro; candidate persistite prima della fase successiva. Il credito esaurito rimane un blocco reale. [Incidente](cdaily-real-validation-20261027.md), righe 5 e 132–135; [correzione](cdaily-reliability-optimization-20261027.md), righe 13–25 e 45–48. |
| 27 ottobre, rehearsal storico | Solo il punto finale oltrepassava il PCM; tutte le lettere della parola erano dentro l'audio. Il fallback ASR ricevette un 429 il cui body non fu conservato. | Parser terminale corretto e take originali recuperabili senza nuova sintesi. Non è ricostruibile se quel 429 fosse rate limit, credito o altro. [Diagnosi](cdaily-alignment-diagnosis-20261027.md), righe 7, 27–33 e 88–94. |
| 28 ottobre, produzione | Crediti OpenAI esauriti all'avvio. Dopo ricarica, veri rilievi A/B e una patch con titolo non valido. | Ripresa con CAS e contatori conservati; il credito funzionava nella seconda esecuzione, ma ciò non rendeva approvato il testo. Il payload del titolo respinto non era conservato: non inventarne testo o lunghezza esatta. [Ricarica e seguito](cdaily-credit-recovery-20261028.md), righe 5–16 e 37–76. |
| 28–29 ottobre, prove private | Arresto per budget input; separatamente writer incompleto per `max_output_tokens`. In un'altra prova B indicava frasi corrette con indici errati, A ometteva citazioni e le patch potevano colpire il campo adiacente. | Budget preservato; capacità output del writer adeguata e usage degli errori conservato. Riferimenti testuali univoci, citazioni richieste e patch atomiche. Non sono nuove approvazioni degli output storici. [Budget](cdaily-private-real-validation-20261028.md), righe 3 e 16; [writer](cdaily-private-editorial.md), righe 84–99; [riferimenti](cdaily-ab-patch-fixes-20261029.md), righe 7–12. |
| 29 ottobre | Il riuso ammetteva una statistica definitiva per 30 minuti, mentre il gate applicava cinque minuti alla ricevuta più vecchia dell'intero insieme. | Cache e gate condividono la stessa validità per notizia; si rinnova soltanto il materiale scaduto, senza cambiare timestamp o ampliare l'eccezione statistica. [Correzione](cdaily-residual-closure-20261029.md), righe 39–47. |
| 30 ottobre–1 novembre | Il passaggio ai media riapplicava il TTL corrente a giudizi completati validamente; citazioni URL esplicite non risolte tramite ID; difetti temporali di singole storie trattati come globali. | Validità del giudizio congelato al proprio istante, distinta dal controllo corrente per nuova verifica o rilascio. Risoluzione di URL esplicitamente citati e recupero della sola storia interessata. [Contratti](cdaily-editorial-contracts-20261030.md), righe 60–86. |
| 3 novembre | Tre patch consumavano la quota di revisioni, anche quando il nuovo rilievo aveva una correzione locale ammissibile. | Quota autonoma eliminata; hash già tentati, richieste di prove identiche irrisolte e assenza di progresso restano protetti. Il replay arriva alla correzione successiva ma non prova che il nuovo A/B sarebbe positivo. [Decisione e replay](cdaily-revision-budget-20261103.md), righe 5–34 e 38–47. |
| 5–8 novembre | Arresti locali inutili: etichette diverse dello stesso editore trattate come errore globale; no-op in un batch che conteneva altre modifiche; veto indistinto su eventi futuri; finestre concorrenti di 24/36 ore e confronto obbligatorio col precedente pubblicato. | Origini normalizzate e recupero locale; batch valido giudicato interamente; annunci futuri distinti dai fatti avvenuti; edizioni autonome e due origini pertinenti entro 72 ore. Non sono ammissioni di prove false, sindacate o non pertinenti. [Registro delle correzioni](cdaily-quick-start.md), righe 127–137; [finestra](cdaily-source-window-20261108.md), righe 5–18. |
| 6–14 novembre | Ricorrenza di allineamenti vocali: limite 120/240 s incoerente; lettere finali fuori PCM; ASR sovrapposta lontano dalla parola da recuperare; prefisso nativo valido non riusato pienamente. | Recupero dei soli intervalli mancanti, conservando audio e prefisso validi. Parole diverse, intervalli impossibili o suffisso insufficiente restano bloccanti. [Registro vocale](cdaily-quick-start.md), righe 119–125; [caso del 14](cdaily-asr-prefix-recovery-20261114.md), righe 5–38. |
| 9 novembre, sessione privata | Un riscontro inconcludente successivo sostituiva nelle viste operative un passaggio precedente ancora valido, benché conservato su disco. | Continuità delle prove datate; gli originali restano citabili con la loro provenienza. Non significa risolvere automaticamente conflitti o rendere attuali prove scadute. [Caso ex Ilva](cdaily-evidence-continuity-20261109.md), righe 7–17. |
| 11 novembre, prova privata | Chromium non trovato. Dopo il recupero e render riuscito, vecchio errore tecnico rimasto in `candidate.issues` impediva il finale. | Chrome locale selezionato; residuo rimosso dal candidato soltanto dopo media e A/B verificati, conservandolo negli eventi storici. Nessun negativo editoriale cancellato. [Causa e correzione](cdaily-narrative-freshness-20261111.md), righe 117–140. |
| 13 novembre; 10 dicembre | Timeout e distacchi del tunnel Mongo. Il 13 i servizi recuperarono senza riavvio manuale. Il 10 fu corretto il client che poteva trattenere il worker anche prima del primo heartbeat. | Timeout socket limitato al runtime Mac e chiusura Mongoose. Non è dimostrata risolta la causa originaria dei distacchi di rete. [Osservazione del 13](cdaily-readiness-recheck-20261113.md), righe 39–53; `AGENTS.md`, riga 47. |
| 14 novembre | Dopo ricarica, controller e pipeline ammettevano la continuazione del job odierno, ma `recoverDailyCoverage` riceveva ancora il cutoff delle 08:45. | Scadenza della raccolta allineata alla stessa edizione iniziata; prove private e giorno precedente conservano i propri confini. Il cutoff generale del sito fu poi eliminato il 15. [Incidente](cdaily-credit-continuation-20261114.md), righe 5–17. |
| 15 novembre | Media tutti trasferiti, ma namespace pubblici root/0755 impedivano al publisher UID 1001 di creare la data e sostituire l'indice. Poi un rinnovo trovò un aggiornamento reale dei voli 760→1.421. | Proprietà corretta permanentemente. Il 15 è infine pubblico come edizione registrata datata, con aggiornamento dichiarato, su richiesta esplicita; il negativo corrente resta negativo. Il rinnovo AI non era necessario alla richiesta chiarita di caricare quel video esistente. [Permessi](cdaily-site-15-publication-20261115.md), righe 23–27; [esito](cdaily-site-15-publication-20261115.md), righe 5–15. |
| 16–19 novembre | Ricevute live di cinque minuti già scadute dopo il rendering; messaggio che attribuiva il blocco al video. Confusione fra mancanza di nuove citazioni e sviluppo sostanziale. | `releaseFreshness` separata, riuso dei giudizi e dei media identici, riscontro mirato e citazioni originali conservate. Il 16 pubblicato alle 08:54 senza nuova voce/render. I vecchi limiti numerici di rinnovo descritti nel documento vanno letti con gli aggiornamenti operativi successivi. [Diagnosi e ciclo](cdaily-release-freshness-20261116.md), righe 5–25 e 41–47. |
| 8–9 dicembre | Recupero ASR respingeva tempi imperfetti del contesto già certificato, pur avendo il bersaglio misurato correttamente. Sostituzione unica prevista per percentuali ma non per il finale letterale. L'errore diventava `TgEditorialError`→`blocked`, non reclamato dal timer. | Contesto nativo autorevole, misura del solo bersaglio e sostituzione unica estesa ai casi confermati inutilizzabili. Il 9 non era un arresto per budget o consenso mancante. [Diagnosi](cdaily-terminal-recovery-20261208.md), righe 5–25 e 39–94. |
| 9 dicembre, dopo il recupero vocale | Aggiornamento Knesset e chiusa sugli aiuti senza prova sufficiente; miscela locale `unsupported`/`unverifiable` non ammessa al correttore. Poi caricamento SSH lento e riconnessioni necessarie. | Ripresa automatica della stessa correzione circoscritta; nuovi A/B e media coerenti. `IPQoS=none` non mostrò beneficio stabile e non fu mantenuto. Pubblico alle 10:50:11. [Recupero e trasferimento](cdaily-terminal-recovery-20261208.md), righe 98–149. |
| 11 dicembre | Errore generico upload delle 07:58; causa precisa ignota. Vulnerabilità distinta nel codice: operazioni SSH senza scadenze proprie potevano trattenere il lock fino al timeout esterno di 45 minuti. | Diagnostica privata redatta; ACK ogni 64 KiB, watchdog di 60 secondi, tre tentativi da 10 minuti e ripresa verificata. Prova SSH privata positiva, non nuova pubblicazione. Il Daily era già pubblico alle 08:14:44. [Incidente e prove](cdaily-run-20261211.md), righe 3–27. |

## Matrice dei controlli e dei recuperi

Questa matrice distingue il comportamento desiderato e quello già documentato. Non attesta che ogni ramo del codice sia stato provato oggi.

| Condizione | Esito corretto | Recupero ammesso / cosa conservare |
| --- | --- | --- |
| Fatto centrale contraddetto o senza prova dopo riscontro | Blocco del contenuto interessato | Correzione circoscritta, riserva o esclusione; blocco dell'edizione se il residuo non è valido. Nuovi A/B. |
| Omissione essenziale, attribuzione falsa, cronologia fuorviante | Blocco editoriale | Correggere la versione; non retrocedere il rilievo a consiglio per raggiungere l'orario. |
| Hash, identità, file, citazioni, ricevute o lease incoerenti | Blocco integrità | Verifica del proprietario e del pacchetto. Nessun retry che aggiri l'incoerenza. |
| Parole diverse/mancanti o tempi bersaglio impossibili | Blocco media dopo il recupero ammesso | PCM e ricevute originali; riallineamento misurato o sostituzione unica quando consentita. Nessun tempo inventato. |
| Clock difettosi del solo contesto già certificato | Recupero locale | Il prefisso nativo resta autorevole; il bersaglio deve avere prove complete e valide. |
| TTL del riscontro live scaduto, media identici | Verifica di rilascio necessaria | Rinnovare il controllo corrente, conservando A/B e media congelati validi. La scadenza non dimostra un fatto falso. |
| Età del giudizio video positivo su input identici | Distinguere binding da freschezza | Non ricreare il video per il solo trascorrere del tempo nel percorso automatico corrente; progetto di allineamento descritto sotto. Integrità, negativi e freshness restano obbligatori. |
| Timeout, rate limit temporaneo, tunnel/upload interrotto | Attesa tecnica riprendibile | Checkpoint, backoff, `Retry-After`, timeout e rilascio del lock. Non consumare un nuovo giro editoriale per il solo trasporto. |
| Credito esaurito, autenticazione invalida, limite monetario esplicito | Blocco tecnico fino a cambio esterno | Errore classificato; nessun retry cieco né aumento implicito dei limiti. |
| Richiesta pagata con esito incerto | Attesa protetta | Marker e ricevute conservati; nessun addebito duplicato automatico. Mostrare l'operazione precisa. |
| Stesso hash e stessi rilievi irrisolti dopo il recupero | Arresto per assenza di progresso | Cronologia completa. Una versione nuova non eredita automaticamente il vecchio errore tecnico. |
| Preferenza stilistica marginale; obiettivo indicativo di parole/notizie/durata | Avviso | Bloccare soltanto un difetto concreto di comprensione o un limite tecnico reale, senza riempitivi. |
| VTT valido localmente, assente nei frame grezzi | Nessun secondo veto sull'esistenza del track | Il modello giudica le prove visive osservabili; i controlli locali certificano testo, tempi e sidecar. |
| Copertina o Short mancanti | Attesa del solo derivato | Il Daily integrale prosegue; ricevuta separata, retry del solo asset, nessuna rigenerazione del master. |
| Invio social o Spotify assente/fallito | Esito della distribuzione | Il sito già pubblicato resta pubblicato. Prova reale della task/connettore distinta dalla disponibilità del prompt. |
| Provider `ok:true`, processo exit 0 o servizi caricati | Telemetria, non prova del prodotto | Leggere esito editoriale, ricevuta sito e ricevute dei canali separatamente. |

Il percorso corrente descrive già recuperi locali, autorità del VTT, controllo finale circoscritto, retry tecnici e riuso dei master: [guida Mac](cdaily-mac-producer.md), righe 145–161. Short e canali sono indipendenti: [contratto](cdaily-distribution-covers.md), righe 3–7 e 58. Il recupero senza progresso è documentato in [revisioni](cdaily-revision-budget-20261103.md), righe 25–34.

## Audit statico del publisher: TTL video e freschezza

Sul sorgente locale osservato durante l'audit non esiste un ulteriore TTL video applicato direttamente da Deploy:

1. `conclavia-deploy/remote/daily_site.py:276` riceve i media sotto lock, chiama il bundle publisher con `validate-upload` e confronta metadati, byte e hash. Non interpreta autonomamente `finalReview.checkedAt`.
2. `scripts/tg/site-publisher.ts:41` delega `validate-upload` a `assertSiteReady`.
3. `src/lib/tg/site-publication.ts:76` richiede, fra gli altri vincoli, `publicationAuditIsCurrent` e `approvalIsBound`.
4. `src/lib/tg/review.ts:71` verifica l'approvazione AI con `finalReviewIsBound(job, now, Infinity)`: binding del giudizio ai media, senza TTL video aggiuntivo. Il controllo corrente dei fatti resta separato.
5. `conclavia-deploy/lib/daily-site.mjs:131` ricontrolla il pacchetto dopo lo staging. Se è scaduta l'attualità, usa il completamento limitato e rifiuta cambiamenti dei media prima del rilascio.

La diagnostica `diagnose-upload`, invece, nel sorgente iniziale `scripts/tg/site-publisher.ts:39` mostrava `current.final` con il default di sei ore e `current.audit` sul vecchio audit, pur potendo avere approvazione valida. Era un difetto della proiezione diagnostica, non un ulteriore gate di pubblicazione.

Il ramo usa ora il nuovo helper puro `src/lib/tg/site-upload-diagnostics.ts`: `current.audit` legge `publicationAuditIsCurrent`, quindi anche la ricevuta separata di attualità, e `current.final` legge `releaseVideoIsBound`, con il perimetro ristretto del riuso video. `originalReports` conserva separatamente i timestamp, l'età e `validWithAgeLimit` dei giudizi originari calcolati con `auditIsCurrent` e `finalReviewIsBound`. Non vengono cambiati timestamp, ricevute o gate. `atApproval` valuta lo snapshot conservato a quel clock e non ricostruisce una ricevuta storica assente.

Cinque test offline del nuovo helper verificano pacchetto immutabile oltre sei ore, freschezza inizialmente assente e poi rinnovata, manomissioni di contenuto/media/ricevuta, negativi, scadenza, manuali e giorno successivo. Il test del rinnovo vieta `fetch`; tutti conservano i timestamp originali. ESLint, typecheck senza file incrementale e `git diff --check` positivi. Nessun file Deploy modificato e nessuna azione DB o chiamata provider nella verifica.

L'ispezione locale, da sola, non certifica quale bundle sia installato sul server. Il successivo esito del comando di distribuzione coordinato è distinto dal postflight e viene riportato sotto.

## Stato delle semplificazioni di questo incarico

| Intervento | Stato accertato in questa revisione |
| --- | --- |
| Cronologia, matrice e separazione dei precedenti dalle regole correnti | Documentate qui; nessun comportamento produttivo cambiato dal documento. |
| Trasferimento resumable, diagnostica redatta e retry-pending | Già implementati e verificati nell'incarico precedente dell'11 dicembre; ricevute e limiti in [run dell'11](cdaily-run-20261211.md). |
| Separazione Shorts/copertine/social dall'integrale | Già prevista dal contratto e dalla guida corrente; non una novità attribuita a questo audit. |
| Riuso del giudizio video immutabile oltre sei ore nel solo Daily IT automatico sito corrente | Implementato e congelato dall'agente responsabile di policy/review/pipeline/completamento. La regressione precedente riproduce media e A/B vincolati rimandati alla fase media per il solo default temporale. `releaseVideoIsBound` mantiene la politica preesistente per manuali, altri prodotti, archivi e prove e richiede il binding degli input. Publisher distribuito con postflight completo positivo, dettagli sotto. |
| Allineamento del publisher Deploy al nuovo riuso video | Audit concluso: il publisher già verifica il binding con `Infinity`; nessun fix Deploy richiesto o applicato qui. |
| Diagnostica che mostri separatamente binding e freshness dagli indicatori dei giudizi originali | Implementata localmente in `site-upload-diagnostics.ts` e nel ramo `diagnose-upload` di `site-publisher.ts`; cinque nuovi test offline, lint, typecheck e diff-check positivi. È una proiezione di sola lettura, non una nuova approvazione. |
| Copertine eseguite fuori dal percorso critico del Daily | Implementato e congelato localmente dall'agente responsabile di `worker.ts`, `mac-agent.mjs` e `mac-after-daily.mjs`: solo coda durante il render; stato Daily pubblicato persistito immediatamente; JPG in un processo successivo alla verifica pubblica di data/chiave, con `mac-covers.lock` e `mac-last-covers.json`. Il primo passaggio lasciava Ma quindi? nel percorso precedente; il secondo, documentato sotto, separa anche la rubrica. |
| Staging locale del trasferimento riusabile | Implementato e congelato localmente in `prepare-site-upload.ts` e nel nuovo `site-upload-staging.ts`: SHA-256 e dimensioni di sorgente e destinazione, riuso senza ricopia, copia atomica se mancante o corrotta, symlink respinti. Nessun riuso implicito della freschezza. |
| Verifiche di copertine e staging | Il responsabile comunica 29 test MJS di controller/handoff/processi e 21 test TS di sito/copertine/staging, lint e diff-check positivi. Inclusi quattro nuovi test di staging, due di controller, uno della coda copertine e uno del contratto del sito. Nessun SSH, provider o DB reale; retry/ACK del trasporto preservati. |
| Residuo gate testuale nel riuso dei giudizi | Implementato e congelato localmente: `factualAuditIsCurrent` usa `substantiveOnly` nel perimetro di `dailyScopedReviewEnabled`, come già la pipeline corrente. Il caso marginale «prossima storia» con A/B/media coerenti non invalida più il binding; JSON pronunciato, contratto legacy e A negativo restano bloccanti. |
| Protezione della lease nel completamento limitato | L'agente responsabile ha integrato `watchWorkerLease` in `complete-site-release.ts`, combinando il suo segnale con l'abort del comando e mantenendo i checkpoint protetti. Nessuna concessione a una lavorazione che abbia perso la proprietà. |
| Verifiche del riuso video, gate testuale e lease | Freeze comunicato dal responsabile: 72/72 test pertinenti positivi, inclusi sette nuovi casi in `release-video-proof.test.ts`; lint, typecheck completo e diff-check positivi. Il publisher importa `review.ts`: il coordinatore ha ricompilato e distribuito il bundle tramite il CLI standard. Installazione e postflight completi positivi, dettagli sotto. |
| Spazio disponibile sul server | Rischio operativo residuo esterno a queste correzioni. Nessuna pulizia, retention o nuova politica automatica dello storage implementata nell'incarico. |

## Verifiche complessive e distribuzione coordinata

Esiti comunicati dal coordinatore, distinti dalle verifiche sintetiche dei singoli agenti:

- Suite TG ampia: **1.089 positivi, 41 fallimenti, 39 esclusi**. Non è una suite interamente verde.
- I 22 file falliti sono stati riprovati in una copia isolata con le inverse esatte dei soli cambi dell'incarico, senza reset a `HEAD`: 149 test, 106 positivi, gli stessi 41 fallimenti e due esclusi. Nomi e diagnostiche coincidono **41/41**. Il nuovo helper diagnostico e i suoi cinque test sono aggiunte isolate e non cambiano i moduli importati da quei 22 file. La prova non rende innocui i difetti preesistenti; non rileva nuovi fallimenti attribuibili a questi cambi. Ricevute temporanee: `/private/tmp/daily-release-task-baseline-lgwl8j7v/comparison.json` e `failure-diagnostics-comparison.json`.
- Verifiche Mac: 32 test positivi e un caso inizialmente impedito da `EPERM`, poi passato fuori sandbox.
- Deploy: 88 test Node, 83 Python e un'integrazione Caddy nativa positivi.
- Build Meeting positiva. Le verifiche mirate di diagnostico, riuso video e derivati restano elencate separatamente, senza sommare suite sovrapposte.
- Nessuna nuova verifica A o sintesi TTS dell'incarico, nessuna riapertura di budget e nessuna nuova edizione prodotta per ottenere un positivo.

Il coordinatore ha eseguito il CLI standard `daily-site deploy`. Il comando ha restituito `installed=true`, timer attivo e abilitato, database connesso e `appRestarts=false`. Nuova release indicata: **`site-1797023121595-35da03f8`**, precedente **`site-1796374612171-43bf04f0`**.

**Postflight completo positivo**, comunicato dal coordinatore e registrato in [publisher-activation.private.json](../../../conclavia-deploy/.local/daily-simple-20261211/publisher-activation.private.json), con `verified=true` e tutti gli otto controlli positivi: CJS e helper installati corrispondono alla candidata, immagine runtime invariata, identità e istanti di avvio delle applicazioni invariati, timer attivo e abilitato. Indice, `latest`, pagina odierna e `release.json` mantengono gli hash pubblici precedenti e la chiave dell'11 dicembre `e48e4f8c5d4eef8b84767878942baf92d3151606a2526dc06cf066338626a39c`. Nessun riavvio applicativo, nuova pubblicazione manuale, generazione o TTS.

La lettura Mac delle **21:59 CET dell'11 dicembre** riporta `website-published`; il figlio copertine risulta in attesa e non è registrato un errore Mac. È un'osservazione a quell'ora, non una promessa sullo stato successivo o sull'esito della prossima edizione. Un'attesa del figlio non retrocede la ricevuta del Daily pubblicato. La distribuzione del publisher non equivale a generare o pubblicare un'altra edizione.

## Possibili consolidamenti successivi

Il contratto breve fissa già le responsabilità e il trattamento degli esiti. I punti seguenti sono possibili estensioni di uniformità tra tutti i chiamanti e della presentazione degli stati; non sono nuovi gate, chiamate o lavorazioni avviati da questo documento.

1. **Classificazione comune degli esiti.** Worker, timer e GUI devono distinguere contenuto/integrità bloccante, attesa tecnica riprendibile e avviso/accessorio. Un errore generico non deve convertire un recupero locale in un arresto globale. Conservare le cause originali e le ricevute invece di cancellare lo storico.
2. **Un'autorità per ciascuna prova.** A per fatti e attualità; B per comprensione e omissioni sostanziali; controlli locali per file/audio/VTT; finale per difetti video osservabili; controllo al rilascio per sviluppi successivi. Non aggiungere un secondo revisore per ricertificare una misura locale già disponibile.
3. **Stato pubblico distinto dal job.** Esibire produzione, rilascio e distribuzione separatamente. Il 15 novembre il job resta tecnicamente `blocked` ma ha una ricevuta pubblica `recorded`; l'11 dicembre la pubblicazione supera il vecchio errore upload. Né `ready` né exit 0 attestano un post social.
4. **Guida corrente breve e storia separata.** I documenti storici non devono ripristinare limiti eliminati o apparenti richieste di consenso. Questo registro non sostituisce il contratto del prodotto né autorizza nuove prove pagate.
5. **Riuso governato da identità e progresso.** Lo stesso input verificato può essere riusato secondo il proprio contratto; una correzione del parlato richiede invece nuova versione e media corrispondenti. Conservare marker incerti, CAS, lease, hash e controllo delle correzioni inefficaci.

## Rischi residui

Mac spento, sonno/coperchio o sessione non disponibile; rete e tunnel; provider indisponibili, credito o limiti monetari; audio non recuperabile; contraddizioni e lacune sostanziali; ricevute/file alterati; collisioni o lavoro concorrente; assenza di progresso. Le correzioni non dimostrano l'impossibilità di nuovi blocchi.

La disponibilità dei servizi e un GET dei metadati dei modelli non provano credito futuro o riuscita del prossimo Daily. La presenza di un prompt Work non prova task attiva o consegna social. Le verifiche del sito e dei canali devono avere ricevute proprie; non occorre rifare il Daily per verificarle. Riferimenti: [Mac](cdaily-mac-producer.md), righe 93–95 e 183; [preflight del 13](cdaily-readiness-recheck-20261113.md), righe 39–53; [task Work](cdaily-work-publication-task.md).

## Secondo passaggio: ulteriori attriti verificati

Alla domanda successiva dell'utente «siamo sicuri non ci sia altro da semplificare?»,
il secondo audit ha individuato cinque casi ulteriori nel codice corrente.
Sono distinti dagli incidenti storici e non vengono attribuiti retroattivamente
all'errore delle 07:58.

| Caso riprodotto | Semplificazione richiesta |
| --- | --- |
| Dopo la conferma pubblica, `finishDaily` attende ancora Ma quindi? fino a 35 minuti sotto `mac-producer.lock`. | Coda con worker, lock e ricevuta propri; conservare checkpoint e recuperi della rubrica. |
| `daily-agent tick` verifica la chiave OpenAI prima di restituire un job terminale esistente. | Richiedere la chiave soltanto per il lavoro attivo, mantenendo heartbeat e contratto dell'edizione. |
| Il completamento limitato ammette `reviewing` con attualità `checking`, ma il runtime non abilita la ripresa dello stesso controllo. | Riprendere la stessa ricevuta e gli stessi input, senza un flag di trasporto improprio. |
| Il rinnovo dei soli controlli legge credenziali e configurazione vocali correnti e interrompe la lease al primo errore Mongo. | Usare l'identità del media congelato e la scadenza della lease confermata; sintesi sempre vietata. |
| Una descrizione completa identica al titolo impone una patch prima di A/B. | Nel percorso automatico corrente non esigere parole diverse; conservare completezza della copia e giudizi sostanziali A/B. |

Snapshot esatti dei file precedenti, manifest e verifiche del secondo passaggio
sono conservati in `.local/daily-simple-second-pass-20261211/`. Tutti i cinque
casi sono stati corretti, con revisione indipendente del recupero e senza
nuove generazioni o pubblicazioni richieste per la verifica.

Il worker della rubrica usa `mac-ma-quindi.lock` e `mac-last-ma-quindi.json`.
Le prove di processo mostrano due tick Daily conclusi mentre la rubrica è
pendente, un solo runtime della rubrica e nessuna modifica della ricevuta Daily
da parte del figlio. Il tick terminale senza chiave mantiene l'heartbeat; nuovi
job e riprese attive senza chiave si fermano prima di accodare o avviare il worker.

Il recupero del rilascio è provato anche sulle entry reali, con sole dipendenze
simulate: errore temporaneo tipizzato, `queued` con backoff, seconda entrata
e medesimi round, ricevuta, media e contatori. Errori sconosciuti, autenticazione,
crediti e limiti di budget non vengono riaccodati. La rivalidazione conserva il
fingerprint vocale registrato e gli hash dei file senza aprire la sintesi; un
errore temporaneo del rinnovo Mongo usa il tempo già confermato della lease.

Per la descrizione, la prova precedente osservava quattro test positivi e due
fallimenti; dopo la singola condizione corretta sono sei positivi. Una copia
vuota o incompleta, A/B negativi e il contratto legacy mantengono i rispettivi
blocchi. Il positivo termina a `editorial_ready`, senza fingere media o
approvazioni reali.

Verifiche del coordinatore:

- Suite TG completa: **1.102 positivi, 41 fallimenti, 39 esclusi** su 1.182 test.
  I 13 test aggiunti passano. Gli stessi 41 fallimenti del primo passaggio hanno
  gli stessi file, nomi e diagnostiche d'errore: nessun fallimento nuovo o
  modificato nel confronto. Il debito preesistente resta aperto; la suite non è
  interamente verde. Prove in `validation/tg-all.tap` e
  `validation/tg-failure-comparison.json`.
- Controller Mac e Daily: 38 test positivi; fixture del renderer loopback:
  un ulteriore test positivo. Le verifiche mirate del recupero e del riepilogo
  sono incluse nella suite TG e non vanno sommate di nuovo.
- ESLint, typecheck e controllo del diff positivi nei due gruppi di modifiche.
- Build Meeting isolata positiva in
  `.next-build-daily-simple-second-pass-20261211`; `tsconfig.json` e
  `next-env.d.ts` ripristinati byte per byte. Fingerprint dei sorgenti invariati
  durante la build; Kit invariato. Restano gli stessi due avvisi di tracing su
  vecchi MP4 locali assenti, distinti dall'esito positivo della compilazione.
  Ricevuta in `consumer-build-summary.private.json`.

Alle **22:51 CET dell'11 dicembre**, una lettura locale senza provider, DB o SSH
ha osservato i tre LaunchAgent caricati, Daily `website-published` con la stessa
chiave odierna e una nuova ricevuta separata Ma quindi? `absent` delle 22:50 CET.
`mac-last-error.json` assente. Il runner installato punta al checkout canonico e
rilegge gli script a ogni tick: la separazione è stata usata dal timer ordinario,
senza lanciarlo manualmente per questa prova.

La compilazione del publisher in memoria produce gli stessi byte del bundle
già installato, SHA-256
`35da03f8a77a22052473b73eb0c22519764ed20b2e9a2fd625220aa3ba78f83c`.
Nessun altro deploy o riavvio del server è necessario per questi cambi al
produttore Mac. Prova: `validation/publisher-equivalence.json`.

Le prove non attestano l'addebito exactly-once di una richiesta LLM interrotta
da un hard kill prima della ricevuta: è un limite preesistente della politica
ordinaria, non riscritto da questo recupero. Cache completate, ledger cumulativi
e marker già presenti non sono cancellati o azzerati.

## Terzo passaggio: crash e completamento senza provider

Alla successiva richiesta «fai ancora una verifica», tre controlli indipendenti
hanno riprodotto e corretto ulteriori casi. Sono difetti verificati offline,
non cause accertate dell'incidente mattutino.

| Caso riprodotto | Correzione verificata |
| --- | --- |
| Crash dopo la creazione del lock esclusivo e prima della scrittura del PID: file vuoto, due tick successivi entrambi bloccati prima del preflight. | Il PID viene scritto in un temporaneo privato e pubblicato tramite hard link esclusivo sullo stesso filesystem. Un crash durante la scrittura lascia un temporaneo che non blocca i tick; dopo la pubblicazione resta il recupero ordinario del PID morto. |
| Controlli A/B, video e attualità già positivi, checkpoint ancora `reviewing`: il core può completare senza provider, ma il controller richiede la chiave AI. | Fase interna `finalize` e helper `release-completion.ts`, ricalcolati prima del worker e dopo il claim. La chiusura dispone soltanto dei checkpoint, senza runner, provider, configurazione voce o render. |
| `SIGTERM` durante il rinnovo dopo upload: `AbortError` trattato come stop definitivo, job `blocked`, tick successivo `stopped`. | Nel solo percorso `--after-upload`, un segnale effettivo del processo oppure gli errori temporanei ammessi conservano `ready` se la ricevuta è invariata; un nuovo round `checking`/`passed` torna in coda con backoff mantenendo integralmente la propria ricevuta. |

Il lock mantiene le protezioni su proprietari vivi e file malformati già
presenti. Cinque prove con processi reali e filesystem temporaneo coprono crash
durante la scrittura, owner vivo esclusivo, crash dopo la pubblicazione, lock
malformato ed errore di scrittura. Prima del fix due casi fallivano; dopo il fix
sono cinque positivi. Il distinto meccanismo precedente di rimozione di un lock
stale non è stato ridisegnato.

La chiusura senza provider ricontrolla identità, attualità e segnale di abort
dopo ogni rilettura e prima del checkpoint. L'audit indipendente ha anche
riprodotto un abort durante una lettura, poi corretto e coperto dai test.
Scadenza delle evidenze: stessa ricevuta `passed`, stessi media e coda con
backoff. Input alterati o negativi: nessuna approvazione. Cancellazioni e altri
stati terminali vengono riconosciuti prima di calcolare digest di dati che
possono essere stati rimossi. Il percorso resta limitato al Daily automatico
corrente, con modalità AI; manuali, prove, archivi e Ma quindi? sono esclusi.

Il recupero dopo upload conserva un archivio privato del checkpoint interrotto
e usa CAS su proprietario, lease, stato e revisione. Un nuovo negativo, una
cancellazione, un input cambiato o una proprietà persa non sono sostituiti dalla
vecchia approvazione. Un generico `AbortError` senza segnale del processo non
diventa un errore temporaneo. Ledger, round, budget e media restano quelli già
registrati; il codice Deploy esistente comprende già il ritorno in coda.

Verifiche del coordinatore:

- Suite TG completa: **1.118 positivi, 41 fallimenti, 39 esclusi** su 1.198 test.
  I 16 casi TG aggiunti passano. File, nomi e diagnostiche dei 41 fallimenti
  coincidono con il secondo passaggio; nessun fallimento nuovo o modificato.
- Controller Mac/Daily: **43 test positivi**, inclusi i cinque nuovi casi del
  lock. Le suite mirate sono comprese in questi totali e non vanno sommate.
- Typecheck, ESLint e controllo del diff positivi sui file modificati;
  revisione indipendente del completamento senza provider positiva.
- Build Meeting isolata positiva in `.next-build-daily-third-check-20261211`;
  configurazione ripristinata byte per byte, sorgenti invariati durante la
  build e Kit invariato. Due avvisi di copia dei vecchi artefatti locali nel
  tracing (`ENOENT`/`EISDIR`) restano distinti dall'esito della compilazione.
  Il relativo standalone non è stato distribuito. Ricevuta:
  `consumer-build-summary.private.json`.

Alle **23:28 CET dell'11 dicembre**, indice e ricevuta pubblici letti via HTTP
coincidono per data, chiave, URL e `distribution.eligible=true`. Alle **23:41 CET**
il timer ordinario aggiorna ancora `website-published` sulla stessa chiave, con
tre LaunchAgent caricati e nessun `mac-last-error.json`. È una verifica corrente
del Daily già pubblicato, distinta dalle riproduzioni offline dei tre difetti.

I 56 input applicativi del bundle publisher già verificato mantengono tutti i
rispettivi SHA-256: nessun nuovo deploy del server è richiesto. Snapshot, patch,
TAP, confronto dei fallimenti e ricevute sono conservati in
`.local/daily-third-check-20261211/`. Le prove non avviano una nuova puntata,
sintesi vocale o pubblicazione per ottenere un positivo.
