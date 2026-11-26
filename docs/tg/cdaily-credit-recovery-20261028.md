# Ripresa esplicita dopo ricarica crediti — 28 ottobre 2026

## Correzione circoscritta

L'avvio automatico delle 06:45 del 28 si è fermato nella selezione: `credits_exhausted`, primo tentativo, nessun copione. L'utente ha confermato la ricarica e autorizzato la correzione minima per riprendere lo stesso job senza reset.

Il recovery editoriale esistente accettava soltanto `blocked` con ricerca e copione. Ora accetta anche `failed` per credito esaurito, **esclusivamente con conferma esplicita**:

```sh
npm run daily:agent -- run --resume-editorial --resume-after-credit-topup
```

Il nuovo flag è valido soltanto con `run --resume-editorial`; non viene usato dal timer. Non dichiara verificato il saldo e non effettua chiamate di prova: la prima chiamata necessaria della pipeline verifica operativamente la disponibilità. Un nuovo esaurimento ferma ancora il job senza retry automatico.

- `canResumeEditorial` ammette lo stato tecnico solo con `creditTopUpConfirmed`, errore classificato `credits_exhausted` non retryable e almeno un tentativo già registrato.
- `resumeEditorialJob` riaccoda con CAS su stato/revisione e con entrambi i lease liberi/scaduti. Registra la conferma nella cronologia, conserva errore tecnico, ricerca, copione, coverage recovery e contatori. Il claim successivo incrementa normalmente il tentativo: nessun azzeramento.
- Restano il massimo di tre tentativi tecnici e tre correzioni editoriali. Media, pubblicazioni o approvazioni già presenti impediscono questa ripresa. Nessun errore permanente diverso dal credito esaurito viene riaperto.
- Il runner conserva il controllo sulla finestra odierna e gli stessi flag solo testo, nessun audio/video o publisher. A/B e approvazione manuale restano obbligatori.
- Nessuna modifica a modelli, effort, prompt, criteri editoriali, calendario o identità Alex 2. Nessuno script specifico per giornata.

## Verifiche

**26 test superati**, comprendenti policy di ripresa, MongoDB reale isolato, recovery precedente, patch editoriali, indipendenza A/B e affidabilità provider. Typecheck completo ed ESLint dei file modificati superati.

```sh
TG_INTEGRATION_TESTS=true MONGODB_URI=mongodb://127.0.0.1:27018 MONGODB_DB_NAME=conclavia_e2e_credit_recovery node --conditions=react-server --import tsx --test --test-concurrency=1 tests/tg/credit-topup-resume.test.ts tests/tg/editorial-resume.integration.test.ts tests/tg/editorial-optimization.test.ts tests/tg/reliability.test.ts
```

La fixture Mongo verifica: conferma obbligatoria; conservazione dei contatori e dati; rifiuto con lease produzione o pubblicazione attivo; un solo successo fra due riprese concorrenti; nessun secondo claim concorrente; incremento da uno a due tentativi senza reset. Le regressioni precedenti verificano A/B sullo stesso hash e assenza di media con verdetti negativi.

Prima esecuzione Mongo bloccata dal sandbox (`EPERM` su loopback); rieseguita con accesso locale autorizzato. Una seconda esecuzione parallela ha incontrato il vincolo unico edizione/data perché due fixture usavano la stessa data nello stesso DB di test. La verifica finale sequenziale supera tutti i 26 test. Nessuna fixture è stata salvata nel database del prodotto e nessun provider è stato chiamato dai test.

## Ripresa reale

Avviata alle circa **07:56 Europe/Rome** attraverso il comando sopra sul job esistente `6ae18be33a80c1de325ac369`. Il risultato reale, distinto dal collaudo, è documentato sotto. L'entrypoint resta vincolato alla finestra ordinaria: nessuna estensione per far passare il test.

### Esito reale: recovery riuscito, copione bloccato

La produzione ripresa è iniziata alle **07:56:56.332** ed è terminata alle **08:06:00.485 Europe/Rome**: **9 minuti e 4,153 secondi** di pipeline fino al blocco. Questo non misura il completamento di un editoriale verificato e non dimostra il raggiungimento dell'obiettivo 10–15 minuti. La preparazione/correzione/test in Codex prima dell'avvio ha richiesto circa tre minuti, distinta da questa durata. Il tempo dalla creazione originale del job delle 06:45 include invece oltre un'ora di attesa per credito e autorizzazione: non va presentato come tempo di elaborazione.

