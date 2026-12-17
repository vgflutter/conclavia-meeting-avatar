# Podcast: regia espressiva e prova sul lavoro con l’AI

La successiva [rifinitura visiva](cinematic-refine-20261210.md) aggiorna il file del lettore 3113 mantenendo identico l’audio. L’export e lo SHA descritti qui sono conservati in `deterministic-export-before-cinematic-refine/`; `latest-export.private.json` indica la versione corrente.

Richiesta dell’utente del 10 dicembre: rendere il podcast visivamente più coinvolgente, con mani, busto, volto, reazioni e cambi di tensione marcati, configurabili dalla GUI. Il renderer rimane canonico nel Kit; testo, cast, persistenza e istruzioni editoriali appartengono a Meeting. Daily e registri delle precedenti prove restano separati.

## Comportamento

La GUI offre i preset modificabili Conversazione, Confronto e Scintille. Ai controlli di mood, espressioni, ascolto e sovrapposizione si aggiungono Gesti di mani e corpo e Ritmo della regia automatica. Le nuove proprietà `gestureStrength` e `cameraEnergy` sono validate fra 0 e 1, salvate nella puntata e congelate nello snapshot di ogni sessione. Valori assenti o a 0,5 conservano il percorso precedente. Il preset non modifica le sessioni già iniziate.

Nel renderer editoriale un gesto ha preparazione, accento, mano di sostegno ritardata e ritorno all’appoggio. Obiezione a palmo verticale, domanda aperta, dubbio, sorpresa e rassicurazione hanno forme diverse; busto e testa seguono il gesto. Il nuovo percorso sopprime i vecchi scuotimenti rapidi periodici della testa. I polsi si alzano abbastanza da non sparire dietro la fascia dei sottotitoli e restano fuori dal volto. I drawer illustrati più semplici ricevono comunque il controllo scalare del gesto. Naso, lenti, barba e bocca conservano la correzione precedente.

La regia usa secondi del turno, evitando tagli a ogni reset del progresso di frase. I primi piani includono più busto; il due-campi mostra entrambi gli interlocutori e le relative targhe, il campo largo dà spazio ai passaggi più distesi. Inquadrature manuali restano autorevoli. L’overlap realmente udibile conserva due voci in campo e al massimo due sorgenti nel mixer. Nessun mood o movimento apre la bocca senza PCM, livello e visema validi. Il movimento ridotto disabilita gli accenti; pausa e seek rimangono deterministici.

L’audit nativo ha trovato e corretto due difetti reali: il drawer riselezionava autonomamente il secondo interlocutore invece di rispettare la coppia scelta dalla composizione, e la miniatura laterale copriva il volto destro nei due-campi fra i posti esterni. Ora gli attori principali derivano dalla composizione e la miniatura del terzo occupa lo spazio centrale libero. La regressione controlla le identità effettivamente inviate al drawer, oltre alla geometria del layout; entrambi i casi sono stati nuovamente renderizzati e ispezionati.

Il prompt classico conteneva un’istruzione incondizionata di moderazione che contraddiceva Marcati. Ora quella moderazione vale soltanto senza uno stile esplicito. Il dissenso esplicito è distinto dal dubbio; le reazioni dei personaggi virtuali possono mostrare obiezione, sorpresa o empatia quando il contenuto lo giustifica. Nessuna quota di rabbia, consenso o riconciliazione viene imposta.

## Prova privata

Nuova identità `ai-stipendio-showcase-20261210`, domanda: **Se un’AI fa il tuo lavoro, chi dovrebbe incassare lo stipendio?** Tre personaggi con prospettive legittime, tutti OpenAI `gpt-6.1-sol`; voci italiane esistenti ElevenLabs v4. Esempi sul tempo risparmiato dichiaratamente ipotetici, fonti primarie ILO/BCE/OCSE congelate e identificate per byte. Nessuna previsione certa né proposta presentata come diritto vigente.

Limiti separati: 36 richieste LLM, 450.000 token input e 60.000 output, quattro richieste riservate ai controlli finali; 18 invii TTS, 6.500 caratteri inviati e 6.500 crediti conservativi. Pianificazione entro $5. Nessun azzeramento dei contatori, retry automatico o riutilizzo di tentativi incerti. Le prove Bitcoin e OpenAI precedenti restano chiuse; perfezionare la grafica non richiede nuove voci.

Il primo dialogo autonomo ha prodotto 15 interventi e obiezioni sostanziali, ma una regia troppo composta: tutti gli ascoltatori erano annotati come attenzione. La verifica separa contenuto accettabile da resa espressiva insufficiente. Un singolo passaggio esplicito di direzione, contato come generazione e non nelle riserve finali, può reinterpretare soltanto mood e intensità delle frasi esistenti. Testo, interlocutori, intenti e fatti devono rimanere identici. Originale, richiesta, risposta e revisione vengono conservati con hash e ricevute; non si presenta la revisione come annotazione della prima generazione.

