# Daily: recupero automatico della voce, 8–9 dicembre

## Semplificazione del 9 dicembre dopo l’audit

Il prefisso nativo già verificato non deve essere certificato nuovamente
dall’ASR mirata. Il recupero confronta ancora il testo del contesto e dei
predecessori noti, ma ne ignora i clock: zero, sovrapposizioni o token spezzati
nel solo contesto non invalidano la nuova parola misurata. Il bersaglio resta
completo, ordinato, finito e dentro il PCM. La stessa regola vale nel helper
condiviso usato dalla registrazione sostitutiva; non è più un’eccezione per un
solo «Il» a 0–0. Il corpo ASR salvato può essere riletto per questo controllo
mirato quando il parser generale ha respinto i tempi del solo contesto.

Se le misure concluse restano inutilizzabili, la sostituzione identica già
esistente è disponibile anche per errori temporali non terminali o finali
numerici. Occorrono risposta persistita, trascrizione intera e parole ASR
identiche al copione, con numeri invariati. Una risposta incerta o alterata,
contenuti diversi e l’esaurimento della sostituzione restano distinti: nessun
loop e nessun invio ripetuto con addebito incerto. Manuali e archivi conservano
la propria politica. Non si aggiungono timer, provider o fasi alla pipeline.

La regressione entra sia dal registratore ordinario sia da `media.synthesize`,
con trasporti HTTP simulati. Verifica riavvio senza nuovi invii, gli originali
conservati, contesto imperfetto con bersaglio valido, clock non terminali,
finali numerici e negativi di contenuto/integrità. Il replay del take reale
del 9 conserva lo stesso audio e non chiama provider. Prove aggiornate:
`.daily-agent/sync-simplification-20261209/`.

Esito: 40 prove voce/ingresso Mac, 287 kit, 82 Onboarding, 5 controller e
24 browser positive; typecheck, lint, confini delle feature, condivisione dei
consumer e build isolate Meeting/Onboarding riusciti. Replay reale del 9:
stesso PCM, parola recuperata, zero chiamate. Il LaunchAgent installato è
caricato e usa `tsx` con la copia canonica; non è richiesto un nuovo deploy
del server o un nuovo scheduler. Mongo e VM temporanei delle regressioni sono
stati rimossi. Risultati e hash: `verification.json` nella cartella delle prove.

## Correzione del 9 dicembre

Il job `daily-20261208-21a55c` si è fermato alle 06:47:17 Europe/Rome
sulla parola finale `risorse.`. Il take durava 123,2 s; l’ultima lettera
nativa terminava a 123,251 s. La misura ravvicinata già pagata riportava
`Il Governo sta cercando le risorse.`, con `Il` a 0–0. Quel frammento era
il predecessore già certificato dal prefisso nativo, prima del punto di taglio.
Il controllo richiedeva invece che tutte le parole della misura fossero
complete e che non ci fosse alcun predecessore. Scartava quindi anche
l’intervallo valido di `risorse`, 122,131–122,491 s sul clock originale.

Il parser accetta ora quel solo frammento iniziale a 0–0 quando corrisponde
esattamente alla parola nativa precedente il contesto. Tutte le parole del
contesto e la parola finale devono ancora avere tempi completi, ordinati e
entro l’audio; la trascrizione completa deve corrispondere. Non si eliminano
parole interne, finali o contenuti sconosciuti. Il replay sul PCM e sulle
ricevute originali recupera il passaggio senza chiamate provider.

Il secondo difetto era nel percorso di recupero: una risposta ravvicinata
confermata ma inutilizzabile autorizzava la sostituzione unica soltanto per
la percentuale. Ora anche un finale letterale, già riconosciuto con il suo
contesto dalla prima ASR, passa alla medesima sostituzione quando la misura
ravvicinata è definitivamente inutilizzabile. Gli esiti incerti conservano
il blocco degli addebiti ripetuti. Non è stato aggiunto un timer o un ciclo
di sintesi: il recupero avviene nel registratore ordinario prima di persistere
un errore terminale.

