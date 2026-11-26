# Copertine per la distribuzione Conclavia Daily

Il produttore Mac del Daily italiano avvia la preparazione dopo la chiusura e la verifica dei due MP4. La generazione dei JPG può sovrapporsi all'esportazione dell'MP3. Usa un fotogramma del master, FFmpeg, Chrome Canvas, il logo e i font CDaily già presenti. Il titolo proviene dal testo approvato. Per un highlight il renderer confronta il titolo del servizio con il passaggio sulle conseguenze. Sceglie quest'ultimo se è più breve, riconoscibile e pronunciato per intero nell'intervallo selezionato.

I JPG privati dipendono dagli hash dei master, dal titolo, dal fotogramma e dalla versione del layout. Il Mac riprende gli upload pendenti con il timer esistente e con ricevute per singolo formato. Una seconda esecuzione usa i JPG conservati con verifica dei byte. Un master con un hash diverso richiede copertine corrispondenti. La coda registra le nuove produzioni che hanno effettivamente raggiunto entrambi i MP4.

Il trasferimento usa lo stesso SSH e lo stesso storage dei media pubblici. Il publisher richiede la ricevuta approvata, la stessa data e `publicationKey`, il master corretto, le verifiche positive e `distribution.notBefore` trascorso. Espone ciascun riferimento solo dopo un GET HTTPS del JPG che verifica tipo, dimensioni, byte e SHA-256. La chiave di deduplicazione dei post resta quella di `release.json`, i cui byte rimangono immutati.

## Lettura da parte dello scheduler

| Campo | Uso |
| --- | --- |
| `latest.coversUrl` o `index.editions[i].coversUrl` | URL esplicito del manifest. Assente mentre nessuna copertina è pronta. |
| `covers.date`, `covers.edition`, `covers.publicationKey` | Devono coincidere con il Daily verificato in `release.json`. |
| `covers.assets.instagramDaily.url` | JPEG verticale 1080×1920 per l'integrale Instagram. |
| `covers.assets.youtubeDaily.url` | JPEG orizzontale 1280×720 per l'integrale YouTube. |
| `covers.assets.instagramHighlights[].url` | JPEG verticale 1080×1920 per ciascun estratto pronto. |
| `covers.assets.instagramHighlights[].selection` | `storyId`, `start` e `end` esatti in secondi nel master verticale. |
| `covers.assets.instagramHighlight` | Ultima selezione richiesta, disponibile per i lettori del campo singolo. |
| `covers.assets[formato].sha256`, `.bytes`, `.width`, `.height` | Integrità e formato del JPEG. |
| `covers.assets[formato].sourceVideoSha256` | Hash del master da confrontare con la relativa voce di `release.media`. |
| `covers.stories[]` | ID, titolo approvato e intervallo di ogni servizio nel master. |

Usa `latest.coversUrl` solo sotto l'origine ufficiale `https://daily.conclavia.me`, verifica data e `publicationKey` contro `release.json` e passa a Metricool il campo `assets.instagramDaily.url` per Instagram o `assets.youtubeDaily.url` per YouTube. Per ogni Reel cerca in `assets.instagramHighlights` la voce con `selection.storyId`, `selection.start` e `selection.end` esattamente uguali alla selezione e usa il suo `url`. Se un manifest precedente ha solo `assets.instagramHighlight`, applica lo stesso confronto alla voce singola. Rimanda il solo invio che dipende da una copertina assente. Gli altri canali possono proseguire sulla stessa chiave. Metricool gestisce gli invii social e Spotify for Creators gestisce il podcast.

## Richiesta highlight

Per ogni servizio scelto dallo scheduler, passa al runner autorizzato sul Mac l'intervallo esatto. Il comando prepara il Reel dal master verticale e consegna il JPEG al publisher. I tempi sono secondi assoluti del master come in `covers.stories[]`. Il runner conserva le ricevute per selezione e il manifest mantiene disponibili le copertine di tutti gli estratti richiesti per la stessa edizione.

```sh
node /Users/vins/work/conclavia-deploy/bin/conclavia.mjs daily-site highlight --publication-key=CHIAVE --highlight=ID_SERVIZIO,SECONDO_INIZIALE,SECONDO_FINALE
```

Dopo una ricevuta in `ready[]`, riapri `latest.coversUrl` e verifica data, chiave, hash del master e selezione esatta. Il Reel preparato sul runner è in `ready[].excerpt.path`, con byte e SHA-256 nella stessa ricevuta. Per la copertina usa l’URL HTTPS della selezione in `assets.instagramHighlights`. Una richiesta per la stessa chiave, lo stesso servizio e gli stessi tempi riusa l’estratto e il JPG verificati.

Per preparare soltanto il JPG di un Reel ricavato dal master con la stessa selezione, usa il comando già disponibile.

```sh
node bin/conclavia.mjs daily-site covers --publication-key=CHIAVE --asset=instagramHighlight --highlight=ID_SERVIZIO,SECONDO_INIZIALE,SECONDO_FINALE
```

I comandi richiedono il master approvato già pubblico. Restituiscono la ricevuta in `ready[]` oppure un problema ritentabile in `pending[]`. L'integrale si può ritentare per formato con `--asset=instagramDaily` o `--asset=youtubeDaily`. La task di distribuzione legge i JPG via HTTPS e invoca la preparazione tramite il runner autorizzato.
