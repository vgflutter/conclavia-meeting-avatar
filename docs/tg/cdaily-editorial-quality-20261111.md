# Qualità editoriale e controlli — 11 novembre 2026

Contratto delle edizioni `cdaily-v1` dal **12 novembre 2026**, tramite
`dailyEditorialQualityEnabled`. Nessuna nuova edizione, sintesi, allineamento o
codifica video effettuata per questa validazione. Job e ricevute storici invariati.

## Diagnosi e modifiche

**Narrazione.** `DAILY_NARRATIVE_POLICY`, `DAILY_CONTEXT_POLICY` e
`narrative-revision.ts` già richiedono fatto centrale, comprensibilità per non
specialisti, spiegazioni concrete, attribuzioni proporzionate, editing selettivo
e conservazione di cifre/condizioni/incertezze. Il revisore vede tutti i passaggi,
può lasciare un servizio immutato e non deve riselezionare notizie dal dossier.
B confronta la bozza originale e blocca omissioni sostanziali; fallback invariato.
Non è stato aggiunto un altro blocco al prompt: i risultati discontinui precedenti
non dimostrano che manchi un'altra istruzione generica. Writer, modelli,
selezione, ricerca, corroborazione, A/B e pipeline restano invariati.

Il replay di due coppie reali bozza/revisione dell'11 novembre verifica gli stessi
campi bloccati e la possibilità di non modificare alcun testo. Nel materiale già
prodotto, il Superbonus della run privata ha un ordine più concreto; Gaza rimane
interamente invariato. Non sono nuove generazioni né una prova di un salto
narrativo costante a 9/10. Non viene adottata una modifica narrativa non validata.

**Pubblicazione.** Il titolo era normalmente il nome del programma e la data;
la descrizione aggiungeva alla sintesi verificata una directory di URL fino al
limite del canale, talvolta quasi 4.800 caratteri. `publicationCopy` usa ora il
titolo già verificato da A/B della prima notizia effettivamente pronunciata,
anche se l'array dei titoli ha un altro ordine. Anche la pagina usa questo titolo.
Nessuna nuova frase fattuale o interpretazione viene generata.

Per `siteFirst`, tutte le fonti restano nella pagina dell'edizione: la copia
social conserva sintesi integrale, disclosure AI, invito e collegamento alla
pagina, senza duplicare gli URL. Senza pagina dedicata restano i crediti inline.
Se una sintesi supera il limite tecnico del canale, il fallback mantiene un fatto
verificato completo, non una frase troncata. La copia pubblica effettiva entra
nel digest della verifica finale delle nuove edizioni (`listening-v1`).

**Sottotitoli.** Il VTT usava interi passaggi espressivi: fino a 564 caratteri
per quasi 34 secondi. La nuova segmentazione in `timeline.ts` usa i tempi delle
parole già misurati, mantenendo integralmente testo, cifre, segni e negazioni.
Non stima tempi proporzionali e non modifica audio o regia. Due righe di 42
caratteri e circa sei secondi sono criteri di presentazione/suddivisione, non
limiti della notizia o del TG. Gruppi non segmentabili senza inventare tempi e
parole indivisibili troppo lunghe fermano il processo, senza tagli automatici.
I segni `<`, `>` e `&` sono codificati, non cancellati.

L'ispezione locale verifica testo e tempi del VTT, relativi hash, provenienza
degli anchor e confini del parlato. Parole mancanti/aggiunte, valori diversi,
tempi non validi e prove stimate o mancanti bloccano prima della chiamata finale.
Le equivalenze ASR già esistenti rimangono strette: numeri equivalenti e grafie
SI documentate, non nomi o valori approssimati. Il codice ASR è invariato.
Si confrontano inoltre gli hash del PCM mono dei due video, già decodificato dal
controllo esistente: devono contenere la stessa voce. Non si pretende identità
fra PCM AAC e MP3, che usano codifiche diverse.

Il formato rimane **WebVTT separato**, collegato dal player del sito; nessun
burn-in nei MP4. I frame grezzi non possono certificare il track esterno.
Visualizzazione su ogni player e pronuncia reale restano nella verifica umana:
non si introduce un riconoscimento indipendente di ogni parola o altro ASR.

**Verifica finale.** Il rapporto reale precedente aveva `captions: true` ma una
riserva testuale sui sottotitoli. Interpretava inoltre lo slogan registrato come
possibile promessa implicita di neutralità, senza indicare una garanzia assoluta
effettivamente pronunciata. Ora, nella stessa chiamata esistente, ogni controllo
restituisce stato `passed`/`failed`/`inconclusive` e i propri rilievi. Flag e
riepilogo sono derivati localmente, senza una seconda conclusione libera.
Un positivo con rilievi diventa inconclusivo e bloccante, conservando
`reportedStatus`; un negativo privo di motivazione resta negativo. Nessun rilievo
viene rimosso, retrocesso a consiglio o usato per ottenere un retry automatico.