Il blocco già salvato il 9 è stato rimesso in coda con `resumeEditorialJob`,
conservando copione, A/B, cache e contatori. Il timer Mac lo ha ripreso alle
09:00:22. Le regressioni usano trasporti simulati; la fixture del 9 conserva
una proiezione dei clock reali con PCM sintetico. Il replay privato conserva
invece il PCM reale e non effettua invii. Prove e ricevute della ripresa:
`.daily-agent/asr-recovery-20261209/`.

### Valutazione del blocco e audit successivo

Il controllo che respinge tempi oltre il PCM è sensato; il blocco definitivo
dell’intera puntata, in questo caso, era un falso negativo del recupero.
Il token iniziale senza durata corrisponde al predecessore già certificato;
la sola ricevuta ASR non misura però quale frammento acustico fosse nel crop.
La parola bersaglio aveva tempi validi, quindi non occorreva inventarli né
accettare un audio privo di riscontro.

Il Mac aveva già tentato la misura mirata alle 06:47:15, due secondi prima
dello stop. La guardia la respingeva e il ramo letterale non attivava la
sostituzione unica già presente nel registratore. L’errore generico diventava
`TgEditorialError` e quindi `blocked`, che il timer non reclamava. Il job
aveva un solo tentativo: questo arresto non era dovuto a budget esaurito o
assenza di consenso. La correzione dell’8 aveva coperto la percentuale ma non
questa combinazione e il ramo di ripiego equivalente: intervento incompleto.

Il confronto eseguito successivamente carica in memoria sia il codice
precedente (hash identico al rapporto dell’8) sia quello corretto, sullo
stesso PCM e sulle stesse ricevute originali. Prima riproduce esattamente
l’errore delle 06:47; dopo recupera `risorse` a 122,131–122,491 s. **Zero
chiamate di rete in entrambi i casi**; produzione e file originali invariati.
Prova: `.daily-agent/asr-recovery-20261209/sync-counterfactual-audit.json`;
riproduzione offline: `audit-sync.mts` nella stessa cartella.

### Recupero successivo dell’attualità, 9 dicembre

Dopo rendering e trasferimento, il controllo delle 09:37 ha segnalato due
passaggi: un aggiornamento sulla seduta della Knesset e una chiusa sugli aiuti
all’Ucraina priva di prova sufficiente. Non era un nuovo errore della voce.
Il primo controllo di attualità delle 09:19 era positivo; i media precedenti
restano archiviati con le loro ricevute.

Il recupero ammetteva la correzione di una frase superata solo quando gli altri
campi negativi erano tutti `unsupported`. Una coppia di rilievi locali e citati
`unsupported`/`unverifiable` non arrivava al correttore. Inoltre, il timer
riconosceva i servizi senza riscontro ma lasciava alla ripresa esplicita i
pacchetti già bloccati con un aggiornamento documentato.

Ora il Daily automatico corrente può riprendere quella stessa correzione
circoscritta: ricevuta completa legata al copione e ai media precedenti,
controlli originali positivi, nessun invio già effettuato, soli campi locali
identificati e citati, nessuna ricerca centrale irrisolta. Una correzione già
presa in carico non viene reclamata di nuovo. Prodotti manuali, archivi e
ricevute alterate restano esclusi. Il timer ha ripreso alle 09:42:30 i soli
`sentence_10` e `sentence_17`; la patch è stata salvata alle 09:43:31. La nuova
versione richiede ancora A/B, media coerenti, controllo video e attualità.
Il comando `recover-release --job=ID` resta disponibile per il recupero manuale.

### Trasferimento del 9 dicembre

La versione corretta, 414,02 s, ha superato il controllo video alle 10:06 e
l’attualità alle 10:10. Il successivo ritardo riguarda il caricamento SSH,
non un altro blocco della voce. Due confronti da 256 KiB, in ordine invertito,
hanno misurato 6,87–10,15 s con la priorità SSH predefinita e 2,73–2,90 s con
`IPQoS=none`. La riconnessione con questa opzione ha inizialmente trasferito
più rapidamente, ma la misura sui video non ha confermato un miglioramento
stabile. L’opzione non viene quindi mantenuta nella configurazione Deploy;
nessuna causa di rete è dichiarata risolta. Credenziali e controlli dell’host
restano invariati.