Il contatore è passato da **1 a 2 tentativi**, senza azzeramenti. La selezione è rimasta al **giro 1/3**; lo snapshot precedente, più vecchio di 30 minuti, è stato aggiornato nello stesso giro come previsto. La ricarica è risultata operativamente disponibile: nessun nuovo errore provider nelle 25 chiamate della ripresa.

973 articoli raccolti, 240 considerati, 733 non presentati; dieci candidate proposte, otto selezionate, una esclusa e una riserva. Per gli articoli non valutati individualmente non sono state fabbricate motivazioni. L'ex Ilva è esclusa perché la specifica novità sull'impegno pubblico non aveva due riscontri; la mostra di Laika è riserva per il budget di composizione, non bocciata fattualmente. Le motivazioni registrate e i punteggi sono nel privato `selection-recovery-report.md`.

| Fase | Durata reale |
| --- | --- |
| Raccolta/selezione/corroborazione | 2:32,962 |
| Prima scrittura | 1:46,810 |
| Prima patch locale, controllo di profondità | 1:13,768 |
| Prove aggiornate per A/B | 0:38,901 |
| A | 2:13,311 |
| B, concorrente con A | 1:45,854 |
| Seconda patch locale, rifiutata dal validatore | 0:38,209 |
| Pipeline complessiva fino all'arresto | **9:04,153** |

Le durate A/B non si sommano: sono partite sullo stesso snapshot alle 08:03:08. Il campo di telemetria `ok: true` indica la chiamata completata, **non un verdetto editoriale positivo**.

**Entrambi i verdetti sono negativi** sullo stesso hash `e67b5f9c3d168e798b537854391e7a16ca3801f41dbe47779911cd80d99df83e`:

- A richiede chiarimenti/correzioni sulla formulazione della concausa nella morte di Fakir e sul riferimento non corroborato a una richiesta della Commissione di garanzia per lo sciopero. Sono rilievi conservati nel rapporto del job, non una verifica indipendente aggiuntiva svolta da Codex.
- B segnala linguaggio da nota di audit nel parlato («nelle fonti disponibili qui»), con esito negativo sulla coerenza/naturalezza.
- La seconda patch generata per affrontare i rilievi è stata respinta con **«Titoli video non validi»**, prima di poter essere applicata. Le due correzioni sono registrate; nessun contatore azzerato. Il testo conservato resta quello precedente alla patch rifiutata, 814 parole.

Il validatore impone titoli non vuoti, massimo 82 caratteri e riferimenti univoci a notizie presenti. Tutti gli otto titoli conservati rispettano questi vincoli. La patch può modificare solo il testo dei titoli e rifiuta stringhe vuote, senza alterare ID o numero: la causa ricostruibile è quindi un titolo sostitutivo oltre 82 caratteri. Il payload della patch respinta non è conservato nel diario; il titolo preciso e la sua lunghezza non sono recuperabili e non vengono inventati.

### Consumi effettivamente disponibili

- **25 chiamate riuscite**, modello risolto `gpt-5.4-2026-03-05`: selettore 1, ricerca web delle prove 18, corroborazione 1, writer 1, patch 2, A 1, B 1.
- **664.337 token input**, di cui **72.960 cached input**; **76.447 token output**, di cui **30.740 reasoning**. Cache e reasoning sono sottoinsiemi, non quantità da sommare ai totali.
- Il costo monetario effettivo non è esposto da questi log; nessuna cifra inventata o stima presentata come addebito. La chiamata fallita delle 06:45 precede questi consumi; il suo usage non è disponibile.

### Artefatti e arresto

Privato `.tg-artifacts/6ae18be33a80c1de325ac369/`: `provider-calls.jsonl`, snapshot con verdetti e cronologia `credit-recovery-result.json`, testo esplicitamente non approvato `blocked-narration.md`, selezione `selection-recovery-report.md`.

Il job è `blocked`, non `editorial_ready`; non è stato esportato un pacchetto dichiarato verificato né richiesta approvazione manuale di un testo negativo. Nessun altro recovery o intervento manuale tra i cicli, nessuna modifica ai rilievi, nessun audio/video/pubblicazione. Il Daily del 29 rimane programmato alle 06:45. La correzione autorizzata al recovery è completata; il nuovo problema dei titoli è documentato, senza ampliare l'intervento.

## Intervento successivo autorizzato: patch circoscritta e nuova verifica

L'utente ha successivamente autorizzato di risolvere il difetto delle patch e completare lo stesso Daily, senza ricominciare la raccolta. Il budget iniziale di questa ripresa è `attempts=2`, `editorialRepairs=2`: resta un claim e una sola correzione. Questa è **ripresa assistita da Codex**, non prova di esecuzione interamente autonoma.

### Causa e protezione implementata

