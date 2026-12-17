# CDaily — produttore Mac, sito e Work

> **Contratto corrente dal 13 dicembre 2026.** Avvio alle **06:00 Europe/Rome**.
> Il Daily automatico parte dai riferimenti raccolti e pubblica quando il
> pacchetto è tecnicamente pronto. Le istruzioni datate su A/B, attualità e
> revisione finale documentano le edizioni che usavano quel percorso.
> [Flusso automatico corrente](cdaily-automatic-release.md).

> **Short automatici — 13 dicembre.** Dopo la conferma pubblica dell’integrale
> e delle copertine, il Mac accoda `shorts` in un worker indipendente. Il Daily non
> attende questo processo e un errore degli estratti resta nel relativo esito
> privato. Gli slot diurno e serale diventano scaricabili dal manifest ufficiale
> quando MP4, JPG e WebVTT sono verificati. [Contratto e recupero](cdaily-distribution-covers.md).

> **9 dicembre — recupero della voce:** la misura ravvicinata può ignorare un
> solo frammento iniziale a durata zero già certificato dal prefisso nativo.
> Una risposta confermata ma inutilizzabile attiva la sostituzione unica anche
> per una parola finale ordinaria. Il recupero avviene nel registratore prima
> dello stato terminale. Esiti incerti e cache alterate restano protetti.
> [Causa e prova della ripresa automatica](cdaily-terminal-recovery-20261208.md#correzione-del-9-dicembre).

> **8 dicembre — recupero della voce:** il produttore automatico conserva il
> prefisso nativo valido e misura separatamente l’ultima parola quando `%`
> nasconde `per cento` nella trascrizione completa. Una risposta conclusa ma
> inutilizzabile consente una sola registrazione identica sostitutiva, con
> ricevute proprie. Nessuna ripetizione di addebiti incerti. [Diagnosi e
> contratto del recupero](cdaily-terminal-recovery-20261208.md).

> **Edizione del 22 novembre 2026.** Il produttore seleziona Alex seduto a tre quarti per apertura, notizie e chiusura in entrambi i formati. Il manifest registra `cdaily-bookends-studio-seated-v1` per riusare gli stessi asset anche in caso di ripresa. L’avvio è alle 06:30 Europe/Rome e il sito riceve il pacchetto dopo i normali controlli.

> **Decisione successiva del 15 novembre 2026 — sito senza conferma manuale:** l'utente ha esplicitamente rimosso il passaggio manuale dei media. Il produttore usa `TG_MEDIA_REVIEW_MODE=ai`: esito finale AI positivo e controlli attuali consentono `ready` e l'upload già previsto. `TG_PUBLISH_ENABLED=false` resta il blocco degli invii social dal Mac, non del sito. A/B, integrità, attualità, finestre e scheduler sono invariati. Nessuna ricevuta umana viene inventata; nessun archivio viene approvato in blocco. Questo aggiornamento supera il requisito di conferma manuale nelle note precedenti.

> **Decisione operativa del 15 novembre 2026:** ripristinato l'upload automatico **dopo** la conferma manuale dei media. `needs_review` resta privato; `ready`/`publishing` passano al preparatore verificato e al ricevitore del sito, senza riavviare produzione, renderer o provider. La pagina stabile è `/edizioni/it/AAAA-MM-GG/`; file e `release.json` sono versionati da `publicationKey`. Il timer Mac, le finestre, A/B, checksum e approvazione manuale restano invariati. Non è approvazione di una puntata esistente. Il job social consuma `it/latest.json` e la release pubblica; la task Work deve avere un ID ed esito reale prima di dichiararla attiva. Nessun nuovo servizio o invio AI per il trasferimento. Questa decisione supera soltanto il precedente divieto generale di upload dopo approvazione.

> **Decisione operativa del 4 novembre sera, efficace dal 5 novembre 2026:** produzione ordinaria `full` con `textReviewMode: ai`, persistita nel piano e nel database. A/B positivi sul medesimo hash restano obbligatori; seguono automaticamente una sola sintesi Alex 2 e i due render locali con audio condiviso. La revisione finale dei video resta manuale (`TG_MEDIA_REVIEW_MODE=manual`); nessuna pubblicazione o upload automatico. Le edizioni già create conservano il proprio snapshot. È attiva la resa approvata di cartelli, inquadrature ferme e presenza di base indipendente dal mood. I riferimenti successivi all'OK manuale del testo descrivono il profilo precedente. Dettagli e rollback: [promozione video 5 novembre](cdaily-video-production-20261105.md).

> **Decisione operativa del 29 ottobre per la produzione del 30:** il Mac mantiene avvio 06:45 e conferma manuale del testo, poi produce Alex 2 e i due formati con audio comune. `TG_MEDIA_REVIEW_MODE=manual` è imposto dal produttore Mac: la revisione finale AI già esistente rimane, ma i media si fermano in `needs_review`, senza approvazione di distribuzione, pacchetto di pubblicazione o upload al sito. I video restano nella Redazione per la verifica dell’utente. Nessuna modifica a modelli, budget o finestra (chiusura 08:45). Le istruzioni precedenti sull’upload automatico non descrivono questa configurazione corrente.


> **Aggiornamento del 25 ottobre — decisione corrente:** [testo prima del video, limite sotto dieci minuti e verifica manuale configurabile](cdaily-editorial-standard-20261025.md). Il Mac parte alle 06:45 dal 28 ottobre 2026. Nel percorso completo (`productionMode: full`), `textReviewMode: manual` aggiunge l’OK esplicito dell’utente dopo AI A/B e prima della voce; `ai` prosegue automaticamente dopo gli stessi controlli. La verifica manuale è attualmente attiva. `productionMode: editorial` resta un arresto tecnico separato. Work distribuisce solo un pacchetto effettivamente approvato e rilasciato sul sito.


Questo Mac produce il Daily e trasferisce al sito il pacchetto verificato. ChatGPT Work ha il compito distinto di distribuire la release pubblica. Il VPS ospita il ricevitore del sito.

## Responsabilità e calendario

```mermaid
flowchart LR
 M[Mac · 06:00] --> R[Feed selezionati e articoli originali]
 R --> E[Copione, scaletta, testo social e mood]
 E --> V[Alex 2 · take continuo e parole misurate]
 V --> F[Renderer approvato · 9:16 e 16:9 · 50 fps]
 F --> U[Mac · trasferimento privato con checksum]
 U --> S[Sito · integrità del pacchetto e release immutabile]
 S --> W[Work · distribuzione della release pubblica]
```

- **06:00 Europe/Rome.** Il Mac avvia il lavoro. Il timer legge il calendario ogni minuto. DB e lease garantiscono una sola edizione per data.
- **Uscita sul sito.** Avviene appena il pacchetto supera i controlli. Il calendario operativo espone l’orario di avvio e registra l’orario effettivo di rilascio quando disponibile.

Il sito serve i media e verifica il pacchetto ricevuto; **non genera voce o video**. Work legge il sito e distribuisce soltanto il pacchetto odierno approvato; **non produce il Daily**. Le prove tecniche rimangono private.

Con `editorialMode: source-based` il Mac passa ai media dopo la stesura con i relativi riferimenti. Il manifest registra la raccolta e l'integrità tecnica. Le edizioni configurate con conferma manuale del testo usano `editorial_ready` per attendere la conferma della versione esatta in `/podcast/tg/redazione`.

## Installazione su questo Mac o su uno nuovo

1. Tenere affiancati `conclavia-avatar-kit`, `conclavia-meeting-avatar` e `conclavia-deploy`, con le revisioni compatibili salvate in Git. Non serve conservare il nome utente o il percorso `/Users/vins`: l’installer ricava i percorsi e l’eseguibile Node dalla nuova macchina.
2. Installare Node **22.21.1 o superiore**, FFmpeg/FFprobe e Google Chrome oppure il Chromium di Playwright. Nel kit e in Meeting eseguire `npm ci`. Se si usa Chromium, eseguire `npx playwright install chromium` in Meeting.
3. Ripristinare la configurazione privata esistente: `.env.local` di Meeting, configurazione del tool deploy e accesso SSH autorizzato. Servono gli stessi provider, ID Alex 2 e database; non creare un database sostitutivo, nuove voci o nuove chiavi come effetto dell’installazione. Le credenziali si trasferiscono con un canale privato e restano fuori da Git/chat.
4. Configurare l’alias SSH già previsto `mongo-tunnel`, con il forwarding locale sulla porta 27017 e autenticazione non interattiva. Verificare anche l’accesso deploy al server attraverso il suo setup SSH verificato. L’installer non legge né esporta chiavi private.
5. Dal repository Meeting:

```sh
npm run daily:mac -- doctor
npm run daily:mac -- install
npm run daily:mac -- status
```

L’installazione disattiva il timer editoriale VPS e registra quattro LaunchAgent utente:

| Servizio | Funzione |
| --- | --- |
| `me.conclavia.daily-production` | Controlla la finestra e avvia la pipeline completa sul Mac |
| `me.conclavia.daily-mongo` | Mantiene il tunnel verso il database esistente |
| `me.conclavia.daily-awake` | Impedisce il sonno di sistema quando il Mac è alimentato, lasciando spegnere lo schermo |
| `me.conclavia.daily-recovery` | Controlla i servizi dalle 05:55 e verifica la consegna dalle 07:00. Può avviare direttamente il comando protetto con la data odierna |

Il prodotto persistente nel backend determina l’orario operativo. `config/tg/daily-agent.json` conserva lo stesso valore per la riconfigurazione con `npm run daily:agent -- configure`. Il timer principale usa `StartInterval=60` e un `StartCalendarInterval` all'ora del piano letta durante l'installazione. Il secondo timer ha un proprio calendario e può eseguire il comando anche se il primo non è caricato. I due ingressi rileggono il piano e condividono il blocco locale e le prenotazioni nel database. Il calendario applicativo usa `Europe/Rome` e segue i cambi d’ora. Il vecchio `mac-installation.json` conserva la ricevuta storica dell’installazione.

Il Mac di produzione usa `TG_DAILY_PARALLEL_RENDER=true` in `.env.local`. Lo stato espone `parallelRender`. Nel Daily automatico idoneo le due uscite hanno ricevute separate. In caso di errore il produttore attende la chiusura di entrambi i processi e recupera in sequenza ciò che manca, salvo annullamento. Impostare `false` per usare il montaggio in sequenza dal prossimo avvio. [Prove e condizioni di riuso](cdaily-optimizations-20261213.md).

I plist sono generati in `.daily-agent/` e registrati in `~/Library/LaunchAgents`. Non contengono chiavi API. Per partire all’ora prevista, tieni il Mac collegato, il coperchio aperto e la sessione utente attiva. Dopo un riavvio con FileVault occorre accedere. Lo schermo può essere bloccato. Il produttore funziona anche con chat e `next dev` chiusi.

Se una lettura preliminare del database resta sospesa, il Mac chiude quel processo dopo 45 secondi e libera il lock per il tick successivo. Il limite vale per `status`, `preflight` e il segnale di attività a lavoro fermo. Anche la verifica dell’identità visiva e la lettura indipendente `recovery-status` hanno un limite di 45 secondi.

Il renderer viene compilato da sorgente e avviato su una porta **loopback temporanea** per ciascun lavoro, senza occupare 3000 o 3107. Serve soltanto il bundle locale e gli asset approvati; non serve credenziali, prove interne o cartelle arbitrarie. La GUI privata esistente rimane sotto `/podcast/tg/redazione` nell’app Meeting; non è necessaria aperta per produrre.

### Recupero del Daily automatico dal 13 dicembre

Il LaunchAgent di recupero parte ogni cinque minuti. Il codice usa l’ora di Roma anche durante i cambi d’ora. Dalle 05:55 controlla che il piano sia quello automatico da fonti e che il produttore sia caricato. Durante questa fase può ricaricare il servizio solo se il collegamento di login è quello gestito e il servizio è abilitato.

Dalle 07:00 la decisione dipende dal piano, dalle prenotazioni del worker e del publisher, dall’eventuale attesa tecnica e dalle ricevute. In caso di necessità il timer di riserva esegue `mac-agent.mjs tick --recovery-date=AAAA-MM-GG` con la data italiana verificata. Il comando ricontrolla data e piano dopo aver acquisito il blocco locale. Se il produttore è già impegnato, conserva il proprio lavoro. Nessuna decisione dipende dall’età di `mac-last-tick.json`.

Una mancata lettura Mongo consente di richiamare il tunnel gestito se assente o fermo. Non interrompere un tunnel vivo, revocare una prenotazione attiva o rimettere in coda un blocco definitivo. Il supervisore non avvia direttamente worker, upload o invii social. Il controllo si conclude alla conferma di data, chiave, idoneità e manifest di consegna pronto associato alla release del giorno.

Su un Mac già configurato, `npm run daily:mac -- install-recovery` aggiunge solo il controllo. Per rimuovere solo questo servizio usare `npm run daily:mac -- uninstall-recovery`. Per sospendere intenzionalmente la produzione disabilitare il prodotto dal piano oppure disabilitare il suo LaunchAgent. Scaricare temporaneamente il servizio lasciandolo abilitato e registrato consente il ripristino automatico.

Lo stato è in `npm run daily:mac -- status` e nella ricevuta privata `.daily-agent/mac-last-recovery.json`. Il valore `producer: checked` registra l’esecuzione del comando di riserva. La pubblicazione sul sito richiede la ricevuta e la stessa chiave pubblica, anche quando il campo di stato resta `ready`. La consegna a Work richiede inoltre il manifest delle copertine completo. Gli esiti dei singoli social sono registrati da Work. [Verifiche del 13 dicembre](cdaily-readiness-20261213.md).

## Migrazione e ripristino

Sul vecchio Mac, prima del passaggio:

```sh
npm run daily:mac -- uninstall
```

Attendere la fine del lavoro corrente o conservare cache e ricevute prima di interromperlo. Sul nuovo Mac ripetere i passi di installazione: vengono rigenerati plist, percorsi, PATH e collegamenti. Un’installazione già gestita può essere riconfigurata anche dopo lo spostamento della cartella; non vengono sovrascritti LaunchAgent estranei.

Conservare privatamente `.tg-artifacts/` per riusare take, allineamenti e dossier, soprattutto per una lavorazione interrotta. `.daily-agent/` conserva ricevute e diagnostica; non trasferire lock e plist come se fossero configurazioni portabili: rigenerarli con l’installer. Il database condiviso mantiene archivio, revisioni, lease, tentativi e approvazioni. Non azzerare contatori o rigenerare una sintesi dall’esito incerto.

## Voce e produzione

**Requisito permanente del 6 novembre:** seguire la [direzione vocale di Alex 2](cdaily-voice-direction.md) anche nelle esecuzioni programmate, non soltanto nelle prove. Preservare score, parole approvate, cache e clock misurato; un solo audio per entrambi i render. Mood, intensità e fraseggio devono risultare coerenti nell’ascolto, con la direzione ora implementata e il beneficio all’ascolto ancora da confermare: non introdurre test a pagamento per ogni tick o rigenerare take già pagati per una modifica documentale.

Alex 2 resta la voce approvata, senza sostituzioni o rallentamenti artificiali. Una registrazione continua per passaggio può contenere più mood. La risposta vocale completa viene conservata prima di leggere i tempi; se i tempi nativi sono incoerenti, si allinea **lo stesso PCM** con una trascrizione OpenAI, senza una seconda sintesi ElevenLabs.

Il testo ASR deve coprire il copione completo: si ammettono soltanto punteggiatura/case e equivalenze numeriche intere controllabili; parole diverse o mancanti bloccano il take. Gli ancoraggi ASR raggruppati restano dichiarati tali; non diventano fonemi misurati o intervalli inventati. Le richieste ASR incerte hanno anch’esse un tentativo persistente, senza nuovi addebiti automatici. Il consenso dell’utente già registrato riguarda questo audio sintetico e il copione pubblico.

Se l’ultimo elemento del passaggio è un intervallo di anni come `2025-2027`, il recupero accetta «dal 2025 al 2027» quando coincidono entrambi gli anni e le parole precedenti. L’attacco nativo deve cadere nell’intervallo misurato fra l’inizio di «dal» e la fine del primo anno. Il recupero conserva il take e gli ancoraggi precedenti e usa la fine misurata del secondo anno.

La prova vocale corrente è sotto `.tg-artifacts/.alex2-voice-proof`, legata alla configurazione e ai byte audio realmente verificati. Si rinnova dai take riusciti; non basta la presenza della chiave. Il vecchio recupero della cronologia resta conservato in `.daily-agent/alex2-voice-proof`.

Il motore conserva stile `avatar-refined-presence-20261023`, font, studio, mani anatomiche, regia semantica, data nel saluto, pausa applicativa corrente di **0,5 secondi** e gesto sui commenti; gli audio storici mantengono i precedenti due secondi. Il rendering usa gli stessi componenti canonici della presentazione e due composizioni native Full HD a 50 fps. Nessuna copia del motore nei consumer.

L’adattatore ASR esistente usa `whisper-1` per gli ancoraggi delle parole. La [documentazione ufficiale OpenAI](https://developers.openai.com/api/docs/guides/speech-to-text) ne indica la disponibilità di compatibilità fino al 26 febbraio 2027: migrare prima della scadenza dopo aver verificato il contratto dei timestamp, senza cambiare soltanto il nome del modello.

## Caricamento sul sito e Work

Il Mac prepara una directory privata con **soltanto** `portrait.mp4`, `landscape.mp4`, `audio.mp3`, `captions.vtt` e `transfer.json`. Il tool deploy trasferisce i file con SSH verificato:

```sh
# Da conclavia-deploy; normalmente lo esegue automaticamente il produttore Mac.
npm run conclavia -- daily-site upload --job=ID_EDIZIONE
```

Il ricevitore confronta job, data, approvazione, finestra e checksum con il DB effettivo, verifica i byte e attiva il publisher del sito. La pubblicazione usa le release immutabili e mantiene le ricevute; non carica manifesti privati, risposte dei provider o demo. Un invio ripetuto riconcilia il pacchetto già pubblicato. Il Mac non chiama i publisher social.

Su richiesta esplicita, una sostituzione riusa i master verificati. `scripts/tg/prepare-site-replacement.ts` prepara il pacchetto dopo A/B, attualità e revisione video positivi, legandolo alla chiave pubblica da sostituire. Dal repository Deploy, `daily-site replace --bundle=PATH` verifica gli hash e cambia i riferimenti pubblici sotto il lock del publisher. La release originale e la ricevuta del produttore restano disponibili. Ogni edizione pubblicata, incluse le sostituzioni, ha `distribution.eligible=true`. La distribuzione segue la finestra dichiarata nel manifest.

Work legge la release disponibile sul sito ogni volta che viene eseguita la task separata. Il [prompt dedicato](cdaily-work-publication-task.md) include la verifica della data e delle ricevute. Lo stato effettivo della task si verifica in Work.

## Diagnostica e limiti verificati

- Stato locale: `npm run daily:mac -- status`; `.daily-agent/mac-last-run.json` contiene l’ultimo esito produttivo, positivo o negativo. Un successo sostituisce il blocco precedente; tick inattivi e consultazioni non lo sovrascrivono. I log privati dei LaunchAgent conservano la storia degli errori nella stessa cartella.
- Il Daily automatico e, dal 30 novembre, anche `daily:test` registrano richieste, token e tentativi come telemetria. Il Daily verifica ogni versione approvata del copione e fa un riscontro mirato se la prima ricerca è inconclusiva. Il contatore dei rinnovi è cumulativo. Il recupero conserva i rilievi e le versioni già tentate per riconoscere una correzione senza progresso. `daily:mac complete-site-release --job=ID --resume-budget-check` resta disponibile per un controllo interrotto con le vecchie regole, sul pacchetto verificato della stessa data.
- Dal 3 dicembre il controllo di rilascio usa i passaggi citati dalla prima verifica A e cerca sviluppi che cambiano il significato del copione. Un fatto documentato può restare confermato dopo una ricerca senza nuove citazioni. Il riscontro segue la precisione della frase e la data delle fonti. Le contraddizioni documentate riportano la frase esatta da aggiornare.
- Dopo il riscontro, i rilievi sui singoli campi e quelli riferiti a servizi identificati passano insieme alla correzione editoriale. Il correttore riceve il motivo di ciascun rilievo, conserva il fatto provato e toglie o data i dettagli incerti. I servizi si sostituiscono o si escludono se il fatto centrale resta senza prova. Il Mac conserva il pacchetto originale, ripete A/B e rigenera i media se la correzione li riguarda. Per un job odierno già fermo con questo esito documentato, il comando è `npm run daily:mac -- recover-release --job=ID`.
- Dal 9 dicembre il timer riconosce anche un pacchetto del Daily automatico corrente già fermo su un aggiornamento documentato: se tutti i rilievi sono locali, citati e legati alla ricevuta originale, riprende lo stesso correttore anche con rilievi misti `unsupported`/`unverifiable`. Restano obbligatori A/B sulla nuova versione e i controlli dei media e di rilascio. Nessun retry su correzioni già prese in carico, prodotti manuali o archivi.
- Se dopo il riscontro mancano prove decisive per servizi identificati, il Daily automatico usa le riserve disponibili o rimuove i servizi coinvolti quando tutti gli altri sono confermati e la scaletta residua resta valida. Il timer riprende anche un job odierno già in `blocked` quando il riscontro documenta lo stesso caso. Salva la nuova scaletta in un unico passaggio, conserva la versione precedente e ripete A/B e i controlli di rilascio.
- Per il Daily italiano automatico dal 3 dicembre il WebVTT è preparato prima del rendering. Il controllo locale del pacchetto attesta che tutte le parole e i tempi coincidano con il parlato misurato, che i blocchi siano ordinati e leggibili entro due righe da 42 caratteri e che il file corrisponda al suo hash. Il generatore riunisce le code brevi di più parole al gruppo precedente quando i tempi misurati lo consentono. La ricevuta distingue il controllo locale dei sottotitoli dal giudizio del modello sui fotogrammi, sui cartelli, sul tono e sulla copia pubblica. Se questi giudizi sono solo inconclusivi, il produttore ricontrolla una volta le stesse prove.
- Per un rilievo sui sottotitoli di un pacchetto già controllato con il flusso precedente, `npm run daily:mac -- complete-site-release --job=ID --recheck-final-video --repair-captions` rigenera il WebVTT sugli stessi tempi e master. La procedura registra il nuovo controllo finale prima di promuovere i file.
- Dal 3 dicembre il controllo finale verifica i media e confronta titolo, riepilogo e disclosure con il parlato già approvato. Cronologia e selezione appartengono alla verifica editoriale. Se il rilievo riguarda solo il riepilogo, il produttore corregge `description` e ripete A/B e il controllo finale sugli stessi master. Per un intervento su un job già fermo resta disponibile `--publication-description-patch=FILE`, legato all’hash del copione.
- Dal 4 dicembre, nel Daily Italia automatico, A controlla i fatti del titolo e del riepilogo e B la comprensibilità del riepilogo prima della voce. Il produttore verifica che ogni copia di canale includa il testo approvato per intero. Il modello finale valuta fotogrammi, cartelli e tono visibile. Un rilievo sul video identifica il formato, il momento e il difetto osservabile.
- Quando A conferma il parlato di un servizio, il recupero può rimuoverne una nota dubbia a schermo o sostituire il contesto della scheda con una frase già verificata. Una proposta con modifiche valide viene conservata e A/B ricontrollano la versione completa. Il diario mantiene il totale delle patch non valide. La verifica del progresso riguarda il copione a cui si riferiscono i tentativi.
- Se il recupero cambia la scaletta Italia, il riepilogo riusa le frasi complete delle schede dei servizi rimasti. Per un servizio solo usa il suo parlato. Un riepilogo fatto di soli titoli o oltre i limiti della piattaforma passa alla correzione del solo campo `description` prima di A/B e della voce. Dal 30 novembre B verifica anche la cronologia quando serve a capire il fatto, distinguendola dalla data di pubblicazione delle fonti.
- Per errori temporanei di OpenAI il worker ripete la richiesta sotto lo stesso lease, con attese da 30 secondi a 5 minuti e nel rispetto di `Retry-After`. Se la finestra di retry di 30 minuti termina, il Mac rimette in coda l’edizione dal checkpoint corrente e continua al prossimo giro utile. Il pacchetto media pronto si riusa dopo verifica di hash e dimensioni. Crediti esauriti, credenziali non valide e limiti monetari espliciti possono fermare gli invii.
- Se la corroborazione dichiara un input insolitamente corto su un dossier ampio, il worker registra `daily_corroboration_input_anomaly` e ritenta lo stesso dossier. Il diario conserva gli invii e gli esiti. Un responso editoriale utilizzabile segue il recupero ordinario.
- Il Daily automatico concede quattro minuti all’arricchimento iniziale. Una risposta JSON assente o illeggibile viene registrata come `invalid_structured_output` e il worker ritenta lo stesso payload con la procedura degli errori temporanei.
- Se ElevenLabs rifiuta esplicitamente la sintesi per carico o frequenza, il worker riprende il passaggio al prossimo tentativo rispettando `Retry-After` e riusando i take validi. Una sintesi dall’esito incerto conserva il suo marker. Un timeout durante la lettura locale dei master fa riprendere la verifica del pacchetto salvato.
- Dopo un’interruzione successiva al controllo video positivo, il timer riparte dal controllo di rilascio quando la ricevuta corrisponde a copione, fonti e media. Un riscontro mirato già registrato riprende dallo stesso punto. Il trasferimento prosegue dai file o dai prefissi già verificati nell’area privata. Se l’attualità scade durante l’upload, il produttore la rinnova dopo aver trasferito tutti i file, verificando che copione e media restino identici prima del rilascio.
- Dall'11 dicembre il ricevitore conferma ogni 64 KiB scritti: uno stallo di 60 secondi chiude il gruppo SSH e fino a tre tentativi ripartono dal prefisso verificato. Ogni tentativo ha un limite di dieci minuti. Dopo un errore temporaneo il produttore registra `website-upload-retry-pending`; il tick ordinario rivalida e riprende la stessa edizione, senza ricominciare voce o rendering. Integrità e controlli editoriali restano obbligatori; copertine e attività successive aspettano la conferma pubblica. [Correzione e prova SSH reale](cdaily-run-20261211.md#recupero-automatico-del-trasferimento).
- Dal 28 novembre `config/tg/daily-agent.json` configura GPT-6.1 Terra per ricerca web, corroborazione, patch, slot delle riserve e revisione video finale. In caso di input anomalo in corroborazione o patch, il retry usa GPT-6.2 Sol sullo stesso payload. Il diario registra il modello di ogni invio, i token e gli eventuali costi di scrittura della cache. Un errore temporaneo ordinario viene ritentato sul modello già in uso. Il comando `daily:mac status` mostra il modello configurato dal produttore.
- Un `run` manuale rispetta data, finestra, stato e controlli; non forza la ripartenza di un giudizio editoriale negativo.
- Prima della voce, A valuta le date nel normale controllo fattuale. Può usare il contesto inequivocabile di un comunicato originale o il giorno della settimana in una fonte datata. Se la data incerta è accessoria, il recupero corregge la sola frase e conserva la notizia. Le date che determinano scadenze o lo stato dell’evento richiedono riscontro o una formulazione qualificata. Le modifiche passano di nuovo da A/B.
- Nel Daily italiano automatico la prima stesura passa direttamente ad A/B. Un titolo o una scheda contestati possono riusare una frase completa del servizio già confermata da A. La versione corretta torna ad A/B.
- Dopo la sintesi si verifica la corrispondenza tra parlato, copione e A/B. I nuovi sviluppi si verificano nel controllo di attualità del rilascio, a parte.
- Quando A attribuisce un passaggio citato alla frase sbagliata, il produttore ripete solo A con lo stesso copione, le stesse fonti e l’indicazione dell’abbinamento errato. Il rilievo può avviare una correzione dopo un verdetto che associa il testo al passaggio corretto.
- Se dal 4 dicembre anche questo riesame assegna la citazione alla frase sbagliata, il Daily automatico riprende la verifica dal checkpoint con il normale retry tecnico. Il rapporto incongruente resta fuori dalle approvazioni.
- Quando manca la fine dell’ultima parola di Alex 2, il produttore conserva il take e i tempi nativi già validi. Cerca l’ultima parola e le tre precedenti nella trascrizione salvata e verifica i tempi sullo stesso audio, anche quando il riconoscimento separa una parola composta o espande un intervallo di anni. Se le parole coincidono ma i tempi restano inutilizzabili, il Daily automatico può chiedere un solo riscontro mirato sulla coda dello stesso take. La ricevuta del riscontro è riutilizzabile al riavvio. Una parola diversa o una coda ancora priva di tempi verificabili resta un errore.
- Quando il Daily automatico riusa un render integro, può ripristinare il WebVTT mancante o ricomporlo da una precedente impaginazione riconosciuta. Verifica l’hash registrato e usa i tempi originali. Il ripristino riparte anche dopo un’interruzione tra scrittura del VTT e salvataggio del nuovo hash. I due MP4 e l’MP3 vengono riutilizzati.
- Se il rinnovo di attualità dopo l’upload si interrompe prima di prendere il job in carico, la ripresa accetta gli snapshot già scritti quando sono identici byte per byte. Una differenza nel copione congelato o nel diario resta rilevabile e ferma la ripresa.
- L’edizione del **25 ottobre** era già bloccata nella selezione delle fonti, prima di copione e controlli A/B. Successivamente l’utente ha richiesto esplicitamente il primo giro nello stesso giorno. Il comando `npm run daily:mac -- commission` conserva lo snapshot precedente privatamente e nel record `commissioning`, mantiene tutti i contatori e applica una finestra straordinaria alla sola edizione odierna. Il piano ordinario resta alle 07:30. Questo ingresso non riapre un copione bocciato da A/B, un take pagato, una pubblicazione o tentativi esauriti; dopo la prima commissione non cambia nuovamente la finestra. L’esito reale è registrato nel dossier del collaudo.
- Prova locale con audio salvato: otto secondi in entrambi i formati, 50 fps, circa **18,14 secondi** di rendering totale. È una misura breve; il tempo di un Daily completo va osservato nel primo ciclo reale e non si garantisce per semplice proporzione.
- Recupero reale del probe da **8,88 s**, con allineamento ASR riuscito e nessuna nuova sintesi ElevenLabs. Non è una nuova puntata di notizie.
- Test con provider simulati e Mongo temporaneo; controlli di cache, concorrenza, esclusione delle prove e trasferimento alterato. Nessuna prova interna va esposta sul sito pubblico.
- Installazione verificata sul Mac il 25 ottobre: tutti e tre i servizi caricati, database connesso, Alex 2 verificato, produzione futura `full` alle 07:30. Sul VPS il timer editoriale risulta inattivo e disabilitato, quello del solo publisher sito attivo e persistente.
- Verifiche completate: 144 test TG, tre test del renderer/processi Mac, build di produzione Meeting, typecheck e lint dei file modificati; deploy con 65 test Node, 56 Python e verifica nativa Caddy. I test di arresto controllano anche che un discendente resistente a SIGTERM non rimanga in esecuzione oltre il timeout. Nessuna chiamata a pagamento nei test di regressione.

Durante il primo giro il selettore ha prodotto una coppia dello stesso editore. La validazione l’ha fermata prima della voce. Ora lo schema limita direttamente le coppie a origini indipendenti, referenziando gli ID del catalogo una sola volta; i controlli locali su date e riscontri restano obbligatori. Entrambe le fonti devono essere citate nei fatti della notizia. Il selettore vede handle brevi, che il codice riconduce agli ID originali senza modificare fonti o prove. I tentativi con reasoning medio hanno esaurito il budget senza un risultato e non sono diventati approvazioni; le generazioni conservano il reasoning precedente. Le tracce complete della ricerca sono private in `.daily-agent/research-trace/` e non diventano contenuti pubblici.

**Esito del primo ciclo:** fermato prima della voce per un copione di 404 parole, ancora insufficiente dopo l’unica correzione. Tre tentativi conservati, nessun video o invio. Vedere il [dossier del 25 ottobre](cdaily-first-mac-cycle-20261025.md): il calendario installato non equivale a una filiera editoriale già collaudata.

Riferimento Apple sul comportamento dei lavori durante sonno/risveglio: [Scheduling Timed Jobs](https://developer.apple.com/library/archive/documentation/MacOSX/Conceptual/BPSystemStartup/Chapters/ScheduledJobs.html). Se il Mac è spento, disconnesso o non raggiunge i provider, il timer non prova che il video sia stato prodotto: conservare un esito esplicito e non pubblicare materiale sostitutivo.
