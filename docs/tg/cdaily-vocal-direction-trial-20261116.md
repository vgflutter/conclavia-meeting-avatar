# Alex — regia vocale e confronto privato del 16 novembre

> **Documento storico della candidata v1.** Dopo il successivo feedback dell’utente è stata integrata la regia più collegata v2, per le edizioni dal17. La decisione corrente è nel [rapporto di rilascio](cdaily-connected-voice-rollout-20261116.md); prove e consumi di questa prima candidata restano intatti.

Esito: **candidata implementata e provata, NON attivata nella produzione**. Il confronto contiene differenze acustiche misurabili, ma non dimostra ancora un miglioramento percettivo generale. In questa sessione non è disponibile una capacità di ascolto critico dell’audio: nessun giudizio di naturalezza viene inventato a partire dai soli numeri. I file sono pronti per il confronto umano. Nessuna ulteriore sintesi programmata.

## Causa e confini della diagnosi

La verifica precedente è in `cdaily-mood-rhythm-audit-20261116.md`: trasporto e sincronizzazione corretti, nessuna nuova lentezza globale. Nel corpo:17segmenti,14explain; measured occupa54,6% del tempo. Il campo intent descrive la funzione comunicativa del paragrafo e governa anche i gesti; explain è una categoria ampia, non un errore di allineamento o una conversione automatica degli altri intent. È assegnato nello score dalla generazione già esistente; il validatore lo conserva. Non si aggiunge un classificatore né si ritocca il writer.

Nel percorso con `voice` esplicita, `alex2AudioTags` usa tono e pace; fra le intenzioni distingue esplicitamente contrast. Il confine di servizio forza una nuova applicazione, ma non distingue acusticamente attacco e spiegazione a parità di altri valori. `measured` diventa sempre «slightly slower, clear diction». Serious diventa gentle anche fuori da passaggi empatici; l’intensità visiva alta produce clear emphasis sull’intero paragrafo. Sono cause concrete di una direzione poco differenziata; il loro peso percettivo rispetto alla risposta stocastica TTS non è isolabile da una sola coppia.

I mood visivi non sono sette/otto effetti audio garantiti: nei nuovi score la voce è indipendente. I sette toni e i tre ritmi arrivano davvero a ElevenLabs come audio tag, non come preset numerici. Le medie observed di measured/flowing/brisk su testi differenti non dimostrano efficacia o inefficacia causale dei singoli tag.

## Unica correzione candidata, fuori dal percorso produttivo

`src/lib/tg/vocal-direction.ts`, funzione `newsroomAudioTags`:

- Distingue l’attacco dalla continuazione usando i confini di notizia già disponibili; attacco diretto, composto per empatia/incertezza.
- Measured richiede chiarezza e misura senza imporre rallentamento; flowing mantiene la connessione; brisk chiede precisione e agilità.
- Serious è composto; gentle resta per l’empatia. Contrasto ed enfasi semantica restano espliciti. Non deriva più un accento vocale continuo dalla sola intensità del volto.
- Non introduce quote, regole per argomento o nuovi metadati obbligatori. Sigle e score storici senza voice conservano la policy corrente. Nessuna modifica a testo, punteggiatura, mood, writer, A/B, modelli, impostazioni, numero di chiamate ordinarie, labiale o caption engine.

Il modulo non è importato da `recordAlex2Passages`: la produzione usa ancora `alex2AudioTags`. Nessun flag ambientale o scheduler modificato.

## Prova reale e consumi

Directory privata: `.tg-artifacts/voice-direction-20261116/`. Testo integrale del primo take connesso del16: data, Ucraina, Hormuz, Gaza;338parole. Stessa voce Alex2, modello eleven_v4, impostazioni senza override, testo esatto, contesti precedente/successivo identici. Originale dalla cache approvata, una sola nuova sintesi B. Gruppi e selezione delle notizie invariati. Nessun nuovo writer/LLM/A/B.

Piano registrato prima dell’invio: massimo3000crediti ElevenLabs, una richiesta, nessun retry; eventuale sola ASR ordinaria entro riserva$0,024. Effettivo: **1 richiesta ElevenLabs HTTP200, 2717caratteri inviati inclusi i tag, character-cost1195crediti**, request-id649TeyVkkWkiTbMEA9oo. **0 ASR,0 chiamate OpenAI**. Nessuna conversione arbitraria dei crediti in euro/dollari: importo monetario non disponibile nella ricevuta. Il primo avvio locale è stato impedito dalla risoluzione DNS del sandbox prima dell’invio, con marker conservato separatamente; non è un retry di una richiesta arrivata al provider.