Alle 10:25 è stato interrotto solo il gruppo del trasferimento identificato
per job e genitore; il timer installato ha ripreso alle 10:26. I prefissi
remoti restano verificati con SHA-256 prima dell’append, senza nuove sintesi
o render. Il rinnovo di attualità e la verifica pubblica restano obbligatori.
Una seconda riconnessione limitata allo stesso upload, alle 10:43, è stata
ripresa dal timer alle 10:44. I quattro media (145.852.518 byte totali) erano
completi alle 10:47; è quindi partito il solo rinnovo dell’attualità, con il
copione corretto e i media conservati.

### Consegna verificata del 9 dicembre

Il rinnovo dell’attualità è positivo alle 10:49:41. Il Daily è pubblico dalle
**10:50:11 Europe/Rome**, senza ulteriori cambi del copione o dei media:
[edizione del 9](https://daily.conclavia.me/edizioni/it/2026-12-09/),
publicationKey `0d7c9de19f2731e6d5621d04046c5603eb67ddbbb23faec6c4b6405c12ba407e`.
I due master durano 414,02 s. Il normale ingresso Mac ha poi preparato i due
Short, pronti alle 10:52:56, con copertine e sottotitoli ufficiali; la successiva
invocazione riusa la ricevuta pronta.

Il collaudo delle 10:53 parte da `latest.json`, verifica release, selezioni e
hash dei master corretti e scarica dieci file: due MP4 integrali, MP3, WebVTT,
e MP4/JPG/WebVTT per ciascuno Short. Tutti i byte e SHA-256 coincidono:
`.daily-agent/asr-recovery-20261209/public-delivery.json`.
Le regressioni della correzione sono 88, più typecheck, lint e build Meeting;
sono positivi anche 71 test Node Deploy, 79 Python e il test Caddy nativo.
Nessuna chiamata a pagamento nei test di regressione.

Ma Quindi è regolarmente assente (`already-explained`): la selezione registra
che Daily e puntate recenti hanno già spiegato i temi disponibili. Non è un
errore produttivo né è stato forzato un contenuto ripetitivo. Gli invii social
e Spotify restano a Work; nessun invio social è stato effettuato dal Mac.

## Cosa è successo

Il job `daily-20261208-5449c4` è partito alle 06:30:11 Europe/Rome.
Dopo una prima produzione e le correzioni editoriali, il nuovo copione aveva
A/B positivi alle 07:15. Alle 07:16:25 la seconda produzione si è fermata sulla
voce. Il sito ha ricevuto l’edizione recuperata alle 08:57:08.

Nel passaggio da 149,36 secondi, ElevenLabs aveva misurato correttamente 350
parole e l’attacco di `cento.` a 148,485 s, ma assegnava alla vocale finale una
fine a 149,525 s, oltre l’audio. Anche `normalized_alignment` aveva lo stesso
difetto. La trascrizione completa terminava con `3,2%`: riportava il numero
corretto, ma non forniva anchor distinti per `per` e `cento`.

Il recupero precedente richiedeva un riscontro letterale dell’ultima parola
nella trascrizione completa **prima** di chiedere la misura ravvicinata.
Quella condizione escludeva proprio questo caso. Il normale parser delle
percentuali non poteva ricavare tempi dal simbolo: mancava anche il token vuoto
misurato richiesto dal recupero del 7 novembre. Una breve attività al termine
dell’audio impediva inoltre il recupero basato sulla sola coda silenziosa.

L’errore diventava `TgEditorialError`, quindi il runner persisteva `blocked`.
Il timer non riprende volutamente un blocco editoriale: ripetere alla cieca
avrebbe potuto moltiplicare addebiti e non avrebbe fornito nuove prove.
Le correzioni precedenti coprivano altri difetti documentati — token vuoti,
punti temporali, parole spezzate, intervalli di anni — ma non la combinazione
di simbolo percentuale senza anchor e ultima parola nativa fuori durata.

## Perché il workaround richiedeva intervento

La ripresa del mattino è stata eseguita sui file conservati, non da una
funzione generale del produttore. Una trascrizione ravvicinata originale da
7,36 s riportava ancora `%`; una sola nuova registrazione dello stesso testo
e una misura da 1,36 s hanno fornito `per cento. Il`. Il confine di `cento`
conteneva l’attacco nativo; il taglio a 148,75 s era nel silenzio misurato fra
la fine di `cento` e l’inizio di `Il`. Copione e prime 350 parole conservati.
I file originali, i tre invii di recupero e la prova restano in
`.daily-agent/asr-recovery-20261208/`.

Pubblicare la puntata non equivaleva a correggere il produttore. Mancava il
percorso persistente e collaudato che trasformasse quel recupero in una
capacità automatica. Non mancava un’autorizzazione dell’utente. Il primo
tentativo ravvicinato avrebbe dovuto essere disponibile prima dello stato
terminale; questa modifica lo integra nel normale percorso di registrazione.

## Contratto attuale

Solo il produttore automatico già abilitato da `retryRefusedVoice` usa il nuovo
percorso. `media.ts` e il worker conservano la decisione di prodotto; la
riconciliazione PCM riutilizzabile appartiene al kit tramite `/speech`.

1. Riusa voce e risposte già pagate. Richiede prefisso nativo completo salvo
   l’ultima parola. Per il finale letterale, parola e contesto devono essere
   riconosciuti esattamente dalla trascrizione. Per la percentuale, valore e
   tre parole precedenti devono corrispondere e serve un attacco nativo valido.
   `%` autorizza una misura, non fornisce tempi inventati.
2. Invia al massimo una misura ravvicinata dello stesso PCM con il solo contesto
   verbale immediato, evitando di riproporre la cifra che l’ASR normalizza.
   Il prompt chiede una trascrizione fedele, senza suggerire la parola attesa.
3. Accetta soltanto parole letterali, ordinate, entro l’audio, con contenuto
   PCM e intervallo dell’ultima parola contenente l’attacco nativo. Se compare
   una sola parola aggiuntiva in coda, taglia esclusivamente nel silenzio
   misurato fra i due anchor, almeno 10 ms con le soglie di quiete esistenti.
4. Se quella risposta è conclusa ma inutilizzabile, per entrambi i percorsi registra una sola
   sostituzione con lo stesso testo, voce, modello, impostazioni, regia e
   contesto. Ogni misura della sostituzione è legata al suo PCM: nessun tempo
   viene trapiantato dall’originale. Non sono possibili sostituzioni ricorsive.
5. Salva marker prima degli invii e risposte prima di validarle. Lega ricevute
   e prove agli hash del take, del PCM e della richiesta. Cache completa riusata;
   risposta incerta o ricevuta alterata bloccano senza nuovo addebito. Solo un
   rifiuto esplicito e riconosciuto del provider consente il retry ordinario.

Oltre all’allineamento completo già esistente, il limite del nuovo percorso è
una ASR ravvicinata originale, una sostituzione TTS, una ASR della sostituzione.
La sostituzione non richiede una seconda trascrizione completa. I contatori e
gli eventuali limiti espliciti del job restano validi. Contenuti diversi,
ambiguità, audio non recuperabile ed esiti incerti possono ancora fermare la
produzione con ricevute conservate. Nessuna garanzia assoluta sui provider.

A/B, controllo video, attualità e pubblicazione del sito seguono il percorso
esistente dopo il recupero. Questa modifica non risolve il distinto handoff
Work–Mac delle copertine degli estratti social.

## Verifica

I test non inviano richieste a provider reali. La fixture originale dell’8
conserva il testo e gli anchor: verifica che la vecchia condizione non impedisca
più la misura. La fixture PCM del kit contiene gli ultimi 1,36 s del take
sostitutivo reale e la risposta ASR dello stesso audio: riproduce il confine
e il taglio a 148,75 s. Non è una nuova prova della qualità del provider live.

Le prove del normale registratore simulano i trasporti e verificano recupero
senza nuova voce, sostituzione unica, salvataggio del PCM tagliato e delle
prove, ripresa dalla cache, numeri diversi, parole errate, intervalli impossibili,
tagli nel parlato, ricevute alterate ed esiti incerti senza doppi addebiti.
I risultati delle suite e delle build sono registrati nel rapporto locale
`.daily-agent/asr-recovery-20261208/implementation-verification.json`.

Il timer Mac lancia `scripts/tg/daily-agent.ts` tramite `tsx` nella copia
canonica a ogni comando. Non occorre pubblicare un nuovo server per usare
questa modifica; il prossimo comando leggerà i sorgenti corretti. L’edizione
già pubblicata dell’8 non viene rigenerata per provare la modifica.
