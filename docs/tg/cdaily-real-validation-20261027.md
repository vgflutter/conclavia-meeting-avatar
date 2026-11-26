# Conclavia Daily — validazione reale del 27 ottobre 2026

## 1. Esito generale

**Test reale incompleto: arresto per esaurimento crediti OpenAI prima della scrittura. Non è una validazione end-to-end superata.** La prima richiesta del selettore è scaduta; il secondo tentativo previsto dal runner ha prodotto dieci candidate e dieci briefing web. Il successivo revisore delle fonti ha ricevuto HTTP 429 con il messaggio esplicito `You have no credits remaining`. Non sono stati eseguiti writer, A o B.

Nessun cambio di pipeline, modello, prompt o effort. Nessun audio, video, approvazione o pubblicazione. Le impronte dei 17 file controllati, della configurazione e di tutti i job di produzione risultano identiche prima/dopo. Nessun lease di produzione attivo al preflight o al postflight.

### Isolamento e riproducibilità

- Entrypoint eseguito: **`scripts/tg/worker.ts`**, con `--once --job=6ae073922be23eedc1d8b79f --no-schedule --no-publish --approved-daily`.
- Database esclusivo: `mongodb://127.0.0.1:27018`, nome `conclavia_e2e_real_editorial_20261027_59c9e765`. Nessuna registrazione nel database di produzione.
- Cartella privata: [real-editorial-59c9e765](../../.tg-artifacts/validations/2026-10-27/real-editorial-59c9e765). Il job non entra nell'archivio pubblico o nella memoria del pubblicato.
- Il 27 esiste già in produzione: `6ae040d53a80c1de325ac358`, revisione 26, `editorial_ready`. È rimasto invariato, come le edizioni 24–26.
- Preflight database: 09:46:23 UTC. Avvio worker: **09:49:38.336 UTC**. Termine del secondo worker: **09:56:07.380 UTC**. Orario locale Europe/Rome: UTC+1.
- Il prodotto è una copia privata: `rehearsalProduct` applica una finestra di prova di due ore e `enabled:false`; `productionMode:editorial` e il limite runtime `TG_EDITORIAL_ONLY=true` impediscono i media. Orari reali 07:30/08:15, durata editoriale, prevalenza italiana, due origini e gate manuale non sono modificati in produzione. Nessun dominio supplementare del vecchio laboratorio abilitato.
- Provider configurato: OpenAI, richiesta `gpt-5.4`; risposte riuscite: `gpt-5.4-2026-03-05`. Selettore e revisore fonti: effort `low`; ricerca web: effort non specificato. Writer/A/B non chiamati: nessun effort effettivo da riportare per essi.
- L'archivio confermato del pubblicato era vuoto anche in produzione, verificato in lettura; l'archivio vuoto nella prova non è una scorciatoia per ignorare uscite pregresse. Non sono stati usati copioni precedenti come input della nuova produzione.

Ricevute: [isolamento](../../.tg-artifacts/validations/2026-10-27/real-editorial-59c9e765/isolation.json), [postflight](../../.tg-artifacts/validations/2026-10-27/real-editorial-59c9e765/postflight.json), [metriche calcolate](../../.tg-artifacts/validations/2026-10-27/real-editorial-59c9e765/metrics.json).

## 2. Copione e punto di arresto

**Copione non generato.** Titoli, sintesi social, regia, qualità del parlato e hash A/B finale non sono valutabili in questo giro. Non si allega l'editoriale precedente come se fosse il risultato nuovo.

Il primo worker termina dopo timeout e accoda il retry tecnico 2/3. Il secondo termina dopo l'errore di credito e accoda il retry 3/3; entrambi hanno exit code 0, quindi il codice d'uscita del processo non certifica il successo editoriale. Lo stato autorevole resta il job.

