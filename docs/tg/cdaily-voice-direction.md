> **Stacco produttivo dal 13 novembre 2026:** il suono da 0,46 s approvato il 10 è ora integrato nel percorso ordinario, gain 1, margini acustici 0,10/0,54 s, sette stacchi per otto notizie e verifica sul suono effettivo dei tre file. Run del 12 preservata. [Integrazione produttiva del 12 novembre](cdaily-news-separators-production-20261112.md).

# CDaily — direzione vocale permanente di Alex 2

## Parlato del Daily breve dal 14 dicembre 2026

Alex si presenta con «Ciao, sono Alex.» La voce sintetica resta Alex 2. L’apertura di 5,92 s include il claim. La chiusura di 7,32 s conserva l’audio già registrato. Per entrambi i formati si usano le [sigle di Alex A](../../assets/tg/daily-bookends-alex-v1/README.md). Ambra rimane una prova privata. Le edizioni precedenti conservano le rispettive sigle.

Per `cdaily-bookends-alex-v1`, `cdaily-bookends-ambra-v1` e `cdaily-bookends-brief-v1` il mixer locale tratta il solo parlato dinamico a 24 kHz prima della normalizzazione a −16 LUFS. Un passa-alto a 78 Hz riduce i colpi gravi, una correzione di −1,3 dB a 290 Hz lascia spazio alle parole e un aumento di 2,25 dB a 1.900 Hz mette in risalto le consonanti. Un de-esser attenua le sibilanti forti. Tutti i filtri lavorano nello stesso comando FFmpeg. Le sigle e lo stacco approvato entrano dopo il trattamento, ai tempi e ai livelli già previsti. Restano invariati i take originali, le cache vocali, le indicazioni del writer e i mix delle revisioni precedenti. Il riuso dei video dipende già dall’impronta del master audio.

Prova privata del 13 dicembre con due estratti reali e le sigle brevi. Sui 39,52 s centrali, confrontando lo stesso parlato prima e dopo il trattamento in bande larghe 0,6 ottave, il livello RMS a 2 kHz aumenta di 2,2 dB rispetto a 250 Hz. Il picco nella banda degli 8,4 kHz diminuisce di 2,5 dB. I due master durano 52,76 s e hanno sigle identiche campione per campione. Il nuovo misura −16,4 LUFS e −4,2 dBTP, con stacco verificato sul segnale decodificato. Il confronto privato `.local/daily-mix-20261213/Daily-prima-e-dopo.mp3` ripete lo stesso estratto, con il nuovo mix a 14 s. Le misure descrivono il segnale. La preferenza d’ascolto resta da valutare. Nessuna nuova sintesi o pubblicazione.

> **Aggiornamento autorizzato il 16 novembre, attivo dalle edizioni del17:** `newsroom-connected-v2` rende il fraseggio più collegato e agile, distingue attacco/continuazione e conserva misura nei passaggi delicati. `measured` non chiede più di rallentare o scandire ogni parola. Vecchie date, sigle, take pagati e marker incerti preservati; nessun parametro speed o accelerazione dei media produttivi. Una prova nativa sullo stesso testo registra137,92s contro138,72s; non è una garanzia percettiva o di velocità costante. 53 test, typecheck/lint/build positivi. La logica storica descritta sotto resta per archivi e compatibilità. [Rilascio, confronto e consumi](cdaily-connected-voice-rollout-20261116.md).

