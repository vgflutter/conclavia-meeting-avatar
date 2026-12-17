# Daily 12 dicembre 2026: ritardo e recupero

## Stato osservato

**PUBBLICATO alle15:55:24CET:**
<https://daily.conclavia.me/edizioni/it/2026-12-12/>.
Master404,3s, tentativo36, chiave
`09d9eba52c3d35c0d1889df9d17dcd7e5b66d079835507292253c395593f2028`.

Verifica diretta alle15:55:51CET: indice e release identificano il12,
`distribution.eligible=true`; pagina e quattro media rispondono HTTP200,
descrittori SHA/bytes coincidono con il job approvato, HEAD di video/audio
confermano le dimensioni e GET del VTT conferma hash e byte reali. I corpi MP4
non sono stati riscaricati per questa verifica. La ricevuta persistita nel DB
corrisponde alla release pubblica: `publicVerified`, `siteReceiptMatched` e
`automationComplete` tutti veri. Il controller ha registrato `website-published`
alle15:56:44CET. Prova immutabile:
`.local/daily-run-20261212/public-proof-published-09d9eba52c3d35c0d1889df9d17dcd7e5b66d079835507292253c395593f2028-2026-12-12T14-55-51-202Z.private.json`.

Il controllo video è positivo alle15:44:25. Il riscontro mirato normale A2
ha risolto i rilievi Ucraina/Israele leggendo le fonti originali, senza alcun
override o approvazione dell'operatore; `ready` alle15:48:15. Il primo upload
ha installato i quattro media privati con checksum corretti, ma il tick non
ha confermato il rilascio (`PUBLISHER_NOT_CONFIRMED`,15:50:18). Il recupero
automatico ha rinnovato il solo rilascio dopo il trasferimento: nuovi riscontri
positivi15:54:50, nuova approvazione15:54:52 e pubblicazione15:55:24.
Voce/video non sono stati rigenerati per questo recupero. Le quattro copie
private sul server sono state confrontate direttamente con SHA e byte del
pacchetto approvato. I precedenti stati crediti/bloccato/non pubblicato nella
cronologia seguente sono storici.

Il replay temporale del primo upload conferma che il predicato di attualità
era valido alle15:49:59 (media privati installati) e scaduto alle15:50:18,
con final review e approvazione originali ancora vincolate. La prima evidenza
era scaduta alle15:50:07.570,11,122s prima dell'errore; il catch remoto non
conservava lo stack originale, quindi questa è la causa temporale dimostrata,
non una ricostruzione di quell'eccezione. Prova:
`.local/daily-run-20261212/first-upload-expiry-proof.private.json`.
Una proposta opzionale per rinnovare nella stessa invocazione è conservata
separatamente e non attivata: i due file sono stati ripristinati byte per byte
dagli snapshot pre-proposta, preservando tutto il lavoro precedente. Il
recupero automatico ordinario è quello che ha effettivamente pubblicato.

Nel passaggio successivo al postmortem, il Mac delega a Deploy anche la
preparazione del pacchetto. Deploy può completare nella stessa invocazione
il caso del primo upload del 12: risposta tipizzata dopo installazione
privata, ricevuta positiva effettivamente scaduta, stessa identità prima
del rinnovo e stessi quattro media dopo. Il rinnovo è unico e il publisher
verifica di nuovo il pacchetto prima di confermare l'uscita. Questa correzione
è nel percorso locale del prossimo tick. La pubblicazione del 12 ha usato
il recupero ordinario descritto sopra.

**Aggiornamento delle15:16CET.** L'utente ha confermato il saldo ripristinato:
il precedente errore crediti è storico e le chiamate successive sono riuscite.
Il round3 ha risolto il rilievo50+8, ma rilevato un aggiornamento materiale in
Serbia. Il tentativo34 si è fermato prima di applicare la patch: il source
editor ha riesaminato l'ammissione dell'intero evento e non ha riconosciuto
una seconda origine datata nell'evidenza disponibile. Il copione è immutato,
i video406,3s e le prove positive sono archiviati e hashati.

