# Daily del 16 novembre — mood, voce, ritmo e sincronizzazione

Verifica richiesta dall’utente sul master pubblicato: «un filo lento» e «sempre uguale». **Nessuna modifica produttiva o ai media, zero nuove chiamate provider.** Le misure tecniche non vengono presentate come prova di naturalezza o di miglioramento all’ascolto.

## Esito tecnico

Gli otto mood visivi restano supportati: attention, curiosity, doubt, agreement, amusement, empathy, disagreement, surprise. Sono disponibili sette colori vocali indipendenti (engaged, warm, serious, thoughtful, firm, curious, light) e tre direzioni di fraseggio (flowing, measured, brisk). Lo standard non richiede di usarli tutti in ogni edizione né di ruotarli: conta la pertinenza del passaggio.

Nel corpo del16 sono presenti **17 segmenti, 835 parole**:

| Campo | Distribuzione nei servizi |
|---|---|
| Mood visivi | attention8, curiosity4, empathy3, doubt2 |
| Toni vocali | serious8, engaged7, thoughtful2 |
| Fraseggio | measured8, flowing8, brisk1 |
| Intenzioni | explain14, contrast2, acknowledge1 |
| Intensità visiva | 0,45–0,70 |

Le sigle fisse hanno il loro score approvato e comprendono anche agreement. La data dinamica conserva la direzione calda del saluto. L’assenza di amusement/surprise/disagreement nei servizi non è un difetto: non si aggiungono reazioni teatrali per riempire una lista. Curiosity visivo non obbliga al tono curious: questa separazione era richiesta esplicitamente.

Verificati: hash dello score e identità con i cue; `voice` presente in tutti i segmenti del corpo; corrispondenza mood/intensità nel frame runtime per ogni segmento; conservazione dei metadati vocali nella sequenza; digest di manifest e parole uguali al profilo effettivamente renderizzato. Quattro fotogrammi del MP4 pubblicato sono stati estratti per i quattro mood del corpo; quelli curiosity/empathy/doubt ispezionati mostrano differenze sobrie, coerenti con il personaggio, non un’espressività teatrale.

La configurazione corrente corrisponde all’impronta della produzione: Alex2, `eleven_v4`, nessun override delle impostazioni. I tre take effettivi durano **138,72 / 144,00 / 58,72 secondi**, con **8 / 7 / 3 tag**. Ricostruita l’identità di ogni richiesta da testo, contesto precedente/successivo, configurazione e tag; coincide con il rispettivo marker reale e con il PCM verificato per hash. È attivo proprio il tag aggiornato `a touch faster, connected`, senza riuso della precedente variante di cadenza. Nessun tag perduto o sostituito da una direzione uniforme nel trasporto.

Il trasporto canonico inserisce i tag descrittivi nel testo inviato a ElevenLabs; non sono moltiplicatori numerici della velocità. La presenza dei tag dimostra la consegna delle istruzioni, non il loro effetto percettivo. Il corpo comprende un recupero temporale nativo+Whisper già completato nel secondo take; è stato riusato, senza nuova ASR.

## Allineamento e pause

Timeline finale e prova dei sottotitoli risultano ancora vincolate al pacchetto originale. Le879 parole hanno anchor ordinati, senza sovrapposizioni; score, labiale e sottotitoli derivano dal medesimo clock. Il controllo finale originale è ancora riconducibile agli stessi media, non viene ripetuto o retimestampato. Le verifiche pubbliche precedenti hanno già confrontato byte/hash dei due MP4, dell’MP3 e del VTT con gli originali; nulla è cambiato in questa verifica.

Pausa iniziale **0,50s**, conforme allo standard corrente (i2s appartengono agli archivi storici). Sette stacchi: **0,10s dopo la voce +0,46s suono +0,54s prima della ripresa =1,10s**, asset e gain1 corretti. Tempo complessivo aggiunto dal posizionamento acustico: **3,685s**. I tre raccordi fra take aggiungono in tutto0,54s e l’allineamento della chiusura al fotogramma circa9ms: non spiegano un rallentamento globale.

`ffmpeg silencedetect`, soglia−40dB e minimo250ms: 86 intervalli sotto soglia, complessivamente44,27s, massimo0,970s compresa la coda finale. Sono intervalli quieti, non automaticamente pause inutili: comprendono articolazione, respiri e punteggiatura. Nessuna lunga pausa morta individuata. Non vengono tagliati silenzi indiscriminatamente.

## Ritmo misurato

| Edizione | Parole | Durata | Parole/minuto, master completo |
|---|---:|---:|---:|
|14 novembre|1.102|454,78s|145,39|
|15 novembre|948|399,02s|142,55|
|16 novembre|879|363,90s|144,93|

Il16 non mostra un nuovo rallentamento complessivo rispetto alle ultime edizioni. Il corpo, inclusi i raccordi tra notizie, è circa **146,5 parole/minuto**; considerando soltanto gli intervalli dei segmenti, circa150,9. Le due definizioni non vanno mischiate.

| Direzione vocale del16 | Tempo nei segmenti | Parole/minuto misurate |
|---|---:|---:|
|measured|181,30s|151,24|
|flowing|136,07s|150,80|
|brisk|14,72s|146,76|

Le medie non seguono una scala di velocità distinta. **Non è una prova che il provider ignori i tag:** cambiano testi, densità e articolazione; brisk ha una sola osservazione da36 parole. Dimostra però che non basta trovare i tre nomi nello score per dichiarare raggiunto un ritmo più contrastato.

I servizi vanno da circa143 a159 parole/minuto. Ucraina148 parole/58,51s, Hormuz82/33,32s, Gaza102/42,34s, manovra125/51,74s, Campania110/42,66s, vertice70/26,53s, IA106/44,43s, Estonia92/34,73s. Non sono otto servizi uniformi per durata, ma condividono una cadenza complessiva abbastanza vicina.

## Valutazione e intervento da valutare

**La catena tecnica è conforme; la monotonia percepita non è dimostrata risolta.** Oltre metà del tempo dei segmenti (54,6%) è diretto come measured; serious/engaged occupano circa91% del tempo, con l’ulteriore qualificazione gentle/composed nei toni più sobri. Quattordici segmenti su17 hanno intento explain. Questa concentrazione rende plausibile una resa poco contrastata, anche con mood visivi corretti. È un’indicazione sulla direzione, non una conclusione causale ottenuta da un esperimento controllato.

Per migliorare stabilmente la resa, il punto da valutare è scegliere più precisamente il fraseggio e il colore dei passaggi: tenere fluenti gli sviluppi lineari, riservare measured alle spiegazioni che ne hanno bisogno e usare interesse, fermezza o calore quando il contenuto li giustifica. Nessuna quota obbligatoria, nuovo agente, accelerazione del file o rotazione artificiale di emozioni. Non cambiare una voce approvata o le sigle per compensare questi dati. Eventuali modifiche future allo score richiederanno i normali controlli sul nuovo hash; non vengono applicate al16.

**42 regressioni offline pertinenti positive**, comprendenti tutte le combinazioni dei sette toni/tre ritmi, conservazione nei cue, richieste con tag, cache pregresse, identità dei tempi, stacchi e regia. Nessuna inferenza o sintesi reale nei test. Prove private: `.daily-agent/mood-audit-20261116/analysis.json`, script riproducibile, log PCM e quattro fotogrammi. Nessun codice produttivo, job o artefatto pubblicato modificato.
