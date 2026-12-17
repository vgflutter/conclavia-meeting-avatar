# Copertine per la distribuzione Conclavia Daily

**11 dicembre — copertine fuori dal percorso di rilascio.** Durante il render
si registra soltanto la coda legata agli hash dei master. Dopo la conferma
pubblica di data e `publicationKey`, il Mac avvia `covers` in un processo
separato con `mac-covers.lock` e `mac-last-covers.json`. Un'attesa o errore JPG
resta nella ricevuta delle copertine; la ricevuta Daily è già salvata come
pubblicata. Il tick ordinario può riprendere il derivato senza rifare il master.
[Contratto corrente](cdaily-automatic-release.md) e
[audit con prove](cdaily-publication-simplification-20261211.md).

Il worker `shorts` parte dopo la conferma pubblica del Daily. I due slot
avanzano in parallelo e al tick successivo si riprendono quelli mancanti.
Il controllo usa il timer esistente, un lock distinto e una scadenza di sei
minuti per tentativo.

Il 12 dicembre il diurno era completo sul Mac alle 15:57. Sul server un
ricevitore in attesa su SSH tratteneva il lock del video parziale. Il
ricevitore ora libera il lock dopo 60 secondi senza input e conserva il
prefisso già scritto. Il tentativo successivo verifica il prefisso e
riprende il trasferimento. Dopo lo sblocco puntuale, il Mac ha confermato
entrambi gli slot alle 19:46. La ricevuta privata conserva la fase e il motivo
di un eventuale nuovo ritardo.

Dal 14 dicembre 2026 per il Daily italiano il modello di scrittura restituisce
`shortStoryIds` con al massimo due ID in ordine di preferenza. L'ordine editoriale
del Daily è indipendente. Il manifest copertine trasmette `stories[].shortRank`
solo per gli ID scelti. Il Mac considera servizi interi di 15–90 secondi,
privilegia i ranghi validi e univoci, poi completa gli slot mancanti dando
precedenza ai servizi fino a 60 secondi in ordine di scaletta. I due servizi
sono distinti. Le date precedenti mantengono 30–90 secondi e la priorità storica.
Nessun taglio del parlato, nessuna durata forzata e nessuna nuova chiamata AI.
La selezione è congelata per `publicationKey` in Deploy `.local/daily-shorts/CHIAVE/plan.json`. Se manca
un secondo servizio adatto, registra il motivo. Un piano già esposto dal sito
viene riusato anche se la copia locale manca.

Il manifest di `latest.coversUrl` espone `shorts.diurno` e `shorts.serale` con
`selection` e stato `preparing`, `ready` o `absent` con `reason`. Le voci pronte
in `assets.instagramHighlights` hanno `slot`, `selection`, `sourceVideoSha256`,
`url`/`bytes`/`sha256` del JPG e `excerpt` con gli stessi dati del MP4.
`excerpt.captions` espone il WebVTT ufficiale del taglio, con tempi riportati
all’inizio del clip e testo invariato; come nei master i sottotitoli restano
separati. Il publisher espone `ready` solo dopo GET HTTPS e verifica dei byte
di tutti e tre i file. `release.json` e gli asset integrali restano immutabili.

Dal Daily del 13 dicembre Work apre una sola consegna per l'integrale, le due
copertine principali e gli Short. Il ricevitore aggiorna `delivery` nello
stesso commit di `covers.json`. `delivery.state=ready` e `pending=[]`
indicano che le copertine sono disponibili e ciascuno slot è completo o
dichiarato assente con il motivo del piano. `delivery.releaseSha256` collega
lo snapshot al `release.json` dell'integrale. Work verifica quel riferimento
prima di avviare gli invii Daily della giornata.

Recupero dell’intero passaggio, senza social o nuova produzione del Daily:

```sh
node bin/conclavia.mjs daily-site shorts --publication-key=CHIAVE
```

Sul Mac lo stesso worker è `npm run daily:mac -- shorts --publication-key=CHIAVE`.
Il suo ultimo esito è `.daily-agent/mac-last-shorts.json`, distinto dall’ultimo
esito del Daily. La task Work deve usare i riferimenti HTTPS ufficiali dello
slot e non richiamare il Mac. Aggiornare questo documento non modifica da solo
una task già salvata in Work.

Dal 14 dicembre il formato breve usa il fotogramma della sigla e la dicitura
«Edizione completa» per gli integrali. Il titolo dell'edizione è distinto
dai titoli dei servizi e ha al massimo 82 caratteri prima della data.
Se è inutilizzabile il sistema indica il numero delle notizie senza tagliare
frasi. Gli Short riportano «La notizia», un fotogramma del servizio e il
titolo del servizio. La scelta del fotogramma consulta il movimento delle
palpebre del presentatore nel Kit. Se gli occhi si stanno chiudendo, cerca un
fotogramma vicino nella stessa notizia senza spostare i confini dell'estratto.
Il ritaglio quadrato conserva volto e testo. Il formato
storico può ancora usare una conseguenza pronunciata per intero nell'intervallo.
La produzione dei JPG usa FFmpeg, Chrome Canvas e i caratteri CDaily già presenti.

