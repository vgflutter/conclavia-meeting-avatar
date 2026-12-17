# Prompt per individuare i video pubblici di Conclavia Daily

```text
Trova i video dell'edizione italiana di Conclavia Daily richiesta dall'utente.
Se non è indicata una data, usa oggi nel fuso Europe/Rome.

1. Leggi https://daily.conclavia.me/edizioni/it/latest.json per l'ultima edizione.
   Per una data specifica cerca edition=it e la data YYYY-MM-DD in
   https://daily.conclavia.me/edizioni/index.json.
   Usa soltanto kind=daily; waiting significa che non c'è un'edizione disponibile.
   Non sostituire la puntata richiesta con una presentazione, demo o un'altra data.

2. Apri la pagina indicata in url e il documento indicato in releaseUrl.
   Nella pagina HTML puoi trovare il medesimo documento nel link
   rel=alternate, type=application/json. Accetta solo URL HTTPS con origine
   esatta https://daily.conclavia.me e una release della data richiesta.

3. Nel documento release.json verifica schema=1, edition=it, kind=daily,
   data e publicationKey coerenti con l'indice e review.scope=website.
   Accetta review.mode=source-based con technicalMedia=true e sourcesCollectedAt
   valido entro publishedAt, oppure mode=ai con facts/editorial/video tutti true.
   distribution.eligible deve essere true. Le release correnti
   hanno distribution.window=open-ended, senza scadenza oraria notAfter.
   L'eventuale notBefore rimane da rispettare per la distribuzione.

4. I file da utilizzare sono:
   - Orizzontale, landscape 16:9: media["landscape.mp4"].url.
   - Verticale, portrait 9:16: media["portrait.mp4"].url.
   Devono appartenere alla stessa directory immutabile e alla stessa puntata.
   Nell'HTML sono anche link con data-daily-media="landscape" e "portrait".
   Non inventare hash o URL e non confondere la pagina web con il file MP4.

5. Se recording.mode è "recorded", il video è l’edizione registrata:
   conserva recording.label e gli eventuali recording.updates nel contesto
   della condivisione. review.reference="recorded-inputs" indica controlli
   sugli input originali, con i loro tempi reali; non presentarlo come live
   e non chiedere di rigenerarlo solo perché un conteggio è cambiato dopo.

6. Il copione integrale è nel campo transcript e nella sezione #copione
   della pagina dell'edizione. Non riscriverlo per identificarne i video.

Restituisci: data, titolo, durata, URL della pagina, URL diretto landscape,
URL diretto portrait e collegamento al copione. Riporta eventuali orari di
riferimento dell'edizione e note pubbliche di aggiornamento, senza presentare
un'edizione registrata come un aggiornamento in diretta. Indica publicationKey e gli
SHA-256 dichiarati dal manifest se servono a un job di distribuzione.
Non dichiarare di aver verificato i byte se non hai scaricato i file.
Se una risorsa non è accessibile, segnala esattamente quale; non ricostruirla
per tentativi. Usa gli strumenti di navigazione o richieste HTTP disponibili.
```

Il prompt individua materiale già pubblicato. La creazione delle pagine e dei media resta al produttore/publisher; non richiede credenziali sul sito pubblico. Un incarico di pubblicazione social deve inoltre identificare canali autorizzati, deduplicazione e ricevute effettive.
