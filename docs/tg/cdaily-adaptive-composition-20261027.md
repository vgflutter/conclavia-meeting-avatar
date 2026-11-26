# CDaily — composizione adattiva, 27 ottobre 2026

> **Aggiornamento successivo:** la review finale delegata dall’utente ha
> collegato il profilo al produttore ordinario del Mac e corretto la selezione
> dei numeri dei cartelli. Questo documento conserva le misure della preview;
> lo stato operativo corrente è nella [review finale](cdaily-final-av-review-20261027.md).

**Stato:** due preview private pronte per la review dell’utente. La Combinata precedente è la base espressamente approvata; questa rifinitura della sola regia attende il suo giudizio. Nessun rendering completo o pubblicazione.

## Preview e confronto

Intervallo storico identico **220,98–262,98 s**, durata 42,00 s, 50 fps:

- [Landscape — 42 s](/Users/vins/work/conclavia-meeting-avatar/.tg-artifacts/rehearsals/2026-10-27/alex2-r26-historical/adaptive-preview/landscape.mp4)
- [Portrait — 42 s](/Users/vins/work/conclavia-meeting-avatar/.tg-artifacts/rehearsals/2026-10-27/alex2-r26-historical/adaptive-preview/portrait.mp4)

[Combinata precedente](/Users/vins/work/conclavia-meeting-avatar/.tg-artifacts/rehearsals/2026-10-27/alex2-r26-historical/integrated-preview/combinata.mp4) conservata e verificata tramite hash. Il test riguarda il copione del 27 ottobre, revisione 26, SHA-256 `18b70b70c1a7e121bf8fc3df89611f5e59d9eaec071538a53365541f28e586a0`.

- Senza titolo o cartelli, Alex passa al centro con un ingrandimento massimo del **5,5%**; il precedente ravvicinato era del 18%. Nella finestra silenziosa a destra fra 229 e 234 s, la distanza media del volto dal centro dello schermo scende da **390.0 a 13.4 px**. È una misura di equilibrio della composizione, non di naturalezza del volto.
- All’arrivo dei cartelli torna la composizione affiancata. Rampe minimum-jerk di 2,2 s con tenute stabili. Le due schede ravvicinate mantengono la stessa inquadratura durante la pausa di 0,4 s; nessun movimento aggiuntivo nel breve vuoto. Il ritorno conclusivo anticipa il titolo della notizia seguente, fuori dal segmento di prova.
- Lo studio rimane a pieno quadro con parallasse moderata; bordo del banco continuo. Logo, dati ed etichetta storica rimangono sul piano dello schermo.
- Schede più compatte: **83,7 anni / Speranza di vita** e **9,6% / Italiani che rinunciano a visite ed esami**. Fonte **Quotidiano Sanità**, conservata in entrambe. I fatti completi originali, source ID, URL e ancoraggi 239,02 / 245,26 s restano nel piano; le etichette brevi sono preparate esplicitamente per questa preview e non da un nuovo riassuntore automatico. Cause e contesto completi rimangono nel parlato invariato.
- Nel portrait Alex mantiene la composizione centrata e la scala originale. Titolo iniziale e cartelli occupano la fascia superiore senza coprire viso o mani. Nessun ritaglio dal landscape.

## Implementazione circoscritta

Nel kit canonico: `src/features/formats/tg/promo-timeline.ts`, `promo-renderer.ts`, `tests/promo-timeline.test.ts`, documentazione della feature esistente. L’API `/formats/tg` accetta `composition: adaptive` e `TgPromoInsert.displayText`, preservando `text` integrale. Nessuna nuova dipendenza.

Nel consumer: `src/lib/tg/daily-render-sequence.ts` accetta `direction: adaptive` e `cardLabels` legate al testo esatto dei fatti. Regia applicata soltanto su richiesta esplicita. La regia legacy e `semantic` rimangono compatibili; non è stato cambiato l’entrypoint editoriale, il renderer ordinario configurato, il corpo, il volto, il generatore di gesture, la voce o il labiale. Aggiornato il relativo test e il riferimento nella guida.

## Verifiche e tempi reali

- Due MP4 decodificati integralmente: landscape 1920×1080, portrait 1080×1920, 2.100 frame ciascuno. Audio AAC identico alla Combinata approvata, hash `d43ac521cf08a793873da34596f1a6a84292c0df51ac4cfeeabe5867502323e2`.
- Copione, timestamp nativi, WAV, ricevuta storica, fonte congelata, Combinata precedente e file del motore di movimenti invariati tramite hash.
- Su 2.100 frame, **l’intera posa di Alex, incluso viso e labiale, è identica alla Combinata approvata**. Cambia soltanto la proiezione della regia. Nessuna riprogrammazione delle gesture.
- Nei 4.200 campioni dei due formati: zero overflow, zero intersezioni testo–testa/mani, zero box testa/mani fuori quadro. Margine minimo delle mani dal fondo: **85.3 px landscape**, **310.4 px portrait**.
- Etichetta storica verificata sui pixel decodificati a 0 / 21 / 41,98 s in entrambi i formati, confrontando i glifi con la prova visiva precedente: **100%** dei pixel interni attesi. Gate di pubblicazione storica conservati e cinque regressioni dedicate passate.
- Build Meeting e Onboarding passate con directory separate; check features/consumer, typecheck del kit, lint mirato del consumer e identità visiva (17 asset/impostazioni) positivi.
- Regressioni offline: timeline/gestualità 13/13; playback e labiale 12/12; consumer render-direction 4/4; Alex 2/gate storici 11/11: **40 test passati**, nessuna chiamata reale ai provider.
- Tempi dei soli nuovi render: **45.69 s landscape**, **45.64 s portrait**. Harness completo con decodifica/hash: **97.19 s**. Preflight di fotogrammi e revisione successiva esclusi da questo tempo. Zero consumi ElevenLabs/OpenAI.

## Valutazione visiva e limiti

La composizione centrale elimina il forte sbilanciamento della precedente Combinata nei passaggi senza supporti. I cartelli sono leggibili con un colpo d’occhio e la fonte rimane distinta dalla spiegazione. Nei fotogrammi decodificati di ingresso/tenuta/uscita non ho rilevato tagli o artefatti materiali; le rampe sono continue e terminano con tenute immobili. L’impressione di un lento spostamento laterale nel passaggio al centro resta da valutare riproducendo il video: non equivale a una nuova gestualità di Alex.

Il volto e il busto restano quelli della base approvata, compresi i limiti già discussi. Il solo segmento Bes non valida ogni notizia o ogni altro gesto del Daily. Il portrait conserva il banco e lo spazio inferiore della grafica esistente. Le etichette brevi delle prossime schede dovranno essere fornite e verificate insieme alla regia; questa prova non abilita una riscrittura automatica dei fatti.

Dati completi e harness nelle directory private `adaptive-preview/report.json`, `integrity-report.json`, `visual-checks.json`, `render.mjs`, `check-integrity.ts`. Confronto fotografico a parità di tempo: `adaptive-preview/old-new.png` (prima a sinistra, dopo a destra; righe 11,02 e 26,02 s). Fotogrammi della rampa: `adaptive-preview/transition.png`.

**Arresto dopo consegna delle due preview. Nessun avvio del master completo.**
