# CDaily — sito pubblico, publisher e Redazione aggiornati

Rilascio dell'11 novembre 2026, autorizzato dall'utente per sito pubblico e per entrambe le Redazioni, locale e remota. Nessun job operativo avviato, nessun nuovo media prodotto, nessuna approvazione operativa o edizione caricata nel catalogo pubblico durante l'intervento. Nessuna chiamata a provider AI o voce.

## Versioni effettivamente attive

| Destinazione | Versione verificata |
| --- | --- |
| Sito pubblico IT/EN | `web-20261111175132873-ae8eb0` |
| Publisher remoto | `site-1794419968412-195c036a` |
| Meeting / Redazione sul server | `20261111183115722-40a8e0` |
| Immagine Meeting | `sha256:a98db33aa9157b6ae32a0ad1868f674577e48f6e69a7339ed515d12b3b163456` |
| Redazione locale | build standalone `.next-build-daily-confirm-20261111` su `127.0.0.1:3000` |

La vecchia release applicativa era `20261006230501292-eb15ad`; la vecchia release statica `web-20261109184436457-38871f`. Il rilascio applicativo conserva immagini, container e ambienti effettivi di Onboarding e gateway, compreso il ripristino della voce Onboarding del 9 novembre. Non usa copie locali obsolete degli ambienti remoti.

Il publisher compilato corrisponde esattamente al bundle ottenuto dai sorgenti finali: SHA-256 `195c036ac22ac86335ed5c87cda33946e74bdc93b25061d14e97af2e6dbd487c`. Contiene `listening-v1` e la prova `separate-webvtt`; non genera testi, voce o video e non contiene credenziali AI/social.

## Aggiornamenti pubblici

La pagina del metodo descrive nelle due lingue revisione narrativa selettiva prima di A/B, conservazione delle informazioni essenziali, confronto con la bozza e fallback soggetto ai normali controlli. Distingue i sottotitoli separati sui tempi misurati, il controllo tecnico e visivo a campione, e ascolto/revisione umana. Non promette un miglioramento narrativo uniforme o un 9/10.

Rimosso il riferimento a un suono fra ogni notizia: il corpo ordinario conserva il parlato continuo. Presentazione approvata, media storici e catalogo delle edizioni rimangono invariati.

- Italiano: <https://daily.conclavia.me/metodo/>
- Inglese: <https://daily.conclavia.me/en/method/>

## Blocco concreto risolto nella Redazione

La verifica sulla GUI reale mostrava che `automatic: true` veniva interpretato come assenza di conferma umana, anche quando il produttore Mac arrestava correttamente i media in `needs_review`. Mancava il comando per autorizzare quel pacchetto per il sito.

La correzione rimane nei moduli esistenti: `review.ts`, `newsroom.ts` e `TgNewsroom.tsx`. Per un'edizione AI `siteFirst` in attesa di revisione, la GUI offre **Conferma video per il sito** con nome del revisore e dichiarazione esplicita di aver guardato entrambi i formati. Cambiare versione o hash azzera la conferma mostrata.

L'azione `approve-ai-media`:

- richiede revisione e hash del copione/report finale esattamente corrispondenti;
- riusa `createAiApproval`, senza generare un nuovo giudizio o sostituire A/B;
- conserva finestre, freschezza, prova VTT, controlli finali e vincolo al pacchetto;
- verifica fisicamente hash e dimensione di tutti gli asset prima di salvare;
- mantiene `review.mode: ai` e `scope: website`, registrando la conferma dell'operatore nella nota e negli eventi;
- riusa lease e controllo di versione e non attiva invii social.

`aiMediaConfirmable` è soltanto una proiezione di lettura per la GUI, non un nuovo verdetto persistito: verifica le condizioni esistenti e la disponibilità/dimensione dei file. Il POST ricontrolla i byte con SHA-256. Un controllo negativo, scaduto o inconclusivo non diventa positivo con un clic.

Il player interno ora collega il VTT esterno già registrato negli asset. Non modifica i sottotitoli storici né li incorpora negli MP4.

## Locale, server e disponibilità dei video

- Locale: <http://localhost:3000/podcast/tg/redazione>.
- Server: <https://meeting.conclavia.me/podcast/tg/redazione>, con la protezione operatore esistente.