La primaria RTS, letta direttamente alle15:15CET, conserva il precedente
bilancio e riporta alle14:08CET11decessi confermati e1.642persone
presentatesi con ferite, secondo Čaušić. «Assistiti» e «feriti» non sono
automaticamente la stessa misura; un bilancio preliminare attribuito non
diventa un falso storico per la sola esistenza di un aggiornamento. La sua
adeguatezza per il rilascio richiede però una verifica reale, senza ignorare
sviluppi materiali. Il round4, avviato alle15:14:45CET, svolge questa verifica
con le normali porte web/A, senza writer, voce o render. Negativi, contatori,
marker incerti e date originali conservati. La pubblicazione resta da
verificare; il controller viene ripristinato nel `finally` con la stessa plist.

Prove private: `funded-release/`, `funded-release4/` e
`serbia-primary.private.json` sotto `.local/daily-run-20261212/`.

Alle **15:17:13CET** il round4 ha confermato l'aggiornamento materiale della
Serbia, distinguendo le misure. Il tentativo35 è stato acquisito alle15:17:20,
ma alle15:18:17 ha incontrato di nuovo la duplicazione della verifica centrale
prima di applicare la patch. Non è stato trasformato in un positivo.

Alle **15:20:16CET**, il normale `resumeEditorialJob({patch})` ha applicato una
correzione assistita basata sulla lettura diretta RTS: undici decessi confermati
e1.642persone presentatesi con ferite, attribuiti a Čaušić citato da RTS.
Solo `sentence_7` e il punto Serbia della descrizione cambiano; tutti gli altri
testi, sourceId e contatori restano conservati. Il nuovo hash è
`2334d53d829e59858f9a39f8635f350e5680b10517913bf0f7f77b0dcc10d838`.
La revisione137→138 ha cancellato i giudizi del vecchio testo, richiesto nuovi
A/B e riaccodato senza approvazione. Il tentativo36 è stato acquisito dal
produttore ordinario alle15:20:30. Prima/patch/fonte/ledger sono conservati in
`serbia-operator-patch/`; la fonte non è stata etichettata come chiamata API.

Il36 ha semplificato anche `sentence_5` alle15:22:58, eliminando il dettaglio
50+8 dopo un nuovo rilievo nel controllo ordinario (distinto dal rilascio).
La versione più concisa ha superato **nuovi A/B alle15:25:22CET** ed è passata
alla voce. B non richiede il reinserimento delle cifre o dell'appoggio esterno:
nessun ciclo di reinserimento è stato attestato per questa versione.

Il motore conserva ora l'ammissione centrale originaria soltanto nel recupero
locale dello stesso evento con vecchi A/B realmente bound. Il ramo richiede
nuovi passaggi di fonte, patch e nuovi A/B; non assegna sourceId o verdetti
positivi al posto del modello. Negativi centrali, nuove storie e casi manuali,
privati o storici conservano il percorso rigoroso precedente. **31 test
pertinenti, TypeScript ed ESLint positivi**, incluse prove con nuovo dato falso
che resta bloccato prima della voce. Replay offline del35 conferma il solo
riuso centrale, mantenendo A negativa finché non viene corretto e verificato
il testo. Freeze: `.local/daily-run-20261212/scoped-source-update/freeze.json`.

Il contesto delle citazioni originali è ora conservabile anche nel normale A,
per segmenti parlati invariati dopo una correzione locale. Il draft originale
deve esistere con hash esatto, A originale positiva verificata al suo vero
`checkedAt`, ricerca con digest identico e testo/storyId/sourceId uguali nel
draft, nel cue originale e nel target odierno. Una storia con un segmento
cambiato è esclusa integralmente; titolo, descrizione e card sono esclusi.
Le prove restano storiche, non verbatim né nuove origini indipendenti: nessun
riuso del verdetto A, di B o della final review. Ricevute corrotte, fonti non
osservate e nuovi contrari restano protetti. Draft assente, JSON malformato o
lettura negata tornano al percorso ordinario senza nuovo blocco.

