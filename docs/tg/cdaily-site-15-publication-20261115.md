# Daily del 15: pubblicazione dell’edizione registrata

## Esito dopo il chiarimento dell’utente

**PUBBLICATO**: https://daily.conclavia.me/edizioni/it/2026-11-15/ . L’utente ha precisato che chiedeva il caricamento del video già prodotto, non una nuova run. Il rinnovo dell’attualità descritto sotto era un’estensione non necessaria dell’incarico; non ripeterlo per questa pubblicazione.

Il rilascio `55e9db228923b70bb615f95e2089e0f1cf9c26beee0fb7e93cdbdfd1ab5534a6` riusa i quattro asset originali, copione di **948 parole**, **6:39,02**. Nessuna nuova generazione o chiamata provider dopo il chiarimento. Il sito mostra prima del video il riferimento all’edizione mattutina completata alle **07:10 italiane**, poi la nota sui conteggi successivi dei voli, con le due fonti già acquisite. Copione integrale, link portrait/landscape, fonti e sottotitoli sono pubblici.

Il publisher corrente è **`site-1794763463382-9446621f`**. L’azione amministrativa `publish-recorded --job=ID --explicit-existing-edition` riceve su stdin privato i due checkpoint già conservati e il contesto editoriale; non è un percorso pubblico o automatico. Verifica i positivi originali A/B e finale ai loro tempi effettivi, l’approvazione già persistita al suo tempo, la stessa identità di contenuto/media nei tre checkpoint, la revisione corrente e l’assenza di lavoro attivo. Non ristampa le ricevute come nuove. Gli sviluppi successivi devono essere dichiarati con fonti e riferimenti verificabili.

Il nuovo A conteneva anche un’associazione errata: il rilievo sui voli era sotto `sentence_9`, che nel copione è Meta, con URL di Meta. Il testo citato appartiene invece in modo esatto e univoco al servizio voli. Il passaggio registrato consente di documentare quel rilievo soltanto tramite la citazione letterale presente sia nel report sia nell’unico passaggio corretto; nessun indice del report viene corretto e il negativo resta negativo. Senza un riferimento univoco la pubblicazione viene respinta. Non dichiarare risolto il difetto generale del modello A: non è stato modificato né richiamato.

Il manifest espone `recording.mode=recorded`, tempi dei controlli originali, `review.reference=recorded-inputs`, `latestCheck.current=false` e gli aggiornamenti pubblici. La chiave della release comprende il contesto pubblico oltre al pacchetto già approvato. Il commit conserva staging, verifica hash/byte dei quattro file, CAS sul job e indice come marcatore. Il job resta tecnicamente `blocked` per una nuova uscita **corrente**, con il suo A negativo, revisione **29** e tentativi **3/3** intatti; la distinta ricevuta `sitePublication.mode=recorded` attesta la reale pubblicazione dell’edizione registrata. Non resettare o sostituire quel negativo.

Prove: `recorded-request.json`, `recorded-site-receipt.json`, `recorded-after.json`, `recorded-preservation-proof.json` nella directory privata di revalidazione. Tutti i confronti su copione, dossier, manifest, asset, A, B, finale, revisione e tentativi sono invariati. **17 regressioni** pertinenti positive, compresi riferimenti errati, omissioni non dichiarate, B negativo, contenuti cambiati, approvazioni originali non valide, hash errati, atomicità e idempotenza; typecheck e lint mirato positivi. QA pubblica positiva: scaricati i quattro file e confrontati hash/byte, riproduzione nei due formati su telefono/desktop, copione visibile anche senza JavaScript, nessun errore o overflow. Prova `../conclavia-web/.local/daily-public-20261115/edition-proof.json`, screenshot verificati. I paragrafi seguenti conservano la cronologia precedente, non lo stato corrente.

## Lavoro completato

Sito pubblico ripulito in IT/EN, archivio e template delle edizioni predisposti. Il copione integrale è visibile nel template, non nascosto in un disclosure; due collegamenti identificano i file MP4 nei due formati. Il manifest pubblico mantiene transcript, riferimenti, checksum e media immutabili. Prompt consegnabile: [individuare i video dal sito](chatgpt-find-daily-videos.md).

Web live **`web-20261115154641389-fc2c6c`**. Publisher corrente **`site-1794759443911-3befdc74`**. Applicazioni e gateway non riavviati. Nessun job nuovo o modifica allo scheduler, nessun invio social.

## Difetto tecnico individuato e corretto

I quattro media erano arrivati integralmente al server, ma le directory pubbliche `/edizioni/it` e `/edizioni/world` appartenevano a root con permessi 0755, mentre il publisher isolato usa UID 1001. Il primo rilascio non poteva creare la cartella della data o sostituire atomicamente `latest.json`.

`prepare_public_catalogue` assegna ora al publisher la proprietà dei due namespace, conservando catalogo e release esistenti; rifiuta symlink imprevisti. UID e permessi verificati sul server reale: entrambi 1001/0755. Il deploy contiene la correzione permanente.