## Verifica e consegna

Il Kit dichiara il nuovo ingresso universale `@conclavia/avatar-kit/studio/gesture` e la sua proprietà nel manifest; nessuna copia nei consumer o dipendenza server nei contratti browser. Le prove comprendono gesti finiti e limiti geometrici, stili classici invariati, PCM/silenzi/M-B-P, copertura della camera, salvataggio e snapshot, prompt e player. Entrambi i consumer devono compilare su sorgente congelato, con provider disabilitati e configurazioni ripristinate byte per byte.

L’esportazione usa `StudioRenderer`, adapter di prodotto e mixer canonici con voci reali in cache. È un export offline deterministico, non una cattura browser o una misura della latenza live. Il tentativo di aprire la GUI tramite CUA ha restituito indisponibilità dell’host browser: non viene dichiarata una nuova prova interattiva dell’interfaccia.

## Risultato consegnato

Video locale: <http://localhost:3113/proof-video.mp4?v=showcase-20261210>. **1920×1080, 30 fps, H.264/AAC stereo, circa 152,04 s**, 15 interventi e 33 frasi con cue native. File privato `deterministic-export/conclavia-openai-mood-test.mp4`, SHA-256 `d76263810b17580b22f5fa94e4d0fe5a66301d6febda853c35b6301b578c8215`. Il nome del file è quello fisso del lettore privato storico; contenuto e manifest appartengono alla nuova puntata. HEAD 200, Range 206 e tutti i byte HTTP sono stati confrontati con il file. Nessuna pubblicazione o scrittura nel database.

Le tre obiezioni entrano a circa 33,75, 67,09 e 121,97 s, con 499,958 ms di sovrapposizione pianificata ciascuna. Dopo i guadagni e il ducking, entrambe le sorgenti superano RMS 0,003 per **340, 260 e 160 ms** rispettivamente, in finestre da 20 ms. È una misura di attività del segnale, non un giudizio umano sull’intelligibilità. Il mixer non supera due voci; picco 0,641105. Il WAV è ricostruibile da tutti i 15 PCM verificati e dai guadagni registrati con zero campioni differenti. AAC finale decodificato integralmente: correlazione 0,999944, scostamento zero campioni, picco 0,640375. Nessun taglio o time-stretch.

Consumo finale della nuova prova: **23 richieste LLM** (22 generazione, incluso il singolo passaggio di direzione, e una verifica finale), **80.132 token input / 11.268 output**; **15 TTS**, **3.210 caratteri inviati**, **1.412 crediti ElevenLabs confermati**, **151,52 s PCM**. Zero ricevute di addebito incerto e nessun retry. Da qui, grafica e export riusano soltanto la cache. Le ricevute sono `showcase-consumption.private.json`, `speech-reuse-verification.private.json`, `direction-root-acceptance.private.json`, `deterministic-export/verification.private.json` e `delivery-verification.private.json`.

Il sorgente diretto è `30fa9285a371f1561b7679e83ed6ad108331a5735bbc55f38352b69bd745d4e6`; gli originali e il controllo fattuale originario restano in `native-generation/`. La regia aggiunta è dichiarata e accettata come interpretazione artistica AI del medesimo testo, con dissenso sulle tre obiezioni concrete e riduzione dell’intensità nelle concessioni successive. Non viene presentata come rabbia spontanea della prima generazione.

Sul Kit finale `a0ee193d88db8ed2dccba20d3d8e40b72839c7c91df640ba863e46344f4abaf5` passano **324 test**, typecheck, controlli di feature/consumer, regressioni della camera, dei gesti e delle identità effettivamente dipinte. Meeting: 89 test player/motore/sicurezza, 55 controlli impostazioni/provider/frame, dieci verifiche di prompt/performance, ESLint mirato. Onboarding: 82 test e ESLint. Entrambe le build `.next-build-podcast-showcase-coverage-20261210` passano con provider disabilitati e configurazioni ripristinate byte per byte, senza modificare i server attivi. Meeting conserva tre warning non bloccanti di tracing su artefatti Telegram preesistenti; Onboarding nessuno. Prove in `.local/podcast-showcase-20261210/coverage` nei due consumer.

L’audit nativo copre 36 combinazioni di cast/formato/layout/inquadratura, più il nuovo controllo dei due difetti di sovrapposizione. Sono stati ispezionati anche i fotogrammi di dissenso/distensione della nuova puntata e due fotogrammi estratti dal MP4 codificato. I quattro test del lettore privato verificano cap storico, nuovo limite esplicito fino a 18 turni, identità del dialogo/PCM, blocco delle API reali e consegna del solo MP4 fisso.