I JPG privati dipendono dagli hash dei master, dal titolo, dal fotogramma e dalla versione del layout. Il Mac riprende gli upload pendenti con il timer esistente e con ricevute per singolo formato. Una seconda esecuzione usa i JPG conservati con verifica dei byte. Un master con un hash diverso richiede copertine corrispondenti. La coda registra le nuove produzioni che hanno effettivamente raggiunto entrambi i MP4.

Il trasferimento usa lo stesso SSH e lo stesso storage dei media pubblici. Il publisher richiede la ricevuta approvata, la stessa data e `publicationKey`, il master corretto, le verifiche positive e `distribution.notBefore` trascorso. Espone ciascun riferimento solo dopo un GET HTTPS del JPG che verifica tipo, dimensioni, byte e SHA-256. La chiave di deduplicazione dei post resta quella di `release.json`, i cui byte rimangono immutati.

## Lettura da parte dello scheduler

| Campo | Uso |
| --- | --- |
| `latest.coversUrl` o `index.editions[i].coversUrl` | URL esplicito del manifest. Assente mentre nessuna copertina è pronta. |
| `covers.date`, `covers.edition`, `covers.publicationKey` | Devono coincidere con il Daily verificato in `release.json`. |
| `covers.delivery` | Stato della consegna congiunta, elenco dei file o slot in attesa e hash della release. |
| `covers.assets.instagramDaily.url` | JPEG verticale 1080×1920 per l'integrale Instagram. |
| `covers.assets.youtubeDaily.url` | JPEG orizzontale 1280×720 per l'integrale YouTube. |
| `covers.assets.instagramHighlights[].url` | JPEG verticale 1080×1920 per ciascun estratto pronto. |
| `covers.assets.instagramHighlights[].selection` | `storyId`, `start` e `end` esatti in secondi nel master verticale. |
| `covers.assets.instagramHighlight` | Ultima selezione richiesta, disponibile per i lettori del campo singolo. |
| `covers.assets[formato].sha256`, `.bytes`, `.width`, `.height` | Integrità e formato del JPEG. |
| `covers.assets[formato].sourceVideoSha256` | Hash del master da confrontare con la relativa voce di `release.media`. |
| `covers.stories[]` | ID, titolo approvato e intervallo di ogni servizio nel master. |

Usa `latest.coversUrl` solo sotto l'origine ufficiale `https://daily.conclavia.me`. Verifica lo stato della consegna, la data e la `publicationKey` rispetto a `release.json`. Passa a Metricool il campo `assets.instagramDaily.url` per Instagram o `assets.youtubeDaily.url` per YouTube. Per ogni Reel cerca in `assets.instagramHighlights` la voce con `selection.storyId`, `selection.start` e `selection.end` esattamente uguali alla selezione e usa il suo `url`. Se un manifest precedente ha solo `assets.instagramHighlight`, applica lo stesso confronto alla voce singola. Metricool gestisce gli invii social e Spotify for Creators gestisce il podcast.

## Recupero manuale di un highlight

Il comando manuale resta disponibile per una selezione esatta. Prepara il Reel dal master verticale e consegna MP4, WebVTT e JPEG al publisher. I tempi sono secondi assoluti del master come in `covers.stories[]`. Il runner conserva le ricevute per selezione e il manifest mantiene disponibili gli estratti richiesti per la stessa edizione. Per uno slot già congelato si può aggiungere `--slot=diurno` o `--slot=serale`; una selezione diversa viene respinta. Una semplice rigenerazione della copertina conserva lo slot e il video già consegnato.

```sh
node /Users/vins/work/conclavia-deploy/bin/conclavia.mjs daily-site highlight --publication-key=CHIAVE --highlight=ID_SERVIZIO,SECONDO_INIZIALE,SECONDO_FINALE
```

Dopo una ricevuta in `ready[]`, riapri `latest.coversUrl` e verifica data, chiave, hash del master e selezione esatta. Il Reel preparato sul runner è in `ready[].excerpt.path`, con byte e SHA-256 nella stessa ricevuta. Per la copertina usa l’URL HTTPS della selezione in `assets.instagramHighlights`. Una richiesta per la stessa chiave, lo stesso servizio e gli stessi tempi riusa l’estratto e il JPG verificati.

Per gli Short YouTube, `ready[].excerpt.youtubeShort` lega la frase editoriale alla `publicationKey` e all'`editionUrl` ufficiale. `outsideCut[]` contiene il testo approvato e i tempi dei passaggi interamente fuori dal taglio dello stesso servizio. `otherStories[]` contiene `storyId`, `title` e una frase basata sul titolo approvato. La distribuzione sceglie quale dettaglio o servizio pertinente citare secondo le [istruzioni YouTube](cdaily-work-publication-task.md#prompt-da-salvare).

Per preparare soltanto il JPG di un Reel ricavato dal master con la stessa selezione, usa il comando già disponibile.

```sh
node bin/conclavia.mjs daily-site covers --publication-key=CHIAVE --asset=instagramHighlight --highlight=ID_SERVIZIO,SECONDO_INIZIALE,SECONDO_FINALE
```

I comandi richiedono il master approvato già pubblico. Restituiscono la ricevuta in `ready[]` oppure un problema ritentabile in `pending[]`. L'integrale si può ritentare per formato con `--asset=instagramDaily` o `--asset=youtubeDaily`. La task di distribuzione legge i JPG via HTTPS e invoca la preparazione tramite il runner autorizzato.
