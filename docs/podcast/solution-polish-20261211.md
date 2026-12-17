# Revisione completa del flusso podcast — 11 dicembre 2026

Questa revisione riguarda il percorso della GUI dalla preparazione alla ricerca
e alla registrazione. Non avvia nuovi dialoghi o TTS a pagamento, non modifica
il database effettivo e non riapre budget, ricevute incerte o media storici.

## Editor e dossier

Se il caricamento di una puntata salvata fallisce, l'editor mostra un errore con
**Riprova caricamento**. Il modulo predefinito non è più disponibile per un
salvataggio sull'ID non caricato; anche il gestore del salvataggio verifica
esplicitamente l'ID caricato.

**Aggiorna stato** sospende la disponibilità del dossier durante il GET. Un
errore espone **Riprova verifica**, che esegue solo un GET. Il dossier rimane
consultabile ma non viene dichiarato pronto finché non è verificato. La
scadenza locale riusa il TTL canonico di sei ore, con controllo anche al ritorno
nella scheda; non avvia ricerche automatiche. Il server continua a controllare
validità e corrispondenza quando viene creata una nuova sessione.

## Ricerca prima dell'invio

Il payload del provider viene costruito esplicitamente dai sei campi pertinenti
del tema: titolo, argomento, domanda centrale, contesto, istruzioni editoriali e
lingua, più impostazioni e data della ricerca. Non serializza l'intero
`TalkResponse`, i personaggi, gli obiettivi privati, le voci o il vecchio dossier.
Un test con oltre 80 KB di dati non pertinenti verifica la proiezione.

Dopo aver persistito il tentativo, il worker rivalida proprietario, domanda,
configurazione e tempo residuo prima di inviare. La lease deve coprire l'intero
timeout già previsto di 180 secondi; non viene estesa implicitamente. Se il
contesto cambia prima dell'invio, il tentativo fallisce senza una chiamata e
permette un retry esplicito. Se la lease è già scaduta, l'incertezza rimane
protetta. Un worker superato non avvia una richiesta per il nuovo proprietario.
Modifiche al solo cast o modello non invalidano il dossier del medesimo tema.

## Registrazione

Il pulsante mostra **Chiusura video…** mentre il browser prepara l'ultimo chunk.
La chiusura attende al massimo dieci secondi. Errori di `MediaRecorder.stop`,
assenza dell'evento finale e file vuoto producono un errore azionabile, con
rilascio di tracce, timer e ramo di cattura; l'ascolto mantiene il suo mix.
L'ultimo chunk rimane incluso quando la chiusura riesce. Eventi tardivi non
consegnano un file incompleto dopo un errore.

L'ultimo video completato rimane disponibile fino al successo della cattura
successiva. La sostituzione/rimozione della scena ferma e finalizza la cattura
attuale, mostrando un avviso; un avvio audio asincrono ricontrolla anche che la
scena iniziale sia ancora quella corrente. I limiti originali di 20 minuti e
500 MB rimangono invariati. Non vengono aperti microfono o provider.

## Renderer condiviso

Il Kit canonico riusa un solo buffer di fondale per stile, ridisegnandolo quando
cambia l'intestazione e liberandolo esplicitamente al dispose. Un redraw
interrotto non può essere servito come contenuto valido dalla cache. I
sottotitoli classici e verticali usano il wrapping condiviso, spezzando token
lunghi e mantenendo tutti i caratteri entro i margini. Asset e attribuzioni
rimangono quelli canonici.

## Prove

- Kit: 349 test, typecheck, `check:features` e `check:consumers` positivi.
- Meeting: 105 test engine/sicurezza/player e 97 test TypeScript podcast
  positivi; lint mirato e controllo diff positivi.
- Tre prove GUI con tutte le API in fixture: caricamento fallito senza modulo o
  PATCH, verifica GET lenta/fallita con retry GET-only, scadenza del dossier senza
  richieste automatiche. Screenshot in `.local/podcast-gui-recovery-20261211/`.
- Chrome sintetico del renderer: 24 intestazioni usano un buffer; due stili
  usano due buffer, entrambi azzerati al dispose. Caption complete su sei righe
  portrait e quattro landscape. Non è una misura della RAM hardware. Ricevuta
  nel Kit `.local/studio-renderer-browser-20261211/verification.private.json`.
- Chrome reale offline sul registratore: canvas e tono sintetici, VP9+Opus,
  217.144 byte; ultimo chunk presente e 2,4 secondi di audio decodificato. Stop,
  errore simulato e dispose chiudono le tracce conservando il mix audio. Zero
  rete o microfono; non è una puntata/TTS o una cattura dell'app GUI. Artefatti
  `.local/podcast-solution-20261211/recording-browser/`.

Build finali Meeting e Onboarding positive su
`.next-build-podcast-solution-20261211`, configurazioni ripristinate byte per
byte e Kit identico prima/dopo:
`bcf8e5deea04fe693b6b8917002639ce21867690fc787868a3ff224cbdce5753`.
Onboarding senza warning; Meeting conserva due warning di tracing per artefatti
Daily storici mancanti. Ricevuta complessiva
`.local/podcast-solution-20261211/consumer-build-summary.private.json`.

Durante una ripetizione browser è comparso l'errore runtime Next «Manifest file
is empty» prima dell'idratazione. Dopo la conclusione delle build la prova
editor è passata in due secondi, senza modificare o riavviare il server. Non
attribuire quella navigazione alla logica di caricamento corretta in questa
revisione; completare le verifiche GUI a build concluse.

Controllo finale dopo le build: editor recovery positivo in due secondi; pagina
`/podcast/new?template=bitcoin` su 3107 HTTP 200, idratazione verificata e nessun
errore JS o Runtime Error. Passaggio 3→2→3 mantiene Carbon. Tutte le API della
prova sono fixture e non ci sono mutazioni. Ricevuta
`.local/podcast-gui-recovery-20261211/page-readonly.json`.

La chiave Anthropic risulta ancora assente alla verifica riservata: nessuna
nuova conversazione reale a tre è attestata da questi test.