Risposta, PCM, timestamp nativi, richiesta senza credenziali, piano, marker, ricevuta e hash sono conservati. Tutte le338parole verificate sul testo originale dal trasporto canonico e dai controlli esistenti, nessuna stima di tempi/ASR sostitutiva.

| Misura sul medesimo contenuto | Attuale A | Candidata B |
|---|---:|---:|
|Take connesso completo|138,72s|139,04s|
|Attacco Ucraina,52parole|20,120s|19,944s|
|Attacco, parole/minuto|155,07|156,44|
|Attacco, intervalli quieti ≥120ms|5 /2,36s|5 /2,22s|
|Attacco, F0 indicativa P10–P90|108–174Hz|105–190Hz|
|Precisazione Hormuz,47parole|18,163s|18,126s|
|Precisazione, intervalli quieti ≥120ms|5 /2,12s|4 /1,82s|
|Precisazione, F0 indicativa P10–P90|100–167Hz|100–170Hz|

F0: autocorrelazione offline80ms, passo20ms,80–296Hz, correlazione>0,75; intervalli quieti:RMS<0,01 suPCM mono. Misure indicative, sensibili al metodo, non una certificazione di intonazione piacevole o intelligibilità. Il take B non è globalmente più veloce; le differenze locali non consentono di attribuire un effetto affidabile a ciascuno dei21accoppiamenti tono/ritmo. Una coppia stocastica non prova la riproducibilità acustica generale. La logica di regia invece è deterministica e testata su testi e combinazioni differenti.

## Mini video e1,01×

`mini-confronto.mp4`: **60,32s,1920×1080,50fps**, tre passaggi dello stesso attacco, etichettati:

- A, attuale:0–20,28s, estratto dal video pubblicato.
- B, nuova regia:20,28–40,40s, nuovo render privato con avatar e motore canonici.
- C, B a1,01×:40,40–60,32s, soltanto riferimento privato.

Sono inclusi sottotitoli selezionabili nel MP4 e un VTT esterno. B è ricostruito sui nuovi anchor, non sostituito sotto il labiale originale. In C audio, video e sottotitoli sono scalati insieme dello stesso fattore. Nessun cambio di velocità in produzione. Il parametro speed non è supportato da eleven_v4 secondo la [referenza ufficiale specifica](https://github.com/elevenlabs/skills/blob/main/text-to-speech/references/voice-settings.md);1,01× qui è dichiaratamente un confronto di postproduzione richiesto dall’utente. Il solo1% risparmierebbe circa3,60s sull’intero master363,90s: non risolve da solo l’uniformità.

Due coppie MP3 senza normalizzazioni aggiuntive: `attacco-attuale/nuova-regia.mp3` e `incertezza-attuale/nuova-regia.mp3`. Modificata soltanto la direzione nei tag. L’esito non viene dichiarato migliore all’ascolto senza una reale valutazione percettiva.

## Controlli e preservazione

Timeline e sottotitoli dei due assemblaggi privati passano `captionsVtt` e `inspectCaptionText`: testo completo,376anchor ciascuno comprese sigle di contesto,47caption, massimo2righe/42caratteri. Lip sync generato da `assembleAlex2Take`/`buildWordAnchoredLipSync` sul rispettivo PCM e sui tempi nativi. Renderer canonico,1006frame nuovi, nessun errore browser; fotogramma B ispezionato. Mini video:60,320s video/60,305s audio, differenza15ms, entro un frame50fps. Queste verifiche tecniche non sostituiscono l’ispezione percettiva del labiale durante la riproduzione.

`verification.json` conferma hash originali intatti per copione, MP3, landscape, portrait e VTT pubblicati; configurazione uguale a quella approvata. Nessuna scrittura al database, ai job, al sito o allo scheduler. Nessuna approvazione/pubblicazione. **50 test pertinenti superati**, typecheck e lint positivi, log registrati accanto agli artefatti; nessun provider a pagamento nei test.

**Decisione:** regia candidata disponibile e tecnicamente valida, produzione invariata. Per attivarla manca una conferma percettiva del beneficio, non un altro ciclo generico di prompt o un nuovo TG. Nessun allentamento dei controlli, parametro speed non supportato o accelerazione automatica viene introdotto per simulare il successo.