Il modello riceve prova del VTT separato e copia pubblica reale. Il controllo
non confonde l'assenza di sottotitoli incisi con l'assenza del track. Sigle e
slogan restano identità registrata: false attribuzioni, sensazionalismo e garanzie
assolute esplicite restano bloccanti; gusto stilistico e implicazioni ipotetiche
non diventano fatti che il programma avrebbe dichiarato. Nessun giudizio o asset
archiviato viene modificato per ottenere un positivo.

## Confronti e regressioni

Quattro run reali, 32 servizi: 5, 10 e 11 novembre (mattino e privato), con
politica, economia, esteri, tecnologia, cronaca/lavoro e sanità. Nei test le date
future attivano soltanto il contratto in memoria: non creano nuove edizioni,
giudizi fattuali o approvazioni per quella data. I report simulati sono fixture
tecniche, non nuove ricevute LLM delle notizie storiche.

| Materiale | Blocchi VTT prima → dopo | Durata massima prima → dopo |
| --- | ---: | ---: |
| 5 novembre | 19 → 81 | 27,12 → 5,92 s |
| 10 novembre | 26 → 116 | 24,884 → 5,84 s |
| 11 novembre, mattino | 23 → 117 | 32,20 → 5,04 s |
| 11 novembre, privato | 25 → 115 | 33,96 → 5,44 s |

In tutti i casi, testo integrale conservato e massimo due righe di 42 caratteri.
Nella copia della run privata, YouTube passa da 4.446 a 1.171 caratteri e Instagram
da 2.146 a 1.250: stessa sintesi, fonti complete nella pagina. Il titolo riusa il
fatto verificato sui colloqui in Ucraina, anziché il solo nome del programma.
Non è un taglio del copione.

Controprove su parole/negazioni mancanti, aggiunte, 58,9 trasformato in 589,
timestamp spostati, prove assenti/stimate, hash errato, audio dei due video
diverso e positivo con rilievi sostanziali. Il caso incoerente reale, riprodotto
nel nuovo protocollo, resta bloccante. Verificati inoltre quattro VTT e sedici
copie social archiviate identici, 18 hash di artefatti invariati e audio identico
fra i due formati in tutte e quattro le run.

**63 test mirati positivi**, inclusi 20 nuovi; **typecheck positivo**; **lint senza
errori**, un avviso preesistente (`TgJob` inutilizzato in
`workflow-stop-review.test.ts`). Regressione: **831 test, 761 positivi,
32 fallimenti preesistenti, 38 esclusi**, nessuna nuova regressione.

## Attivazione e limiti

LaunchAgent caricato `me.conclavia.daily-production`, working directory di questo
checkout, Node 22.21.1 con `--import tsx`, `scripts/tg/mac-agent.mjs tick`, ogni
60 secondi. Profilo operativo letto senza scritture: `cdaily-v1` /
`italia-events-v3`, `full`, gate testo `ai`, `siteFirst: true`, **06:45 Europe/Rome**.
Nessun job futuro già prodotto. La prossima esecuzione legge questi sorgenti:
non servono build Next, deploy remoto o riavvio del produttore Mac.

Questa indicazione riguarda la generazione sul Mac. La Redazione Next e il
publisher remoto sono invece pacchetti compilati da allineare separatamente:
l'11 novembre sera sono stati aggiornati insieme al sito pubblico. È stato
anche collegato il comando di conferma umana per i pacchetti AI `siteFirst`,
senza sostituire i controlli AI o aggiungere chiamate. Versioni effettive,
vincoli, packaging e verifiche: [rilascio dell'11 novembre](cdaily-release-20261111.md).

Restano forzati `TG_MEDIA_REVIEW_MODE=manual` e `TG_PUBLISH_ENABLED=false`.
Nessun job avviato o riaperto, migrazione, approvazione o pubblicazione. I giudizi
storici negativi restano negativi. Apertura, chiusura, media, writer, revisore
narrativo, runner, pipeline, ricerca, configurazione e budget non cambiano.

**Zero chiamate a provider in questo intervento.** Nella produzione ordinaria,
stessi modelli, numero di chiamate e limiti: nessun nuovo agente, ASR o revisore.
Segmentazione misurata circa **1,5–2,5 ms** su queste copie locali; hashing del PCM
già decodificato. Nessuna nuova operazione a pagamento; il payload di pubblicazione
è più compatto e si aggiunge una piccola prova locale dei sottotitoli.

Resta da osservare la risposta reale del modello nella prossima run e da ascoltare
il TG completo: i test non certificano un 9/10 uniforme o ogni parola realmente
pronunciata. Il limite già noto del recupero di aggiornamenti fuori dal catalogo
sorgenti non è occultato né corretto con eccezioni per singole notizie.

Prove: `.tg-artifacts/editorial-quality-20261111/`, incluse `comparison.json`,
`archived-audio-checks.json`, `verification.json`, `runtime.json`,
`production-profile.json` e log tecnici.
