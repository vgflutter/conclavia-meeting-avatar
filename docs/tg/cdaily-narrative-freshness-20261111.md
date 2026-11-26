# Narrazione e aggiornamenti — 11 novembre 2026

Intervento richiesto dopo l'edizione delle 06:45. Il job operativo
`6af400fd3a80c1de325ac69b` e i suoi media restano invariati.

## Modifica produttiva minima

In `narrative-revision.ts` è sostituito il paragrafo sulla resa narrativa,
senza un nuovo blocco: fatto nuovo in apertura, significato attraverso
conseguenze/confronti già documentati e presenti nella bozza, termini spiegati
con parole comprensibili, meno incisi e successioni di testate. Restano
attribuzioni necessarie, grado e perimetro dell'incertezza: un limite della
verifica non diventa un'affermazione che qualcosa non esiste.

Editing selettivo e sintesi editoriale mantengono le istruzioni già approvate.
Nessun obiettivo di frasi corte o quota di testo modificato; 5:30–6:00 è sempre
indicativo. Writer, modello, schema, regia, sigle, conservazione della bozza,
fallback e A/B invariati. Una sola chiamata narrativa già esistente.
Il paragrafo sostituito porta il prompt da 2.783 a 3.019 caratteri (+236),
senza una seconda lista di istruzioni. La funzione writer e la corroborazione
sono byte-identiche alle copie conservate prima dell'intervento.

Verificato anche il LaunchAgent caricato: working directory di questo checkout,
Node 22.21.1 con `--import tsx`, `scripts/tg/mac-agent.mjs tick`, intervallo 60 s.
Ogni nuova esecuzione legge questi sorgenti; nessuna build Next, distribuzione
remota o riavvio del timer è necessario per le due modifiche editoriali.

## Diagnosi della stima sulle bollette

I metadati pubblici WordPress di Codacons riportano:

- prima simulazione 27–37 euro: pubblicazione **10 novembre 08:44:33 CET**;
  modifica del documento alle 16:45:21, che non è una nuova pubblicazione;
- nuova simulazione 14–19 euro: pubblicazione **10 novembre 16:43:46 CET**.

Il secondo comunicato spiega esplicitamente di aggiornare le simulazioni del
mattino sulla base di nuovi dati. Sono stime condizionate ai consumi e alle
ipotesi indicate, non risparmi già misurati nelle fatture. L'ora della modifica
della vecchia pagina non la rende automaticamente la stima più recente.