Il client tenta inoltre `publish-existing` sotto il lock del publisher prima di ritrasferire media: riusa soltanto file già presenti che superano gli stessi controlli del publisher e restituisce successo solo con ricevuta reale. Nessun controllo allentato. I database effettivi Mac/server sono stati confrontati e coincidono; la diversa presenza dell'override ambiente non indicava un database diverso. **Nessuna configurazione Mongo è stata cambiata.**

## Rinnovo limitato del pacchetto esistente

Job **`6af947163a80c1de325ac6a6`**, copione **948 parole**, master **399,02 s (6:39,02)**. Hash del copione sempre **`e6d12bb7a8639f32561fb34f7884dd2cff6e68c1f655017a86f186ea74eabe5a`**. I media non sono stati rigenerati o modificati.

Il comando `daily:mac revalidate-site --job=ID` serializza il lavoro con il produttore Mac e usa lease/CAS sullo stesso job. Il runtime limita i provider a ricerca delle verifiche, A, B e controllo video: writer, revisione narrativa, patch e sostituzioni sono respinti prima del provider. Sintesi vocale vietata; il render port controlla e restituisce solo gli asset esistenti. Vecchi report e metadati sono salvati prima del rinnovo; cache nuove separate senza cancellare i risultati precedenti.

Cronologia:

1. Primo passaggio: il runner ha conservato gli A/B vincolati ai media e rinnovato solo il controllo finale. Un invio, poi rilascio fermato per attualità scaduta. Corretto l'ingresso di revalidazione per rinnovare realmente le ricevute scadute, senza ritoccarne le date.
2. Secondo passaggio: otto ricerche mirate, A/B e finale positivi sullo stesso hash. Pacchetto `ready`; trasferimento riuscito, creazione pagina fermata dal difetto di proprietà dei namespace. Vecchie ricevute conservate.
3. Corretto il ricevitore. La finalizzazione di un pacchetto **già pronto e vincolato** può rinnovare le sole verifiche scadute senza riaprire la generazione: i tentativi restano **3/3**, senza incremento o reset; budget provider invariato e porte generative comunque vietate. B ancora valido riutilizzato. Otto ricerche mirate e A hanno rilevato un nuovo aggiornamento sui voli; nessun finale ulteriore dopo il negativo, nessuna patch applicata.

## Stato editoriale attuale

**NON PUBBLICATO**, job `blocked`. A corrente negativo per conteggio superato dei voli; B positivo, script e media invariati. Il video dice esplicitamente che il dato di 760 voli cancellati per domenica era riferito alle 03:30; l'aggiornamento successivo ANSA porta il numero a 1.421. Descrizione e cartelli riportano il vecchio dato senza quella stessa precisazione temporale.

Il blocco non riguarda la correttezza del conteggio al momento della produzione mattutina, né il vecchio cutoff 08:45, eliminato. Il controllo attuale lo considera superato rispetto alla pubblicazione come aggiornamento corrente. Non trasformare quel negativo in un positivo silenziosamente e non inventare una pubblicazione o un'as-of mai dichiarato.

È pendente una domanda testuale all'utente: **conservare l'edizione mattutina con data/ora evidenti e nota pubblica di aggiornamento, oppure aggiornare il servizio e i media interessati**. Questa è una scelta sul contesto editoriale di pubblicazione dopo un aggiornamento reale, non il ripristino del gate manuale dei video. Non procedere con il lavoro dipendente dalla scelta prima della risposta.

Un rilascio datato richiederà un contratto che preservi onestamente le verifiche originali e renda evidente il riferimento temporale e l'aggiornamento; non ristampare le vecchie ricevute come correnti. Un aggiornamento del servizio richiederà invece un nuovo hash e la validazione dei media corrispondenti. Non scegliere implicitamente un percorso solo per ottenere una URL.

## Consumi e prove

Diario originale **23 richieste, 685.245 input, 41.796 output**; attuale **44 richieste, 1.185.621 input, 66.763 output**. Aggiunte **21 richieste, 500.376 input, 24.967 output**: 16 ricerche mirate, 2 A, 1 B, 2 controlli finali. Uso disponibile per tutti i nuovi invii; nessun addebito presentato come fattura. Il primo finale aggiuntivo non ha rinnovato A/B ed è incluso nel totale. Il controllo finale usa ora il budget e il diario anche durante questa manutenzione, con riserva conservativa per le immagini.

Limiti ordinari **80 / 1,6M input / 150k output** invariati. Budget privato dei vecchi esperimenti **32/32**, non riaperto. Nessun costo di nuova voce/render. Nessuna chiamata ulteriore mentre la scelta editoriale è pendente.

Test mirati runtime/release, approvazione, pagine e contesti privati positivi, typecheck e lint dei file modificati riusciti. Browser Daily locale/live positivo su dieci pagine e otto larghezze; metodo in due lingue/quattro larghezze. Deploy: 69 test Node, **66 Python** dopo tre regressioni su permessi, symlink e completamento dai file già presenti; Caddy nativo positivo.

Evidenze: `.daily-agent/release-validation-6af947163a80c1de325ac6a6/` (snapshot iniziale e successivi, risultati, copione leggibile), diario originale `.tg-artifacts/6af947163a80c1de325ac6a6/provider-calls.jsonl`, QA sito `../conclavia-web/.local/daily-public-20261115/`. Nessun endpoint pubblico espone dossier privati, credenziali o amministrazione.