Il generatore precedente esponeva in un'unica enum tutti i campi del copione, compresi tutti i titoli, senza un limite `after` specifico per campo. L'istruzione testuale di preservare gli elementi non coinvolti non costituiva un vincolo strutturale. Non è disponibile la risposta della patch precedente: non si attribuiscono motivazioni interne al modello né si inventa quale titolo fosse stato allungato.

Ora `patchRequestTargets` esclude introduzione/chiusura e mantiene titoli/cartelli/metadati bloccati salvo riferimento esplicito al campo o al suo valore nel rilievo, oppure un'invalidità strutturale già presente. Il parlato rimane correggibile, con obbligo di preservare i passaggi non coinvolti. Lo schema distingue i target con `anyOf`, fissa `before` al valore esatto e applica limiti per campo: titolo edizione 110, sintesi 3500, frase 450, titolo video 82, contesto 150, fatto/cartello 110. Il validatore verifica nuovamente scope e lunghezza, quindi valida l'intero copione, fonti, copertura, score e profondità su una copia prima di restituirla. Non tronca titoli e non applica parzialmente una patch invalida. La coerenza fattuale e narrativa resta responsabilità di A/B, non viene dichiarata risolta dal solo validatore locale.

Il recovery esistente accetta facoltativamente una patch JSON locale via `--editorial-patch=...`. Verifica hash base e testo esatto, applicabilità e budget, poi salva script e incremento di una correzione nello stesso CAS con entrambi i lease. Non modifica ID, metadati delle frasi, fonti o candidati. Invalida i giudizi del vecchio testo e richiede nuovi A/B. Non crea uno script di giornata o un percorso parallelo di produzione.

### Patch locale preparata

Hash base `e67b5f9c3d168e798b537854391e7a16ca3801f41dbe47779911cd80d99df83e`; hash corretto `7980e98456a41c18e5cf8e890be193cf96dfb6bdd3688eead059c00e7ba8a67a`.

Sei campi:

- `sentence_8`: rimuove la specifica attribuzione causale della compressione. Usa deposito della consulenza, insufficienza respiratoria e posizione prona citati nelle prove già conservate da A, senza presentare un nesso causale preciso come accertato.
- `sentence_12`: mantiene la precettazione dello sciopero e rimuove richiesta della Commissione di garanzia e motivazione non corroborata.
- `sentence_20`: elimina «nelle fonti disponibili qui»; distingue autorizzazione e conclusione dell'operazione, con i passaggi successivi ancora da chiarire.
- `headline_2`, `change_2`, `description`: eliminano la stessa formulazione non corroborata sulla compressione da titolo, cartello e sintesi. Non sono ritocchi estetici: devono restare coerenti con la correzione del parlato.

Titolo Fakir corretto di 62 caratteri; gli altri sette titoli restano byte per byte identici. Tutte le altre frasi, i loro ID/fonti/mood/intensità/gesture e gli altri cartelli rimangono invariati. La patch valida conta 801 parole. Una prima bozza offline più breve era stata respinta dal limite di profondità: non è stata applicata né conteggiata come correzione del job. La versione finale esplicita soltanto contesto già documentato (posizione prona e differenza fra autorizzazione e conclusione), senza aggiungere nuove notizie o prove.

Prima dell'avvio: **30 test superati**, typecheck ed ESLint superati. Le nuove fixture dimostrano titoli bloccati per rilievi sul solo parlato, target/before esatti e limite 82 nello schema, rifiuto atomico di modifiche fuori scope o troppo lunghe, conservazione dei campi non coinvolti e consumo dell'ultima correzione nello stesso CAS, senza superare i tre tentativi. Due test inizialmente usavano una fixture priva di titoli: corretto il setup esplicito delle fixture e rieseguita l'intera selezione con esito positivo; nessuna modifica alle soglie per far passare i test.

Artefatti privati: `assisted-patch.json`, `assisted-patch-preview.json`, `assisted-resume-before.json`. Comando avviato:

```sh
npm run daily:agent -- run --resume-editorial --editorial-patch=.tg-artifacts/6ae18be33a80c1de325ac369/assisted-patch.json
```

### Esito della ripresa assistita: arresto entro i limiti

La pipeline ha eseguito soltanto la verifica sul copione corretto: nessuna chiamata al selettore, al writer o al generatore di patch; nessuna nuova acquisizione RSS o nuova ricerca di candidate. Verificato con confronto profondo che l'intero oggetto `research` è identico a quello precedente.