Dopo il messaggio di credito esaurito è stato cancellato **soltanto il terzo retry del job isolato**, con CAS e ricevuta esplicita. Stato finale della prova: `blocked`, tentativi tecnici 2, correzioni editoriali **0/3**. Nessun azzeramento o riapertura. Il job prima della cancellazione è conservato in [job-after-worker.json](../../.tg-artifacts/validations/2026-10-27/real-editorial-59c9e765/job-after-worker.json); il [job finale](../../.tg-artifacts/validations/2026-10-27/real-editorial-59c9e765/job-result.json) registra distintamente l'arresto dell'operatore.

## 3. Valutazione editoriale critica del materiale disponibile

Sono **candidate del selettore**, non notizie ammesse o pubblicabili: il revisore fonti non ha restituito un verdetto. Non attribuisco decisioni alle fasi non eseguite.

| Candidata | Punteggio | Valutazione dell'operatore, non verdetto A/B |
|---|---:|---|
| Manovra, dichiarazioni di Giorgetti e Cdm previsto | 94 | Apertura plausibile per conseguenze nazionali; distinguere dichiarazione del ministro, accordo europeo e provvedimento approvato. |
| Ex Ilva, richiesta di domiciliari e crisi industriale | 90 | Forte rilevanza nazionale. Riunisce due filoni: non trasformare una richiesta della procura in misura disposta, né confondere giudiziario e soluzione industriale. |
| Siher, facoltà di non rispondere al gip | 86 | Sviluppo nuovo rispetto all'udienza ancora futura nel vecchio copione. Precisare contestazioni e fase cautelare. |
| Liste d'attesa, analisi Gimbe e BES | 84 | Tema rilevante; la coppia proposta accosta indicatori diversi. Serve corroborare il nucleo Gimbe, non soltanto il contesto BES. |
| Morte di un anziano e arresto della figlia a Milano | 81 | Cronaca grave, ma il punteggio superiore alle elezioni israeliane merita confronto esplicito sulla rilevanza nazionale. |
| Israele, voto e affluenza | 80 | Eccezione mondiale plausibile; affluenza, proiezioni e risultato elettorale sono dati distinti. |
| Ucraina, Kiev e tregua locale a Oleshky | 77 | Eccezione mondiale plausibile; tenere separati luogo/tempo degli attacchi e portata locale della tregua. |
| Marano, denuncia dopo presunto tentato sequestro | 76 | Caso locale candidato relativamente in alto; la cronologia del fatto e della denuncia richiede controllo prima dell'ammissione. |
| Clima, bollettino sui gas serra | 74 | Potenziale tema globale significativo, da legare alla nuova pubblicazione e ai suoi limiti. Non basta una generica ripresa dell'allarme climatico. |
| FIGC, candidatura Galliani | 72 | Argomento nazionale non automaticamente escluso; alleanze, candidatura e scadenze richiedono fonti puntuali. |

La proposta contiene **sette notizie italiane, due mondiali e una scientifica globale**: la maggioranza italiana è rispettata nel bacino, non è ancora verificabile nella scaletta finale. Non emergono due slot che raccontino esattamente lo stesso evento nei dieci titoli; manovra, crisi industriale e sanità contengono però sottoeventi da non fondere impropriamente. Senza il parlato non è possibile valutare ripetizioni informative, naturalezza, mood o accuratezza della sintesi.

La mia valutazione è che **il bacino non dimostra ancora una scelta delle notizie migliori**: due cronache locali hanno punteggi alti e non è disponibile un confronto motivato con temi economici/sociali più estesi. Nel ledger erano presenti anche dichiarazioni sulle pensioni riportate da ANSA e Adnkronos, il conflitto sugli aiuti a Kiev e materiale su Federchimica. Non sono diventati candidate: mancano motivazioni individuali, quindi non li dichiaro esclusi per vecchiaia, scarsa rilevanza o prove insufficienti. Le pensioni potrebbero anche essere contesto della manovra: andrebbe verificato, non prescritto come ulteriore slot.

## 4. Fonti, scarti e controlli diretti

### Acquisizione effettiva

