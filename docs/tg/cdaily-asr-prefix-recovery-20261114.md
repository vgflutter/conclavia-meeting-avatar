# Recupero generale del prefisso ASR — 14 novembre 2026

## Diagnosi

Job ordinario `6af7f5903a80c1de325ac6a1`, A/B positivi sullo stesso
`94e7a83fcb65acb1936adfaec1029106ac00a36984aa1daf7faa55933dae8506`.
La risposta Whisper HTTP 200 contiene già gli intervalli sovrapposti:
«un» 44,780–44,920 s, «accordo» 44,680–45,280 s. Non è un effetto della
segmentazione o della normalizzazione applicativa. Il parser condiviso respinge
correttamente la risposta completa con il limite preesistente di 100 ms.

Il ricorso ASR era necessario per un problema nativo distinto: la vocale finale
di «approvato» arriva a 117,958 s, oltre il PCM di 117,920 s e il margine nativo
di 20 ms. Le precedenti **295 parole** e l'inizio di «approvato» a 116,758 s
sono già certificati dalla risposta nativa sul testo esatto.

## Correzione e limiti

Il trasporto canonico del kit continua a respingere l'intero ASR non ordinato.
Solo in caso di ordine temporale difettoso espone nell'errore `alignedSuffix`:
gli anchor originali dopo l'ultima frontiera difettosa, ancora ordinati con gli
stessi limiti. Tipi, intervalli impossibili, valori non finiti e sforamenti
restano errori senza suffisso recuperabile. Nessun ordinamento, clamp,
interpolazione o aumento di tolleranze.

Il consumer usa quel suffisso soltanto con un prefisso nativo già verificato.
Il recupero esistente deve dimostrare copertura completa e univoca delle parole
residue, corrispondenza al copione e compatibilità temporale. Anche retrocedendo
nel prefisso, non può dimenticare l'inizio nativo della parola incompleta: deve
essere contenuto nell'intervallo ASR corrispondente e non sovrapporsi alla parola
precedente. Senza evidenza indipendente sufficiente resta bloccato.

Nel caso reale si conservano le 295 parole native identiche e si completa solo
«approvato.» con inizio nativo **116,758** e fine ASR **117,13999938964844**.
Il PCM mantiene SHA-256
`51b7e565250243f766a918bbeb7449b82f388a554f176d9ff762200cd7453ef1`.
Risposte grezze, marker di addebito e parole restano integri. Zero nuove API per
questa riparazione; l'esito non certifica il gradimento percettivo della voce.

## Ripresa straordinaria esplicita

`scripts/tg/recover-asr-media.ts --job=<id>` verifica offline le ricevute,
completa soltanto la cache incompleta e produce una prova con hash. Richiede
`TG_PUBLISH_ENABLED=false` e `TG_MEDIA_REVIEW_MODE=manual`.
Con `--confirm` registra l'autorizzazione esplicita già ricevuta dall'utente.
Non avvia worker, crea job, approva o pubblica media.

`mediaRecovery` è una concessione singola, legata al copione, al difetto corretto,
alla prova e al codice verificato. Ammessa solo oggi, dopo lo specifico arresto
nei media, A/B positivi e integri, tre tentativi già consumati, nessun media
completo o approvazione. CAS e i due lease tutelano concessione e claim.
Solo il worker Daily isolato per ID, `--once --no-schedule --no-publish`, nel
runtime manuale senza pubblicazione, può consumarla. Il claim incrementa il
contatore cumulativo **3 → 4**, conserva ogni altro contatore e non permette
ulteriori ripetizioni automatiche o concessioni. Il limite ordinario resta tre.

I giudizi editoriali conservano date e hash originali; i controlli di correttezza,
gli stacchi, la revisione finale e l'approvazione manuale restano obbligatori.
La concessione non aumenta i budget provider o la validità per pubblicare.

## Verifica

Regressioni su risposta reale e versioni negative: prefisso assente o
insufficiente, parola mancante/aggiunta/cambiata, ordine lessicale invertito,
intervalli malformati o incompatibili con l'inizio nativo. Le fixture storiche
del 6, 7 e 10 novembre restano positive. Test isolati Mongo su CAS concorrenti,
entrambi i lease, runtime pubblico vietato, contatori conservati e claim singolo.

La prova reale e l'esito produttivo sono in
`.tg-artifacts/6af7f5903a80c1de325ac6a1/asr-prefix-recovery-proof.json` e nel
successivo rapporto di completamento; non dedurre l'esito produttivo dai test.

## Esito produttivo effettivo

Il medesimo job è arrivato a **`needs_review` alle 10:20:46 Europe/Zurich**,
revisione DB 33, quattro tentativi cumulativi, concessione straordinaria consumata
una sola volta. La ripresa è durata **1.011,716 s (16 min 51,716 s)**, dal claim
delle 10:03:54. Nessuna approvazione, pubblicazione, consegna o nuovo job produttivo.

Master **454,78 s (7:34,78)**. MP4 1920×1080 e 1080×1920, entrambi a 50 fps,
audio MP3, VTT e manifest verificati per dimensione/hash. Il controllo finale
`gpt-5.4-mini` è positivo senza rilievi: ispezione locale dei file decodificati,
stessa traccia audio nei due formati, stacchi e sottotitoli; AI su 12 fotogrammi
campionati e misure, non un giudizio soggettivo d'ascolto. VTT: 1.102 parole con
1.102 anchor misurati, 130 cue, massimo due righe da 42 caratteri.

Confronto integrale prima/dopo: copione, dossier/ricerca, A/B con date e hash,
revisione narrativa, prodotto, contatori editoriali e giro di raccolta identici.
Decisioni editoriali ed eventi precedenti preservati; prefisso del diario provider
identico byte per byte. PCM originale e ricevute grezze invariati. La nota B non
bloccante sulla ripetizione dei tre miliardi resta nel giudizio originale: non è
stato modificato un testo già verificato e parzialmente registrato.

**140 test positivi, zero fallimenti o salti nelle suite finali:** 43 kit speech,
65 media Meeting, 10 Mongo isolati, 22 browser avatar/player. Typecheck kit e
Meeting, lint mirato, confini feature e controlli consumer positivi; build di
entrambe le applicazioni positive. La build Meeting usa Webpack dopo lo stallo
del tentativo Turbopack isolato; il server esistente non è stato riavviato.

### Consumi aggiuntivi

- Riparazione del take già pagato: **zero nuove API**.
- Completamento: **tre sintesi ElevenLabs**, 5.982 caratteri inviati incluse
  direttive (5.330 del parlato), per le sole parti mancanti.
- Due ASR previste dal recupero esistente: **271 secondi di usage**. Stima a
  listino **0,0271 USD**, calcolata a 0,006 USD/minuto dalla
  [documentazione ufficiale OpenAI](https://developers.openai.com/api/docs/models/whisper-1),
  consultata il 14 novembre. Non è un importo fatturato verificato.
- Una revisione finale `gpt-5.4-mini`; nessuna nuova ricerca, scrittura, revisione
  narrativa o A/B. Il percorso finale esistente non conserva il relativo usage
  token; le ricevute vocali non espongono l'importo monetario. Il totale
  fatturato ElevenLabs + revisione finale non è ricostruibile da queste ricevute.

Rapporto privato verificato: `extraordinary-media-completion.json` nella directory
del job; snapshot prima/dopo e log `extraordinary-media-resume.log` conservati.