**38/38 regressioni mirate, TSC, ESLint e diffcheck positivi**, zero API di
regressione; review indipendente positiva. Il replay reale iniziale36 conserva
14segmenti invariati di7storie, escludendo la Serbia modificata. Dopo la
successiva patch automatica del36 anche il digest della ricerca cambia:
il helper declina il riuso, limite conservativo confermato senza ampliarlo.
Freeze: `.local/daily-run-20261212/ordinary-cited-context/freeze.json`.

I nuovi A/B del36 hanno autorizzato voce e allineamenti: master **404,3s**,
render dalle **15:27:48CET**. Orizzontale concluso alle15:36:12, verticale
avviato alle15:36:19. Questi orari non sono ancora una ricevuta pubblica.

La run è stata creata alle **06:30:42 CET**, job
`daily-20261212-3fca1f`. Alle 09:09 non era pubblicata. Il tentativo 25 ha
concluso la ricerca alle 10:56:46 e salvato il copione alle 10:58:02. Dopo due
patch locali, entrambi i controlli A/B sono positivi alle 11:03:25. La voce è
stata completata su disco alle 11:05:48, ma una connessione Mongo si è chiusa
prima del checkpoint del manifest: nuova coda alle 11:06:12. Il tentativo 26 è
stato acquisito automaticamente alle 11:11:25: evidenze aggiornate e nuovi A/B
positivi alle 11:13:59. Alle **11:14:09** il manifest è salvato e il job passa
a `rendering`; alle 11:14:26 il primo MP4 dinamico cresce su disco. Audio
**394,8 secondi**. Il recupero dei tre take e degli allineamenti è passato
dalla cache pagata, con chiavi e PCM verificati, senza nuova sintesi/ASR.
Al controllo delle **11:58** l'indice pubblico espone ancora l'edizione
dell'11. Il tentativo 26 aveva concluso tutti i file alle 11:29:33, ma il
checkpoint successivo è fallito alle 11:30:33. Il tentativo 27 li ha rifatti
perché `assets` nel DB era vuoto; è fallito alle 11:48:46 durante il secondo
formato. Un encoder residuo inattivo ha mantenuto vivi worker e controller,
impedendo un nuovo claim. Alle **12:04:48** è stato fermato soltanto il
controller Daily per applicare le correzioni e recuperare i file. Il suo
albero è terminato. Il controller è stato **ripristinato alle 12:11:43**, con
plist byte-identica e caricamento confermato. Nessuna altra applicazione o
database riavviati.

I due master completi rimasti su disco si decodificano integralmente senza
errori, durano entrambi 394,8 s a 50 fps nei formati prescritti e contengono
la stessa traccia AAC. Manifest locale e DB sono byte-identici; profilo,
tempi originali e VTT sono vincolati e i cinque file hanno hash conservati.
Queste sono prove tecniche per recuperare il bundle; non sono una final review
o una ricevuta di pubblicazione. L'edizione non viene dichiarata pubblicata.

Il tentativo **28**, acquisito dal controller ripristinato, ha salvato i cinque
asset nel DB e raggiunto `reviewing` alle **12:11:50**, senza riscrivere i file.
La **final review è positiva alle 12:12:10** sulla versione originale dei media.
La ricerca di aggiornamenti per l'attualità di rilascio si è conclusa alle
12:13:30. Dopo il riscontro mirato, resta una data precisa non risolta dalle
fonti in una notizia: il sistema ha richiesto la correzione locale di
`description`, `context_5` e `sentence_13` alle **12:15:34**, senza approvare il
rilascio. Il tentativo **29** è partito automaticamente, ha archiviato i media
precedenti e applicato la patch alle **12:16:50**. Alle **12:17:12** è in
`verifying`, con nuovi A/B sul testo corretto e lease attivo. La modifica al
parlato richiede i media corrispondenti; la vecchia final review non viene
trasferita sulla nuova versione. La pubblicazione non è ancora confermata.

### Stop timing delle 12:23 e ripresa delle 12:38

