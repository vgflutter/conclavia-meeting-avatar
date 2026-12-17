> **Contratto corrente, integrato il 12 novembre per le edizioni dal 13:** usare lo stacco morbido approvato, 0,46 s a gain 1, con margini acustici 0,10/0,54 s. Voce e tempi vengono conservati e riallineati; un raccordo mancante o sovrapposto blocca il master. Le indicazioni di recupero senza stacchi sotto descrivono le edizioni storiche fino al 12. [Integrazione produttiva del 12 novembre](cdaily-news-separators-production-20261112.md).

> **Raccordo approvato all’ascolto — 10 novembre:** tono caldo originale `news-soft-cue-v1.wav`, durata 0,46 s, già al livello approvato (gain 1). Sequenza: fine acustica della voce → circa 0,10 s → suono da solo → circa 0,54 s → nuova voce; nessuna sovrapposizione. Conferma dell’utente: «perfetto aggiorna la doc». [Specifiche, asset e campione approvato](cdaily-voice-direction.md#suono-e-bilanciamento-rivisti--10-novembre-2026). L’integrazione ordinaria è stata completata il 12 per le edizioni dal 13; i master storici restano invariati.

# CDaily — guida riutilizzabile per i video

## Alex in studio dal 15 dicembre 2026

Alex indossa Rame dal saluto «Ciao, sono Alex» alla chiusura. Sigle, servizi e copertine usano la stessa identità. La revisione salvata nel manifest determina il volto anche nei nuovi montaggi. Nel laboratorio `/podcast/tg/avatar` si possono confrontare Alex Rame, Alex Grafite e le versioni precedenti sulla stessa registrazione. [Dossier delle prove](alex-studio-portraits-20261213.md).

## Daily breve dal 14 dicembre 2026

Con le sigle `cdaily-bookends-alex-v1` del 14 e `cdaily-bookends-alex-rame-v1` dal 15, il profilo di produzione `broadcast` adattivo apre il corpo dinamico con la data. La grafica mostra ordine dei servizi, sezione e titolo completo. Il totale conta le notizie effettivamente lette. Lo stacco già inciso dà il via al titolo successivo. Se il riferimento manca o invade il parlato, il cambio segue la prima parola del nuovo servizio.

Il campo più stretto privilegia l’inizio di una frase e rimane stabile fino al dato o alla notizia successiva. Il titolo rimane leggibile anche negli intervalli brevi. Una sottolineatura può accompagnare un solo gruppo di parole presente sia nel titolo sia nel parlato misurato. Le schede numeriche conservano le regole di selezione e il contesto approvati. I sottotitoli restano separati nel WebVTT.

Meeting fornisce testi, posizioni in scaletta e tempi in `daily-render-sequence.ts`. Avatar Kit disegna grafica, globo e inquadrature tramite `@conclavia/avatar-kit/formats/tg`. Il [trattamento della voce](cdaily-voice-direction.md#parlato-del-daily-breve-dal-14-dicembre-2026) avviene in locale. Restano invariati i mood del copione, le sigle registrate e il gesto sui commenti. Nessuna nuova chiamata ai provider.

Prova privata con due estratti del 13 dicembre e le sigle brevi, durata 52,76 s. Verificati 2.638 fotogrammi per formato a 50 fps e la corrispondenza delle due sigle con gli originali. In una simulazione separata sui tempi delle otto notizie del 13, tutti e sette i cambi seguono lo stacco e nessuno dei 15.133 fotogrammi dei servizi resta privo di titolo o scheda. L’edizione pubblicata rimane invariata.

## Rifinitura dell'11 dicembre 2026

Dal 12 dicembre il Daily italiano usa la composizione `broadcast`: inquadratura più raccolta, migliore uso dello spazio verticale, contesto mantenuto durante il parlato e gerarchia più chiara di titolo e fonte. Il render resta nel Kit canonico, con identità di Alex, sigle e tempi già approvati. I video precedenti conservano la propria selezione. [Confronti privati e verifiche](../podcast/visual-polish-20261211.md).

## Ultima prova privata Alex — 8 dicembre 2026

La rifinitura riparte dalla prova premium v5 del 5 dicembre. Il candidato v6 ammorbidisce le ombre di guancia e mandibola e riduce i riflessi di occhi e naso; modifica soltanto i due painter del volto nel kit isolato `.local/alex-refinement-20261208/candidate-v6`. Non è attivato nel produttore quotidiano.

Confronto di 38,2 secondi sul parlato archiviato del 5 dicembre: [dettaglio prima/dopo](../../.tg-artifacts/alex-refinement-20261208/confronto-viso.mp4), [verticale](../../.tg-artifacts/alex-refinement-20261208/confronto-verticale.mp4), [orizzontale](../../.tg-artifacts/alex-refinement-20261208/confronto-orizzontale.mp4). Audio AAC e 1.910 campioni di movimento/labiale per formato identici alla v5; decodifica e riproduzione delle cinque anteprime verificate. Undici test e typecheck del candidato positivi; 28 regressioni di regia e build correnti di Meeting/Onboarding positive. Le build usano il kit canonico, non costituiscono adozione del candidato. Nessuna chiamata provider o pubblicazione. Sorgenti, patch incrementale e ricevute: [study-source.json](../../.tg-artifacts/alex-refinement-20261208/study-source.json).

## Studio petrolio dalle edizioni del 20 novembre 2026

La revisione `cdaily-studio-v1` accompagna l’edizione italiana dall’apertura alla chiusura. Alex è in piedi, con luce calda dal lato delle finestre e il marchio bianco direttamente sul fondale. La regia Combinata continua a legare mood, labiale e gesti alle parole misurate. Titoli e dati hanno uno spazio dedicato a destra in orizzontale e sopra il conduttore in verticale. Un cartello numerico conserva il passaggio approvato con attribuzione, periodo e contesto della misura.

Alla sintesi di una nuova edizione viene salvata la revisione `cdaily-bookends-studio-v1` nel manifest. Le quattro clip fisse precompilate sono verificate contro il registro `config/tg/daily-bookends-studio-v1.json` e unite al corpo dinamico dal produttore Mac. Audio, parole misurate e stacco fra le notizie provengono dal registro sonoro già approvato. La data è pronunciata e inquadrata all’inizio del corpo dinamico. Il video è Full HD a 50 fps in entrambi i formati, con sottotitoli WebVTT.

Il renderer legge la revisione già salvata anche nelle riprese di un job. Le edizioni archiviate con `cdaily-bookends-v1` possono ancora usare la composizione e le clip originali. Per preparare una diversa revisione per le sole nuove edizioni si aggiorna `src/lib/tg/bookend-revision.ts`, conservando i registri richiesti dai manifest precedenti. Le tavole e le coordinate storiche più sotto descrivono la relativa composizione.

> **Recupero tecnico precedente alla scelta sonora — 10 novembre:** respinti la pausa forzata e lo stacco da due secondi. Il recupero applicato agli archivi fino al 12 conserva il take originale continuo fra le notizie; le nuove edizioni dal 13 usano invece lo stacco approvato integrato il 12. Un intervallo fra parole non dimostra che respiri e rilasci siano conclusi. [Cronologia del recupero](cdaily-voice-direction.md#ripristino-della-continuita-dopo-il-rifiuto-dascolto--10-novembre-2026).

> **Recupero installato — 10 novembre:** master continui sostituiti in redazione in 16:9 e 9:16 dopo la conferma esplicita dell’utente, 389,92 s, PCM e video originali conservati, 24 regressioni positive. Nuovo controllo finale AI positivo, stato `needs_review`; l’esito tecnico non costituisce approvazione d’ascolto. [Esito della sostituzione e anteprime](cdaily-voice-direction.md#ripristino-della-continuita-dopo-il-rifiuto-dascolto--10-novembre-2026).

> **Voce esplicita dal writer — 7 novembre; fraseggio ritoccato l’8:** `voice: {tone, pace}` è distinto dal mood del volto, conservato nell’hash e tradotto nei take Alex 2 esistenti. Per i nuovi take soltanto il fraseggio normale è appena più agile (`a touch faster, connected`); ritmo misurato e vivace restano distinti. Sigle, audio pagati e marker incerti restano riutilizzati. [Contratto vocale canonico](cdaily-voice-direction.md#contratto-produttivo-aggiornato--7-novembre-2026).

> **Risintesi reale dell’8 novembre:** corpo completo Alex 2 rigenerato con le nuove istruzioni, stesso testo e score: 5:13,54 → 5:08,18, circa +1,74% di ritmo, senza accelerazione artificiale. Sigle identiche e sette stacchi rimontati sui nuovi tempi. Tre sintesi e due allineamenti ordinari; MP3 e ricevute in `.tg-artifacts/audio-review/2026-11-08/real-voice/`. Requisiti permanenti riportati in `AGENTS.md`; video originali e gate finale invariati. Il risultato non garantisce una percentuale fissa per i futuri testi.

> **Decisione corrente del 7 novembre — massimo otto, durata naturale:** per `italia-events-v3` la selezione giudica rilevanza e valore informativo nella chiamata esistente, senza riempire un obiettivo di 14 candidate. Il bacino tecnico resta più ampio (fino a 18) per prove e riserve; solo candidate che meritano realmente copertura vanno proposte, senza soglie arbitrarie di punteggio. Dopo la corroborazione, `applySourceEditorReview` conserva al massimo le otto prioritarie e mantiene le altre come riserve complete. Cinque notizie valide restano cinque: nessun minimo editoriale o riempimento fino a otto. Eliminati il taglio a 280 secondi e le allocazioni `coverageSeconds` dalle nuove richieste; i campi storici restano leggibili. Il writer sviluppa la scaletta consolidata, con spazio proporzionato alle prove utili e senza target di 650–720/700 parole o cinque minuti. Restano i tetti tecnici di sicurezza già esistenti (master almeno 1 minuto e sotto 10, massimo 1350 parole), A/B sul medesimo hash, recupero, modelli, budget e revisione video finale. Nessuna nuova fase o chiamata. Le indicazioni storiche incompatibili riportate sotto sono superate da questa decisione.


> **Costruzione con sigle fisse — attiva dal 6 novembre:** subito dopo l’apertura riutilizzabile, Alex **pronuncia la data dell’edizione all’inizio della parte dinamica**, con la stessa data in grafica, prima della prima notizia. La data resta nel take dinamico, senza una sintesi separata; le sigle rimangono senza data. Riutilizzare gli asset versionati, senza rigenerarne voce o video. Il recupero successivo al rifiuto del 10 resta negli archivi fino al 12; dal 13 gli stacchi approvati sono integrati e verificati acusticamente. [Testi, montaggio, prove e limiti](cdaily-voice-direction.md#apertura-e-chiusura-riutilizzabili--decisione-del-6-novembre).

> **Voce: requisito permanente del 6 novembre.** Leggere la [direzione vocale di Alex 2](cdaily-voice-direction.md) prima di preparare un nuovo take. Mood, intensità e funzione narrativa devono governare anche l’ascolto, con una base viva anche in `attention`. La nuova direzione è implementata e verificata tecnicamente; il confronto audio è disponibile, ma il vantaggio percettivo resta da confermare. Il limite di allineamento del take completo è documentato nella pagina canonica. Un solo audio per entrambi i formati, clock misurato per labiale/gesti/cartelli, nessuna manipolazione di velocità o rigenerazione automatica dei master registrati. Le prove storiche sotto restano tali.

**Review del 27 ottobre — base Combinata approvata:** l’utente ha scelto la
preview con regia semantica e delivery `conversational` come riferimento.
La successiva review finale delegata dall’utente ha attivato nel produttore Mac
il profilo `cdaily-combined-adaptive-v1`, con corpo, viso, audio e labiale
preservati. [Esito operativo per il 28 ottobre](cdaily-final-av-review-20261027.md).
Stato, artefatti e limiti della preview precedente in
[composizione adattiva del 27 ottobre](cdaily-adaptive-composition-20261027.md).
La review non avvia un master completo e non cambia la pipeline editoriale.

**Conferma del pilota Italia r3, 23 ottobre:** la [base del formato](cdaily-format-foundation.md) conserva il Daily apprezzato dall’utente, media `1876a600e330`, e aggiunge per le prossime puntate la data pronunciata nell’apertura. La [direzione di mood e gesti](cdaily-acting-direction.md) definisce come sviluppare maggiore varietà con prove mute brevi; nuove pose e contatti col volto restano proposte, non animazioni già applicate ai master.

> Regia corrente, riesame successivo del 23 ottobre: stile `avatar-refined-presence-20261023`, Italia con baricentro italiano e World separato. Durata e numero di notizie seguono la scaletta; cinque minuti non sono più obbligatori. Pausa reale di 1–2 s prima della prima notizia, indice verso i commenti in chiusura. [Riesame editoriale e stato tecnico](cdaily-italia-world-duration-review-20261023.md) e [standard completo](cdaily-production-standard.md) prevalgono sui riferimenti storici sotto.
**Stile approvato per i prossimi Daily, 23 ottobre:** partire dallo [standard di produzione](cdaily-production-standard.md). L'utente ha confermato questa grafica come base: `avatar-refined-presence-20261023`, media `12c91abdf743`. Le note storiche sotto non autorizzano a ritornare alla grafica dei vecchi piloti. Riutilizzare lo stesso avatar, studio, font, voce e profilo di movimento, cambiando contenuti e regia delle nuove notizie.

Riferimento visivo consolidato il **20 ottobre 2026**. Il nome breve è **CDaily**; il nome pronunciato è **Conclavia Daily**, con firma **by Conclavia**. Questa guida conserva le scelte che l'utente ha approvato: stile, personaggio, studio, font, colori e impostazione. I nuovi video devono partire da questa base. I cambiamenti alla recitazione non sono un motivo per ridisegnare l'identità.

La guida riguarda la produzione dei video. La presentazione pubblica descrive una redazione autonoma come obiettivo in sviluppo; non dimostra che l'intera pubblicazione giornaliera sia già operativa.

**Presentazione corrente, 23 ottobre — presenza grafica e fluidità:** [dossier della rifinitura](cdaily-avatar-presence-20261023.md). Revisione `avatar-refined-presence-20261023`, media `12c91abdf743`, 36,88 s, 50 fps, portrait e landscape. Volto più modellato e leggibile, falangi con maggiore profondità, maniche senza faccette auto-intersecanti e collo sfumato. Conserva il profilo `phrasing: connected`, un solo indice in alto su «ricontrolla», pause e recuperi coordinati. Voce Alex 2, copione, studio, logo e font sono quelli approvati. Intreccio riservato alle scene da seduto. [Rivedi i due formati](http://127.0.0.1:3107/daily-launch/revisions/avatar-refined-presence-20261023/index.html).

**Base precedente approvata, 23 ottobre — regia per postura:** [dossier e regole riutilizzabili](cdaily-avatar-standing-presentation-20261023.md). Presentazione completa `avatar-standing-word-20261023`, 36,88 secondi, **50 fps**, versione `d3b238ac010e`, portrait e landscape. Intreccio riservato alle scene **da seduto**: non inserirlo nella presentazione in piedi. La regia in piedi usa accenti sulle parole allineate, gesti misurati e pause, con spalle e busto coordinati. Lo Studio e l’anteprima della presentazione locale puntano ai nuovi MP4; le vecchie revisioni restano confronti. Voce Alex 2, copione, mood, scene e identità conservati. [Rivedi i due formati](http://127.0.0.1:3107/daily-launch/revisions/avatar-standing-word-20261023/index.html).

**Accento con indice in alto, 23 ottobre:** [specifica e prova breve](cdaily-avatar-point-up-20261023.md). Il nuovo gesto `point-up` è disponibile nello Studio come **Indice in alto** e nel laboratorio `?pose=point-up`, anche a figura intera con `&wide=1`. Usarlo come accento esplicito su un concetto importante, con preparazione, tenuta breve e recupero. Il planner può legarlo al tempo misurato di una parola; il repertorio automatico non lo inserisce casualmente. La presentazione `avatar-standing-word-20261023`, valutata dall’utente «molto molto meglio», rimane la base: questa aggiunta al catalogo non ne riscrive i master approvati.

Per i prossimi video: scegliere la postura **prima** di pianificare; usare `dailyPerformanceForPosture(posture)`, mantenere un’unica coreografia per pensiero anche quando cambia il mood, passare accenti dai tempi reali delle parole e prevedere preparazione/tenuta/recupero. Non aggiungere gesti a ogni parola o loop indipendenti dall’audio. I contatti sono intenzioni esplicite: nessuna presa casuale nei cue ordinari. Il laboratorio `?pose=interlace` ora prova l’adattatore seduto; `?pose=delivery` collega tre gesti in piedi senza intreccio.

Le note cronologiche sotto descrivono le revisioni precedenti; le indicazioni di versione corrente e di intreccio in piedi sono superate dalla decisione qui sopra. La chiusura Daily separata resta il file storico `avatar-palm-closing-20261022`, non rigenerato in questa consegna.

**Recitazione e presa, 23 ottobre:** [vincolo bilaterale e confronto delle varianti](cdaily-avatar-acting-20261023.md). Dopo l’ulteriore richiesta dell’utente, la presa mantiene posizione e orientamento mentre il busto si muove. Falangi in sequenza, preparazione delle spalle sfalsata e un assestamento finito del torace. È disponibile anche l’[estratto di sei secondi nello studio con audio](http://127.0.0.1:3107/daily-launch/revisions/avatar-acting-proof-20261023/index.html?v=d4c2d18eecdf). La nuova prova `hand-lab/?pose=delivery` collega spiegazione, intreccio e invito ai commenti in sei secondi; `?pose=interlace` resta il dettaglio. I MP4 interi storici non sono rigenerati da queste prove.

**Fluidità, 23 ottobre:** [correzione del clock e del rientro](cdaily-avatar-fluidity-20261023.md). La prova precedente rimaneva poco fluida per l’utente. Il motore ora integra la frase in sottopassi fino a 120 Hz, distingue ingresso e richiamo del polso e rilassa il pollice in transito. Prova muta di sei secondi a 50 fps, in vista ampia e dettaglio, con URL del video versionato contro la cache. I MP4 completi rimangono quelli `avatar-palm-20261022`: non dichiararli rigenerati.

**Ingresso e rilascio, 22 ottobre:** [sequenza corretta e verifica](cdaily-avatar-flow-20261022.md). L'utente ha respinto il movimento a pinza della prova precedente. Il nuovo renderer separa avvicinamento e chiusura, apre le dita prima del distacco e fa rientrare i polsi in tempi diversi. Usare la prova breve in vista ampia `hand-lab/?pose=interlace&wide=1`, poi il dettaglio. I MP4 completi sotto conservano la recitazione precedente e restano un confronto.

**Intreccio più raccolto, 22 ottobre — movimento respinto, sostituito dalla prova sopra:** [rifinitura della presa e prova rapida](cdaily-avatar-compact-20261022.md). Il renderer e il laboratorio chiudono le dita leggermente di più, con pollici meno sollevati. Le collisioni del palmo restano verificate anche nel template completo. Per giudicare questa rifinitura usare la prova di sei secondi; i MP4 completi sotto conservano la revisione precedente della posa.

**Correzione del palmo, 22 ottobre:** [revisione e verifica](cdaily-avatar-palm-20261022.md). Versione corrente: presentazione `avatar-palm-20261022`, chiusura `avatar-palm-closing-20261022`. Il riscontro dell'utente ha evidenziato falangi attraverso il palmo della presa precedente. Ricalibrati polsi e singole dita; aggiunta la verifica contro il volume pieno del palmo nella geometria effettiva, comprendendo ingresso e rilascio. Prova rapida sempre in `hand-lab/?pose=interlace`. Conservare take, clock, copione, identità e gesti delle altre frasi.

**Dita e presa del riferimento umano, 22 ottobre — precedente, corretta dalla revisione sopra:** [revisione precedente](cdaily-avatar-clasp-20261022.md). Presentazione `avatar-clasp-20261022`, chiusura `avatar-clasp-closing-20261022`. L'intreccio è una presa chiusa con dita alternate e pollici sopra; sostituisce l'incrocio aperto delle revisioni precedenti. Le falangi hanno inerzia propria e accompagnano apertura, rotazione e richiamo della mano. Nel laboratorio usare `?pose=interlace` per la presa e `?pose=fingers` per il dettaglio delle dita, sei secondi per prova. Conservare la direzione CDaily centralizzata, l'identità e il take in cache.

**Corpo e tre prese, 22 ottobre:** [revisione precedente](cdaily-avatar-connected-20261022.md). Presentazione `avatar-connected-20261022`, chiusura `avatar-connected-closing-20261022`. La direzione CDaily ora vive in `src/lib/tg/performance-direction.ts`: `articulated: true`, `vitality: 0.9` e repertorio `overlap/steeple/interlace`, usato anche dalle future edizioni e dai piloti. Il motore segue gli accenti più prontamente e coordina clavicole, torace e collo. Le tre prese si alternano soltanto dove il copione richiede il contatto, non ad ogni cambio di mood. La prova di sei secondi permette di rivederle separatamente, senza rigenerare la presentazione.

**Vivacità e mani di profilo, 22 ottobre:** [revisione precedente e verifica](cdaily-avatar-vivid-20261022.md). Versione precedente: presentazione `avatar-vivid-20261022` (36,88 s), chiusura `avatar-vivid-closing-20261022` (7,96 s), entrambe nei due formati. Per i prossimi video scegliere esplicitamente `articulated: true, vitality: 0.72` nel planner condiviso; il default del kit rimane compatibile. Ripartire dai manifesti congelati di queste revisioni, conservando take, studio, font e identità. Gesti più pronti con recuperi continui; nessun movimento casuale o continuo indipendente dal parlato. Palmo e dita restano pieni anche di taglio. Il player consente il confronto con la precedente.

**Recitazione completa, 22 ottobre:** [revisione integrale e criteri di consegna](cdaily-avatar-delivery-20261022.md). Presentazione `avatar-delivery-20261022` (36,88 s) e chiusura `avatar-closing-20261022` (7,96 s), entrambe nei due formati. Il motore conserva il gesto attraverso i cue emotivi dello stesso pensiero, porta il braccio in profondità e assesta anche l’abduzione del gomito. Ripartire dai manifesti di queste revisioni e dal take in cache. Il player locale usa un solo video con selettori per formato e contenuto.

**Gesto per i commenti, 22 ottobre:** [prova dedicata di sei secondi](cdaily-avatar-point-down-20261022.md). L’utente chiede prima di vedere l’indice verso il basso, poi di valutare un nuovo video intero. Usare `/daily-launch/hand-lab/index.html?pose=point-down`; non rigenerare la puntata per rivedere una singola posa. L’indice deve essere leggibile anche in portrait e la traiettoria deve recuperare il riposo senza loop.

**Intreccio opzionale, 22 ottobre:** [prova dedicata di sei secondi e contatto bilaterale](cdaily-avatar-interlace-20261022.md). Dopo il riscontro positivo sui gesti liberi e sulle dita più piene, l’utente chiede dita intrecciate. Valutare `/daily-launch/hand-lab/index.html?pose=interlace`; il riposo e i gesti precedenti rimangono conservati. Nel motore usare un contatto esplicito `interlace`, senza trasformarlo nel riposo di tutte le frasi.

**Prova rapida delle mani, 22 ottobre:** [riferimenti umani e ciclo di revisione di sei secondi](cdaily-avatar-human-reference-20261022.md). Anche il primo assetto in piedi è stato respinto. La candidata attuale raccoglie le mani davanti all’addome e corregge il bordo anatomico del pollice; non è ancora approvata dall’utente. Prima di altri export completi usare `/daily-launch/hand-lab/index.html`, muta e con cursore, ricompilabile con `npm run tg:preview:hands`. Non rigenerare 36 secondi nei due formati per verificare una posa.

**Ritorno in piedi, 22 ottobre:** [postura libera e controllo della rotazione totale del polso](cdaily-avatar-standing-20261022.md). L'utente preferisce nuovamente la gestualità in piedi e respinge la candidata seduta. La GUI sceglie ora `posture: 'standing'`, `finish: 'sculpted'`, `handStyle: 'anatomical'`. Il clock viene passato a `advanceRobotPose` insieme alla postura, così il controller conserva posizione, velocità e pronazione. Revisione locale `avatar-standing-20261022`, media `7d0e1c19a8d9`; la voce e l'identità restano conservate. La raccolta resta una prova del laboratorio e non viene imposta al copione in piedi.

**Direzione delle mani, 22 ottobre:** [algoritmo, cinque prove e verifica del movimento](cdaily-avatar-hand-orientation-20261022.md). La revisione successiva coordina obiettivi diversi di palmo e dita con l'intero braccio; mantiene il clock del parlato, la postura raccolta e l'identità. Riutilizzare il planner condiviso articolato: non aggiungere rotazioni casuali al renderer né fissare tutti i palmi sullo stesso piano. La nuova prova locale è `daily-launch/revisions/avatar-hand-orientation-20261022/`; le revisioni precedenti restano disponibili.

**Rifinitura del 22 ottobre:** [sei assetti e nuova postura delle mani](cdaily-avatar-hands-20261022.md). Dopo il primo [tentativo anatomico respinto](cdaily-avatar-anatomy-20261021.md), la GUI `/podcast/tg/avatar` seleziona **Mani rifinite** e conserva il confronto con la versione precedente. La posa seduta anatomica ha proporzioni fisse 120/94, scala mano 1,10 e gesti ricalibrati; la raccolta rimane stilizzata. È una revisione locale da valutare, non un'approvazione dell'utente né una sostituzione automatica dei video pubblici. Il materiale di prova conserva voce, font, studio e identità: i test tecnici restano distinti dal giudizio sul movimento.

Per ogni Daily leggere anche la [linea editoriale comune](cdaily-editorial-line.md):
apertura della giornata, notizie spiegate per non esperti, esclusione dei
bollettini locali ordinari e selezione motivata. Le formule del pilota r3,
come «ieri sera» e «seconda storia», non sono riferimenti da riusare.
Un'opinione finale AI resta una proposta da discutere, senza cambiare la chiusura approvata.

## Sorgenti da riusare

| Elemento | Sorgente canonica |
| --- | --- |
| Identità video, senza dipendenze dall'interfaccia | [daily-video-identity.ts](../../src/components/tg/daily-video-identity.ts) |
| Colori e identità di Alex | [daily-robot-theme.ts](../../src/components/tg/daily-robot-theme.ts) |
| Studio e secondo personaggio | [daily-studio-theme.ts](../../src/components/tg/daily-studio-theme.ts) |
| Intenzioni di recitazione della presentazione | [daily-launch-motion.ts](../../src/components/tg/daily-launch-motion.ts) |
| Copione e struttura della presentazione | [daily-launch-storyboard.ts](../../src/components/tg/daily-launch-storyboard.ts) |
| Renderer, anatomia e animazione riutilizzabili | `@conclavia/avatar-kit/formats/tg`, `/characters/robot`, `/performance` |
| Labiale, cue e allineamento del parlato | `@conclavia/avatar-kit/speech` |
| Impronte degli asset e delle impostazioni approvate | [cdaily-visual-lock.json](cdaily-visual-lock.json) |

Importare `dailyVideoIdentity` per i prossimi video, quindi fornire sequenza e contenuti nuovi al renderer condiviso. `TgLaunchRender.tsx` conserva l'export compatibile `dailyLaunchConfig`. Non copiare il renderer o l'anatomia nei consumer e non importare componenti React per leggere la sola identità.

## Tavola di riferimento

Sono fotogrammi dei veri MP4 della versione approvata prima dell'ultima rifinitura meccanica del busto; conservano l'aspetto da mantenere.

| 16:9 | 9:16 |
| --- | --- |
| ![Studio e titolazione orizzontale](../images/daily-style-reference-20261020/landscape-host.jpg) | ![Studio e titolazione verticale](../images/daily-style-reference-20261020/portrait-host.jpg) |
| ![Gesto e palette](../images/daily-style-reference-20261020/landscape-gesture.jpg) | ![Gesto e palette verticale](../images/daily-style-reference-20261020/portrait-gesture.jpg) |
| ![Conversazione a due](../images/daily-style-reference-20261020/landscape-conversation.jpg) | ![Conversazione verticale](../images/daily-style-reference-20261020/portrait-conversation.jpg) |
| ![Chiusura orizzontale](../images/daily-style-reference-20261020/landscape-signature.jpg) | ![Chiusura verticale](../images/daily-style-reference-20261020/portrait-signature.jpg) |

## Direzione visiva

- Illustrazione adulta, luminosa, contemporanea. Alex è un ibrido umano/sintetico riconoscibile: volto minerale chiaro, occhi leggibili, capelli strutturati, tempie sintetiche e raccordo sul collo. Design `hybrid`, identità `0`.
- Giacca snella blu petrolio, maglia chiara; silhouette continua, maniche dello stesso tessuto. Le braccia devono essere articolate e distinguibili dal torace. Il personaggio non deve diventare un robot infantile o fotorealistico.
- Un solo volto continuo: nessuna maschera sovrapposta a naso o mento, niente secondo contorno della mandibola. Le espressioni deformano il volto esistente.
- Studio TG chiaro con pietra, luce naturale, listelli in legno, vegetazione e finestre. Riutilizzare i fondali esistenti; evitare di ricreare a ogni video una stanza simile.
- Banco basso, caldo e sottile (`deskStyle: 'slim'`), con un bordo fisico fine. Nessuna grande sfumatura grigia in primo piano.
- Una titolazione principale alla volta. Spazio libero, leggibilità da telefono e nessuna sovrapposizione su volto o mani.

### Palette

| Uso | Colore |
| --- | --- |
| Testo e firma | `#182f3b` |
| Accento editoriale blu | `#305bd2` |
| Carta/fondo pulito | `#fafbfc` |
| Accento secondario chiaro | `#9fbaff` |
| Giacca Alex | `#294957` |
| Giacca, ombra / luce | `#203943` / `#426572` |
| Volto / ombra | `#f5f0e5` / `#c9c7bc` |
| Lineamenti / iride | `#293f47` / `#477a7a` |
| Maglia / raccordi | `#d8e9e5` / `#94b9b4` |
| Fronte / piano del banco | `#eee9e1` / `#fffdf8` |
| Bordo del banco | `#c8c2b8` |

La palette completa rimane nei moduli TypeScript indicati sopra, incluse le differenze del secondo personaggio. Non cambiare i colori del marchio Conclavia approvato.

Le proporzioni adulte correnti sono `headScale=.76`, centro testa a quota `133` e larghezza nominale spalle `280`, nello spazio locale del personaggio. Il volto conserva il disegno ibrido sopra la base adulta; le sorgenti `proposals/hybrid.ts` e `proposals/editorial-human.ts` del kit sono incluse nel lock. Gli arti usano catene di lunghezza fissa e cinque dita articolate. Il busto può deformarsi e le mani cambiare appoggio senza cambiare scala della testa, vestiti o lineamenti.

## Font e marchi

**Video:** Bricolage Grotesque, alias canvas `CDaily Editorial`; file locale `public/brand/cdaily-bricolage.woff2`, pesi variabili 400–800, optical size 48 e width 95 fissati nel subset. Titolazione usuale a peso 650; mai sostituire il font perché sembra simile a un altro. La licenza OFL è nello stesso percorso.

**Firma CDaily:** `public/brand/cdaily.svg` e `cdaily-white.svg`. C aperta personalizzata, breve sottolineatura blu, lettering minuscolo a tracciati Bricolage Grotesque 720/opsz 96/wdth 95. [create-daily-wordmark.py](../../scripts/tg/create-daily-wordmark.py) documenta la generazione; per i video normali usare gli SVG esistenti, senza rigenerarli.

**Conclavia:** usare gli SVG forniti e approvati in `public/daily-studio/`, normali o bianchi secondo il fondo. Conservare tracciati, proporzioni, lettering e colori. Nessuna ricostruzione con un font. La firma finale associa CDaily al marchio principale con «by».

**Sito:** stessi titoli Bricolage, Manrope per lettura e navigazione. I font sono locali. La storia delle licenze e delle sorgenti è in `conclavia-web/docs/daily-fonts.json`; l'identità è in `docs/daily-identity.json` dello stesso repository.

## Formati e composizione

| Caratteristica | Reel | YouTube |
| --- | --- | --- |
| Esportazione | 1080 × 1920, 9:16 | 1920 × 1080, 16:9 |
| Spazio logico del renderer | 720 × 1280 | 1280 × 720 |
| Fotogrammi della presentazione corrente | 50 fps | 50 fps |
| Codec | H.264, yuv420p, faststart | H.264, yuv420p, faststart |
| Audio | AAC stereo 48 kHz, 192 kbit/s | AAC stereo 48 kHz, 192 kbit/s |
| Conduttore singolo: origine / scala | `(350, 375)` / `1.33` | `(340, 97)` / `1.04` |
| Banco singolo: quota logica | `1118` | `665` |
| Testata: origine / larghezza | `(54, 72)` / `178` | `(62, 36)` / `164` |
| Titolo singolo: origine / larghezza | `(54, 180)` / `612` | `(711, 241)` / `506` |

Sono due composizioni vere: non ricavare il portrait tagliando il landscape. Il carattere si adatta allo spazio disponibile, ma i testi devono essere scritti brevi prima di ridurre la dimensione. Il titolo del Reel deve essere leggibile nel telefono, con margini distinti dal marchio. Mantenere `visualStyle: 'clean'` e `captions: 'separate'`.

Nella scena a due, il portrait usa i personaggi a `x=190/530, y=500, scala=.97`; il landscape non etichettato usa `x=357/923, y=228, scala=.78`. Il banco è a `1046/662`. I microfoni sono separati dalle mani e le loro basi seguono la curva del piano. Per l'ospite umano serve una composizione dedicata: non sovrapporre una webcam a questo spazio senza rivederne i margini.

La chiusura contiene firma CDaily, «by Conclavia», claim, invito, indirizzo e stato del progetto, con righe separate. Claim italiano: **Meno rumore. Più contesto.** Indirizzo: `daily.conclavia.me`. Il cartello della presentazione invita a seguire sui social e su Spotify; aggiungere link o handle solo dopo aver verificato quelli reali.

## Voce e audio

**Recitazione della presentazione, riesame del 21 ottobre:** l'utente la trova
ancora troppo lenta e letta; la precedente approvazione grafica non consolida
questo tono vocale. Il riferimento ora include l'anteprima originale salvata
di Alex, portata sull'avatar in una prova di 20,64 s a velocità invariata.
Vedere [presentation-performance-review-20261021.md](presentation-performance-review-20261021.md).
La prova ha un testo diverso e non sostituisce la presentazione completa.

### Daily di cinque minuti: decisione del 21 ottobre

Il programma giornaliero ha ora un obiettivo di **300 secondi**, approvato dall’utente. La prima prova
di 96,40 secondi resta un riferimento storico, non la durata del format.
La specifica editoriale completa è [editorial-workflow.md](editorial-workflow.md):
raccolta strutturata, doppio controllo AI, scaletta e condizioni di uscita.
Scaletta: apertura di 20 secondi che include il saluto di cinque parole
«Ciao, questo è Conclavia Daily.» (World: «Hi, this is Conclavia Daily.»),
poi un breve orientamento e due o tre anticipazioni reali, senza un secondo
sommario ripetuto; quattro notizie ordinate per importanza,
90 secondi per la principale e circa 60 per ciascuna delle altre tre;
chiusura di 10 secondi compreso il recupero. Ogni storia deve aggiungere fatti e contesto documentati: non
allungare il testo con cautele ripetute per raggiungere il minutaggio.

La lettura deve mantenere slancio, frasi collegate e accenti variati. Primo
obiettivo di scrittura circa 170 parole/minuto in italiano, da calibrare sul
take effettivo. Il nuovo profilo `daily-brisk-v3` sostituisce le indicazioni
calme e cerimoniose nel percorso vocale agentico; non cambia automaticamente
le registrazioni Alex già scelte dall'utente.

Musica facoltativa solo nei **primi quattro secondi**, con dissolvenza completa:
poi voce sola, senza tappeto, accenti ai cambi di notizia o ripresa in chiusura.
Il mixer del pilota è `scripts/tg/compose-daily-intro.py`. Per il copione usare
un rimando breve a `daily.conclavia.me` per fonti e approfondimenti; nessuna
frase come «accanto/sotto il video», che dipende dall'interfaccia della piattaforma.

Il pilota r3 (`2026-10-21-it-pilot-r3`) aggiunge il saluto Alex da 2,429 s:
una sola breve richiesta TTS e un allineamento OpenAI in cache. Riusa il take
delle quattro notizie senza cambiarne velocità o parole. Elimina il solo
«Partiamo.» e recupera il resto dalla pausa finale; i due formati restano
240,00 s. Il mood di ingresso è `agreement` a intensità 0,45, poi segue il
mood della prima notizia. Copione, fonti, studio e identità grafica restano
quelli del pilota datato. R2 resta disponibile per confronto.

Conservare i take e registrare gli interventi sulle pause. La revisione r2 del
pilota conserva almeno 180 ms nei silenzi editati e usa una correzione di tempo
con altezza invariata di circa 1,3%. L'allineamento è misurato sul WAV risultante,
non ricavato distribuendo uniformemente le parole sui quattro minuti.

- Voce scelta dall'utente: **Alex 2 - daily**, nel suo account ElevenLabs; modello della registrazione approvata `eleven_v4`, velocità naturale 1. La voce è amica, giovane, informale, con frasi collegate e ritmo agile.
- La voce non deve assumere una cadenza istituzionale, da annunciatore o da pubblicità. Non accelerare il master per far entrare un copione troppo lungo: accorciare il testo.
- Non rigenerare il take approvato durante una correzione grafica. Nella presentazione attuale il parlato sorgente dura circa 36,127 s; il video completo 38,84 s.
- Conservare nella cache privata registrazione originale, master, tempi delle parole e mix. Nessuna chiave o identificativo privato dell'account in questa guida o nei file pubblici.
- Il campo TTS deve contenere il testo da pronunciare. Lunghe istruzioni descrittive tra parentesi erano state lette a voce in un take scartato: non reinserirle nel parlato.
- Una lettura continua può contenere più mood. Non spezzare la sintesi per ogni emozione; applicare i cue misurati alla stessa registrazione e al suo clock PCM.
- A ogni vero taglio di montaggio, controllare anche il raccordo della forma d'onda: un file senza clipping può contenere un click. Non tagliare meccanicamente sui timestamp ASR senza verificare i campioni prima/dopo; usare un raccordo breve sul punto di edit, preservando parole e pause naturali. I confini dei mood in una registrazione continua non sono tagli audio da correggere. Il caso del pilota a 14,829 s è documentato in [daily-pilot-2026-10-21-r4-audio.md](daily-pilot-2026-10-21-r4-audio.md).
- Base musicale e accenti restano discreti sotto la voce. Verificare decodifica completa, assenza di clipping e correlazione tra master ed entrambi i file video.

### Ritocco di ritmo richiesto dall'utente — 21 ottobre 2026

La presentazione selezionata sul sito usa ora `podcast-brisk-20261021`, revisione `4b745ee8fa83`, **36,88 s**. Su richiesta esplicita di accelerare «un filo», il parlato Alex 2 della precedente `podcast-clean-20261021` (39,08 s, `b44b41fab14d`) passa a tempo **1,06**, con `atempo` e altezza della voce preservata. Non è una nuova sintesi. Il take originale e la versione precedente restano conservati.

`scripts/tg/retime-launch-promo.mjs` richiede sorgente, nuova revisione, cache vocale corrispondente e rapporto compreso fra 1 e 1,08. Verifica provenienza e durata della cache e rifiuta di sovrascrivere una revisione. Converte lo stesso clock dei cue, fonemi, livelli e parole ASR misurate; i tempi rimangono derivati dall'allineamento originale, non da una nuova trascrizione. Le coreografie vengono risolte dal renderer condiviso sulle nuove durate. Il video viene renderizzato nuovamente nei due formati, evitando di accelerare semplicemente i fotogrammi del vecchio MP4.

La sigla originale mantiene la stessa forma d'onda e la stessa finestra 0–4 s. Copione, voce, mood, palette, font, marchi, studio e composizione restano gli stessi. Questa piccola variazione richiesta per la presentazione non cambia le impostazioni vocali del Daily giornaliero e non sostituisce l'accorciamento del copione quando una futura edizione supera il minutaggio.

Verifiche: decodifica integrale dei due MP4, H.264/AAC 1080 a 25 fps, audio del master correlato 0,99991 ai due video, assenza di clipping, voce sola dopo l'apertura, zero errori browser/mutazioni/overflow e tredici asset/impostazioni approvati corrispondenti. Nessuna chiamata TTS/ASR o a provider.

## Mood, gesti e corpo

Ogni nuova frase generata porta `mood`, `intensity` e un’intenzione semantica obbligatoria: `explain`, `question`, `contrast`, `emphasize`, `reassure`, `invite`, `reflect`, `acknowledge`. I vecchi copioni senza intento restano leggibili. Il puntamento `point-down` della chiusura viene aggiunto dall’app. L’AI sceglie mood/intenzione; il motore sceglie e raccorda i parametri fisici, inclusi palmi uniti e mento soltanto se supportati e semanticamente appropriati. Vedere [score editoriale e contatti](cdaily-editorial-acting-20261023.md). `point-down` è una direzione esplicita: non viene estratto casualmente durante le notizie.

| Mood | Lettura del corpo |
| --- | --- |
| `attention` | Presenza tranquilla, gesto esplicativo o di precisione |
| `curiosity` | Apertura, lieve avvicinamento, palmo interrogativo |
| `doubt` | Assetto riflessivo, asimmetria contenuta, qualificazione |
| `agreement` | Piccolo cenno e gesto di accompagnamento |
| `amusement` | Apertura morbida e risposta breve delle spalle |
| `empathy` | Corpo raccolto, mani morbide, rassicurazione |
| `disagreement` | Contrasto leggibile e controllato, senza aggressività |
| `surprise` | Piccola reazione di arretramento e apertura temporanea |

Usare il planner condiviso `planPerformancePhrases` una volta sulla sequenza ordinata, con seed e identità dell'attore stabili. Il piano ricorda i gesti recenti, alterna le mani, preserva il recupero attraverso i cue e lascia clausole senza gesti delle mani. Per conversazioni incrementali conservare il contesto delle frasi precedenti. Non chiamare un generatore casuale a ogni frame.

Il corpo segue preparazione, accento, tenuta e recupero. Spalle, torace, bacino, collo, testa e mani hanno tempi distinti e conservano la velocità al cambio di mood. Le dita si articolano separatamente; la mano di supporto non deve imitare sempre quella che guida. Alternare appoggi e riposi credibili. Respiro e piccoli aggiustamenti continuano nelle pause, senza oscillazioni ampie e periodiche.

Il solo audio autorizza labiale e apertura della bocca. Un ascoltatore o un'anteprima sotto voce narrante non riceve fonemi inventati. Pausa e seek usano il clock media. Nel TG, evitare enfasi emotive sproporzionate alla notizia; distinguere vivacità da teatralità.

### Chiusura ricorrente — 21 ottobre 2026

Il server applicativo aggiunge `dailyClosing(language)` prima degli audit e sostituisce la precedente chiusura non fattuale, senza duplicarla nelle riscritture. Il saluto e i tre segmenti finali sono sottratti dal budget del corpo: restano dentro i 300 secondi. Le fonti e gli approfondimenti sul sito rimangono nella descrizione della puntata.

**IT:** «Scrivici nei commenti cosa vuoi approfondire: partiamo dalle tue domande. Meno rumore, più contesto.»

**EN:** “Tell us in the comments what you'd like us to explore. Let's start with your questions. Less noise. More context.”

| Segmento | Mood / intensità | Direzione |
| --- | --- | --- |
| Invito ai commenti | `curiosity` / 0,64 | Un solo `point-down`, indice disteso e altre dita raccolte. L'accento usa il tempo misurato di «commenti» / “comments”. |
| Partiamo dalle tue domande | `agreement` / 0,55 | `invite`, con recupero della mano; un segmento breve può restare senza altro gesto. |
| Claim | `agreement` / 0,44 | `acknowledge`, con chiusura morbida e sguardo in camera. |

Sintetizzare i tre segmenti come un unico passaggio continuo; i mood non creano tre take separati. Se mancano timestamp nativi, dichiarare l'allineamento del gesto a livello di frase senza inventare tempi di parole. Il polso ha correzione limitata e il braccio mantiene le lunghezze anatomiche. Nessuna promessa di rispondere individualmente a tutti: la raccolta e gestione autonoma dei commenti è un'integrazione successiva.

Prova dedicata: `public/daily-launch/revisions/daily-closing-20261021/`, audio Alex 2 originale a velocità 1, senza musica, 7,96 s. È una prova della chiusura in entrambi i formati; il pilota completo r3 resta conservato e non è stato rigenerato con questa frase.

Integrazione successiva richiesta dall'utente: `public/daily-launch/editions/2026-10-21-it-pilot-r6/` incorpora quel take e quel gesto nei due master completi da quattro minuti, preservando r4. Il raccordo si sceglie dalla pausa PCM, perché gli anchor ASR sono approssimati. Vedere [dossier della revisione](daily-pilot-2026-10-21-r6-closing.md). Il corpo del pilota resta datato e con correzioni editoriali pendenti: questa integrazione non costituisce una nuova edizione approvata.

## Testo in video e sottotitoli

- Una sola idea/titolazione principale alla volta; niente duplicazione integrale del parlato sullo schermo.
- Sottotitoli separati `.vtt`, non impressi nel master. L'italiano è attivabile; il sito EN dichiara l'audio italiano e può mostrare la traduzione inglese. Per una vera edizione World generare un parlato inglese dedicato.
- La scritta «PRESENTATORE E VOCE AI» è stata rimossa dal video su richiesta dell'utente: `disclosure: ''`. Il sito e le informazioni di pubblicazione spiegano l'identità sintetica del progetto.
- Usare fonti e date reali per le notizie; gli esempi di format non sono notizie pubblicate. Non trasformare obiettivi editoriali o di autonomia in risultati già ottenuti.

## Procedura per il prossimo video

1. Leggere questa guida, la [linea editoriale](cdaily-editorial-line.md) e il [flusso](editorial-workflow.md); verificare l'identità: `node scripts/tg/check-video-identity.mjs`.
2. Aprire un dossier Markdown datato per l'edizione, con scelte/esclusioni, prove, contesto per non esperti e criteri grafici riusati. Scrivere il nuovo copione e il riassunto social obbligatorio (un punto per notizia, 100–150 parole indicative, fino a circa 180 se necessario, senza minimo obbligatorio; la sola lunghezza non blocca il copione); verificarli insieme. Scegliere lingua, durata e tipo di scena. Riutilizzare `dailyVideoIdentity`; non cambiare l'aspetto per adattare il testo.
3. Preparare il take vocale con una chiamata creativa esplicita, conservarlo in cache e rivedere pronuncia, ritmo e testo effettivamente letto. I test non chiamano provider a pagamento.
4. Ricavare i tempi misurati delle parole e PCM/fonemi. Usare cache e autorizzazioni del flusso esistente; non inventare tempi parola per parola. I tempi ASR della presentazione sono approssimati e alcuni anchor sono raggruppati.
5. Associare mood, intensità e intenzione a più segmenti dello stesso parlato. Pianificare il corpo sulla sequenza completa; rispettare ascolto e silenzio.
6. Preparare una directory candidata sotto `public/daily-launch/` e un report sotto `docs/images/daily-launch/`. Conservare un backup privato della versione selezionata. Una nuova edizione avrà un proprio record, senza sovrascrivere la presentazione.
7. Eseguire una breve prova, poi il rendering completo dei due formati. Gli helper esistenti accettano `TG_RENDER_ORIGIN`, `TG_LAUNCH_DIR`, `TG_LAUNCH_QA_DIR`; il renderer si avvia con `node --conditions=react-server --import tsx scripts/tg/render-launch-promo.ts`. Usare un server locale dedicato, flag AI/pubblicazione disabilitati e database di test isolato per i controlli.
8. Controllare tutte le scene e i cambi di mood, mani/busto in movimento, margini, testo, audio, labiale e coda silenziosa. Decodificare tutti i file finali. I controlli geometrici non sostituiscono il giudizio visivo.
9. Attivare soltanto i file verificati, con manifesto per ultimo. Importare sul sito con il tool esplicito, che genera nomi con hash, poster reali e metadati; non copiare renderer nel sito statico.
10. Verificare video reale, mobile, entrambe le lingue e tracce dei sottotitoli. Distribuire sui canali solo quando account, contenuti e autorizzazioni sono effettivamente pronti. Un aggiornamento del sito non equivale a una pubblicazione social.

## Criterio di consegna

Il video è pronto da valutare quando l'identità bloccata coincide, non ci sono sovrapposizioni o deformazioni accidentali, il corpo esprime l'intenzione senza gesti ripetuti a ogni clausola, l'audio è naturale e intelligibile, e i due formati hanno superato le verifiche. Non descrivere l'animazione illustrata come indistinguibile da una ripresa umana o «perfetta al 100%» sulla base dei soli test.

Gli asset di riferimento restano immutati. Le modifiche deliberate allo stile richiedono una nuova revisione esplicita di questa guida e del lock, preservando la versione precedente come riferimento.

Per una prova breve si può aggiungere `--proof=12.36:24.36` (estremi in secondi della sequenza, massimo 15 s): produce file separati `motion-proof-*`, con il tratto audio corrispondente, e non aggiorna video selezionati o manifesto. Togliere l'opzione per esportare il master completo. Il report distingue la prova dal rendering finale.

## Riferimento dopo la rifinitura dell'avatar

La presentazione con torace articolato e appoggi indipendenti è la revisione media **`c2a74cad524c`**, 38,84 s, 20 ottobre 2026. Mantiene lo stesso master audio, copione, tempi e impostazione della tavola iniziale. I master selezionati sono `public/daily-launch/portrait.mp4` e `landscape.mp4`; l'ultima versione precedente resta nel backup privato `before-articulated-body-20261020/`.

![Avatar e studio dopo la rifinitura](../images/daily-launch/articulated-body-20261020/final-landscape-gesture.jpg)

[Esempio portrait finale](../images/daily-launch/articulated-body-20261020/final-portrait-host.jpg) · [Conversazione finale in verticale](../images/daily-launch/articulated-body-20261020/final-portrait-conversation.jpg)

Verifiche della consegna: 131 test del kit, tutti gli otto mood e i 56 cambi articolati, typecheck/confini/compatibilità, build dei due consumer e tredici regressioni browser con margini su ogni frame dei due formati. Il lock di tredici asset/impostazioni coincide. I due MP4 decodificano integralmente; il master non ha clipping e l'audio dei video mantiene la correlazione 0,999934 con il mix approvato. Questi controlli documentano la produzione, non certificano naturalezza indistinguibile da una persona reale.

## Rifinitura di mani e recitazione

La revisione selezionata successiva è **`36a55a3d4eae`**, 38,84 s. Conserva copione, voce Alex 2, mix, scene, tempi, font, palette, studio e geometrie di inquadratura. La versione precedente è salvata nel backup privato `before-natural-delivery-20261020/`.

- Il riposo libero porta i polsi sotto la vita e raccoglie i gomiti vicino alle costole, anziché mantenere palmi aperti sui fianchi. L'offset di riposo si rilascia gradualmente nella salita del braccio.
- Le dita si preparano prima del braccio; indice, dita ulnari, pollice e polso hanno aperture e recuperi distinti. A riposo le falangi formano una cascata morbida, con deviazione del polso ridotta. La flessione restringe il ventaglio delle dita.
- Le falangi piegate sono opache e ordinate rispetto alla profondità del palmo. Nessuna dissolvenza attraverso la pelle o anello d'ombra alla nocca. Un riposo libero non dichiara un piano di appoggio e non disegna un falso alone sul banco.
- Occhi, sopracciglia, testa e torace accompagnano gli accenti semantici anche quando le mani restano tranquille. La deriva dello sguardo rimane stabile per attore attraverso i cue. Movimento ridotto, ascolto e autorità del PCM restano invariati.
- Nell'ingresso della conversazione l'opacità viene applicata all'avatar completo su un livello temporaneo: tempie e rever non possono comparire prima del corpo. Al termine del fade torna il disegno diretto, senza ricampionare i frame a opacità piena.

![Mani a riposo e composizione finale](../images/daily-launch/natural-delivery-20261020/final-portrait-quiet.jpg)

[Confronto prima/dopo delle mani](../images/daily-launch/natural-delivery-20261020/hands-before-after.jpg) (prime due righe: versione precedente; ultime due righe: master finale, stessi tempi) · [Ingresso corretto a 25 fps](../images/daily-launch/natural-delivery-20261020/final-transition.jpg) · [Conversazione finale](../images/daily-launch/natural-delivery-20261020/final-landscape-conversation.jpg)

Il master audio rimane identico al backup. Entrambi i video decodificano integralmente e mantengono la correlazione audio 0,999934, senza clipping o errori nel player ufficiale. Le verifiche numeriche e i confronti visivi restano entrambi necessari; questa rifinitura non trasforma l'illustrazione in una ripresa umana.

Verifica finale: 139 test del kit e 14 regressioni browser, typecheck, confini/compatibilità, build dei due consumer e lock visivo superati. Revisione indipendente dei master e dei sedici fotogrammi dell'ingresso conversazione: nessun altro difetto materiale rilevato. Le prove sono raccolte in `natural-delivery-20261020/refinement-review.json` e nei file della stessa cartella.

### Leggibilità e inquadratura ferma — 7 novembre 2026

I cartelli convertono i cardinali italiani riconosciuti in cifre raggruppate (`ottomilaseicentoventidue` → `8.622`), riusando la stessa grafia numerica dell’allineamento ASR nel modulo pubblico `speech` del kit. Solo il testo grafico cambia: parlato, timestamp, qualificazioni e perimetro della quantità restano originali; una forma non riconosciuta rimane letterale.

Nel 16:9 adattivo il tratto senza pannello usa un campo medio centrale fisso, più raccolto del precedente quasi identico campo largo. È sostituito il piccolo zoom variabile sovrapposto: restano gli stessi stacchi e finestre di regia, senza nuovi movimenti o inserti. Le scene con cartelli mantengono la composizione laterale; il 9:16 conserva la propria inquadratura. Verificare testa e mani nella geometria effettiva, non soltanto l’assenza di overflow dei testi. Audio, mood, microespressioni, sigle e firma sonora sono riutilizzati. Un’anteprima grafica non modifica retroattivamente i video già in revisione.