Le due GUI e il publisher vedono lo stesso database effettivo. I video prodotti sul Mac rimangono sul Mac fino al trasferimento autorizzato: aggiornare la GUI remota non copia i media. La conferma si esegue nella Redazione che può verificare i file; un server privo del pacchetto non può approvarlo. La prova privata dell'11 rimane file-only e assente da entrambe le liste operative.

La GUI locale è avviata con `MEETING_BOT_PROVIDER=preview`, worker/controller e pubblicazioni disabilitati nel solo processo dell'interfaccia, mantenendo l'accesso ai dati reali. Questo esclude il monitor bot automatico. Il LaunchAgent Daily conserva il proprio ambiente e i propri flag. Nessun file `.env.local` è stato modificato e non è stato installato un nuovo avvio automatico della GUI.

## Packaging e distribuzione

Corretto un blocco di packaging osservato: con il tracciamento attuale Next inseriva già `public` nello standalone e il Dockerfile lo copiava di nuovo nel runner. Ora si rimuove soltanto la copia generata nello standalone prima della copia finale già prevista. Tutti i file pubblici finali restano presenti, con l'attribuzione degli asset. L'archivio è passato da circa 5,4 a 2,8 GiB.

La VM Docker locale Conclavia ha esaurito il disco durante una build precedente. Verificata l'assenza di container attivi, il disco del solo profilo è stato aumentato da 40 a 80 GiB, conservando immagini, cache e volumi. Nessun aumento di risorse cloud.

Il tool ordinario prepara entrambe le app; per preservare Onboarding è stato usato un rilascio mirato che riusa snapshot, SSH verificato, checksum, controlli immagini, guardie di manutenzione, verifica HTTPS e helper Compose esistenti. È stata attivata soltanto Meeting, con ripristino automatico della precedente in caso di errore. Manifest e ricevuta registrano la diversa provenienza dei servizi conservati. Le procedure e ricevute di questa operazione sono in `../conclavia-deploy/.local/daily-quality-release-20261111/` e nella release remota.

## Verifiche concluse

- 52 test mirati, inclusi tre nuovi sulla conferma e conservazione dei vincoli AI.
- Sei test UI/API compilati: conferma esplicita, reset della conferma al cambio versione, giudizi negativi, file alterati, origine richieste, concorrenza e capability media. Fixture esclusivamente su Mongo temporaneo `127.0.0.1:27018`.
- Typecheck e lint dei file modificati positivi; build locale e immagine Linux positive.
- Deploy: 69 test Node, 63 Python e test Caddy reale positivi.
- Sito pubblico: dieci pagine IT/EN su otto larghezze, in locale e sul dominio reale; controlli TG e brand positivi.
- GUI locale reale: 19 edizioni, mobile 390 e desktop 1440, nessun overflow o errore JavaScript e sole richieste GET. Il vecchio esito negativo/scaduto resta non approvabile. Il player carica i 23 cue del VTT storico dell'edizione ordinaria dell'11.
- GUI remota: pagina, health e dashboard 200 dentro il container; nuovo comando presente nel bundle effettivo. Dall'esterno GUI/API gestionali 401 senza credenziali; health 200. Onboarding resta sano e il suo studio protetto; demo interne sul sito pubblico restano 404.
- 269 artefatti precedenti e i cinque asset della validazione privata intatti. Prodotto e job ordinario dell'11 invariati rispetto alla precedente validazione; nessun inserimento della prova privata nel DB.
- Immutati `.env.local`, piano del produttore, LaunchAgent, writer, revisore narrativo, runner e pipeline. Orario di produzione **06:45 Europe/Rome**. Nessun override editoriale attivo.
- Indici pubblici, ambiente del publisher e unità del suo timer invariati per SHA-256. Container Onboarding e gateway identici per ID, immagine e data di avvio.

La vecchia suite GUI completa contiene aspettative sui testi e sui form precedenti; non è stata dichiarata interamente positiva né indebolita per questo rilascio. I sei scenari mirati sopra sono passati sulla build finale. Non sono stati riaperti i fallimenti unitari preesistenti e non è stata prodotta un'altra edizione per ottenere un risultato positivo.

Prove private: `.local/daily-quality-release-20261111/` nei tre repository. La disponibilità del codice e della GUI non certifica il risultato narrativo o vocale della futura run del 12 novembre, ancora da produrre e ascoltare.