Il tentativo 29 ha completato la correzione e nuovi A/B positivi alle 12:23:15,
ma si è fermato in `voicing` alle **12:23:58**. Il `503` riportato è sintetico
dell'adapter: nessuna Response HTTP ricevuta, non un HTTP 503 accertato del
provider. La causa originale del fetch non era conservata. L'errore è stato
trasformato in `TgEditorialError`, fermando il timer sullo stato `blocked`.
Il marker full-ASR resta un tentativo con addebito incerto e non va cancellato.

La risposta TTS del nuovo take è completa e conservata: **307 parole native su
308**, manca soltanto la fine dell'ultima parola, con onset nativo valido.
La misurazione mirata esistente richiede una coda di **0,73 secondi / 35.084
byte WAV**, invece dell'intero take di 120,64 secondi. Non serve un nuovo TTS.
Corretto l'ordine di `alignAlex2Pcm`: ricevute full/derivate complete prima,
poi recupero finale mirato soltanto se entrambi i flag ordinari lo consentono,
prefisso completo meno l'ultima parola, onset esatto e coda entro 15 secondi.
Il marker full incerto resta intatto; il targeted ha il proprio marker e
risposta. Un esito incerto/negativo mirato non apre altri invii o nuovo TTS.
Nessun retry generico ASR o nuovo budget è stato introdotto.

**32 test positivi**, TypeScript/ESLint positivi e revisione indipendente.
Alle **12:38** `resumeEditorialJob` ha portato il job da revisione 109 a 110,
`queued`, tentativi 29 invariati, stessi copione e A/B, senza approvazione.
L'esecuzione è affidata al produttore ordinario. Lo script privato di recupero
mirato è stato usato solo in dry-run: nessun invio ASR/TTS da quella prova.

Il tentativo 30 ha ricevuto una risposta ASR mirata alle **12:39:19**: HTTP
completato, usage dichiarata di un secondo, ma testo estraneo al parlato.
È stata respinta e conservata integralmente; `blocked` alle 12:39:20. Il take
TTS e il full-ASR incerto restano invariati. L'analisi PCM mostra energia dopo
l'onset nativo 120,15 s e coda quasi silenziosa da 120,45 s; il clock nativo
colloca la fine della parola oltre i 120,64 s del PCM. L'energia da sola non
identifica la parola e non è stata usata per accettare un testo.

È stato aggiunto un riscontro distinto con quattro parole native di contesto,
coda effettiva di 1,97 s inclusi gli 80 ms precedenti, mantenendo onset e prefisso originali. Piano/marker/risposta v3
separati da v2 e dal full-ASR: v2 positivo o incerto mantiene la precedenza,
soltanto una risposta completata non misurabile può passare a v3. Nessuna
risintesi o accettazione di tempi inventati.

Alle **13:51:41** il primo take è stato recuperato: testo mirato esatto,
308 parole complete e PCM originale invariato. TTS/full-marker/v2 originali
sono rimasti byte-identici. I take successivi hanno richiesto la loro prima
misurazione completa: il percorso targeted-first non deve impedirla quando
la risposta breve è completata ma inutilizzabile. Un esito tipizzato consente
il fallthrough al vecchio full-ASR con marker esclusivo `wx`; un full incerto
preesistente non viene ripetuto. Target incerti, auth/crediti e ricevute corrotte
non autorizzano il fallback. Le vecchie condizioni per la singola sostituzione
identica dopo full-copy confermata restano invariate.

Il tentativo **32** ha completato i tre take, le misurazioni e il mix alle
**14:00:19** e ha iniziato il render della nuova versione, **406,3 secondi**.
I due formati sono completi alle **14:16:40**, salvati anche nel DB; la final
review è positiva alle **14:16:59**. Le prove ASR finali sono **47/47 positive**,
TypeScript/ESLint e review indipendente positivi; nessun test di regressione ha
chiamato provider.

### Stato finale osservato: saldo API esaurito

Alle **14:19:10** l'audit di rilascio ha nuovamente contestato la ripartizione
dei voti 50+8, portando il job alla correzione locale. Il tentativo 33 è stato
fermato alle **14:20:24** da `credit_balance_exhausted`, HTTP429, non retryable:
saldo OpenAI esaurito. `failed`, revisione125. Nessuna ricarica, cambio chiave,
aggiramento tramite altri provider o ulteriore invio è stato eseguito dopo quel
blocco. Il controller può mantenere l'heartbeat terminale senza AI. Il monitor
pubblico si è fermato alle **14:24**: l'indice espone ancora l'11 dicembre.
L'edizione del12 non è pubblicata.