Fonti: [prima simulazione](https://codacons.it/decreto-bollette-simulazioni-codacons-risparmio-medio-tra-27-e-37-euro-annui-a-utenza-ma-su-misura-ancora-troppe-incognite/),
[aggiornamento](https://codacons.it/decreto-bollette-codacons-con-nuove-stime-del-governo-risparmio-si-dimezza/).
Metadati e pagina acquisita sono negli artefatti della verifica.

La raccolta del mattino aveva già un titolo ANSA aggiornato con 7–23 euro,
datato 10 novembre 20:20:46 CET, sullo stesso URL usato da un precedente
aggiornamento Pichetto. Il dossier live delle 06:49 dell'11 novembre cita invece
quella pagina con pubblicazione 09:29 del 10 e si concentra sulla stima del
mattino 27–37. La proposta di selezione segnala stime discordanti; la ricerca
non scioglie la cronologia né acquisisce la revisione Codacons. Writer e
revisione riproducono questa lacuna; non è una cifra persa dalla revisione.

La correzione interessa soltanto il punto 2 della richiesta di **ricerca
iniziale** in `retrieveAuditEvidence`: entro le stesse tre azioni, priorità a
successive revisioni dell'emittente originale, confronto fra versioni dello
stesso URL e distinzione fra aggiornamenti dello stesso dato e calcoli di altre
fonti o con ipotesi differenti. Richiede condizioni e cronologia documentate;
orari mancanti restano mancanti. Non sostituisce automaticamente i numeri con
quelli della pagina recuperata più tardi. Nessuna eccezione per una notizia o
modifica al selettore, alle sorgenti, all'HTTP o alla corroborazione.

Il catalogo dei domini di ricerca resta quello esistente: Codacons e Le Monde
non sono direttamente abilitati per la pipeline. La verifica diagnostica ha
consultato le pagine indicate dall'utente; questo non ne inserisce il contenuto
nel dossier della nuova run. La ricerca produttiva può verificarne gli sviluppi
tramite le fonti ammesse, senza certificare una fonte non consultata.

## Israele

Il testo delle 06:45 distingue già sostegno a Matan Kahana per la presidenza
parlamentare e coalizione di governo. ANSA del 10 novembre, ore 14:45, riferisce
la richiesta firmata da oltre 61 eletti per anticipare il voto sulla presidenza:
non è una fiducia al governo. Le Monde dell'11 novembre, pubblicato alle 05:53
e aggiornato alle 06:06 di Parigi, descrive iniziative legislative possibili
prima della formazione del governo e il voto previsto sul presidente.
Nessuna coalizione governativa viene dedotta da questi accordi parlamentari.

## Validazione tecnica

28 test mirati narrativi/ricerca e 25 test mirati media/recupero positivi;
typecheck positivo; lint senza errori e un avviso
preesistente (`TgJob` inutilizzato in `workflow-stop-review.test.ts`).
Regressione TG finale: **811 test, 741 positivi, 32 fallimenti, 38 esclusi**.
Confronto con la baseline conservata del 10 novembre: stessi 32 fallimenti,
nessuna nuova regressione. Aggiornata l'aspettativa del test di ricerca sulle
priorità; la query di verifica A resta byte per byte quella precedente e le
ricevute valide continuano a essere riusate. Identità video: 17 asset/impostazioni
approvati corrispondenti, verifica offline.

## Nuova esecuzione indipendente

Avvio reale **11 novembre 08:35:22 CET**, ID
`efb9484b24e0748989489152`, tramite `runProductionJob` e le porte media
ordinarie. Non usa la riscrittura di una scaletta storica né il workshop legacy.
Il profilo produttivo letto dal DB ha `full` / `textReviewMode: ai`;
la copia privata conserva tale gate e usa la finestra straordinaria same-day
già prevista da `rehearsalProduct`, senza modificare lo scheduler reale.
`manualMediaReview: true`, `TG_PUBLISH_ENABLED=false`; nessuna porta di
pubblicazione o comando di scrittura al database. ID casuale distinto, history
del pubblicato in sola lettura, priorità al produttore ordinario e budget
esistenti. Nessuna falsa ricevuta di approvazione manuale del testo.

Artefatti e stato privati:
`.tg-artifacts/narrative-freshness-20261111/efb9484b24e0748989489152/`.
L'esito effettivo della run e il confronto sono registrati al termine;
un A/B positivo certifica l'ammissibilità secondo i controlli, non un voto
comparativo di piacevolezza o una convalida d'ascolto.

Il primo passaggio raggiunge A/B positivo sullo stesso hash
`cb92b8cfb219911d51fe3cf8afde99c3b9bf0169d1c8be925aa88222c777e6b4`.
B attesta la bozza `52b2d178a1b8d2ea38f866f8eab7e12e53a652e0bd7ac7f934a2f27d708bc5b1`,
senza omissioni sostanziali. Revisione applicata, nessun fallback.
Bozza nuova 1.012 parole → revisione 1.028; mattino 1.007.
Durata misurata del nuovo audio: **406,98 s (6:46,98)** contro 408,42 del mattino.
Il riferimento di 5:30–6:00 non comporta un taglio forzato.

Avvio privato: il primo tentativo media non selezionava il Chrome locale e
Playwright non trovava il suo Chromium. Corretto soltanto l'ambiente della
sessione privata con `TG_CHROME_CHANNEL=chrome`, come già previsto dal produttore
Mac. Ripresa dello stesso ID al secondo tentativo, dopo il tempo tecnico
registrato: nessuna nuova edizione, azzeramento di budget, ulteriore revisione
o ricevuta manuale fabbricata. I file della voce pagata restano conservati.

## Recupero tecnico corretto e risultato finale

Il rendering del secondo tentativo ha completato entrambi i master. Il controllo
finale si fermava però prima della chiamata AI: `auditIsBound` rifiutava il vecchio
errore tecnico ancora presente in `candidate.issues`, benché la stessa pipeline
avesse appena verificato media e A/B ignorando quel residuo. Non era un A/B
negativo o un hash cambiato.

Correzione minima produttiva in `pipeline.ts`: **dopo** rendering riuscito,
controlli su tutti gli asset, timeline e A/B vincolati, il candidato e il
checkpoint `reviewing` hanno `issues: []`. L'errore precedente rimane negli eventi
e negli archivi dei tentativi. Non si modifica il guard del revisore finale,
non si rinnova una data fattuale e non si cancella un nuovo esito negativo.
Il nuovo test riproduce il problema prima della modifica e passa dopo,
verificando anche che un controllo finale negativo rimanga negativo e impedisca
l'approvazione. Restano positivi i test che bloccano alterazioni di testo,
evidenze o A/B durante il rendering.

Terzo e ultimo tentativo tecnico alle **09:04:41 CET**, medesimo ID e contatori.
Il port privato riusa i cinque file già completati soltanto dopo confronto
integrale del manifest e verifica di byte/hash di ciascun asset;
`media-reuse-attempt-3.json` conserva la prova. Nessuna nuova voce, revisione
narrativa, scaletta o codifica video. Il normale revisore finale decodifica e
ispeziona comunque i media.

Conclusione alle **09:04:57 CET**, stato **`needs_review`**, nessuna approvazione
o pubblicazione. File: `landscape.mp4`, `portrait.mp4`, `audio.mp3`, `captions.vtt`,
`manifest.json`. Entrambi i video durano **406,98 s**, rispettivamente
1920×1080 e 1080×1920, **50 fps**. Due fotogrammi aggiuntivi ispezionati localmente
mostrano identità e impaginazione coerenti; non è una verifica di tutto il moto
o un ascolto.

Il revisore audiovisivo finale dà **esito negativo**, preservato integralmente:
critica lo slogan «Meno rumore, più contesto.» presente nella copia di
pubblicazione, l'estensione dei crediti/fonti nella descrizione social e
l'impossibilità di confermare i sottotitoli nei frame campionati. Il file VTT
esiste, ma ciò non dimostra la sua leggibilità nel video. Non sono state
modificate sigle, branding o copia di pubblicazione per forzare un positivo.
Nei flag strutturati `visual`, `headlines`, `captions` ed `emotion` risultano
positivi; è `publication` a essere negativo. La riserva testuale sui sottotitoli
non è coerente con il flag `captions: true`: la contraddizione resta visibile
nel rapporto, senza riclassificarla come controllo superato all'ascolto.

`result.json` attesta **zero comandi di scrittura al database**, job del mattino
e configurazione dello scheduler invariati, ID privato assente dal database,
`publicationEligible: false`. Hash dei sei principali artefatti del mattino
ancora identici. Non risultano nuove chiamate editoriali al secondo/terzo
tentativo; la sola revisione narrativa ha impiegato **16,870 s**, 19.397 token
input e 1.807 output. Budget e limiti esistenti mai aumentati o azzerati.

## Confronto editoriale con le 06:45

- Otto notizie in entrambe le versioni. Entra Hegseth, esce Israele: quest'ultimo
  non ha ottenuto nel nuovo giro due origini indipendenti con metadati
  verificabili. Le Monde consultato per la diagnosi non è stato aggiunto a mano.
  Le altre sette aree restano, con ordine e sviluppo aggiornati.
- Ebola esclusa per seconda origine indipendente insufficiente sugli stessi
  totali. Petroliera esclusa perché una fonte successiva riportava l'equipaggio
  salvo, superando l'ipotesi «condizioni ignote». Sono decisioni conservate nel
  rapporto di selezione, non modifiche alla logica del selettore.
- La nuova narrazione non ripete Codacons 27–37. Sceglie una successiva analisi
  Foglio/Open: circa 20 euro, specificando contratto variabile e consumi di
  2.000 kWh; distingue il contratto fisso. Non presenta quel numero come nuova
  stima Codacons. La ricerca continua però a non ricostruire esplicitamente la
  revisione Codacons: il criterio di ricerca è corretto, non una garanzia
  deterministica di recuperare ogni aggiornamento.
- Più immediato il Superbonus: prima la quota 2027 distribuita su dieci anni,
  poi il significato per l'uso dei crediti. Conservata la distinzione fra
  obiezione dell'Abi e pronuncia della Corte sulla nuova norma. Non ricompare
  l'affermazione generica che non esista alcuna sentenza.
- Gaza rimane identico alla nuova bozza. Sono invariati 2 dei 18 passaggi del
  corpo: nessun obiettivo quantitativo di editing. La revisione mantiene
  soglia 58,9 €/MWh, 18 mesi, sette miliardi, dieci anni e 8.622 dipendenti.
- Il blocco delle bollette resta denso e Gaza conserva un'entrata con il nome
  della testata. Miglioramento leggibile in alcuni servizi, non dimostrazione
  di un 9/10 uniforme. Le due run hanno dossier e scaletta diversi: non sono un
  esperimento stilistico a variabile unica. Naturalezza e gradevolezza effettive
  richiedono l'ascolto del master; non sono certificate dai controlli A/B.