> **Scelta approvata all’ascolto il 10 novembre:** tono caldo originale da 0,46 s, circa 0,10 s dopo la fine acustica della voce e circa 0,54 s prima della ripresa, senza sovrapposizioni. Asset di riferimento `news-soft-cue-v1.wav`, già al livello approvato. [Specifiche, conferma dell’utente e stato di integrazione](#suono-e-bilanciamento-rivisti--10-novembre-2026).

Decisione dell’utente del **6 novembre 2026**, valida per le future edizioni, non soltanto per una preview. La voce è parte essenziale del prodotto: il Daily deve essere piacevole da ascoltare anche senza guardare il video. Questa pagina è il riferimento unico per la direzione vocale; le guide di produzione vi rimandano senza duplicarne la logica.

## Contratto produttivo aggiornato — 7 novembre 2026

Il writer restituisce ora, **nella stessa chiamata e per ogni nuovo segmento del corpo**, sia `mood`/`intensity`/`intent` per il personaggio sia `voice: {tone, pace}` per la voce. La direzione vocale non viene più necessariamente dedotta dal mood del volto: anche più segmenti in `attention` possono avere rese vocali diverse quando il contenuto lo richiede.

- `tone`: `engaged`, `warm`, `serious`, `thoughtful`, `firm`, `curious`, `light`.
- `pace`: `flowing`, `measured`, `brisk`. Sono indicazioni descrittive di fraseggio, non moltiplicatori numerici della velocità.
- Il modello sceglie sul significato del passaggio: attacco, spiegazione densa, confronto, incertezza o conseguenza. Nessuna rotazione obbligatoria, categoria-emozione automatica, emozione partitica o pausa aggiunta per fare durata.

`scriptSchema` richiede entrambi i valori; `validateScript` li conserva e verifica nel contratto esistente. `scoredNarration`, salvataggi, patch locali e cue temporizzati li mantengono. `sentenceDigest` li include: cambiare soltanto la direzione vocale cambia l’hash e non eredita A/B di un’altra versione. Il dossier mostra tono e ritmo per segmento; i tag non entrano nel testo letto, nei cartelli o nei sottotitoli.

`alex2AudioTags` traduce la scelta esplicita nei tag descrittivi già supportati dal trasporto canonico e li invia nei take connessi esistenti. In presenza di `voice` non aggiunge la precedente alternanza dedotta di attacco/spiegazione: vale la direzione scelta dal writer. Il raggruppamento dei take considera anche i caratteri dei tag espliciti entro il limite provider esistente, senza perdere parole o direzioni. Intensità e contrasto semantico continuano a qualificare l’accento. Nessun nuovo passaggio LLM, chiamata per segmento, servizio, parametro provider, postprocessing di velocità, gate o retry. Modelli e budget invariati.

**Compatibilità:** i copioni archiviati privi di `voice` conservano la direzione precedente e lo stesso hash; cache pagate, marker incerti, audio conclusi e sigle fisse non vengono migrati né rigenerati. La nuova direzione entra nelle identità dei take attraverso i tag effettivi. Apertura/chiusura approvate, musica, data dinamica, timing e microespressioni conservano il percorso esistente.

### Scelta del mood visivo — correzione del 7 novembre

La direzione vocale esplicita non sostituisce quella di volto e corpo. Nel writer reale della run `751142954e22412a328fe8c3` tutti i 15 segmenti del corpo erano già `attention` nella risposta grezza, con intensità 0,30–0,40: nessun adapter o renderer li aveva appiattiti. Lo schema elencava gli otto valori senza spiegarli e le istruzioni insistevano sulla cautela espressiva. Questo dimostra un contratto ambiguo; non dimostra il ragionamento interno del modello.

Il writer esistente riceve ora i significati espliciti degli otto atteggiamenti e le descrizioni dei campi `mood` e `intensity`: neutralità e accuratezza riguardano i fatti, non impongono `attention` a ogni passaggio. `curiosity` può accompagnare una spiegazione interessata senza una domanda; `empathy` la partecipazione umana senza giudizi di responsabilità; `doubt` un esito davvero aperto senza mettere in dubbio fatti verificati. Intensità significa coinvolgimento visibile, non certezza fattuale. La tabella sotto conserva gli altri impieghi e i limiti editoriali.

Queste sono scelte sul significato del passaggio nella stessa generazione, indipendenti ma compatibili con la voce. Nessun numero minimo di mood, rotazione, emozione per argomento, nuovo campo, controllo bloccante o passaggio LLM. Il renderer e le microespressioni esistenti ricevono lo score senza trasformarlo. Le edizioni già verificate e i relativi media non vengono riscritti o rigenerati: un nuovo score richiede i normali A/B sul proprio hash prima di diventare un'edizione utilizzabile.

**Prova reale circoscritta:** una sola chiamata al writer produttivo Sol low, stesso input esatto del dossier del 7, stessi parametri e limiti; cambiano soltanto istruzioni di acting e descrizioni dello schema. Prima: 15 `attention`. Dopo: 13 segmenti, di cui 6 `attention`, 3 `empathy`, 3 `curiosity`, 1 `doubt`, intensità 0,45–0,58. Le scelte accompagnano rispettivamente la cronaca, le persone coinvolte, le spiegazioni e l'esito negoziale ancora aperto: non una rotazione. Tempo 31,6 s; 20.990 token input, 3.801 output; costo stimato dalla usage **0,0904835 USD**, separato dalla riserva massima di 0,433215 USD. Richiesta, risposta, confronto e impronte in `.tg-artifacts/visual-mood-contract-20261107/`. Nessuna chiamata aggiuntiva entra nella pipeline ordinaria.

Il risultato dimostra una scelta visiva più pertinente in questa generazione, non garantisce varietà costante o un miglioramento percettivo già visto in un nuovo video. La nuova bozza è solo una prova: non ha nuovi A/B e, tra le variazioni del testo, omette il +1,75 °C presente nell'originale. Non sostituisce il copione o il video già verificati; nessuna nuova sintesi o rendering. Le verifiche offline coprono separatamente la conservazione dei mood nei cue e nella sequenza del renderer e l'invalidazione dell'hash quando cambia lo score.

Verifica del 7 novembre: **49 regressioni offline pertinenti superate**, typecheck, lint dei file coinvolti e build Next isolata positivi. Le fixture di due test storici sono state allineate anche alle sigle fisse e al limite tecnico del testo già produttivi; nessun cambiamento a queste logiche. I test del contratto e del payload dimostrano il collegamento fino alla richiesta ElevenLabs e ai cue; **non sono una prova d’ascolto**. Nessuna nuova sintesi o edizione è stata eseguita per questa integrazione. I paragrafi successivi conservano la cronologia delle implementazioni precedenti; dove descrivono una voce ricavata esclusivamente dal mood, valgono per gli score storici senza `voice`.

## Correzione del livello sonoro e verifica della voce — 8 novembre

**Firma sonora dell’8 novembre — storico sostituito il 10 novembre:** l’utente richiede un suono **brevissimo che richiami la sigla iniziale**. Il mixer esistente usa `assets/tg/daily-bookends-v1/news-theme-sting.wav`, un ritaglio autentico del piano della sigla, da 40 a 240 ms del precedente accento approvato: durata **200 ms**, con soli 5 ms di ingresso e 25 ms di uscita morbidi, livello ripristinato a picco circa 0,70 e guadagno di mix invariato 0,42. Note e timbro originali conservati, nessuna nuova melodia, rumore, voce o API. Sostituisce la prova fruscio/colpo tonale `news-separator.wav`, conservata tra le varianti precedenti. La musica dell’apertura non cambia. La firma va fra ogni coppia di notizie distinte, 90 ms prima della prima parola seguente, con coda breve e nessuna pausa aggiunta. Sette inserimenti nel master Alex 2 già rigenerato; campione isolato, esempio fra due servizi e MP3 completo in `.tg-artifacts/audio-review/2026-11-08/theme-separator/`. Requisito aggiornato in `AGENTS.md`; prove più lunghe descritte sotto conservate soltanto come cronologia. Il gradimento si valuta all’ascolto dei campioni, senza confonderlo con la verifica tecnica del mix.

**Validazione reale successiva, esplicitamente richiesta dall'utente l'8 novembre:** rigenerato l'intero corpo parlato del job `6af00c6d3a80c1de325ac3c4` con Alex 2 `eleven_v4` e i nuovi tag produttivi, senza cambiare copione, score o impostazioni. Sigle fisse riutilizzate. Tre nuove sintesi, 5.681 caratteri inviati inclusi i tag; il provider riporta `character-cost` complessivo 2.500, senza conversione arbitraria in dollari. Due riscontri ASR ordinari hanno recuperato i suffissi temporali, senza altre sintesi o nuovi meccanismi. Durata totale **308,18 s contro 313,54 s**, circa **1,74% più agile**; nessun time-stretch. Il risultato verifica un lieve aumento di ritmo in questa produzione, non una velocità garantita per ogni futuro testo. Mood, toni e direzioni restano quelli dello score; gli stacchi sono rimontati sui nuovi tempi delle parole. Artefatti, richieste senza credenziali, ricevute e MP3 ascoltabili in `.tg-artifacts/audio-review/2026-11-08/real-voice/`; sorgente e video originali invariati. Nessuna nuova edizione, A/B, approvazione o pubblicazione. I requisiti permanenti sono riportati anche in `AGENTS.md` del consumer; il processo Mac avvia un nuovo `daily-agent.ts` e legge il codice/configurazione correnti alla prossima produzione.

Nel video ordinario `6af00c6d3a80c1de325ac3c4` i sette stacchi sono presenti anche nell'audio MP4, non soltanto nel manifesto. L'asset aveva però già un picco di 0,09 e il mix lo attenuava ancora di 0,42: misurato nel master, l'accento risultava circa **−44,4 dBFS RMS per canale**, troppo basso rispetto al parlato. Lo stesso pianoforte di 0,28 s è conservato in `news-sting-audible.wav` con picco 0,60, lasciando il guadagno di mix a 0,42: **+16,48 dB**, circa −27,9 dBFS RMS per canale. L'asset precedente resta disponibile. Nessun nuovo suono, pausa o cambio dei timestamp; sigle e voce fuori dalle sette finestre sono identiche campione per campione. Picco del nuovo master stereo −2,46 dBFS, senza clipping. La regressione attraversa il mixer reale e misura il suono, non soltanto i marcatori.

Nel corpo della puntata sono presenti 8 `attention`, 4 `curiosity`, 2 `empathy`, 1 `doubt`; voce: 7 `engaged`, 6 `serious`, 2 `thoughtful`, con 6 `flowing`, 8 `measured`, 1 `brisk`. I tre take effettivi contengono 16 tag vocali. La consegna al provider è verificata; questa distribuzione e i tempi delle parole non dimostrano da soli quanto siano percepibili le intonazioni.

Per i nuovi take, la sola resa `flowing` diventa `a touch faster, connected`, al posto di `flowing, connected speech`: fraseggio normale appena più agile, senza accelerare i passaggi misurati o cambiare tono, parole, sigle, modelli o impostazioni. La lunghezza del tag resta identica, preservando i confini dei take. Il lookup già esistente riconosce anche la precedente identità con direzione esplicita: audio pagati e marker incerti restano riutilizzati. Nessuna risintesi automatica. Non è una velocità numerica garantita dal provider.

Il primo confronto privato in `.tg-artifacts/audio-review/2026-11-08/` conserva originale, stacchi corretti e un campione indicativo a **+2,5%** ottenuto localmente con audio e video accelerati insieme, senza cambiare altezza della voce. Quest'ultimo serve soltanto a valutare la preferenza d'ascolto: non sostituisce il master, non dimostra la resa futura del nuovo tag e non introduce un time-stretch produttivo. Quel primo confronto era offline; la successiva sintesi reale è documentata sopra. Nessuna modifica ai media operativi o al gate finale.

## Firma sonora del 7 novembre — storico sostituito il 10 novembre

L'utente ha delegato la scelta dello stacco e richiesto la run finale con tutte le logiche concordate. Si riutilizza l'accento di pianoforte di 0,28 s già salvato, con guadagno **0,42** (circa −7,5 dB rispetto all'asset; livello dell'asset corretto l'8 novembre, come descritto sopra). Attacco 90 ms prima della prima parola misurata della notizia successiva; la piccola coda resta in sottofondo al parlato. Niente pausa aggiunta, taglio, spostamento o accelerazione delle parole. Solo fra notizie distinte: mai su ogni segmento/mood, né fra sigla e data o verso la chiusura. Un master serve entrambi i formati.

Questa scelta sostituisce l'obbligo precedente di trovare 0,34 s interamente silenziosi, che nella run del 7 aveva soppresso tutti gli stacchi. Non è una ricerca o sintesi alternativa: cambia soltanto il posizionamento/mix locale dell'asset esistente. L'apertura mantiene il volume approvato della musica; la chiusura rimane voce sola. Prova ascoltabile: `.tg-artifacts/news-signature-review-20261107/anteprima-con-firma.mp4`, stacco al secondo 10. Il PCM della voce fuori dallo stacco è identico; durata del campione 22 s prima e dopo, nessun nuovo audio AI. Resta necessaria la valutazione percettiva dell'utente sul risultato.

## Apertura e chiusura riutilizzabili — decisione del 6 novembre

L’utente ha approvato questi testi, con **Alex** come nome del conduttore e senza «a domani»:

- Apertura: «Ciao, sono Alex. Questo è Conclavia Daily: le notizie del giorno, spiegate per capire cosa succede e perché ci riguarda.»
- Chiusura: «Quale notizia vorresti approfondire? Scrivicelo nei commenti. Trovi le fonti su daily.conclavia.me. Grazie di essere stato con noi.»

I due take Alex 2 sono registrati una sola volta, con parole e tempi nativi conservati. Gli asset produttivi versionati sono in `assets/tg/daily-bookends-v1/`; `config/tg/daily-bookends-v1.json` conserva testi, impronte, timing nativo, score, durata e identità vocale. Le ricevute originali rimangono sotto `.tg-artifacts/daily-bookends-20261106/`. Sono disponibili MP4 nativi 16:9 e 9:16, senza nuove sintesi. Nessuna data o anticipazione specifica nel materiale riutilizzabile. Il motto «Meno rumore, più contesto» è grafico.

**Data pronunciata obbligatoria nella parte dinamica — precisazione dell’utente del 6 novembre:** il montaggio deve seguire `apertura fissa → data dell’edizione pronunciata da Alex e mostrata in grafica → prima notizia → altre notizie → chiusura fissa`. Il primo parlato variabile dice «Oggi è il [giorno] [mese] [anno]», poi passa direttamente alla notizia principale senza ripetere saluto, nome del programma o motto. La data si ricava dai metadati approvati dell’edizione nel suo fuso, non dall’orologio della riproduzione o dalla fine del rendering; copione, voce, grafica e metadati devono concordare. La data è parte del take dinamico già previsto, non una chiamata TTS dedicata. I metadati o una scritta da soli **non sostituiscono la data pronunciata**.

Il precedente montaggio dimostrativo `daily-6novembre-con-sigle.mp4` non contiene questa frase: rimane una prova storica dei raccordi e non viene sostituito. La successiva verifica offline `.tg-artifacts/bookends-production-20261106/integration-landscape.mp4` e la corrispondente versione verticale riutilizzano la data già pronunciata nel take del 6 novembre, due servizi archiviati e le sigle fisse: nessuna nuova edizione o sintesi. Quel take storico pronuncia giorno e mese; le nuove richieste produttive includono anche l’anno.

Le sigle conservano studio e avatar approvati, camera ferma, gesto ancorato alla parola «commenti», invito finale e firma con sito. I raccordi passano brevemente sul colore carta della grafica; evitare dissolvenze che sovrappongono due volti o due titoli. L’apertura riutilizza il mix con pianoforte al volume approvato (+1,5 dB rispetto alla prima anteprima); il corpo non ha un tappeto musicale. Non accelerare la voce o sovrapporre parole di take diversi. Adattare soltanto le pause realmente silenziose ai bordi.

**Regola storica del 6 novembre, sostituita il 7 novembre:** un accento di 0,28 s ricavato dallo stesso pianoforte, con attacco/rilascio morbidi e picco 0,09 (circa −21 dBFS). Solo fra due notizie distinte, non a ogni frase, cartello o mood. `dailyStingStarts` usa i tempi delle parole e misura il silenzio PCM: servono almeno 0,34 s liberi, inclusi 30 ms di margine da entrambe le parole, e RMS inferiore a 0,012. Non sposta parole, non modifica timestamp e non allunga pause. Quando non c’è spazio, lo stacco non viene inserito. Un solo asset locale, nessuna sintesi, ricerca o servizio aggiuntivo. Anteprima su materiale reale: `.tg-artifacts/bookends-production-20261106/stacco-tra-notizie.mp4`; il gradimento all’ascolto resta distinto dalle verifiche tecniche.

**Stato produttivo:** collegamento attivo nel percorso media esistente per i nuovi copioni con lo score fisso esatto. Il testo resta incluso nell’hash sottoposto ad A/B. Le sigle vengono lette da disco con verifica delle impronte e della configurazione Alex 2; un asset assente, alterato o incompatibile non autorizza una nuova sintesi automatica. I copioni storici senza quel prefisso/suffisso mantengono il percorso e le cache precedenti. La data è inclusa nel primo take dinamico insieme alla notizia principale, entro gli stessi limiti dei take connessi; non si richiede un take unico per tutta la puntata.

`synthesize` compone un solo master audio dalle sigle salvate e dal parlato dinamico, normalizzando soltanto quest’ultimo e inserendo gli stacchi ai confini delle notizie. `renderMedia` renderizza soltanto l’intervallo dinamico e concatena i video fissi senza ricodificarli. Gli MP4 fissi sono video-only: l’audio completo viene aggiunto una volta sola, evitando lo scarto di un fotogramma causato dal priming AAC dei frammenti. Entrambi i formati condividono la stessa traccia audio. Il materiale rimane privato fino al normale controllo finale; nessuna pubblicazione automatica autorizzata da questa modifica.

**Verifica offline del 6 novembre:** 68 regressioni pertinenti e 7 test sulle sigle superati; montaggio reale di 76,74 s in entrambi i formati, con tutti i 421 fotogrammi di apertura e i 482 di chiusura identici agli asset, nessun campione audio clippato e originali invariati. Le chiamate provider sono zero. La prova usa voce e servizi archiviati e non eredita un’approvazione editoriale per una nuova edizione. Modelli, budget, scheduler delle 06:45 e revisione manuale finale invariati.

**Stato aggiornato al 6 novembre:** direzione implementata nel percorso produttivo e verificata tecnicamente: tutti gli otto mood, intensità e funzione narrativa entrano nelle richieste. È disponibile un confronto audio sullo stesso testo; la superiorità all’ascolto non è confermata e l'utente trova ancora lineare il take parziale. Il disallineamento dei limiti 120/240 s è corretto e il take reale di 137,36 s è ora recuperato conservando i segmenti nativi validi e riallineando soltanto la clausola difettosa con l’ASR già pagato. Nessun tempo o parola inventati; la puntata completa e il beneficio percettivo restano da valutare separatamente.

## Score storico condiviso e compatibilità

**Recupero misurato delle code — 6 novembre sera:** nella prova privata sul copione del 5 novembre il primo take dura 135,20 s: la `X` finale termina a 135,116 s, mentre il solo punto arriva a 135,396 s. Il parser condiviso ignora per il timing soltanto il suffisso terminale di punteggiatura non pronunciata, senza il precedente veto di 100 ms; le lettere conservano il limite originale di 20 ms e tutti i controlli di testo, ordine e intervalli. Il secondo take dura 102,48 s e ha invece una lettera finale oltre il PCM: rimane necessario un riscontro ASR reale. `alignAlex2Pcm` cerca ora il confine di parola nativa più avanzato con un unico suffisso ASR completo, identico e senza sovrapposizione. Non obbliga più a ritrascrivere tutta la clausola per una sola parola difettosa. Nel caso reale conserva 251 parole native e usa le quattro parole finali ASR, perché i tre ultimi intervalli nativi si sovrappongono al riscontro. Numeri e nomi già misurati non vengono riscritti; nomi diversi, parole mancanti e intervalli non validi nel tratto da recuperare restano respinti. Nessuna nuova sintesi o chiamata ASR per recuperare i due file salvati. Regressioni reali: `tests/tg/fixtures/alex2-word-suffix-real-20261106.json` e fixture precedente da 137,36 s. Artefatti e ricevute: `.tg-artifacts/day5-final-media-20261106/`.

- Conservare Alex 2 - daily, identità verificata e modello/configurazione approvati. Nessuna sostituzione per nascondere il problema di cadenza.
- Negli score storici senza `voice`, il `mood` governa anche il colore dell’intonazione, oltre a espressione e corpo. Nei nuovi score il writer specifica separatamente la direzione vocale, compatibile con il significato.
- `intensity` deve graduare l’accento e la partecipazione all’interno del mood. Non equivale automaticamente a volume, velocità o altezza della voce, né a recitazione teatrale; il provider non garantisce una corrispondenza acustica numerica esatta.
- `intent`, confini delle notizie e contesto adiacente orientano attacco, spiegazione, precisazione e transizione. Il campo `voice` arriva dalla stessa generazione writer; nessun classificatore o passaggio LLM aggiuntivo.
- Il significato viene prima della varietà: niente mood a rotazione o emozioni assegnate per categoria. Non alterare lo score verificato per rendere più mosso l’audio. Voce, volto e corpo devono essere compatibili con lo stesso significato, senza oscillare insieme meccanicamente.

Rese desiderate dei mood esistenti, **non un catalogo di tag provider già collaudati**:

| Mood | Colore vocale | Limite editoriale |
| --- | --- | --- |
| `attention` | Presente, partecipe, conversazionale, con accenti naturali. | Neutralità non significa lettura piatta. |
| `curiosity` | Interessato e aperto nella spiegazione. | Niente domande retoriche o fatti aggiunti. |
| `doubt` | Riflessivo e misurato nelle incertezze effettive. | Non insinuare dubbi su fatti accertati. |
| `agreement` | Caldo e accogliente. | Non suggerire approvazione politica o morale. |
| `amusement` | Leggero e contenuto quando appropriato. | Niente risate o ironia automatica. |
| `empathy` | Serio, rispettoso, umano. | Niente enfasi tragica, voce spezzata o lentezza obbligatoria. |
| `disagreement` | Fermo e composto nel contrasto documentato. | Niente aggressività o giudizio personale del presentatore. |
| `surprise` | Sorpresa contenuta su un elemento realmente inatteso. | Niente sensazionalismo o effetto pubblicitario. |

## Ritmo naturale anche quando il mood non cambia

Una sequenza tutta in `attention` deve restare ascoltabile: l’espressività di base non può dipendere dalla comparsa di una tragedia, domanda o battuta. Far emergere il fatto principale; rendere più distesa una spiegazione densa; dare rilievo a una distinzione significativa; rendere riconoscibile il passaggio alla notizia seguente. Non imporre una sequenza identica o una nuova direttiva a ogni frase.

Conservare respiri e pause utili alla comprensione, evitando la stessa sospensione marcata dopo ogni periodo. Nessun taglio indiscriminato dei silenzi, che può danneggiare articolazione e naturalezza. La pausa applicativa iniziale corrente è **0,5 secondi**; i take storici conservano la propria pausa e non vengono rigenerati. Non aggiungere silenzi per raggiungere un minutaggio o accelerare tutto il master per renderlo meno noioso.

La variazione riguarda accenti, andamento della frase, continuità e respiro, non un alternarsi casuale di velocità. Durata e parole restano conseguenze del racconto e della resa reale.

## Percorso esistente e vincoli tecnici

La policy Daily appartiene al consumer, soprattutto a `src/lib/tg/speech-plan.ts::alex2AudioTags`. `src/lib/tg/alex2-speech.ts::recordAlex2Passages` la trasmette nei take collegati. Inserimento dei tag e parsing dei tempi appartengono al trasporto canonico del kit, `src/features/speech/server/elevenlabs.ts`: non copiarlo nel consumer.

Eleven v4 consente indicazioni descrittive tramite audio tag; la resa dipende dalla voce e va ascoltata. Non espone i cursori Style/Speed e non supporta SSML: non inventare parametri o pause SSML, né confondere `speakingRate: 1` del manifesto con un controllo dinamico implementato. Stability e Similarity esistono, ma non sono state identificate come causa della run del 6: non cambiarle preventivamente o insieme alla prima prova dei tag. [Modello e impostazioni](https://elevenlabs.io/docs/overview/capabilities/text-to-speech/eleven-v4), [direzione tramite tag](https://elevenlabs.io/docs/overview/capabilities/text-to-speech/best-practices#prompting-eleven-v4), consultati il 6 novembre 2026.

Le direttive vocali sono metadati di sintesi non pronunciati, separati da copione, cartelli, descrizione e sottotitoli. Non parafrasare le parole approvate per aumentare l’espressività. Un cambio di testo o score rispetta gli hash e i controlli A/B esistenti; la regia vocale non conferisce approvazioni editoriali.

Mantenere take continui e limiti tecnici esistenti, senza una chiamata per mood o frase. Conservare immediatamente risposta, PCM e timestamp; la direzione effettiva partecipa alla cache. Non aggirare i marker delle richieste dall’esito incerto e non risintetizzare automaticamente take già pagati dopo una modifica di policy. Le edizioni concluse mantengono il proprio audio.

Il clock deriva dai timestamp reali del take: labiale, espressioni, gesti, cartelli e sottotitoli seguono quel clock. Niente pitch shift, time-stretch o velocità arbitraria dopo la sintesi. **Una sola traccia vocale per entrambi i formati**, senza generazioni separate per 16:9 e 9:16.

## Diagnosi conservata del 6 novembre

Job `6aed69843a80c1de325ac3c0`, artefatti in `.tg-artifacts/6aed69843a80c1de325ac3c0/`:

- Il manifesto dichiara Alex 2 - daily, ElevenLabs `eleven_v4`, direzione `alex2-connected-v1`.
- Tutti i **nove segmenti delle sette notizie** hanno mood `attention`. Marker `.speech/alex2/*.attempt.json` e risposte `.response.json` conservano un solo `[conversational]` all’inizio di ciascuno dei due take del corpo, senza altre direttive nel corpo.
- Prima della correzione `alex2AudioTags` usava soltanto il mood e sopprimeva tag consecutivi uguali; intensità e funzione narrativa non determinavano la direzione vocale. Apertura e chiusura avevano indicazioni distinte. Questo descrive il codice della run originale, non la versione aggiornata.
- Velocità sui segmenti delle notizie: circa **137–173 parole/minuto**. Analisi acustica locale: 41 intervalli quieti oltre 0,35 s nel corpo, mediana circa 0,616 s, soglia FFmpeg −35 dB. Sono misure delle pause, non prove di naturalezza o monotonia dell’intonazione.
- La prova su 85 parole del 5 novembre conteneva `serious, measured` e `conversational`. Non dimostra una resa convincente su una puntata intera e non risolve un corpo tutto in `attention`.

È dimostrata l’uniformità delle direttive e il mancato uso dell’intensità. Il giudizio di noiosità viene dall’ascolto dell’utente; non sostituirlo con il conteggio di tag, parole/minuto o mood.

## Implementazione del 6 novembre e verifica

`alex2AudioTags` ora traduce gli otto mood distintamente, rende l’accento sottile/naturale/marcato secondo l’intensità e usa intento e confini già presenti per il fraseggio. Anche `attention` include partecipazione e intonazione variata. Le transizioni vengono indicate sul confine della notizia; direttive identiche all’interno dello stesso passaggio non si ripetono. Sono descrizioni interpretate dal provider, non controlli acustici esatti. Nessuna modifica allo score.

`recordAlex2Passages` legge anche le chiavi dei take precedenti con direzione solo mood: una risposta già pagata o un marker incerto non vengono aggirati dalla nuova policy. La logica precedente esiste soltanto per leggere quelle cache; non è una seconda pipeline né un fallback creativo.

Sono state migliorate le istruzioni della stessa sintesi. Nessun nuovo agente, modello, revisore, stato, retry, fase o controllo editoriale bloccante. Non modificare selezione, writer, A/B, budget, scheduler, renderer o pubblicazione per questo singolo problema.

Prova eseguita: una sola sintesi sul testo del 6, 192 parole, 71,6 secondi, stessi Alex 2, modello, impostazioni e contesto precedente/successivo dichiarato. Il riferimento originale è estratto da un take più lungo: la diversa lunghezza al confine e la variabilità generativa impediscono di attribuire ogni differenza soltanto ai tag. Nessuna seconda sintesi, nuovo Daily, A/B, video o pubblicazione. La preferenza d’ascolto conta più dell’aumento di velocità o tag.

Il take completo **non è validato**: ElevenLabs colloca l’ultima vocale a 71,654 s, oltre il PCM di 71,600 s. L’ASR esistente sullo stesso audio è stato tentato una sola volta, ma ha restituito una trascrizione non coincidente (Seul/Seoul e una frase sui voli omessa nella trascrizione). Questo non dimostra da solo che l’audio ometta la frase. Nessuna equivalenza di nomi, modifica di parole o tolleranza temporale è stata introdotta per farlo passare. Il normale recupero ASR resta quello già esistente, non una nuova fase.

Per il confronto sono stati estratti gli stessi primi 139 vocaboli: originale 50,44 s, variante 49,773 s. L’estratto usa i timestamp nativi originali, tutti validi nella sua porzione, senza accorciarli o inventarli; non certifica il resto del take. Originale e variante sono separati in `.tg-artifacts/voice-expression-20261106/before-verified.mp3` e `after-verified.mp3`. Il limite della coda resta documentato e non è una ragione per fingere una verifica positiva.

Verifiche: 19 test della voce positivi, typecheck/lint/build isolata positivi; i quattro take reali originali del 6 sono riutilizzati dal nuovo adattatore in replay offline, con zero rete. Il test aggiuntivo storico sulle patch nulle in `spoken-segments-real.test.ts` fallisce anche sul codice precedente ed è conservato nel rapporto; non è stato modificato. Costi: una sintesi ElevenLabs e un allineamento Whisper di 72 secondi, nessuna conversione USD ElevenLabs inventata senza tariffa verificata. Artefatti, richieste, risposte e diff: `.tg-artifacts/voice-expression-20261106/`.

La verifica offline del payload dimostra l’invio delle istruzioni, **non che la voce suoni meglio**. A/B positivi sul testo non certificano la resa vocale. Valutare il risultato nell’ascolto/revisione media già previsti, senza un nuovo gate o una prova a pagamento obbligatoria a ogni edizione.

### Esito della singola run completa del 6 novembre

Prova privata `307bd4c795d7009369b18cdf`, avviata alle 10:48 CET con il codice invariato: copione di 625 parole, A/B positivi sullo stesso hash, poi arresto vocale. L'apertura di 6,72 s è completa; il primo take del corpo dura 137,36 s, mentre l'ultima vocale termina secondo il provider a 137,561 s. Lo sforamento parlato di 201 ms supera il limite esistente; non è soltanto punteggiatura. L'allineamento alternativo rifiuta prima dell'invio i take oltre 120 s, anche nell'adapter condiviso OpenAI. Nessuna chiamata ASR o rigenerazione è stata effettuata; due sintesi ElevenLabs in totale e nessun rendering. La risposta e l'audio parziale sono conservati, senza dichiararli master sincronizzato valido. L'ascolto migliorato rimane **non confermato**: non ripetere un Daily per aggirare questo difetto tecnico o fingere che i tag ne dimostrino la qualità. Rapporto, replay offline dell'errore e pacchetto di revisione: `.tg-artifacts/rehearsals/2026-11-06/selection-voice-validation/`. Nessuna modifica al codice durante o dopo questa run; nessuna pubblicazione.

Aggiornare qui l’esito dell’ascolto comparativo e delle puntate ordinarie. Il nuovo invio delle istruzioni è attivo; il vantaggio percettivo resta da confermare. Non dichiarare il problema risolto soltanto sulla base dei test o della presenza dei tag.

## Continuità operativa

La regola non scade dopo la preview e non va rimossa quando cambia il dossier. Prevale sulle sole indicazioni vocali storiche in contrasto; esperimenti e master archiviati restano prove datate. Configurazione di produzione, budget, approvazioni e pubblicazione seguono il piano corrente, senza essere modificati da questa pagina.

Entrate da mantenere collegate: [entrata rapida](cdaily-quick-start.md), [standard di produzione](cdaily-production-standard.md), [guida video](cdaily-video-guide.md), [mood e gesti](cdaily-acting-direction.md), [manuale operativo](cdaily-agent-runbook.md) e `AGENTS.md` del consumer. Le guide di testo, formato e produzione rimandano a questo unico contratto vocale.


## Correzione del limite ASR — 6 novembre 2026

Il blocco locale era incoerente: i take ElevenLabs e `validateTake` ammettevano 240 s, mentre `alignAlex2Pcm` e il trasporto OpenAI ne ammettevano soltanto 120. Il consumer ora usa `OPENAI_SPEECH_ALIGNMENT_MAX_SECONDS = 240` dall'ingresso condiviso `speech/server`. Il WAV massimo è 11,52 MB, sotto il limite documentato di 25 MB; modello, timeout, testo massimo, cache e marker restano invariati. La risposta ASR è limitata dalla durata effettiva del WAV e poi sottoposta agli stessi controlli rigorosi del testo e dei tempi. Nessun tempo viene tagliato, riscalato o inventato; nessun silenzio viene aggiunto per rendere ammissibile una vocale fuori dal PCM. La sintesi OpenAI distinta mantiene il proprio limite di 120 s.

È stata eseguita una sola richiesta ASR reale sul medesimo PCM di 137,36 s, senza nuove sintesi o chiamate editoriali. Un precedente tentativo nell'ambiente di rete ristretto è fallito in risoluzione DNS; il suo marker rimane conservato. La verifica reale separata è terminata in 16,734 s: usage API 138 secondi, costo stimato 0,0138 USD alla tariffa Whisper di 0,006 USD/minuto ([fonte](https://developers.openai.com/api/docs/models/whisper-1)). La risposta ASR è conservata integralmente e in cache.

**Esito iniziale, prima del recupero locale: allineamento non approvato.** La trascrizione contiene `Futsimib` anziché `Ftse Mib` e `Seoul` anziché `Seul`. Il confronto completo respinge queste differenze: non sono state introdotte equivalenze di nomi per farlo passare. La parola finale è riconosciuta fra 136,180 e 136,780 s, entro il PCM, ma ciò non certifica da solo l'intero take. Non dimostra neppure che la voce abbia pronunciato male quei nomi: è il riscontro ASR a non coincidere. Non sono stati rigenerati audio o video, non sono stati alterati lo stato originale del job, il copione o le ricevute editoriali. Il problema di monotonia resta distinto e aperto.

Regressioni pertinenti: limite 137,36/240 s, rifiuto oltre 240 s, risposta fuori dal WAV, overflow nativo reale di 201 ms, percorso di cache senza doppia sintesi e rifiuto della trascrizione ASR reale non coincidente. Fixture: `tests/tg/fixtures/alex2-timestamp-real-20261106.json`; artefatti: `.tg-artifacts/timestamp-fix-20261106/`. I test con ASR simulato dimostrano la raggiungibilità e la conservazione del lavoro, non un recupero reale riuscito.


## Recupero locale dei timestamp — 6 novembre 2026

Il recupero precedente scartava tutti i tempi nativi e pretendeva che l'ASR ritrascrivesse perfettamente l'intero take. Così varianti ASR in una parte già allineata (`Futsimib`, `Seoul`) impedivano di correggere una coda che invece aveva un riscontro completo.

Il parser condiviso continua a respingere il tempo nativo difettoso, ma conserva nell'errore `alignedPrefix` le sole parole precedenti effettivamente valide. Prima di esporle verifica testo esatto e integrità/monotonia dell'intero allineamento; non produce questo prefisso per testo diverso o metadati malformati. `alignAlex2Pcm` conserva soltanto clausole complete di quel prefisso. L'ASR esistente deve poi coincidere con **tutto** il testo residuo fino alla fine, con un abbinamento univoco, senza sovrapporsi al prefisso conservato e restando entro il PCM. Quando manca un prefisso nativo utilizzabile resta obbligatoria la corrispondenza ASR completa. Non sono state aggiunte equivalenze fonetiche, alias di nomi, tolleranze temporali, nuove fasi o richieste. La provenienza mista è dichiarata nel campo `timingSource` già esistente.

**Risultato sul take reale:** 137,36 s, 366 parole: **298** mantengono i tempi nativi originali, le ultime **68** usano gli anchor ASR già conservati. La clausola riparata comincia a 112,560 s, dopo il prefisso nativo che finisce a 112,394 s; l'ultima parola termina a 136,780 s, entro il PCM. La copia approvata resta identica e il PCM mantiene SHA-256 `be6788426f43f6ca9112a4d38faefb88b57f969f1474746b83aaf61689a0cace`. Cache PCM/metadati salvata atomicamente nella posizione del take originale; risposta grezza, marker, dossier e stato storico del job preservati. Assemblaggio reale con l'intro e otto cue validato tramite `assembleAlex2Take`.

Il recupero usa soltanto dati reali già pagati: **zero nuove API, zero nuove sintesi e zero costo aggiuntivo**. Non sono stati prodotti i due take ancora mancanti, né renderizzato un video o ripresa l'edizione completa. Non è una prova di miglioramento dell'intonazione. Artefatti e timestamp recuperati: `.tg-artifacts/timestamp-repair-20261106/`.

Le regressioni riproducono allineamento nativo e ASR originali, compresi i difetti `Futsimib`/`Seoul`; non usano una risposta ASR perfetta inventata. Un numero cambiato, una parola mancante/aggiunta o un intervallo sovrapposto nella clausola da riparare restano respinti. I controlli di cache impediscono nuove sintesi o ASR duplicate; la ricevuta di voce ammette la provenienza mista solo con testo completo e audio integro. Il resto della pipeline, mood, modelli, budget, scheduler e gate media rimane invariato.


## Cadenza locale e tono — 6 novembre 2026

Richiesta confermata dall'utente: mood per il colore vocale, funzione narrativa per variazioni naturali di cadenza anche se il mood non cambia. `alex2AudioTags` sostituisce i richiami generici ripetuti (`natural emphasis`, `direct phrasing`, `varied intonation`) con direttive esplicite e più brevi. Attacco della notizia leggermente più rapido e collegato; dopo la prima frase scritta, spiegazione leggermente più distesa e articolata; prosecuzione dello stesso servizio fluida. Domanda, contrasto, riflessione e invito usano gli intenti già disponibili. Empatia e dubbio restano misurati, senza imporre accelerazioni o rallentamenti. Le soglie d'intensità già presenti conservano accento sottile/marcato, evitando un'indicazione ridondante al valore intermedio.

Un solo cambio interno facoltativo per l'attacco multi-frase, rilevato con `Intl.Segmenter` incorporato: niente nuova dipendenza, generazione AI o classificazione delle notizie. Abbreviazioni/titoli e numeri non diventano parole o date nuove. I cue interni restano facoltativi entro lo stesso tetto di 4.000 caratteri già applicato dal trasporto; vengono rimossi prima che possano rendere troppo grande un take altrimenti valido. Restano le direttive di mood e intento e tutte le parole approvate. Il caso offline di 18 brevi avrebbe portato l'input da 3.707 a 4.409 caratteri senza questo limite; ora resta sotto 4.000 senza un nuovo blocco o aumento dei limiti. Non è una quota editoriale.

La lettura della cache riconosce anche l'esatta identità delle precedenti direttive descrittive, oltre ai take semplici e solo-mood già supportati. Il vecchio calcolo è solo compatibilità in lettura: non si generano nuovi take con la vecchia policy. Non vengono aggirati risposte salvate o marker incerti, né risintetizzate automaticamente edizioni già pagate. Nessuna modifica ad Alex 2, modello, stabilità/somiglianza, score visivo, fatti, A/B, budget o scheduler.

### Unica prova reale e risultato

Stesse **192 parole** del precedente campione del 6 novembre, Alex 2 `eleven_v4`, stessa configurazione, stesso contesto precedente/successivo e stessi parametri. Cambia soltanto il testo delle direttive vocali. Tutti e tre i segmenti mantengono `attention`: il campione verifica la variazione di base, non dimostra all'ascolto gli otto diversi toni emotivi. Cinque cue locali, 1.512 caratteri inviati. Una sola nuova sintesi, risposta/audio salvati prima di qualsiasi verifica successiva. Header ElevenLabs `character-cost: 665`; nessuna conversione USD inventata senza la tariffa effettiva del piano.

Audio precedente: **71,60 s**; nuovo: **70,88 s**. Media circa 160,9 contro 162,5 parole/minuto. Il primo attacco passa da circa 185,6 a 203,4 parole/minuto; la frase successiva sui dati di Tokyo da 197,7 a 192,9. Gli altri cambi sono più piccoli e non tutti seguono la direzione richiesta: il dettaglio del volo, per esempio, risulta più rapido. Pause interne oltre 350 ms, misurate a -35 dB: 11 in entrambi; mediana 0,583 contro 0,523 s, totale 6,178 contro 5,923 s. I timestamp nativi sono approssimativi e queste misure non provano naturalezza, migliore intonazione o una preferenza d'ascolto. Non dichiarare risolta la monotonia sulla base dei cinque tag o della durata.

Il nuovo audio completo è disponibile per ascolto, ma **non è un master video validato**: il tempo nativo dell'ultima vocale termina a 70,907 s contro PCM 70,880 s. Il recupero ASR ordinario è stato tentato una volta e ha restituito l'errore sintetico `timing/503`, senza risposta/usage conservate. Non è documentato se sia stato un errore di trasporto o un HTTP 503 del provider. Consumo ASR sconosciuto, marker mantenuto, nessun secondo tentativo automatico. La coda non viene tagliata o riscalata per fingere un esito positivo. L'audio completo resta ascoltabile per valutare la resa; i master rimangono soggetti ai controlli di allineamento già esistenti. Il riferimento precedente è stato recuperato offline con l'ASR già pagato, senza nuove chiamate.

Confronto privato: `.tg-artifacts/voice-cadence-20261106/01-prima.mp3` e `02-dopo.mp3`; WAV integrali, richieste, risposta, direttive e misure nella stessa directory. Nessun nuovo Daily, writer, A/B, media, pubblicazione o ripetizione della generazione. Beneficio percettivo da confermare con l'utente; se resta insufficiente, non continuare a produrre varianti a pagamento senza una nuova indicazione.

## Recupero ASR e diagnostica — 7 novembre 2026

Una nuova verifica reale sul secondo take del job `6aeebaea3a80c1de325ac3c2` (103,36 s) ha restituito HTTP 200 con un token vuoto a 71,44–71,90 s. L'adapter condiviso respingeva l'intera trascrizione. Ora verifica comunque tipo, durata e ordine di quel token, ma non lo converte in una parola; una risposta senza parole effettive resta respinta. Nessuna parola pronunciata viene scartata, aggiunta o rinominata e nessuna tolleranza temporale viene aumentata.

L'allineamento conserva atomicamente la risposta ASR grezza prima del parsing, come già avviene per ElevenLabs. Una risposta conservata viene riprocessata senza nuove chiamate; il marker di un tentativo incerto senza risposta continua a impedire addebiti automatici duplicati. Gli errori del riallineamento arrivano al runner con HTTP osservato (o non ricevuto), fase e stato sintetico dell'adapter, senza corpo degli errori del provider o credenziali. Il `catch` vocale non sostituisce più questi dettagli con il messaggio generico.

Il percorso corrente conserva il prefisso di **parole** native valido e cerca il più recente raccordo con un suffisso ASR completo, univoco e non sovrapposto; non richiede che il raccordo coincida con una clausola intera. Il secondo take ha recuperato tutte le 256 parole del testo effettivamente pronunciato, escludendo le direttive vocali inserite fuori dal parlato. «necessaria» termina a 102,920 s. Entrambi i take originali sono stati riaperti attraverso `recordAlex2Passages`, senza nuove sintesi; `assembleAlex2Take` con le sigle approvate passa a 261,66 s. PCM, copione, hash A/B e marker originali sono invariati. Questo recupero non modifica lo stato del job e non equivale a un video renderizzato o approvato.

Una sola nuova richiesta Whisper, 104 secondi di usage, costo stimato 0,0104 USD; risposta conservata in `.tg-artifacts/alex2-recovery-20261107/`. Il prompt diagnostico conservato contiene anche le direttive vocali già presenti nell'allineamento ElevenLabs; la verifica conclusiva usa invece il testo produttivo ripulito dalle sole direttive applicative. Nessuna nuova generazione vocale o editoriale. La risposta originale ASR delle 06:50 non era conservata: non possiamo attribuirle retroattivamente lo stesso token vuoto. È dimostrato il difetto del parser nella nuova risposta e il recupero reale dello stesso PCM dopo la correzione.

### Percentuale esplicita nel testo ASR e token temporizzato vuoto — correzione conclusiva del 7 novembre

Il secondo take del job privato `751142954e22412a328fe8c3`, PCM 119,76 s, ha richiesto un raccordo ASR: il tempo nativo finale era fuori dall'audio e l'ASR anticipava alcune parole. La ricevuta ASR originale scrive `6%` nella trascrizione completa, con un singolo intervallo vuoto a 117,139999–117,639999 s fra `6` e `del`. Scartare quel token faceva perdere una parola effettivamente documentata e impediva il raccordo.

L'adapter canonico `speech/server` ora riconosce il simbolo `%` solo quando il resto della trascrizione completa coincide con i token misurati e il simbolo occupa esattamente la posizione di **un unico** token vuoto con durata positiva, dopo un numero e prima della parola seguente. Restituisce un solo anchor composto `per cento` con lo stesso intervallo; non stima tempi distinti per `per` e `cento`. Un vuoto non è in sé prova di parlato; simbolo assente, testo incoerente, numero diverso, intervalli ambigui o parole mancanti non consentono la corrispondenza completa del copione. Nessun alias di nomi, tolleranza aggiuntiva, retry o nuova chiamata.

`alignAlex2Pcm` rilegge la ricevuta grezza conservata prima della cache derivata: in questo modo una vecchia estrazione che aveva perso il token non nasconde l'evidenza originale. Il marker e la risposta del provider restano intatti, la cache derivata viene risalvata atomicamente; in assenza di ricevuta resta la compatibilità con i vecchi anchor salvati.

Replay offline reale da una directory nuova, usando soltanto risposta ElevenLabs e ricevuta ASR originali: il vecchio estratto riproduce il blocco; il parser corretto conserva 266 parole native e completa il suffisso fino a `mondiale` a 119,139999 s, dentro il PCM. Stesso risultato alla seconda lettura, zero richieste, nessuna lettura della precedente cache assistita, hash di job/ricevute/PCM invariati. Fixture `tests/tg/fixtures/alex2-percent-token-real-20261107.json`; prove in `.tg-artifacts/final-four-fixes-20261107/asr/`. Questo chiude il difetto applicativo riprodotto; non garantisce l'esattezza di qualunque trascrizione futura.


## Chiusura dei quattro punti residui — 7 novembre 2026

Tre cause applicative riprodotte e corrette nei componenti esistenti:

- `daily-render-direction.ts`: i filtri escludevano quantità utili diverse da percentuali e confronti con una sola forma grammaticale. Sul copione reale il replay passa da zero a due inserti: richiesta di cassa integrazione **fino a 8.622 lavoratori**, e **140 / 103 seggi** con i due destinatari. Il tetto resta un tetto, la richiesta resta una richiesta; date generiche, negazioni e condizionali non diventano fatti numerici. Nessun aumento della frequenza o modifica del layout.
- `media.ts`: `asetpts=N/SR/TB` dopo normalizzazione/ricampionamento e prima di padding/taglio elimina un salto PTS del resampler. Il master reale passa da 285,94 a 286,00 s; audio e video della chiusura iniziano entrambi a 276,36 s. Ripristinati soltanto 60 ms di silenzio, parole e clock immutati.
- Parser ASR canonico e `alex2-alignment.ts`: il replay della ricevuta originale ricostruisce il simbolo percentuale documentato nell'intervallo misurato, senza cache corretta a mano né nuove API. Ricevute, audio e marker storici restano invariati. Le ambiguità vere continuano a essere respinte.

Il quarto punto è stato delimitato: il contesto non si perde negli adapter. Il +1,75 °C e il periodo 1850–1900 arrivavano a Sol; il ruolo preciso di Peña nella banca non era documentato. Un solo chiarimento sperimentale, stesso dossier e parametri, non ha migliorato credibilmente il testo (699→666 parole, dettagli recuperati ma altra precisione persa): **istruzioni produttive ripristinate**. Costo stimato 0,0972785 USD, prenotazione prudenziale separata 0,44661 USD. Nessuna approvazione ereditata.

Prove individuali, diff e verifiche integrate: `.tg-artifacts/final-four-fixes-20261107/`. Queste regressioni dimostrano i casi riprodotti, non l'infallibilità di LLM, sintesi o ASR. La successiva run completa viene verificata anche sul file video e sulle richieste effettive, senza mutare codice durante l'esecuzione.


### Verifica complessiva conclusa il 7 novembre

Run privata `dc047176a29d99951e846554`: 746 parole, 303,60 s, A/B reali positivi al primo giro sullo stesso hash, zero patch. Quattro mood visivi nel corpo, tre toni e due ritmi vocali conservati fino al renderer; sette firme piano, sigle/audio/musica fissi riusati, data pronunciata, niente sottotitoli impressi. Il controllo completo ha riprodotto anche il caso di numeri composti in lettere: chiuso nel medesimo builder dei cartelli, preservando il numero letterale, il massimo e l'oggetto della richiesta. Un inserto qualificato e leggibile nel nuovo MP4; i due inserti precedenti restano identici nei replay.

Il video definitivo riutilizza esattamente lo stesso audio: pacchetti AAC identici alla prima esportazione. Chiusura a 293,960 s, scarto PCM zero campioni e riscontro AAC zero secondi; tutte le sigle conservano i fotogrammi originali. Decodifica integrale e layout positivi. 60 regressioni Daily, 48 kit e 24 player positivi, entrambe le build dei consumer positive. Nessun problema applicativo riprodotto nei quattro punti rimane aperto; i limiti del contesto e della scelta generativa sono documentati senza inventare prove o promettere infallibilità. La preferenza d'ascolto resta una valutazione del prodotto, non una conseguenza del numero di tag.

Il primo MP4 e tutti i job storici sono conservati. Il solo secondo rendering è locale e senza provider; nessun'altra raccolta, generazione editoriale o TTS. Rapporto, video e pacchetto: `.tg-artifacts/rehearsals/2026-11-07/final-four-fixed-validation/`. Modelli, budget, scheduler e revisione manuale finale invariati; nessuna pubblicazione.

## Recupero locale misurato — 10 novembre 2026

Il copione approvato resta il riferimento testuale. I timestamp nativi vengono verificati sul PCM reale: tolleranza già esistente di 20 ms, ordine e corrispondenza dei caratteri invariati. La punteggiatura terminale non pronunciata non estende il tempo della voce. Quando una lettera finale eccede il PCM, il provider conserva le parole complete e, se valido, l’inizio misurato della parola incompleta. Il recupero ASR può completarne la fine soltanto se quell’inizio cade nell’intervallo realmente riconosciuto, il suffisso è completo e univoco e non si scarta parlato aggiuntivo. Nessun tempo interpolato, clamp o riscalamento.

Il confronto ammette grafia convenzionale delle unità SI (`megavattora`/`megawattora`), parole composte e formattazioni numeriche equivalenti. I numeri mantengono il proprio valore: `589` non equivale a `58,9`; due token `58 9` valgono come decimale soltanto se il testo della risposta ASR originale documenta il separatore. Non si aggiungono alias per nomi propri. Omissioni, valori diversi e suffissi ambigui restano errori. Le cache grezze pagate vengono rilette prima di qualsiasi richiesta; un guasto locale non autorizza una nuova sintesi dell’audio conservato.

Replay offline con audio/metadata originali: 27 ottobre (38,8 s), 6 novembre (137,36 s), 7 novembre (119,76 s), 10 novembre (130,8 s), senza rete e con impronte originali invariate. Il caso del 10 conserva 335 parole native e completa soltanto `meccanismo.` da 129,957 a 130,240005 s. La durata di 131 s non è dimostrata come causa e non cambia la dimensione dei take. Nel 6 novembre manca la risposta ASR grezza: il replay usa la ricevuta temporale derivata conservata, senza certificare separatori perduti.

La ripresa tecnica di un job bloccato nei media conserva A/B esclusivamente se ancora legati allo stesso copione, prodotto e dossier, validi ai rispettivi istanti originali. Non rinnova ricevute, non azzera contatori e non conferisce approvazione alla pubblicazione. Un testo cambiato o respinto richiede nuove verifiche. Evidenze: `.tg-artifacts/alignment-root-cause-20261110/`.

**Compatibilità del salvataggio BSON:** la lettura del job ripristina soltanto l’assenza dei campi opzionali `retrievedContext`, contesto delle riserve e data non disponibile nei passaggi del dossier quando il database li ha salvati come `null`. Non elimina date presenti, prove o contesti valorizzati e non riscrive le ricevute A/B. Il dossier così letto del 10 novembre riproduce esattamente l’impronta originale; un contenuto aggiunto o modificato continua a invalidarla.

## Stacco di sola musica e pausa fra notizie — 10 novembre 2026

> **Prova successivamente respinta dall’utente all’ascolto.** Questa sezione conserva il rimontaggio da due secondi e le verifiche eseguite; non è la regola produttiva corrente. Il [ripristino della continuità](#ripristino-della-continuita-dopo-il-rifiuto-dascolto--10-novembre-2026) la sostituisce.

Corretto un errore di provenienza: `piano-bed.wav`, da cui discendevano `news-sting.wav` e `news-theme-sting.wav`, conteneva anche la voce iniziale. Il controllo precedente del solo volume non dimostrava assenza di parlato. Questi asset rimangono storici e non vanno riutilizzati come sorgenti di musica.

La traccia strumentale `opening-piano-only.wav` viene recuperata sottraendo al mix originale l’esatta voce conservata, sul medesimo clock stereo 48 kHz. Nella coda senza musica il residuo è inferiore a 1,2×10⁻⁷: non è separazione vocale generativa o una nuova API. `news-piano-break.source.json` conserva sorgenti, impronte e operazione. Lo stacco produttivo `news-piano-break.wav` usa due secondi di questa sola musica con attacco/rilascio morbidi, picco 0,50 e guadagno mix 0,42. Apertura e chiusura fisse non cambiano.

`assembleAlex2Take` estende soltanto i cambi fra notizie distinte fino ad almeno due secondi tra le parole misurate; non cambia intro/data o chiusura e non accorcia pause già sufficienti. L’inserimento avviene al minimo livello campionato dentro l’intervallo libero fra le parole, conservando TUTTI i campioni originali, senza cancellazioni, fade del parlato o time stretching. Le parole successive ricevono l’esatto offset dei campioni inseriti; cue, labiale e gestualità vengono costruiti dopo sullo stesso clock. Il pianoforte termina prima del nuovo parlato. Un intervallo che attraversa una parola non autorizza un taglio. Nessuna nuova sintesi per rimontare take conservati.

### Rimontaggio completato e consegnato — 10 novembre 2026

Il job `6af2af963a80c1de325ac5ff` del 10 novembre è rimontato in entrambi i formati nativi, **1920×1080 e 1080×1920 a 50 fps**. Tutti e sette i cambi fra notizie hanno una pausa misurata di due secondi, con il solo pianoforte della sigla all’interno della pausa e concluso prima della parola successiva. La durata totale passa da **389,92 a 402,94 secondi**. Le 949 parole, le loro durate e le finestre PCM vocali sono conservate; sottotitoli, labiale, gestualità e chiusura seguono gli stessi offset. Copione, dossier e ricevute A/B restano invariati; nessuna nuova sintesi o chiamata ASR per il rimontaggio.

La verifica conclusiva confronta la musica aggiunta con l’asset strumentale, sottraendo il parlato normalizzato con lo stesso filtro produttivo: correlazione superiore a 0,99999999999 per tutti e sette gli stacchi. I respiri e i rilasci naturali del narratore restano nel master; il solo livello sonoro o la correlazione dell’intera pausa non dimostrano l’assenza di voce nell’asset musicale. L’audio AAC dei due MP4 è identico e corrisponde al master verificato, con correlazione superiore a 0,9995 nelle sette finestre. **23 regressioni pertinenti superate, zero fallimenti** nell’ultima verifica offline.

Il controllo finale AI registrato è positivo, senza problemi segnalati, nei limiti del controllo media e dei fotogrammi campionati. Il job è in `needs_review`, senza approvazione manuale o pubblicazione. La verifica tecnica non certifica il gradimento all’ascolto.

Materiale privato disponibile:

- [Verifica conclusiva dei sette stacchi e dell’audio condiviso](../../.tg-artifacts/news-break-fix-20261110/delivery-verification.json), [conservazione delle parole e del PCM](../../.tg-artifacts/news-break-fix-20261110/clock-verification.json).
- Anteprime di 12 secondi, con il primo stacco a circa 4 secondi: [16:9](../../.tg-artifacts/news-break-fix-20261110/passaggio-corretto-16x9.mp4) e [9:16](../../.tg-artifacts/news-break-fix-20261110/passaggio-corretto-9x16.mp4).
- Master della prova respinta, archiviati separatamente: [16:9](../../.tg-artifacts/news-break-fix-20261110/prova-respinta-16x9.mp4) e [9:16](../../.tg-artifacts/news-break-fix-20261110/prova-respinta-9x16.mp4). Gli originali precedenti restano in `.tg-artifacts/news-break-fix-20261110/before/video/`.

## Ripristino della continuità dopo il rifiuto d’ascolto — 10 novembre 2026

L’utente ha segnalato che la voce si interrompe, lo stacco è sgradevole e dura troppo. Il successo dei controlli su parole, livelli e impronte non dimostrava la qualità del raccordo: conservare i campioni delle parole e inserire silenzio in un loro intervallo può comunque spezzare respiri e rilasci della registrazione continua. La prova da due secondi è respinta, non approvata. L’obiettivo originario di un suono sereno rimane da rivalutare; questo recupero ripristina prima la continuità, senza scegliere un’altra firma sonora.

`assembleAlex2Take` non chiama più `insertDailyNewsPause` ai cambi di notizia e `synthesize` produce `bookends.stingStarts: []`. Le funzioni e gli asset delle prove precedenti restano per riprodurre gli archivi, ma non sono attivati dal percorso ordinario. Apertura e chiusura fisse conservano il proprio mix; la pausa di ingresso dopo l’introduzione non è modificata.

Per il job `6af2af963a80c1de325ac5ff` è pronto un pacchetto locale da **389,92 secondi**, recuperato dai file precedenti al rimontaggio respinto. L’intero PCM originale, inclusi respiri e spazi fra parole, è identico alla sorgente; cue e tempi originali sono conservati. I flussi video 16:9 e 9:16 sono copiati senza ricodifica e senza spostare fotogrammi; entrambi usano lo stesso nuovo audio privo degli stacchi nel corpo. Nessuna nuova sintesi o chiamata ASR. **24 regressioni pertinenti superate**, compresa una regressione che verifica la conservazione dell’intero PCM di un take continuo attraverso un cambio di notizia. Typecheck, lint e build Webpack isolata positivi.

**Sostituzione completata in redazione il 10 novembre**, dopo la conferma esplicita dell’utente («Sì, completa la sostituzione») all’invio a OpenAI del copione Daily, dei metadati editoriali e di 12 fotogrammi sintetici e all’aggiornamento della sola edizione nel database. Il nuovo controllo finale AI è positivo, senza problemi segnalati: una chiamata al revisore, nessuna sintesi o ASR. La ricevuta precedente non è stata trasferita. Il job resta in `needs_review`, senza approvazione manuale o pubblicazione; copione, dossier, A/B e contatori sono conservati. I file del montaggio respinto sono archiviati in `.tg-artifacts/news-continuity-recovery-20261110/rejected-two-second-montage/`. L’esito tecnico e il giudizio su fotogrammi campionati non costituiscono approvazione d’ascolto.

- [Prova del recupero PCM, dei cue e dei flussi video](../../.tg-artifacts/news-continuity-recovery-20261110/prepared-result.json).
- [Esito dell’installazione e impronte dei file](../../.tg-artifacts/news-continuity-recovery-20261110/result.json), [nuovo controllo finale AI](../../.tg-artifacts/news-continuity-recovery-20261110/final-review.json).
- Nuove anteprime di 12 secondi con parlato continuo: [16:9](../../.tg-artifacts/news-continuity-recovery-20261110/passaggio-continuo-16x9.mp4) e [9:16](../../.tg-artifacts/news-continuity-recovery-20261110/passaggio-continuo-9x16.mp4).
- Master locali preparati: [16:9](../../.tg-artifacts/news-continuity-recovery-20261110/media/6af2af963a80c1de325ac5ff/landscape.mp4) e [9:16](../../.tg-artifacts/news-continuity-recovery-20261110/media/6af2af963a80c1de325ac5ff/portrait.mp4).
- Master installati in redazione: [16:9](../../.tg-artifacts/6af2af963a80c1de325ac5ff/landscape.mp4) e [9:16](../../.tg-artifacts/6af2af963a80c1de325ac5ff/portrait.mp4).

## Prova breve con suono dopo il chiarimento — 10 novembre 2026

> **Respinta dall’utente:** la nota si sovrappone alla voce. Non è un raccordo approvato.

L’utente ha ribadito che vuole uno stacco udibile: il video `passaggio-continuo-16x9.mp4`, privo di musica, non soddisfaceva la richiesta. La rimozione completa era una scelta errata dell’assistente, non una decisione dell’utente.

Preparata una nuova prova locale con **0,42 secondi di pianoforte puro**, dalla prima nota di `opening-piano-only.wav` (0,02–0,44 s), ingresso morbido di 25 ms e rilascio di 280 ms. La nota entra nel breve intervallo nativo fra le notizie e sfuma sotto il nuovo attacco; non vengono inseriti silenzi, tagli o spostamenti della voce. Il campione di 12 secondi contiene il suono al secondo **4**. È una prova d’ascolto, non un risultato già approvato o installato in redazione.

- [Passaggio 16:9 con il pianoforte](../../.tg-artifacts/news-piano-accent-20261110/passaggio-con-pianoforte-16x9.mp4) e [9:16](../../.tg-artifacts/news-piano-accent-20261110/passaggio-con-pianoforte-9x16.mp4).
- [Solo audio del passaggio](../../.tg-artifacts/news-piano-accent-20261110/passaggio-con-pianoforte.mp3) e [nota di pianoforte isolata](../../.tg-artifacts/news-piano-accent-20261110/solo-pianoforte.mp3).

## Raccordo con musica separata dalla voce — 10 novembre 2026

Il requisito esplicito è ora conservato senza reinterpretazioni: prima finisce la voce, poi la musica suona da sola e termina, poi riparte il parlato. La pausa non deve tagliare una sillaba e la coda musicale non deve sovrapporsi al nuovo attacco.

**Causa concreta trovata nel primo raccordo:** il presunto intervallo fra parole 60,398–60,490 s conteneva in realtà voce forte, con picco vicino a −2 dBFS. Inserirvi silenzio tagliava il parlato; aggiungervi la nota senza pausa la sovrapponeva alla voce. Un tratto realmente quieto esiste prima: la nuova prova taglia a **60,340 s**, verificando anche i 20 ms prima e dopo. I timestamp delle parole non sono usati come prova di silenzio.

Il nuovo estratto inserisce **0,78 s** nel silenzio acustico: 0,16 s liberi, 0,42 s di pianoforte e 0,20 s liberi prima della ripresa. La traccia della voce è esattamente zero durante l’intero pianoforte e tutti i campioni originali prima/dopo sono conservati. Il video tiene il fotogramma quieto per 39 frame a 50 fps e riprende spostato dello stesso intervallo. È una prova locale, non installata in redazione e non approvata all’ascolto.

- [Raccordo separato 16:9](../../.tg-artifacts/news-separated-piano-20261110/passaggio-separato-16x9.mp4) e [9:16](../../.tg-artifacts/news-separated-piano-20261110/passaggio-separato-9x16.mp4).
- [Audio del raccordo](../../.tg-artifacts/news-separated-piano-20261110/passaggio-separato.mp3).

## Suono e bilanciamento rivisti — 10 novembre 2026

L’utente ha respinto il pianoforte anche senza sovrapposizione: arrivava troppo tardi dopo la parola precedente e lasciava troppo poco spazio prima della successiva. Correggere insieme timbro e bilanciamento, senza ricondurre la richiesta alla sola presenza/assenza di musica.

**Approvato all’ascolto dall’utente il 10 novembre 2026**, con il messaggio «perfetto aggiorna la doc», riferito al passaggio `passaggio-morbido-16x9.mp4`. La conferma riguarda **sia il nuovo suono sia il bilanciamento del raccordo**. [Ricevuta con versione e impronte del campione](../../.tg-artifacts/news-soft-cue-balanced-20261110/listening-approval.json).

Il suono scelto è un tono caldo originale, generato localmente, senza pianoforte o attacco percussivo. Sequenza approvata: **fine della voce → circa 0,10 s → suono da solo per 0,46 s → circa 0,54 s → nuova voce**. Lo spazio acustico complessivo è circa 1,10 s. La coda sonora termina prima del parlato e tutti i campioni vocali vanno conservati. I margini si misurano rispetto al rilascio e all’attacco reali del PCM, non soltanto ai timestamp delle parole.

Nel campione approvato la fine acustica precedente è circa 59,84 s, il suono parte a 59,94 s e il taglio quieto è a 59,90 s; sono inseriti 0,56 s, con 28 frame di tenuta coerente a 50 fps. **Questi offset assoluti e l’aggiunta di 0,56 s sono specifici del campione**, non valori da copiare su tutti i cambi di notizia. Per gli altri raccordi va mantenuto lo stesso bilanciamento rispetto ai confini acustici effettivi, spostando insieme audio, parole, cue, sottotitoli, labiale e regia.

Il file di riferimento stabile è [news-soft-cue-v1.wav](../../assets/tg/daily-bookends-v1/news-soft-cue-v1.wav), PCM stereo 48 kHz/24 bit, durata 0,46 s, SHA-256 `4684efe6381fe9035832c649d00302ecf38a206dfdaec88636b345a31d4ea4b1`. **Usarlo a guadagno 1**: il livello è già quello approvato nel raccordo; il precedente guadagno 0,42 del pianoforte non si applica a questo asset. Non rigenerarlo o rinormalizzarlo per ricostruire la stessa scelta. [Provenienza, ricetta e impronte](../../assets/tg/daily-bookends-v1/news-soft-cue-v1.source.json). È un suono originale creato localmente, senza campioni esterni o chiamate provider.

**Stato aggiornato il 12 novembre:** suono e bilanciamento sono integrati nel percorso ordinario per le nuove edizioni dal 13 novembre, con verifica acustica e controllo della presenza reale in MP3 e nei due MP4. [Integrazione produttiva del 12 novembre](cdaily-news-separators-production-20261112.md). I master già completati, compreso il 12, restano invariati. La precedente approvazione del campione non sostituisce il normale controllo e l’approvazione manuale dei nuovi master; le prove respinte restano cronologia.

- [Nuovo passaggio 16:9](../../.tg-artifacts/news-soft-cue-balanced-20261110/passaggio-morbido-16x9.mp4) e [9:16](../../.tg-artifacts/news-soft-cue-balanced-20261110/passaggio-morbido-9x16.mp4), suono da circa 4 secondi.
- [Audio del raccordo](../../.tg-artifacts/news-soft-cue-balanced-20261110/passaggio-morbido.mp3) e [suono isolato](../../.tg-artifacts/news-soft-cue-balanced-20261110/solo-suono.mp3).

## Recupero ASR del 14 novembre 2026

Il trasporto condiviso continua a respingere l'ASR non ordinato, ma conserva
nell'errore il suffisso misurato ancora valido. Il recupero Daily può usarlo
soltanto insieme a un prefisso nativo verificato, con testo completo e univoco,
clock rigoroso e conservazione dell'inizio nativo della parola incompleta.
Nessuna interpolazione, aumento di tolleranza o nuova richiesta automatica.
Il job del 14 è arrivato a `needs_review`: master 7:34,78, due MP4, VTT e
controllo finale positivi, senza approvazione o pubblicazione. Ripresa
straordinaria singola esplicitamente autorizzata, contatore cumulativo 3→4;
limiti ordinari, consumi precedenti e A/B intatti.
[Diagnosi, correzione generale, regressioni e rendicontazione](cdaily-asr-prefix-recovery-20261114.md).

## Fine del parlato del 15 dicembre 2026

Il take italiano del 15 dura 148,80 secondi. Il termine nativo dell’ultima lettera di «europei» cade a 148,984 secondi. La misura remota mirata v3 avviata alle 06:30:03 CET ha lasciato il marcatore di invio senza ricevuta. L’eventuale addebito rimane indeterminato. Conservare il marcatore e il PCM originale.

Nel percorso automatico del Mac il recupero locale può usare gli ultimi cinque secondi dello stesso PCM se il marcatore v3 corrisponde al piano e al PCM, manca il risultato mirato e l’unico dato mancante è la fine dell’ultima parola. Lo script `scripts/tg/local-alex2-terminal.py` usa le copie locali verificate di Whisper Base e Tiny senza credenziali, suggerimenti testuali o download. Entrambi devono riconoscere le quattro parole precedenti e la stessa ultima parola, includerne l’inizio nativo nel proprio intervallo e confermare la fine acustica entro 20 ms. Occorre la quiete misurata sul PCM. Il controllo condiviso degli intervalli resta in Avatar Kit. Una mancata conferma mantiene il blocco e non autorizza una nuova sintesi o un altro invio ASR.

Nella prova locale i due intervalli sono 147,82–148,36 e 147,92–148,38 secondi. L’inizio nativo a 148,104 e la fine acustica a 148,370 lasciano 430 ms di quiete. Sono rimasti identici i 378 riferimenti nativi precedenti e l’intero PCM. Con le sigle e cinque stacchi, la ricostruzione locale conta 404 parole in 164,96 secondi. La provenienza del dato è `elevenlabs-native-characters+local-whisper-verified-tail`. La prova locale documenta la sincronizzazione, senza attestare una risposta API o una consegna al sito.

Il 15 dicembre alle 08:14:50 CET il lavoro originale è tornato in coda. La riserva delle 08:15 ha ripreso l'edizione dal copione e dalla registrazione conservati. Il controllo tecnico si è concluso alle 08:20:18. La [pagina del 15](https://daily.conclavia.me/edizioni/it/2026-12-15/) risulta pubblicata alle 08:21:35. Il controllo pubblico ha confermato i due video, l'audio, i sottotitoli e la corrispondenza tra le impronte del pacchetto e la ricevuta. Alle 08:23 il manifesto di consegna a Work riportava anche le quattro copertine e i due Short, senza elementi in attesa. La consegna del pacchetto non certifica l'uscita sui canali social.

## Misura locale del finale per le edizioni dal 16 dicembre 2026

Il Daily Italia automatico sul Mac richiede a `elevenLabsSpeechPcm` la misura della pausa per le nuove registrazioni da allineare. Se l'ultima parola supera il file, l'adattatore del Kit può restituire direttamente il tempo finale misurato sull'audio. In questi casi non occorre inviare il parlato a un trascrittore. La regola si applica anche a una sostituzione già autorizzata dalle verifiche esistenti. Non autorizza sostituzioni.

Restano obbligatori il testo esatto, la sequenza nativa valida, tutti i tempi precedenti e l'attacco dell'ultima parola. Lo sforamento deve riguardare al massimo gli ultimi due caratteri pronunciati ed essere entro 250 ms. Il Kit verifica l'attività vocale, la sua attenuazione e la pausa successiva. Le code riempite di zeri e i segnali senza pausa sufficiente tornano al percorso di verifica indipendente. La misura del confine acustico non è una trascrizione. La registrazione conserva tutti i campioni.

La fonte dei tempi è `elevenlabs-native-characters+pcm-end`. La ricevuta include il termine nativo, i limiti in campioni della pausa, la parola misurata e l'impronta del PCM. Il riuso verifica nuovamente la misura sull'audio. Le ricevute pregresse, i tentativi incerti e i percorsi manuali conservano la propria precedenza. Il controllo finale conserva i vincoli su testo, tempi, sottotitoli e identità dell'edizione.

### Prove offline del 15 dicembre

Il replay ha simulato un primo allineamento sulle risposte originali conservate. Le 78 registrazioni delle 20 edizioni dal 26 novembre al 15 dicembre includono più versioni della stessa edizione. Il Kit ha mantenuto i 31 allineamenti già validi e misurato i 47 finali fuori durata. In tutte le 78 prove le parole corrispondono al copione, il PCM e i tempi validi sono invariati. Le nove giornate con blocchi di allineamento sono tutte rappresentate.

Nelle 80 registrazioni precedenti, dal 30 ottobre al 25 novembre, 53 avevano tempi nativi validi, 25 sono state misurate e due sono rimaste nel percorso di verifica indipendente. Le ricevute di trascrizione già disponibili hanno risolto entrambi i casi, «permanente» e «Salute». La prima registrazione aveva una pausa troppo breve, la seconda una ripresa di attività di 60 ms.

L'adattatore ha rifiutato la correzione locale in 141 prove negative con audio troncato, assenza della parola o attività finale continua. Il misuratore ha rifiutato anche 3.255 simulazioni di taglio con riempimento digitale. La prova del 15 ha attraversato registrazione simulata, riuso, sigle, cinque stacchi, montaggio e WebVTT. L'audio montato, i tempi delle 404 parole e i 46 sottotitoli coincidono con quelli prodotti. Nessuna pubblicazione o richiesta a pagamento nel replay.

I test riutilizzabili sono `tests/native-terminal-pause.test.ts` nel Kit e `tests/tg/alex2-native-tail.test.ts` in Meeting. Le prove storiche locali e i programmi di riproduzione sono nella cartella privata `.daily-agent/asr-recovery-20261215/terminal-audit/`. Da Meeting si possono ripetere i controlli di montaggio e delle due ricevute con `node --conditions=react-server --import tsx .daily-agent/asr-recovery-20261215/replay-pcm.cjs` e con `legacy-tail-check.cjs` nella stessa directory.
