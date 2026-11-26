# Daily — ciclo di vita dell’attualità al rilascio

## Causa verificata

Il job del 16 `6afa987b3a80c1de325ac6a8` era partito alle 06:45 italiane. A/B positivi sullo stesso hash `0c1b14da06ac92be160fe87099a8ecac8efbe0c724efa15869ae3a707c796dae`; master 363,90 secondi, otto notizie, 879 parole. Render e verifica video completati alle 07:09.

`verificationEvidenceMaxAge` in `freshness.ts` ammette le ricevute delle ricerche live per cinque minuti (trenta soltanto per specifiche statistiche ufficiali stabili). La cache usa lo stesso limite per evitare di presentare una vecchia acquisizione come nuova. `freshnessIsCurrent` lo ricontrolla anche all’uscita, attraverso `auditIsCurrent` → `createAiApproval`. Le ricerche delle 06:48 avevano circa venti minuti al termine del rendering. Il controllo video era positivo e correttamente vincolato; il messaggio composto di `createAiApproval` gli attribuiva erroneamente il blocco dell’attualità. Nessun cutoff 08:45 coinvolto.

Sono distinti: scadenza tecnica della ricevuta; nuovo controllo necessario; aggiornamento sostanziale effettivamente trovato; controllo editoriale/tecnico sui media. La scadenza non dimostra che una notizia sia cambiata, ma non prova neppure che sia rimasta valida.

## Correzione

`releaseFreshness` è una ricevuta persistita separata: non modifica i timestamp di A/B né il loro input nel controllo video. Dopo i media e il finale positivo, soltanto se necessario, il percorso ordinario richiama la ricerca di verifica sulle notizie già selezionate e il giudizio A esistenti. Il contesto include il testo effettivamente pronunciato e gli accessori pubblici. Nessun nuovo agente, modello o writer; B e media invariati quando il testo resta valido.

La nuova ricevuta contiene tentativo/stato, tempi reali, hash del copione e digest degli input verificati e del finale, più il rapporto ottenuto dalle nuove evidenze. `publicationAuditIsCurrent` controlla ancora il TTL reale e i vincoli originali; non basta ritoccare un timestamp. `publicationDigest` congela anche questa ricevuta. Il publisher remoto usa lo stesso contratto, prima e dopo il trasferimento. Nessuna tolleranza temporale aumentata.

Un controllo positivo permette il normale rilascio configurato. Dal 19 novembre, nella produzione automatica Daily, un rilievo fattuale circoscritto accoda di nuovo la stessa edizione. Il worker conserva il rapporto negativo e tenta una correzione limitata ai campi contestati, compresi titolo della notizia, cartello e riepilogo quando il rapporto li identifica. Se la correzione non è applicabile, usa il recupero esistente per valutare una riserva o omettere il singolo servizio se la scaletta rimane valida. La nuova versione passa di nuovo per A/B, media e verifica finale. Prima di sovrascrivere i media precedenti, il worker archivia i file e la ricevuta sotto `release-recovery/` negli artefatti privati del job. Un rilievo generale, la revisione manuale già richiesta o l'esaurimento dei tentativi impediscono la ripresa automatica. Gli stessi limiti di spesa e di attualità si applicano al recupero.

Una ricerca o verifica inconclusiva/interrotta conserva i media e il vecchio verdetto positivo, ma non concede il rilascio. Il tentativo è scritto **prima** delle chiamate: un solo rinnovo automatico per hash, al massimo due nel job se il copione viene effettivamente corretto. Nessun secondo invio automatico sul medesimo testo, nessun ciclo infinito. Un trasferimento ripreso entro la validità riusa ricevuta e approvazione, con la medesima chiave; una ricevuta scaduta ferma il trasferimento invece di rinnovarsi implicitamente.

Dal 19 novembre il revisore del rilascio riceve le citazioni del rapporto A originale e i passaggi conservati, con i rispettivi orari. Le prove datate documentano l'atto già avvenuto. Soltanto la nuova ricerca può documentare sviluppi successivi. `unsupported` da solo non fa scattare `changed`. Occorrono `stale` e `superseded`, un passaggio preciso del copione, l'aggiornamento che lo contraddice o supera e fonti consultate. Un dubbio apre un unico riscontro sulle notizie individuate, con tentativo di apertura delle pagine originali e nuova valutazione dell'intera edizione. Le prove già attuali sulle altre notizie possono essere riutilizzate. Un dubbio sostanziale residuo impedisce il rilascio e conserva i media.

Il percorso esplicito `complete-site-release --job=ID --retry-corrected-check` gestisce un job odierno fermato dal vecchio criterio. Richiede una sola verifica precedente, un rapporto che chiedeva un riscontro senza documentare un cambiamento, il checkpoint originale integro e nessun rilascio già effettuato. Registra una copia dello stato precedente prima di riprendere. Consuma il secondo rinnovo nel diario e rispetta il budget cumulativo. Solo un nuovo esito positivo consente di caricare i media originali sul sito.

È corretto anche un secondo conflitto: per il Daily a calendario aperto, le 08:15 sono un obiettivo e non una prenotazione futura della freschezza. Un pacchetto pronto alle 07:09 può essere caricato subito; non si tenta di far durare una ricevuta di cinque minuti fino alle 08:15. L’orario di avvio resta 06:45, il target resta 08:15, la task social suggerita resta 08:30; nessuno scheduler è stato modificato.

## Ripresa limitata

