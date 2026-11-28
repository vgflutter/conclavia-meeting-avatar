# CDaily — produttore Mac, sito e Work

> **Edizione del 22 novembre 2026.** Il produttore seleziona Alex seduto a tre quarti per apertura, notizie e chiusura in entrambi i formati. Il manifest registra `cdaily-bookends-studio-seated-v1` per riusare gli stessi asset anche in caso di ripresa. L’avvio è alle 06:30 Europe/Rome e il sito riceve il pacchetto dopo i normali controlli.

> **Configurazione operativa corrente.** Il Mac avvia la produzione alle **06:30 Europe/Rome**. Il sito pubblica l’edizione del giorno appena il pacchetto supera i controlli. Il diario registra tutte le richieste e i token. La soglia tecnica di 80 richieste governa la produzione fino ai media. Il controllo video e l’attualità seguono la procedura di rilascio. [Contabilità della produzione](cdaily-quick-start.md#semplificazione-e-consumi-28-ottobre).

> **Decisione successiva del 15 novembre 2026 — sito senza conferma manuale:** l'utente ha esplicitamente rimosso il passaggio manuale dei media. Il produttore usa `TG_MEDIA_REVIEW_MODE=ai`: esito finale AI positivo e controlli attuali consentono `ready` e l'upload già previsto. `TG_PUBLISH_ENABLED=false` resta il blocco degli invii social dal Mac, non del sito. A/B, integrità, attualità, finestre e scheduler sono invariati. Nessuna ricevuta umana viene inventata; nessun archivio viene approvato in blocco. Questo aggiornamento supera il requisito di conferma manuale nelle note precedenti.

> **Decisione operativa del 15 novembre 2026:** ripristinato l'upload automatico **dopo** la conferma manuale dei media. `needs_review` resta privato; `ready`/`publishing` passano al preparatore verificato e al ricevitore del sito, senza riavviare produzione, renderer o provider. La pagina stabile è `/edizioni/it/AAAA-MM-GG/`; file e `release.json` sono versionati da `publicationKey`. Il timer Mac, le finestre, A/B, checksum e approvazione manuale restano invariati. Non è approvazione di una puntata esistente. Il job social consuma `it/latest.json` e la release pubblica; la task Work deve avere un ID ed esito reale prima di dichiararla attiva. Nessun nuovo servizio o invio AI per il trasferimento. Questa decisione supera soltanto il precedente divieto generale di upload dopo approvazione.

> **Decisione operativa del 4 novembre sera, efficace dal 5 novembre 2026:** produzione ordinaria `full` con `textReviewMode: ai`, persistita nel piano e nel database. A/B positivi sul medesimo hash restano obbligatori; seguono automaticamente una sola sintesi Alex 2 e i due render locali con audio condiviso. La revisione finale dei video resta manuale (`TG_MEDIA_REVIEW_MODE=manual`); nessuna pubblicazione o upload automatico. Le edizioni già create conservano il proprio snapshot. È attiva la resa approvata di cartelli, inquadrature ferme e presenza di base indipendente dal mood. I riferimenti successivi all'OK manuale del testo descrivono il profilo precedente. Dettagli e rollback: [promozione video 5 novembre](cdaily-video-production-20261105.md).

> **Decisione operativa del 29 ottobre per la produzione del 30:** il Mac mantiene avvio 06:45 e conferma manuale del testo, poi produce Alex 2 e i due formati con audio comune. `TG_MEDIA_REVIEW_MODE=manual` è imposto dal produttore Mac: la revisione finale AI già esistente rimane, ma i media si fermano in `needs_review`, senza approvazione di distribuzione, pacchetto di pubblicazione o upload al sito. I video restano nella Redazione per la verifica dell’utente. Nessuna modifica a modelli, budget o finestra (chiusura 08:45). Le istruzioni precedenti sull’upload automatico non descrivono questa configurazione corrente.


> **Aggiornamento del 25 ottobre — decisione corrente:** [testo prima del video, limite sotto dieci minuti e verifica manuale configurabile](cdaily-editorial-standard-20261025.md). Il Mac parte alle 06:45 dal 28 ottobre 2026. Nel percorso completo (`productionMode: full`), `textReviewMode: manual` aggiunge l’OK esplicito dell’utente dopo AI A/B e prima della voce; `ai` prosegue automaticamente dopo gli stessi controlli. La verifica manuale è attualmente attiva. `productionMode: editorial` resta un arresto tecnico separato. Work distribuisce solo un pacchetto effettivamente approvato e rilasciato sul sito.


Questo Mac produce il Daily e trasferisce al sito il pacchetto verificato. ChatGPT Work ha il compito distinto di distribuire la release pubblica. Il VPS ospita il ricevitore del sito.

## Responsabilità e calendario

```mermaid
flowchart LR
 M[Mac · 06:30] --> R[Notizie fresche e memoria del pubblicato]
 R --> E[Copione, scaletta, testo social e mood]
 E --> A[Verifica AI A]
 A --> B[Revisione AI B]
 B --> G{Verifica manuale attiva?}
 G -->|sì| H[GUI privata · conferma testo e score]
 G -->|no| V[Alex 2 · take continuo e parole misurate]
 H -->|versione esatta, nella finestra| V
 V --> F[Renderer approvato · 9:16 e 16:9 · 50 fps]
 F --> Q[Controlli tecnici e revisore finale AI]
 Q --> U[Mac · trasferimento privato con checksum]
 U --> S[Sito · pacchetto approvato e release immutabile]
 S --> W[Work · distribuzione della release pubblica]
```

- **06:30 Europe/Rome.** Il Mac avvia il lavoro. Il timer legge il calendario ogni minuto. DB e lease garantiscono una sola edizione per data.
- **Uscita sul sito.** Avviene appena il pacchetto supera i controlli. Il calendario operativo espone l’orario di avvio e registra l’orario effettivo di rilascio quando disponibile.

Il sito serve i media e verifica il pacchetto ricevuto; **non genera voce o video**. Work legge il sito e distribuisce soltanto il pacchetto odierno approvato; **non produce il Daily**. Le prove tecniche rimangono private.

Con la configurazione `full` + `ai`, il Mac passa ai media quando A e B approvano lo stesso copione. Il sito riceve il pacchetto dopo il controllo finale dei due video e la verifica di attualità. Se un’edizione è configurata con conferma manuale del testo, `editorial_ready` attende la conferma della versione esatta in `/podcast/tg/redazione`.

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

L’installazione disattiva il timer editoriale VPS e registra tre LaunchAgent utente:

| Servizio | Funzione |
| --- | --- |
| `me.conclavia.daily-production` | Controlla la finestra e avvia la pipeline completa sul Mac |
| `me.conclavia.daily-mongo` | Mantiene il tunnel verso il database esistente |
| `me.conclavia.daily-awake` | Impedisce il sonno di sistema quando il Mac è alimentato, lasciando spegnere lo schermo |

L’orario operativo è letto dal prodotto persistente nel backend; `config/tg/daily-agent.json` conserva lo stesso valore per la riconfigurazione/migrazione (`npm run daily:agent -- configure`). Il LaunchAgent resta unico, con `StartInterval=60`: non contiene un secondo calendario alle 07:30 e non richiede reload per cambiare orario. Il calendario applicativo usa `Europe/Rome`, gestendo ora legale e solare senza UTC fissi. Il vecchio `mac-installation.json` è la ricevuta storica dell’installazione, non la sorgente dell’orario corrente.

I plist sono generati in `.daily-agent/` e registrati in `~/Library/LaunchAgents`. Non contengono chiavi API. Il Mac deve restare collegato all’alimentazione e l’utente deve aver effettuato l’accesso; dopo un riavvio con FileVault occorre accedere. Bloccare lo schermo non equivale a disconnettere l’utente. Non dipende dalla chat aperta o da `next dev`.

Il renderer viene compilato da sorgente e avviato su una porta **loopback temporanea** per ciascun lavoro, senza occupare 3000 o 3107. Serve soltanto il bundle locale e gli asset approvati; non serve credenziali, prove interne o cartelle arbitrarie. La GUI privata esistente rimane sotto `/podcast/tg/redazione` nell’app Meeting; non è necessaria aperta per produrre.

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

Work legge la release disponibile sul sito ogni volta che viene eseguita la task separata. Il [prompt dedicato](cdaily-work-publication-task.md) include la verifica della data e delle ricevute. Lo stato effettivo della task si verifica in Work.

## Diagnostica e limiti verificati

- Stato locale: `npm run daily:mac -- status`; ultimo esito in `.daily-agent/mac-last-run.json`, problemi in `mac-last-error.json`, log privati dei LaunchAgent nella stessa cartella.
- Dal 25 novembre il controllo finale dei media e quello di attualità del sito possono completarsi oltre la soglia tecnica di 80 invii del Daily automatico. Il diario conta ogni chiamata e indica quelle oltre soglia in `releaseRequestsBeyondCeiling`. I rinnovi di attualità, il riscontro mirato e gli eventuali limiti monetari espliciti continuano a governare questo passaggio. `daily:mac complete-site-release --job=ID --resume-budget-check` riprende una sola volta il controllo interrotto dal vecchio limite con il pacchetto verificato della stessa data.
- Se il riscontro mirato conferma l’attualità delle notizie e documenta un errore circoscritto nel testo, il Mac riaccoda la stessa edizione per una sola correzione editoriale. Archivia il pacchetto originale, verifica nuovamente il copione e rigenera i media che dipendono dalla correzione. I dubbi sostanziali rimasti senza riscontro richiedono una decisione editoriale. Per un job odierno già fermo con questo esito documentato, il comando è `npm run daily:mac -- recover-release --job=ID`.
- Il controllo finale distingue la sintesi editoriale dalla copia completa di piattaforma, che comprende l’invito, i link e la dichiarazione sull’AI aggiunti dall’applicazione. Se l’unico rilievo riguarda la copia di pubblicazione, `npm run daily:mac -- complete-site-release --job=ID --recheck-final-video` può acquisire una sola nuova verifica sullo stesso pacchetto, mantenendo testo, A/B, audio e video.
- Per un timeout, errore di trasporto, rate limit temporaneo o errore server di OpenAI, il worker Mac ritenta la singola richiesta Responses sotto lo stesso lease. Dalla prima interruzione c'è una finestra di 30 minuti per l'edizione, registrata come `openai-retry` nel diario. Le attese crescono da 30 secondi a 5 minuti e rispettano un eventuale `Retry-After` più lungo entro la finestra. Nei retry la chiamata può attendere 4 minuti, limitati dal tempo residuo. I passaggi riusciti restano acquisiti durante l'attesa. Credito esaurito, errori permanenti, budget o finestra esauriti terminano i retry. Tutti gli invii sono cumulativi nel budget ordinario.
- Se la corroborazione dichiara un input insolitamente corto su un dossier ampio e tutte le candidate ricevono lo stesso rifiuto senza fonti citate, il worker registra `daily_corroboration_input_anomaly`. Attende 30 secondi e reinvia lo stesso dossier sotto lo stesso lease fino alla prima risposta utilizzabile, per un massimo di 100 invii. Questo caso ha un conteggio proprio di 99 reinvii aggiuntivi per edizione, oltre alle 80 richieste ordinarie e alla finestra di 30 minuti degli altri errori temporanei. Ogni invio entra nel diario e nel conteggio dei consumi. Quota, credenziali e limiti monetari espliciti possono fermare gli invii. All’esaurimento il job conserva candidate, prove e motivazione tecnica. I giudizi editoriali utilizzabili seguono il percorso ordinario.
- Dal 28 novembre `config/tg/daily-agent.json` configura GPT-6.1 Terra per ricerca web, corroborazione, patch, slot delle riserve e revisione video finale. In caso di input anomalo in corroborazione o patch, il retry usa GPT-6.2 Sol sullo stesso payload. Il diario registra il modello di ogni invio, i token e gli eventuali costi di scrittura della cache. Un errore temporaneo ordinario viene ritentato sul modello già in uso. Il comando `daily:mac status` mostra il modello configurato dal produttore.
- Un `run` manuale rispetta data, finestra, stato e controlli; non forza la ripartenza di un giudizio editoriale negativo.
- Prima della voce, A verifica le date precise del parlato nel passaggio originale di una fonte citata. Una data accessoria senza prova va alla correzione locale. Una data essenziale senza prova va al riscontro mirato della notizia. La data di pubblicazione serve per interpretare un riferimento come «domenica» nel testo della fonte.
- Quando A attribuisce un passaggio citato alla frase sbagliata, il produttore ripete solo A con lo stesso copione, le stesse fonti e l’indicazione dell’abbinamento errato. Il rilievo può avviare una correzione dopo un verdetto che associa il testo al passaggio corretto.
- Quando manca un tempo di fine affidabile per l’ultima parola di Alex 2, il produttore prova il recupero nello stesso passaggio della voce. Conserva audio e tempi nativi già validati. Usa la fine misurata da Whisper se le ultime quattro parole coincidono, gli inizi differiscono di al massimo 20 ms e la fine rientra nel take. È il caso di «sorveglianza» del 26 novembre, ora gestito dal produttore automatico.
- L’edizione del **25 ottobre** era già bloccata nella selezione delle fonti, prima di copione e controlli A/B. Successivamente l’utente ha richiesto esplicitamente il primo giro nello stesso giorno. Il comando `npm run daily:mac -- commission` conserva lo snapshot precedente privatamente e nel record `commissioning`, mantiene tutti i contatori e applica una finestra straordinaria alla sola edizione odierna. Il piano ordinario resta alle 07:30. Questo ingresso non riapre un copione bocciato da A/B, un take pagato, una pubblicazione o tentativi esauriti; dopo la prima commissione non cambia nuovamente la finestra. L’esito reale è registrato nel dossier del collaudo.
- Prova locale con audio salvato: otto secondi in entrambi i formati, 50 fps, circa **18,14 secondi** di rendering totale. È una misura breve; il tempo di un Daily completo va osservato nel primo ciclo reale e non si garantisce per semplice proporzione.
- Recupero reale del probe da **8,88 s**, con allineamento ASR riuscito e nessuna nuova sintesi ElevenLabs. Non è una nuova puntata di notizie.
- Test con provider simulati e Mongo temporaneo; controlli di cache, concorrenza, esclusione delle prove e trasferimento alterato. Nessuna prova interna va esposta sul sito pubblico.
- Installazione verificata sul Mac il 25 ottobre: tutti e tre i servizi caricati, database connesso, Alex 2 verificato, produzione futura `full` alle 07:30. Sul VPS il timer editoriale risulta inattivo e disabilitato, quello del solo publisher sito attivo e persistente.
- Verifiche completate: 144 test TG, tre test del renderer/processi Mac, build di produzione Meeting, typecheck e lint dei file modificati; deploy con 65 test Node, 56 Python e verifica nativa Caddy. I test di arresto controllano anche che un discendente resistente a SIGTERM non rimanga in esecuzione oltre il timeout. Nessuna chiamata a pagamento nei test di regressione.

Durante il primo giro il selettore ha prodotto una coppia dello stesso editore. La validazione l’ha fermata prima della voce. Ora lo schema limita direttamente le coppie a origini indipendenti, referenziando gli ID del catalogo una sola volta; i controlli locali su date e riscontri restano obbligatori. Entrambe le fonti devono essere citate nei fatti della notizia. Il selettore vede handle brevi, che il codice riconduce agli ID originali senza modificare fonti o prove. I tentativi con reasoning medio hanno esaurito il budget senza un risultato e non sono diventati approvazioni; le generazioni conservano il reasoning precedente. Le tracce complete della ricerca sono private in `.daily-agent/research-trace/` e non diventano contenuti pubblici.

**Esito del primo ciclo:** fermato prima della voce per un copione di 404 parole, ancora insufficiente dopo l’unica correzione. Tre tentativi conservati, nessun video o invio. Vedere il [dossier del 25 ottobre](cdaily-first-mac-cycle-20261025.md): il calendario installato non equivale a una filiera editoriale già collaudata.

Riferimento Apple sul comportamento dei lavori durante sonno/risveglio: [Scheduling Timed Jobs](https://developer.apple.com/library/archive/documentation/MacOSX/Conceptual/BPSystemStartup/Chapters/ScheduledJobs.html). Se il Mac è spento, disconnesso o non raggiunge i provider, il timer non prova che il video sia stato prodotto: conservare un esito esplicito e non pubblicare materiale sostitutivo.
