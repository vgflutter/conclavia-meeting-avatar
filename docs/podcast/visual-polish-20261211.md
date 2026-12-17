# Podcast e Daily: rifinitura visiva dell'11 dicembre

Nuova revisione esclusivamente visiva richiesta dall'utente. Podcast e Daily conservano le rispettive identità: conversazione illustrata ed espressiva per il primo, presentazione informativa di Alex per il secondo. Tutta l'implementazione riutilizzabile resta nel Kit canonico; il consumer decide l'attivazione del Daily.

## Podcast

I mood marcati distinguono maggiormente sopracciglia, occhi e guance. Il controllo della bocca resta ai visemi e al PCM: una pausa o una chiusura M/B/P non viene trasformata in parlato dall'espressione. La luce morbida rimane all'interno del viso e della giacca, senza aggiungere contorni sovrapposti.

La palma si raccorda al polso dal tallone della mano, con pollice distinto. Le dita a riposo sono più raccolte; il gesto attivo mantiene la forma prevista dalla regia. Un'ombra contenuta accompagna soltanto l'appoggio vicino al tavolo. Il clock di programma e le sovrapposizioni già misurate sono conservati.

È stata riesportata tutta la puntata privata `ai-stipendio-showcase-20261210`: 1920×1080, 30 fps, **152,066667 s**, 19.983.518 byte. SHA-256 `f49b9a1be83b32e3827c6337c4c6536bfdb48e93d9136682ded439c94598f114`. Il lettore <http://localhost:3113/proof-video.mp4?v=visual-polish-20261211> restituisce esattamente quei byte.

Il WAV, il VTT, la timeline e tutto l'AAC decodificato sono identici alla versione consegnata precedente. Nove input/ricevute congelati e tutti i quindici PCM/NDJSON sono stati ricontrollati. Nessuna chiamata OpenAI, TTS o ASR; budget e consumi precedenti invariati. È un export deterministico delle voci reali già in cache, non una nuova cattura browser o una nuova prova di latenza live.

Il precedente video resta in `deterministic-export-before-visual-polish-20261211`; l'archivio completo è in `visual-polish-before-20261211`. Render originale e prove restano in `visual-polish-20261211-export`, compresa `visual-polish-verification.private.json`. `latest-export.private.json` e `delivery-visual-polish-20261211.private.json` identificano la consegna corrente. Fotogrammi codificati di obiezione, overlap e distensione sono stati ispezionati.

## Daily

Il percorso effettivo è `daily-render-surface.ts` → `TgPromoRenderer` del Kit. Il Daily dell'11 dicembre usa lo studio in piedi `cdaily-studio-v1`; lo studio seduto del 22 novembre è una revisione distinta, non il default corrente. Il prototipo privato `portrait-motion-preview` non è stato modificato o presentato come renderer produttivo.

La nuova opzione condivisa `presentation: 'broadcast'` rende più raccolta l'inquadratura del conduttore, usa meglio lo spazio verticale e mantiene un contesto leggibile nei tratti senza cartello. Titolo e fonte hanno regioni dedicate. La verifica visiva ha corretto prima della consegna sia il bordo inferiore del busto sia il taglio delle dita nei primi fotogrammi del cartello.

`dailyProductionRenderOptions` attiva l'opzione per le edizioni italiane `cdaily-v1` dal **12 dicembre 2026**. I vecchi manifest e Ma quindi? mantengono la selezione precedente. Voce, tempi, identità di Alex, sigle approvate, cache e politica di pubblicazione restano quelli del prodotto. La puntata già pubblicata dell'11 dicembre non è stata sostituita.

Le prove private usano il manifest, le parole e la traccia originali dell'11 dicembre, con opzione visiva esplicita. La directory `.local/video-polish-20261211` conserva confronti separati per cartelli e campo del conduttore. I cinque file originali — due MP4, MP3, VTT e manifest — corrispondono ancora agli hash registrati prima di questo intervento (`daily-original-media-unchanged.private.json`). Nessuna scrittura nel database o pubblicazione effettuata dalle prove.

Confronto consegnato: <http://localhost:3124/>. Il lettore consente Prima/Nuovo e Orizzontale/Verticale sul medesimo estratto di 20 secondi (48–68 s). Il nuovo MP4 orizzontale ha SHA-256 `c82100ab78d3d20b94e55bd6d0bc57cd200fb79041ee51a3bf5ceb83039e4ac9`; quello verticale `bb28ee28d3c87d91c5dbd6500b677a06b36256321a4b03c0feb0cba8610ab24e`. Entrambi sono serviti byte per byte dal file verificato, con riproduzione HTTP Range positiva. Ricevute `daily-verification.private.json`, `daily-player.private.json` e `delivery-http.private.json` nella directory della prova.

Il controllo dei quattro clip aggiornati (due estratti × due formati) copre **4.000 fotogrammi**, senza tagli di testa o mani. Tutti gli otto titoli sono stati controllati in entrambi i formati, senza overflow o sovrapposizione alla testa. Gli AAC completi dei confronti sono identici e l'estratto PCM coincide con i campioni originali. La prova riguarda questi intervalli e questi input, senza presentarla come una nuova verifica editoriale o un render completo della puntata.

## Verifiche comuni

La suite completa del Kit passa 337 test; le correzioni finali dei margini sono state ricontrollate nei test specifici. Typecheck, `check:features` e `check:consumers` positivi. Meeting: 91 test player/motore/sicurezza, 27 frame/registrazione/settings e cinque controlli del profilo Daily. Onboarding: 82 unit test, lint e typecheck positivi.

Le build isolate di entrambi i consumer conservano configurazioni e build attive, disabilitano provider e worker e registrano il fingerprint del Kit prima e dopo. Le prime build sono conservate come prova intermedia; le ricevute finali usano `.local/video-polish-20261211-final`. Meeting mantiene due warning storici di tracing di vecchi artefatti Daily; nessuna nuova dipendenza o copia di renderer nei consumer.

Entrambe le build finali `.next-build-video-polish-20261211-final` passano sul Kit `9754e4d203a0549ca3f459574b99a87e233b6eec9865200e0b7385593d448ce0`, invariato prima e dopo. Configurazioni ripristinate byte per byte. La suite completa da 337 test è stata eseguita anche dopo l'ultima correzione della geometria. Riepilogo finale: `.local/video-polish-20261211-final/consumer-build-summary.private.json`.