Stato finale **`blocked`**, revisione **21**, `attempts=3`, `editorialRepairs=3`. I due rapporti corrispondono esattamente all'hash corretto `7980e98456a41c18e5cf8e890be193cf96dfb6bdd3688eead059c00e7ba8a67a`. Nessun testo approvato, manifest o asset media presente. L'evento finale è «Doppio controllo non superato entro il budget di correzione editoriale».

I tre rilievi originali non ricompaiono: Fakir e trasporti risultano `new/current` nel nuovo rapporto A e la formulazione procedurale è eliminata dal testo. **A e B sono però entrambi negativi per due ulteriori rilievi**:

1. **A / attualità, analisi Gimbe:** il nuovo controllo identifica in Quotidiano Sanità una pubblicazione alle 01:20 UTC del 27 ottobre, precedente all'inizio della finestra mobile delle 07:20 UTC. La ripresa di Open delle 21:21 UTC non viene considerata un nuovo sviluppo autonomo. Il bollettino Agenas sottostante è ancora precedente. Questo è il verdetto documentato del controllo A: Codex non ha effettuato una ricerca autonoma supplementare né ha reinterpretato le date per farlo passare. La notizia non è automaticamente resa fresca dal solo timestamp di una ripresa giornalistica.
2. **B / contenuto, Lancet:** la frase sul +36% specifica «rispetto al decennio precedente», confronto non stabilito dalle prove recuperate. Il revisore considera supportato il riferimento alla crescita dall'epoca degli accordi di Parigi, non quella baseline più precisa. È una clausola rimasta invariata dalla patch circoscritta, ora intercettata dal nuovo B; non viene corretta oltre il budget.

Il fatto che il primo controllo non avesse rilevato questi punti non equivale a una garanzia sul nuovo verdetto. I giudizi negativi, compreso quello di attualità, restano conservati. Nessuna sostituzione con la riserva, nuova selezione, ripartenza da zero o quarto giro.

### Tempi e consumi aggiuntivi della sola ripresa assistita

| Fase | Inizio/fine Europe/Rome | Durata |
| --- | --- | --- |
| Recovery con patch registrato | 08:20:12.244 | — |
| Pipeline | 08:20:13.673–08:23:13.977 | **3:00,304** |
| Prove aggiornate per A/B | 08:20:13.679–08:20:57.980 | 0:44,301 |
| A | 08:20:57.981–08:23:13.912 | 2:15,931 |
| B, concorrente con A | 08:20:57.985–08:22:42.198 | 1:44,213 |

La preparazione assistita della modifica, patch e regressioni occupa separatamente circa sette minuti tra la prima ispezione misurata di questo intervento (08:13:02) e l'avvio del recovery. La documentazione dopo l'arresto è ulteriore attività Codex, non tempo di pipeline. Nessun risultato autonomo completo o tempo al successo viene dichiarato sulla base di questo arresto.

- **10 nuove chiamate riuscite**: otto recuperi delle prove per A/B, una A e una B. Nessun retry o errore tecnico aggiuntivo.
- Modello risolto invariato: `gpt-5.4-2026-03-05`.
- **258.044 input token**, di cui **54.016 cached input**; **31.502 output token**, di cui **12.758 reasoning**. I sottoinsiemi non si sommano nuovamente ai totali.
- Nessuna chiamata LLM a pagamento per comporre la patch: la patch è assistita e locale.
- Costo monetario effettivo non disponibile dalla telemetria; nessuna stima spacciata per addebito. I consumi precedenti non sono azzerati: le 25 chiamate riuscite della prima ripresa restano nello stesso `provider-calls.jsonl`, oltre al tentativo iniziale fallito con usage indisponibile.

### Consegna diagnostica, non copione verificato

Nel privato `.tg-artifacts/6ae18be33a80c1de325ac369/`:

- `assisted-patch.json`: sei sostituzioni esatte con hash base.
- `assisted-patch-preview.json`: intero copione validato localmente prima dell'applicazione.
- `assisted-resume-before.json`: inizio e posizione di separazione del diario provider.
- `assisted-resume-result.json`: stato finale, copione, entrambi i rapporti, ricerca e cronologia conservati.
- `assisted-blocked-narration.md`: testo completo di 801 parole, esplicitamente **non approvato e non approvabile nello stato corrente**.
- `assisted-resume-metrics.json`: consumi e durate aggiuntivi, separati dalle esecuzioni precedenti.

Nessun pacchetto dichiarato verificato esportato, nessuna approvazione manuale richiesta sul testo negativo, nessun audio/video o pubblicazione. Limiti non aumentati, nessun nuovo tentativo avviato dopo l'arresto. La programmazione ordinaria del 29 alle 06:45 Europe/Rome non è stata modificata.
