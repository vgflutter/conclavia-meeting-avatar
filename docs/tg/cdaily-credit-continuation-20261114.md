# Daily del 14 novembre: ripresa dopo ricarica

## Causa e correzione della finestra

Il job ordinario `6af7f5903a80c1de325ac6a1`, avviato alle 06:45 Europe/Rome, si era fermato per credito OpenAI esaurito. Dopo la conferma della ricarica da parte dell'utente è stato riaccodato attraverso `resumeEditorialJob`, senza azzerare tentativi, consumi o selezione conservata.

La prima ripresa, alle 09:13, si è fermata **prima di nuove chiamate provider**: il controller e la pipeline ammettevano già la continuazione di un'edizione odierna avviata, mentre `recoverDailyCoverage` riceveva ancora il cutoff delle 08:45. È un difetto nel passaggio della scadenza, non un nuovo errore di credito o un verdetto editoriale.

`editionRecoveryDeadline` allinea ora la raccolta alla regola di continuazione già applicata dal controller: un'edizione ordinaria iniziata può completare la raccolta entro la fine della propria giornata locale. Una prenotazione mai avviata conserva il cutoff ordinario; i processi privati conservano la propria scadenza esplicita; un'edizione del giorno precedente non riceve una proroga. La finestra di pubblicazione non cambia.

La riapertura dello stop intermedio è circoscritta alla conferma di ricarica, stessa giornata, solo errore di finestra, giro di raccolta ancora iniziato e nessuna ricerca/copione/media/approvazione salvata. Gli altri stop sostanziali non vengono riaperti. Il claim successivo consuma normalmente il terzo e ultimo tentativo tecnico.

## Esecuzione e vincoli

La seconda ripresa è avviata alle 09:27 tramite il normale `scripts/tg/mac-agent.mjs tick`, con Node configurato e protezione temporanea dalla sospensione. Stesso job e giro di raccolta, stessi modelli e budget cumulativi. Lo snapshot tecnico scaduto viene aggiornato nello stesso giro secondo la regola esistente; non si presentano come attuali evidenze vecchie.

Non sono modificati scheduler, configurazione produttiva, job precedenti, controlli A/B, freshness, stacchi audio o criteri editoriali. Il percorso completo resta subordinato ai normali controlli, con approvazione manuale media e pubblicazione automatica disabilitata. La conferma di ricarica non è una verifica del saldo: fa fede la prima risposta provider riuscita della ripresa.

## Verifiche locali

47 test superati e 4 integrazioni opzionali inizialmente saltate, typecheck ed ESLint mirato senza errori. Rieseguiti poi i due file di ripresa con `TG_INTEGRATION_TESTS=true`: **7/7 test positivi, nessuno saltato**, inclusi CAS, lease, claim e conservazione dei contatori su MongoDB reale isolato `conclavia_e2e_credit_window`, mai sul database del prodotto. Nessun provider nei test.

Aggiornata la fixture B sintetica per il contratto dossier attivo dal 14 novembre e rimossa un'aspettativa ormai superata del test di ripresa: le tre riparazioni editoriali non sono più da tempo un limite autonomo, mentre i tre tentativi tecnici restano vincolanti. Nessun limite produttivo è stato allentato.

Un test preesistente di `coverage-recovery.test.ts` continua ad aspettarsi il vecchio minimo di tre notizie e la vecchia finestra di 24 ore, superati dalle politiche di novembre: fallimento documentato, senza ripristinare criteri obsoleti. I casi della nuova scadenza sono verificati anche chiamando realmente `recoverDailyCoverage` con provider sintetici vietati.

Ricevute e log privati: `.tg-artifacts/6af7f5903a80c1de325ac6a1/`, inclusi snapshot precedenti alla ripresa, diario provider cumulativo e `credit-topup-resume-complete.log`. L'esito della produzione deve essere letto dal job reale, non dedotto dai test.

Alle 09:29 è riuscita la prima chiamata della ripresa (`tg_source_selection`, risposta nativa alle 08:29:07 UTC): ricarica operativamente utilizzabile, senza chiamate di saldo o probe a pagamento.
