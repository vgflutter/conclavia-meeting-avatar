# Stacchi approvati nella produzione ordinaria — 12 novembre 2026

Integrato il suono approvato all'ascolto il 10 novembre. Il nuovo contratto vale
per le edizioni `cdaily-v1` dal **13 novembre 2026**. La run del 12 e gli altri
archivi restano invariati; nessuna nuova run, voce a pagamento o pubblicazione.

## Difetto corretto

`synthesize` costruiva sempre `stingStarts: []`; il mixer quindi non aggiungeva
stacchi. Il suono approvato esisteva soltanto come asset e campione documentato.
Un test pretendeva la lista vuota anche descrivendola come produzione ordinaria.
La lista vuota resta ora un contratto storico, esplicito per le date precedenti.

## Suono e montaggio

`config/tg/daily-bookends-v1.json.newsSeparator` registra il file originale
`news-soft-cue-v1.wav`, SHA-256
`4684efe6381fe9035832c649d00302ecf38a206dfdaec88636b345a31d4ea4b1`:

- fine acustica della voce;
- 0,10 s di margine;
- suono da solo per 0,46 s, **gain 1**;
- 0,54 s di margine prima della nuova voce.

Il mixer conserva la normalizzazione del solo parlato e aggiunge dopo il suono
già approvato, senza il vecchio gain 0,42. Apertura e chiusura rimangono identiche.
Il pianoforte storico è conservato per riprodurre i mix degli archivi, ma non
viene scelto per i nuovi stacchi.

`insertNewsSeparators` individua un corridoio acustico sostenuto di almeno 40 ms
fra le parole al confine. La ricerca include i due vocaboli perché un timestamp
può inglobare una pausa o parte della parola successiva. Richiede un corridoio
non ambiguo, RMS ≤ 0,001 e picco ≤ 0,003, con voce misurata su entrambi i lati.
Corregge soltanto gli estremi delle due parole confinanti e regola il silenzio
per ottenere il bilanciamento approvato. Può rimuovere solo campioni di quel
corridoio verificato; conserva il parlato e non ne cambia la velocità.

L'operazione avviene prima di costruire cue, labiale e regia. Parole, sottotitoli,
gesti, chiusura a 50 fps e render dei due formati usano il medesimo clock corretto.
Non esiste una nuova richiesta TTS o ASR. I take pagati restano nella stessa cache.
Un confine assente/ambiguo ferma il master: nessuno stacco saltato, sovrapposizione
o nuovo tentativo vocale a pagamento per aggirare il controllo.

## Controlli obbligatori

`bookends.newsSeparators` registra origine, durata, guadagno e ogni coppia di
notizie con estremi acustici, posizione e modifica del silenzio. Il gate del
master richiede esattamente **N−1 stacchi** per N notizie, senza stacchi fra data,
prima notizia e sigle. Una sola notizia richiede una ricevuta con zero raccordi.

Rendering e controllo finale rifiutano ricevute mancanti/incoerenti. Prima della
chiamata al revisore finale, la verifica locale confronta ogni suono realmente
decodificato da MP3, MP4 orizzontale e MP4 verticale con il file approvato.
Controlla correlazione e livello, con tolleranza di codifica: la sola presenza
dei tempi nel manifest non è sufficiente. Restano tutti i controlli editoriali,
VTT, hash, media e approvazione manuale.

## Disponibilità produttiva

Il LaunchAgent `me.conclavia.daily-production` è caricato sul Mac e avvia ogni
60 secondi `scripts/tg/mac-agent.mjs tick` da questo checkout. Ogni produzione
avvia un nuovo processo TypeScript `daily-agent.ts`; non usa il server Next già
compilato. Il renderer Mac ricompila il bundle prima dell'uso. La modifica è
quindi disponibile dal prossimo processo ordinario, senza cambiare timer,
configurazione del prodotto, database o installare un altro servizio.

Il codice nuovo è attivo per le prossime edizioni; i siti pubblicati e i server
Redazione già compilati non sono stati ridistribuiti da questo intervento.
I campi aggiunti sono opzionali e il manifest è persistito come `Mixed`.
Il requisito nuovo viene applicato dal produttore Mac, che genera e verifica
il pacchetto prima di renderlo disponibile all'approvazione.

## Verifiche

- Percorso reale `synthesize`, provider simulato: una sola richiesta dinamica,
  riuso della cache, nuovo asset controllato prima della voce, sigle identiche.
- Sette raccordi per otto notizie; caso di una notizia, silenzio ambiguo,
  timestamp dentro la voce, silenzio lungo e conservazione del parlato.
- Suono effettivo dopo mix, codifica AAC nei due formati e MP3; rifiuto di uno
  stacco assente o al vecchio guadagno. Audio dei due MP4 identico.
- VTT fedele e sincronizzato sulla timeline aggiornata; gate finale negativo
  prima di chiamate provider se mancano gli stacchi.
- Lettura dei 14 confini reali degli audio del 10 e dell'11: tutti individuati.
  Il primo confine problematico del 10 viene misurato a 59,835 s, vicino al
  rilascio di 59,84 s del campione approvato, anziché fidarsi del falso intervallo
  60,398–60,490 s che conteneva già voce.
- Artefatti della run del 12 confrontati agli hash e preservati.

Log, prove, snapshot antecedenti e risultati in
`.tg-artifacts/news-separators-production-20261112/`. La prova di codifica usa
materiale sintetico e sigle esistenti; non è una nuova edizione editoriale né
un'approvazione del master futuro, che conserva il normale gate manuale.

**Esito conclusivo:** 73 test pertinenti superati; typecheck e lint superati
(lint conserva un warning preesistente). Build Next isolata e bundle del renderer
Mac compilati. Nessuna chiamata provider reale durante queste verifiche.
