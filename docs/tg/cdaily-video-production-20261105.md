# CDaily — produzione video dal 5 novembre 2026

**Aggiornamento voce 7 novembre:** il writer restituisce `voice: {tone, pace}` oltre allo score visivo. È trasmesso ai take Alex 2 esistenti e incluso nell’hash; nessuna nuova chiamata o fase. Sigle/audio storici non rigenerati. Contratto e limiti: [direzione vocale canonica](cdaily-voice-direction.md).

> **Integrazione permanente del 6 novembre:** la [direzione vocale di Alex 2](cdaily-voice-direction.md) aggiunge il requisito di mood udibili, intensità espressiva e fraseggio naturale anche con `attention` costante. Non cambia la configurazione operativa di questa pagina: stesso audio per i due video, revisione finale e nessuna pubblicazione automatica. La direzione vocale è implementata; il beneficio percettivo resta da confermare sul confronto audio conservato, con i limiti di allineamento documentati; i master del 5 e del 6 restano intatti.

Decisione dell'utente del 4 novembre sera: adozione della preview approvata e
rimozione dell'OK umano intermedio sul testo, con revisione finale dei video.

## Configurazione effettiva

- Mac produttore, 06:45 Europe/Rome; calendario e servizi invariati.
- `productionMode: full`, `textReviewMode: ai`, piano e prodotto Mongo allineati.
- Writer/B GPT-6.1 Sol low; A GPT-5.4 low; preparazione e budget invariati.
- A/B obbligatori sullo stesso hash; bozza/checkpoint e recupero ordinari invariati.
- Una sola voce ElevenLabs Alex 2, riutilizzata da 16:9 e 9:16 locali a 50 fps.
- `TG_MEDIA_REVIEW_MODE=manual` e `TG_PUBLISH_ENABLED=false` nel produttore Mac:
  i file si fermano in `needs_review`, senza approvazione di distribuzione,
  upload al sito o pubblicazione automatica.
- Nessuna migrazione/approvazione delle edizioni già esistenti.

## Resa promossa

Sorgenti approvate da `baseline-presence-review/improved-100-190.mp4` e dalla
precedente prova dei cartelli, senza dipendenze produttive da harness o `.local`.
Implementazioni condivise solo in `conclavia-avatar-kit/src/features`:
`performance/choreography.ts`, `characters/robot/pose.ts`,
`formats/tg/promo-timeline.ts` e `formats/tg/promo-renderer.ts`.

Inquadrature mantenute ferme con stacchi sobri; zoom meno invasivo; piccoli
assestamenti sfalsati di occhi, sopracciglia, testa e spalle anche con mood
invariato. Visemi, bocca, battiti nativi e tempi della voce conservati.
Nessun sorriso o nuovo gesto semantico aggiunto. Motion ridotta invariata.

Il builder applicativo `daily-render-direction.ts` privilegia i confronti
espliciti e le percentuali con significato documentato. Conserva unità,
qualificazioni e provenienza; non forza cartelli su ogni notizia. La selezione
rimane conservativa: altre forme linguistiche possono non generare un inserto.
Il numero massimo di inserti e la distanza fra loro restano invariati.
Corretto anche l'ancoraggio di numeri nello stesso token di un'elisione
(esempio: “dell’84,45”): si usa il token che contiene il numero, non il successivo.
Sottotitoli impressi disattivati; asset, audio e prove originali conservati.

## Completamento media e ricevute — correzione del 5 novembre

Il completamento del rendering e l'ingresso nella revisione video usano
`auditIsBound` per entrambi i percorsi, automatico e manuale. Devono esserci
A/B completi e positivi sul medesimo testo e dossier, con prove valide ai
rispettivi istanti originali. Il tempo impiegato per generare gli MP4 non
trasforma da solo quel giudizio in una bocciatura. Non cambiano i timestamp.
Le nuove verifiche e l'approvazione di pubblicazione conservano invece i
controlli di attualità correnti; nessun rilascio automatico aggiunto.

Nei digest A/B soltanto `retrievedContext` assente, `undefined` e `null`
rappresentano la stessa assenza di contesto aggiuntivo. Il materiale persistito
non viene mutato. Contesti presenti, array vuoti, testi, date e fonti continuano
a produrre digest diversi quando cambiano. Nessuna migrazione dei job storici.

Regressione specifica: artefatti reali del job `6aec17ec3a80c1de325ac3be`,
replay solo in memoria dal pacchetto originale e attraverso `produceTg`.
La revisione video nel replay è esplicitamente NON eseguita, con un rapporto
negativo di test: dimostra il passaggio corretto ai media privati da revisionare,
non una nuova approvazione. Zero provider, voce o render aggiuntivi.
Rapporto privato: `.tg-artifacts/media-gate-fix-20261105/replay.json`.

## Verifiche

Regressioni offline su rig/camera, cartelli, fonti/clock, A/B e passaggio media;
check delle feature e identità condivisa nei due consumer; typecheck/lint;
build separate da quelle dei server attivi. Smoke test reale del renderer
produttivo nei due formati su due secondi sintetici, senza provider. Preflight
visivo con sorgenti produttive senza override, otto frame reali del 4 novembre.
Rapporti privati: `.tg-artifacts/production-promotion-20261104/`.

Non è stata eseguita un'altra edizione né generato nuovo audio. Questi controlli
non garantiscono l'esito giornalistico o la disponibilità dei provider domattina.
Il Mac deve rimanere acceso, alimentato e con sessione utente aperta.

## Rollback mirato, non attivato

Per ripristinare solo il gate testo, impostare `textReviewMode: manual` in
`config/tg/daily-agent.json`, poi `npm run daily:agent -- configure`.
Non modificare snapshot dei job esistenti o contatori.

Per la resa, il diff esatto e i file precedenti sono conservati in
`.tg-artifacts/production-promotion-20261104/`: applicare esclusivamente il
rollback dei relativi hunk, preservando altre modifiche e gli originali video.
Non usare un reset generale dei checkout. Il renderer viene ricompilato dal
sorgente canonico a ogni avvio media; non occorre reinstallare lo scheduler.