| Misura | Tentativo 1 | Tentativo 2 |
|---|---:|---:|
| Feed riusciti | 31/31 | 31/31 |
| Elementi raw | 1.161 | 1.157 |
| Oltre il massimo per feed | 41 | 41 |
| Filtrati dal parser | 115 | 115 |
| Duplicati per URL | 13 | 13 |
| Articoli distinti disponibili | 992 | 988 |
| Nelle ultime 24 ore | 760 | 762 |
| Origini dichiarate | 21 | 21 |
| Catalogo inviato al selettore | 240 previsti dal codice, non archiviato per timeout | **480 archiviati** |
| Candidate restituite | Non disponibili | 10 |
| Selezionate / escluse / riserve dal revisore | Non valutate | Non valutate: errore di credito |

La risalita a 480 deriva dalla regola esistente `240 × round` al giro 2. Non è stata introdotta una riduzione alternativa. Eventi disponibili prima del catalogo: **non misurati**. I 115 scarti del parser sono aggregati: non attribuisco loro motivazioni individuali non registrate.

Ogni coppia proposta ha due gruppi nominali recenti. Questo verifica soltanto la presenza formale: non prova la comune affermazione, l'indipendenza della cronaca o l'attualità dell'evento.

### Riscontri critici concreti

1. **Sanità: documenti pertinenti al tema, ma non equivalenti.** La coppia di `st4` usa ANSA sul nuovo commento Gimbe alle prenotazioni e Quotidiano Sanità sul BES. Il secondo documento non è un riscontro indipendente della nuova analisi Gimbe. Il briefing web non aveva letto l'ANSA del 27 e ripiegava su un articolo del 22: l'assenza di accesso non dimostra che il nuovo contributo non esista.

   Il controllo diretto ha recuperato [l'articolo ANSA del 27](https://www.ansa.it/canale_saluteebenessere/notizie/sanita/2026/10/27/liste-attesa-gimbe-nel-2026-piu-prenotazioni-ma-pochi-progressi-nei_d2f8a770-d200-4890-945c-f0a5061125ca.html), HTTP 200. Contiene una nuova lettura Gimbe dei dati Agenas e distingue prenotazioni, prestazioni effettivamente erogate e indicatori BES. È un riscontro della presenza dell'analisi pubblicata, non ancora la prova della sua prima divulgazione o della seconda origine sul nucleo della notizia. I dettagli numerici richiedono definizioni coerenti: non fondere rinuncia alle cure e ritardo delle prenotazioni in un solo indicatore.

2. **Siher: editore e origine della cronaca non coincidono.** [Open](https://www.open.online/2026/10/27/scontri-milano-youssef-siher-interrogatorio/) è stato letto direttamente, HTTP 200: attribuisce la notizia della mancata risposta ad Adnkronos. La coppia ANSA/Open può dunque corrispondere ad ANSA/Adnkronos; Open più Adnkronos non sarebbero due origini. Il gruppo automatico `open.online` non descrive tutta la provenienza. La ricerca web aveva conservato per questo evento tre URL ANSA: tre link, una sola origine, da integrare con il resto delle prove anziché contare come tre conferme.

3. **Marano: accessibilità differente e novità ancora da provare.** Il briefing dichiarava Today non accessibile; il [recupero diretto](https://www.today.it/cronaca/tentato-rapimento-bambino-scuolabus-marano-napoli.html) è riuscito, HTTP 200. Il testo sostiene l'identificazione e la denuncia e colloca l'episodio prima delle 13 del lunedì. Non stabilisce con precisione il momento della nuova denuncia. Non lo certifico fresco solo perché pubblicato il 27; non lo dichiaro falso perché il briefing non riusciva ad aprirlo. Nel briefing compare anche una URL su un diverso episodio a Caivano, esplicitamente indicata come non sostitutiva: non deve diventare prova positiva di Marano.

4. **Ex Ilva:** la coppia iniziale Rai/Sole riguarda in parte crisi industriale e in parte richiesta giudiziaria. Altri fatti della candidata citano anche AGI: per giudicare la corroborazione bisogna confrontare tutte le fonti della stessa affermazione, non respingere o approvare in base alla sola coppia iniziale.

Non ho certificato l'indipendenza editoriale effettiva delle altre coppie: richiede byline, attribuzioni alle agenzie e confronto dei contenuti. Il gate che avrebbe dovuto giudicarle non è stato completato. L'analisi manuale non è stata inserita nel registro di ricerca né usata per ottenere un verdetto positivo.

Le tre aperture tramite strumento web non erano accessibili; le tre richieste HTTP dirette successive sono riuscite. HTML, hash SHA-256 e orari sono nel [registro dei controlli diretti](../../.tg-artifacts/validations/2026-10-27/real-editorial-59c9e765/critical-source-check/results.json). Le valutazioni dell'operatore sono separate in [critical-review.json](../../.tg-artifacts/validations/2026-10-27/real-editorial-59c9e765/critical-review.json).

## 5. Tempi reali, chiamate e consumi

**6:29,044 dall'avvio del primo worker all'arresto del secondo, non alla consegna di un editoriale.** Worker attivi: 4:00,768. Intervallo fra worker: 2:28,270, di cui 2:00 di backoff previsto e circa 28 secondi di attivazione dell'operatore. Preparazione dell'isolamento e revisione critica successive sono fuori dal tempo della pipeline; la sessione Codex non è una misura del tempo di generazione.

| Fase | Tempo effettivo | Esito |
|---|---:|---|
| Selezione complessiva, tentativo 1 | 121,801 s | Timeout |
| Prima chiamata al selettore | 120,007 s | Abort del client, nessun HTTP/usage disponibile |
| Selezione complessiva, tentativo 2 | 118,194 s | Interrotta al revisore fonti |
| Seconda chiamata al selettore | 77,093 s | 10 candidate |
| Dieci ricerche web concorrenti | **38,598 s di parete** | Tutte restituite; 22,163–38,596 s per chiamata, mediana 33,908 s |
| Revisore fonti | 0,706 s | HTTP 429, credito esaurito |
| Scrittura / patch / A / B / export | **Non eseguiti** | Nessuna durata da inventare |

L'acquisizione feed più i checkpoint precedenti al selettore occupa circa 1,8 secondi per tentativo, ricavati dai confini delle fasi; non è una misura indipendente delle sole richieste RSS. La somma delle durate delle dieci chiamate web è 328,349 s, ma sono sovrapposte: non va sommata al tempo di parete. Questo recupero è quello sulle candidate, non il successivo controllo finale di attualità A, mai raggiunto.

### Consumi disponibili, senza stimare le richieste fallite

| Operazione OpenAI | Richieste | Riuscite | Input | Output | Input in cache | Reasoning, incluso nell'output |
|---|---:|---:|---:|---:|---:|---:|
| Selettore | 2 | 1 | 101.307 noti | 4.193 noti | 0 noti | 1.297 noti |
| Ricerche web | 10 | 10 | 189.497 | 16.929 | 59.136 | 4.528 |
| Revisore fonti | 1 | 0 | N/D | N/D | N/D | N/D |
| **Totale noto** | **13** | **11** | **290.804** | **21.122** | **59.136** | **5.825** |

Tutte le richieste sono al provider OpenAI e al modello configurato `gpt-5.4`; le undici riuscite riportano `gpt-5.4-2026-03-05`. Le ricerche hanno eseguito **27 operazioni web interne**: non sono altrettante richieste LLM autonome. I token in cache sono un sottoinsieme dell'input, quelli di reasoning dell'output. Per timeout e richiesta 429 non abbiamo usage: **N/D non significa costo zero**, e non è disponibile una riconciliazione con la fatturazione. La singola selezione riuscita ha già richiesto oltre 100 mila token input; il log non consente di separare testo, schema e altri contributi.

Una richiesta diagnostica HEAD senza autorizzazione ha ricevuto 401 in 228 ms: prova connettività all'endpoint, non validità della chiave o disponibilità di credito. Il 401 era atteso perché non veniva inviata la chiave. Nessuna inferenza aggiuntiva per diagnosticare il problema. Le verifiche manuali dei siti sono esterne alle 13 richieste LLM.

Log primario: [provider-calls.jsonl](../../.tg-artifacts/validations/2026-10-27/real-editorial-59c9e765/artifacts/6ae073922be23eedc1d8b79f/provider-calls.jsonl). Errori: [primo worker](../../.tg-artifacts/validations/2026-10-27/real-editorial-59c9e765/worker.log), [secondo worker](../../.tg-artifacts/validations/2026-10-27/real-editorial-59c9e765/worker-attempt2.log).

## 6. Confronto con la baseline

| Baseline precedente | Prova attuale |
|---|---|
| 91:18 fino a editoriale esportato e A/B positivi | 6:29 fino a blocco prima del writer |
| 7 notizie, 785 parole | 10 proposte, nessuna scaletta ammessa o copione |
| Otto recuperi guidati dall'operatore | Un retry tecnico; zero patch editoriali |

**Non sono esiti comparabili per calcolare un miglioramento percentuale. L'obiettivo 10–15 minuti non è validato.** È osservata la concorrenza delle ricerche, già presente prima; non sono stati esercitati A/B concorrenti, lotti fattuali paralleli, patch locali o riuso delle prove fra correzioni. I risultati sintetici precedenti non colmano questa lacuna. Inoltre le notizie sono state raccolte più tardi nella stessa giornata e il secondo giro aveva un catalogo più ampio.

## 7. Anomalie osservate, senza correzioni durante il test

- **Giro incompleto consumato:** il timeout lascia il giro 1 `started`; la ripresa avvia il giro 2, amplia il catalogo da 240 a 480 e richiede dieci candidate. Nessun esito editoriale giustificava il consumo del primo giro. Entrambi restano `started` dopo il successivo errore: trasporto e copertura si influenzano.
- **Retry di un errore non transitorio:** il runner accoda un terzo tentativo anche con messaggio esplicito di credito esaurito. È stato cancellato nella sola prova; nessuna modifica al classificatore degli errori.
- **Exit code 0 con job non riuscito:** l'osservatore deve leggere stato e rapporti, non il solo processo terminato correttamente.
- **Osservabilità parziale dei fallimenti:** per il timeout manca response ID/modello restituito/usage. Non si può sapere dai log se il server abbia completato o fatturato lavoro dopo l'abort del client. Il consumo di 290.804/21.122 token è soltanto quello disponibile.
- **Proposte non ancora decisioni:** il catalogo contiene candidate e punteggi, ma il rapporto di selezione non ha esiti finali poiché il revisore fonti non è terminato. Nessuna esclusione inventata a posteriori.
- **Accessibilità del web tool diversa dall'HTTP diretto:** verificata su tre pagine, con il rischio concreto di escludere o datare male notizie se la mancanza di lettura viene promossa a conclusione fattuale.

## 8. Tre opportunità, per impatto e rischio

1. **Affidabilità del recupero tecnico — impatto alto, rischio basso/medio.** Distinguere esaurimento credito da rate limit e conservare il giro incompleto quando non esiste ancora un verdetto editoriale. Misurare anche request ID e gestione del timeout. Prima di un nuovo test serve ripristinare il credito nel progetto OpenAI; nessun acquisto o cambio account è stato effettuato. [Fatturazione OpenAI](https://platform.openai.com/settings/organization/billing/).
2. **Prove effettivamente leggibili e origine per affermazione — impatto alto, rischio medio.** Valutare un recupero HTTP diretto controllato quando il web tool non apre una fonte; estratti datati, attribuzione alle agenzie e verifica della stessa affermazione. Non approvare automaticamente una pagina perché restituisce 200. Casi concreti: Gimbe/BES, Open/Adnkronos e cronologia di Marano.
3. **Dimensionamento della selezione — impatto potenzialmente alto su tempo/costo, rischio medio/alto.** Analizzare gli oltre 101 mila token della selezione riuscita e l'ampliamento del catalogo al retry. Prima ottimizzare rappresentazione e checkpoint con confronti di recall; il raggruppamento per evento rimane una proposta da validare, senza ridurre fonti o rigore e senza cambiare modello per questa prova.

**Nessuna di queste opportunità è stata implementata.** Il risultato reale è un arresto tecnico documentato con materiale editoriale preliminare, non un Daily approvato e non una dimostrazione del nuovo tempo end-to-end.