Il parent ha poi aperto direttamente la fonte primaria
[ANSA del10 dicembre](https://www.ansa.it/sito/notizie/topnews/2026/12/10/il-governo-eisenkot-passa-alla-knesset-con-58-voti-a-favore-50-contrari_b8676872-68f4-4f8d-b77b-0430544cec58.html):
il testo conferma 45 deputati del Change Bloc,5 di Ebraismo Unito e8 di Ra'am
esterni. La contestazione non dimostrava che il dato fosse falso. Nelle prove
archiviate la sintesi originale lo riportava, ma `source.evidence` era vuoto;
`retainReleaseCitations` conservava soltanto quote non vuote e perdeva quindi
quel contesto nel dossier di rilascio. Nessun precedente riepilogo AI è stato
promosso retroattivamente a citazione primaria o approvazione.

Corretto il trasporto: al massimo un brief originale integro per story, il più
recente prima dell'A baseline, con SHA receipt e URL osservati/citati. Etichette
esplicite non-verbatim, non-fresh e non-independent; TTL, nuove fonti contrarie,
verdetti e giudizi di attualità invariati. La query del solo rilascio richiede
di riaprire gli URL originari prima di confondere una mancata ripetizione con
falsità. **42 test positivi (6 nuovi)**, TypeScript/ESLint positivi, zero API/DB
per queste verifiche. La correzione non è stata riprovata a pagamento: resta
necessario ripristinare il saldo API prima di proseguire con i gate ordinari.
Video e ricevute sono conservati; nessuna pubblicazione o approvazione è stata
fabbricata per aggirare il saldo esaurito.

Tutti gli orari in questo documento sono CET. I file diagnostici conservano
anche i timestamp originali UTC.

## Cause distinte, provate

1. **Timeout Mongo durante la persistenza delle candidate.** Tre coppie di
   selezione/arricchimento si erano concluse correttamente, seguite da un
   errore dopo circa 50–60 secondi prima della corroborazione. Il risultato era
   ancora in memoria; fallito il commit e trascorsi i 30 minuti dello snapshot,
   venivano raccolti un nuovo catalogo e altre candidate. Le richieste non erano
   identiche: prodotto, modello e configurazione coincidevano, catalogo e clock
   erano cambiati. Il payload osservato è circa **3 MB**, non un file video.
2. **Una ricerca web troncata, classificata come definitiva.** Nel tentativo 21
   una risposta `tg_web_evidence` ha dichiarato esattamente 10.000 token di
   output e `max_output_tokens`, con due ricerche web eseguite e usage noto.
   Il wrapper l'ha classificata `permanent`, fermando il job alle 09:17.
   Non era un giudizio fattuale negativo, una quota esaurita o il precedente
   timeout di una richiesta, che il retry ordinario aveva già recuperato.
3. **Trasferimento grande sul tunnel locale.** Le letture dal server erano
   rapide mentre il Mac incontrava timeout anche durante il recupero. Un ping
   Mongo senza scritture, con 3 MB sintetici nella richiesta, ha riprodotto il
   timeout a 15 secondi. Sul tunnel isolato, senza compressione SSH, il driver
   ha negoziato `zlib`: lo stesso ping è riuscito in 32 ms, trasmettendo circa
   17 KB. Il payload sintetico è più comprimibile di quello reale; la prova non
   dimostra una causa specifica nella rete o nell'implementazione SSH.
4. **Risultati del render non durevoli prima del commit DB.** Il riuso nel
   worker richiedeva già la lista `assets` nel DB. Se il checkpoint successivo
   al render falliva, ignorava il bundle completo locale e rifaceva entrambi
   i video. È successo fra i tentativi 26 e 27.
5. **Encoder residuo dopo abort.** Il tentativo 27 aveva concluso con errore
   il lavoro del runner, ma un FFmpeg fermo, con stdin aperto, manteneva vivi
   worker e controller. Il lock apparteneva quindi a un processo vivo e non
   poteva essere rimosso come stale. La promise di completamento poteva
   rifiutare sull'evento `error` prima del vero `close`; il solo TERM non
   garantiva la chiusura del figlio.

La risposta web fallita non veniva conservata integralmente. Usage, modello,
numero di ricerche e codice sono accertati dal ledger; il testo troncato e gli
altri dettagli dell'envelope non sono ricostruibili retroattivamente.

## Correzioni

- **Candidate durevoli prima di Mongo:** ricevuta locale atomica con checksum
  e binding di job, data, round, prodotto, configurazione, snapshot completo e
  contesto precedente. Il recupero non equivale ad ammettere una fonte: richiede
  corroborazione, mantiene le date originali e rispetta i verdetti DB più recenti.
  Corruzione o incompatibilità fermano gli invii, senza un retry pagato cieco.
- **Una sola ripresa compatta del web:** esclusivamente per lo schema WEB nel
  retry Daily ordinario. Modello, input, limite di 10.000 token e numero massimo
  di tool restano invariati; il secondo invio limita il brief a 6.000 caratteri
  e conserva istruzioni su contraddizioni, incertezze e citazioni. Un secondo
  errore termina con causa precisa. Crediti, auth, filtri e budget non ricevono
  un'eccezione. Metadati diagnostici privati e usage vengono conservati; la
  diagnostica facoltativa non scarta un risultato valido.
- **Compressione wire nel solo runtime Mac Daily:**
  `CONCLAVIA_MONGO_COMPRESSORS=zlib` nel clone dell'ambiente dei subprocessi;
  `mongodb-options.ts` la traduce nell'opzione del driver. Nessun cambiamento
  di URI, `.env`, pool, timeout, modello o budget. Le app senza opt-in conservano
  le opzioni precedenti. Il pool di un processo già aperto non viene modificato.
- **Ricevuta locale del bundle completo prima di Mongo:** cinque nomi esatti,
  byte/hash/durate e manifest identico, scrittura atomica privata. La ripresa
  tecnica del solo Daily automatico odierno in modalità AI ricontrolla tutti
  i file prima di Chromium. Cache assente o alterata significa render ordinario;
  abort e problemi di storage non diventano approvazioni. I render interattivi,
  manuali, privati e storici mantengono il default senza cache. Il controllo
  finale e il checkpoint `reviewing` restano obbligatori. Recupero una tantum
  del bundle già esistente dopo le verifiche complete sopra descritte; prova
  dell'entrypoint reale con origin renderer volutamente invalida positiva,
  cinque file immutati, nessun provider/DB/approval dalla prova.
- **Chiusura bounded di encoder e comandi mix/join:** stdin chiuso, TERM e
  KILL dopo 1,5 secondi se necessario, attesa del vero `close` separata dagli
  errori. Errore originale o abort conservati; nessun figlio residuo che
  trattiene il controller dopo la conclusione del runner.

Il tentativo 25 è partito con l'opt-in presente nei processi figli e ha superato
i checkpoint reali: ricerca in circa 10 secondi, copione scritto e commit della
bozza concluso. Le richieste di selezione e arricchimento restano quattro per
tipo: non sono state ripetute per questo recupero. Le evidenze che richiedono
attualità mantengono i controlli ordinari e le proprie scadenze.

Il successivo errore `connection 4 to 127.0.0.1:27017 closed` coincide con la
caduta del tunnel SSH alle **11:06:07**: log con timeout/broken pipe e nuovo
processo del tunnel avviato da launchd nello stesso secondo, in ascolto su
27017. La causa esterna della caduta di rete non è identificata; non è una
prova di errore del codec o della voce. La compressione **non elimina le
cadute del trasporto**. Il manifest non è presente nel DB al controllo
successivo; PCM, metadata, risposte vocali e mix restano su disco. La ripresa
ordinaria ricostruisce il take dalla cache valida, senza azzerare marker o
inviare ciecamente la sintesi. L'esito resta aperto finché l'edizione non
completa i checkpoint e la consegna.

Il progetto di checkpoint Mongo differenziale non è stato integrato:
`store.ts` resta invariato. Non si aggiunge quel rischio mentre la run avanza.

## Recupero amministrativo del job precedente alla correzione

La ripresa del vecchio `failed/max_output_tokens` è un intervento una tantum;
i nuovi casi ordinari passano dal retry limitato del motore. Alle **10:24:54**
il CAS eseguito sul server ha trovato una sola corrispondenza e portato la
revisione **57→58**, stato `queued`, tentativi **21 invariati**. Ha riaperto
soltanto la possibilità di corroborare le candidate già pagate, con
`restoredAt` distinto dalle loro date originali. Nessuna approvazione o media
è stato creato dall'operazione.

I controlli comprendevano identità completa dei 19 campi visibili, data,
versione, errore diagnosticato, assenza di lease attivi, worker, media e
pubblicazioni. La capability privata resta esclusa dall'ispezione e invariata
nell'aggiornamento parziale. Snapshot e prova privati precedono il CAS.

Le applicazioni e il database non sono stati riavviati. Sono stati ripristinati
il solo tunnel Daily e, nelle finestre amministrative, il controller Daily con
la stessa plist, poi ricaricato. Nessuna modifica alle configurazioni SSH o
alle credenziali. I tentativi di recupero locali in timeout sono stati
riconciliati dal server prima di procedere; non sono stati assunti come riusciti.

Contatori, cache e riserve per usage incerto sono conservati. Il recupero non ha
azzerato la contabilità né dichiarato gratuito il lavoro ordinario del timer.

## Verifiche e limiti

- Suite TG completa dopo le correzioni candidate/web: **1.136 positivi,
  41 fallimenti preesistenti, 39 esclusi** su 1.216 test. I 18 casi aggiunti
  passano. Nessun nuovo fallimento; 38 diagnostiche coincidono esattamente,
  tre differiscono soltanto per i numeri di riga di stack annidati.
- Wire Mongo: **28 test positivi**, inclusi 7 nuovi su default invariati,
  parsing, clone dell'ambiente e codec BSON. Typecheck ed ESLint positivi.
- Chiusura encoder/command: **7 test positivi**, compresi figli isolati reali
  che ignorano TERM. Il caso `command()` prima lasciava il figlio vivo, ora
  verifica il PID inesistente prima di restituire AbortError. Revisione
  indipendente, TypeScript ed ESLint positivi.
- Bundle: **19 test positivi** (9 nuovi cache e 10 final-review), TypeScript
  ed ESLint positivi. Integrazione media/recovery/manuale/completamento senza
  provider: **23 positivi e un escluso**, nessun fallimento. Il gate runtime
  sul job effettivo restituisce `cacheAllowed: true` prima della ripresa.
- Recuperi privati: 10 test del piano e 10 del core server positivi. Non sono
  prove di un esito editoriale o di pubblicazione.
- Build Meeting isolata delle correzioni candidate/web positiva, con avvisi
  di tracing su vecchi artefatti. La successiva build di verifica wire ha
  esaurito lo spazio locale duplicando artefatti nelle copie standalone: non
  viene dichiarata positiva. Rimosse esclusivamente le cinque directory di
  build isolate create in questo incarico; configurazione ripristinata byte
  per byte e circa 104 GB liberi. Codice, `.tg-artifacts`, dati e media pubblici
  sono conservati. Il controllo wire è inoltre passato nel processo reale.

Il publisher VPS già installato e le applicazioni non sono stati distribuiti
nuovamente per queste correzioni al produttore Mac. Le verifiche non hanno
avviato esperimenti AI separati; il timer ha continuato la produzione ordinaria
con le regole e i limiti esistenti.

Prove, snapshot, patch, ledger e ricevute: `.local/daily-run-20261212/`.
Il [contratto corrente](cdaily-automatic-release.md) resta l'autorità del
rilascio: fatti comprensibili e corretti, media corrispondenti, consegna verificata.