`daily:mac complete-site-release --job=ID` usa il lock Mac ordinario e un lease/CAS sullo stesso job. Verifica hash/byte di tutti gli asset, conserva un checkpoint e il diario preesistenti, e abilita soltanto operazioni `tg_web_evidence`/`tg_freshness_audit`. Non possiede porte per writer, B, ElevenLabs, ASR, render o revisione video. Consumi e tetti ordinari 80 richieste / 1,6M input / 150k output restano cumulativi; il budget privato32/32 non è riaperto. I tentativi generativi non sono incrementati o azzerati da questa sola finalizzazione.

La politica effettiva rimane quella già configurata il 15: `TG_MEDIA_REVIEW_MODE=ai` per il sito, nessuna attestazione umana inventata; `TG_PUBLISH_ENABLED=false`, nessun invio social. Il ramo manuale rimane un arresto `needs_review`, coperto da regressione; non viene convertito in un’approvazione.

## Verifiche

Undici regressioni nuove: produzione di trenta minuti, aggiornamento sostanziale, indisponibilità, inconcludenza, immutabilità di testo/A/B/media, invalidazione dopo cambio copione, ripresa senza nuove chiamate o approvazioni, TTL ancora rispettato, limite dei tentativi, distinzione degli errori (incluso billing con HTTP e categoria senza payload privato), gate manuale e upload idempotente. Aggiunta una regressione sul rilascio prima delle 08:15. Totale selezione pertinente: **62 positivi, tre Mongo opzionali saltati**, zero fallimenti. Typecheck e lint mirato riusciti; nessun provider a pagamento nei test. Deploy: **69 Node, 66 Python e Caddy nativo positivi**; Caddy ha richiesto il permesso di loopback dopo il primo EPERM del sandbox.

Le prove della ripresa reale sono in `.daily-agent/release-completion-6afa987b3a80c1de325ac6a8/`, quelle del produttore nel diario originale `.tg-artifacts/6afa987b3a80c1de325ac6a8/provider-calls.jsonl`. L’esito reale viene aggiunto dopo la verifica e l’eventuale ricevuta pubblica, senza anticiparlo.

## Esito reale — completato

**PUBBLICATO**: https://daily.conclavia.me/edizioni/it/2026-11-16/ . Nuova verifica positiva alle **08:52:40 italiane**, ricevuta sito alle **08:54:54**. Release `8f0d1afad6c9c4cfc191cd48df9016fa58d09b72b392047de2e5b7c89e495920`. Nessun aggiornamento sostanziale rilevato, nessuna patch necessaria.

Confronto integrale pre/post positivo per copione, hash, dossier, A originale, B originale, controllo video originale, manifest, cinque asset e contatore generativo. **879 parole, 363,90 secondi**, invariati. Job **ready**, revisione23, tentativi **1/3** conservati, `releaseFreshness.status=passed`, distinto `sitePublication` presente. Stato ready indica pacchetto pronto e non certifica post social: la ricevuta sito prova invece il caricamento realmente avvenuto. Modalità review **ai**, scope **website**, come già configurato; nessuna attestazione manuale creata, nessun cambiamento dei gate o abilitazione social.

**Nove invii aggiuntivi registrati**, tutti con usage disponibile: otto `tg_web_evidence` per le otto notizie e un `tg_freshness_audit`. **193.071 input / 11.337 output** aggiuntivi; diario cumulativo34 richieste, 1.023.519 input, 58.287 output. Zero nuovi writer, B, TTS, ASR, render o controlli video. Non sono riportati addebiti monetari/contrattuali dal provider: `monetaryCost=null`, nessuna cifra inventata come fattura. I contatori privati degli esperimenti restano32/32 esauriti.

Il publisher remoto è **`site-1794815434387-07def4ed`**, database collegato, timer attivo e invariato, nessun riavvio app. Il produttore Mac carica il TypeScript canonico a ogni processo: correzione attiva per le prossime edizioni, tre servizi caricati, prossimo avvio **17 novembre 06:45 Europe/Rome**, target08:15 invariato e nessun cutoff. Il tick ordinario delle09:00:42 ha già restituito `website-published / alreadyPublished=true`, senza rilanciare la produzione.

QA sul sito reale positiva: manifest/indice coerenti, quattro file effettivamente scaricati e confrontati per SHA-256/byte con gli originali, riproduzione portrait/landscape su telefono/desktop, copione integrale identico anche senza JavaScript, nessun errore browser o overflow. Prova `../conclavia-web/.local/daily-public-20261116/edition-proof.json`, quattro screenshot (due formati ispezionati). Prove DB e ricevute in `published-job.json`, `publication-proof.json`, snapshot `revision-19/` e risultato cumulativo del completamento. Nessuna ulteriore produzione necessaria.

## Verifica reale del 19 novembre

Il secondo controllo tracciato ha confermato l'intera edizione `6afe8ce63a80c1de325ac6ae` e i quattro campi sull'appello già depositato. Sono state registrate otto ricerche e una verifica A. Il primo rapporto A, il rapporto B, il controllo video, il copione, il manifest, i cinque asset e il contatore produttivo sono rimasti identici al checkpoint originale. Il precedente verdetto resta nel file `before.json` del completamento.

Il sito ha restituito la ricevuta per la [pagina del 19 novembre](https://daily.conclavia.me/edizioni/it/2026-11-19/). La pagina risponde con HTTP 200 e contiene ancora la frase sull'appello. I due video, l'audio e i sottotitoli pubblici sono stati scaricati e hanno gli stessi SHA-256 e le stesse dimensioni dei file originali. Release `bdd35e18682bac3448a1d9c4e528b4af24dbec8427643b7997e903f605c75ee9`. Nessuna sintesi, render o invio social.
