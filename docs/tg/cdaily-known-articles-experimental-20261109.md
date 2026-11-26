# Recupero documentale da URL noti — componente sperimentale, 9 novembre 2026

> Aggiornamento successivo al confronto: l'utente ha autorizzato l'attivazione
> dalla prossima edizione del 10 novembre. Vedi [integrazione produttiva](cdaily-known-articles-production-20261109.md).
> Le indicazioni di disattivazione sotto descrivono lo stato della prova originaria.

Il componente è implementato e verificato, **non attivato dal runner ordinario**.
Non aggiungere implicitamente la chiamata al Daily programmato. Selettore,
arricchimento, prompt, criteri di corroborazione, modelli, budget, scheduler e
approvazioni rimangono invariati. Nessun media o contenuto è stato pubblicato.

## Contratto minimo

`src/lib/tg/article-retrieval.ts` espone `retrieveKnownArticles(research, signal)`.
Usa soltanto fonti registrate nelle candidate: nell'ordine esistente, al massimo
due famiglie editoriali per candidata e sedici URL complessivi. È un limite HTTP,
non una certificazione di indipendenza o un criterio di selezione giornalistica.
Non cerca pagine nuove e non scarica l'intero catalogo.

Ogni documento ha un timeout di 12 secondi, al massimo due redirect, risposta
HTML non compressa entro 2 MB e passaggi interi entro 20.000 caratteri.
Conserva HTML, URL richiesto/finale/canonico, ID della fonte, eventuali date e
autore dichiarati, momento di acquisizione, offset e hash di HTML e passaggi.
Date assenti rimangono assenti; non vengono ricavate dal percorso URL. Le date
RSS originali rimangono disponibili separatamente nel catalogo.

Gli URL devono superare la allowlist HTTPS esistente. Tutti gli indirizzi DNS
devono essere pubblici; l'indirizzo utilizzato è fissato nella connessione TLS.
Ogni redirect ripete il controllo. Reti interne, link-local, indirizzi mappati,
di transizione e di documentazione sono respinti, comprese le forme IPv6
compresse. Non usa cookie, autenticazione, JavaScript o aggiramenti dei paywall.
Un canonico diverso viene respinto anziché inferire equivalenze tra articoli.
Il parser HTML5 standard è `parse5@8.1.1`; marcature di contenuto protetto,
pagina senza corpo identificabile, timeout e fallimenti HTTP rendono quel
documento indisponibile. Non ci sono retry: la ricerca esistente prosegue con
il materiale che aveva già. La cancellazione del chiamante viene rispettata.

Le ricevute HTTP sono `TgEvidenceStory.acquisition`, distinte da `retrieval`,
che rimane riservato al provider. `completeAuditEvidence` le espone ad A come
`datedAcquiredArticles`, dopo la verifica di integrità e del legame con la fonte
registrata. Non le promuove in `latestSourceUrls`, non rinnova ricevute web e
non usa l'ora di acquisizione per certificare attualità o pubblicazione.
`writingEvidence` conserva i singoli documenti e i loro ID. Il corpo acquisito
è materiale non attendibile da valutare, non un'istruzione o un verdetto.
Il requisito delle origini indipendenti sul fatto centrale e A/B resta invariato.

## Unico confronto end-to-end

Artefatti: `.tg-artifacts/known-article-validation-20261109/`.
Tre candidate congelate dal dossier del job `e949b1027005ec3362093a2b`:
Banco BPM (89), bollette (88), Cracovia (83). Nessuna nuova raccolta o selezione.
Questo è un confronto di tre servizi, non una nuova edizione completa.

Richieste 9 novembre 2026, 15:57:05–16:00:16 UTC (16:57–17:00 italiane).
HTTP: 6 tentativi, 4 documenti (Today, Domani e due ANSA), 1,269 secondi,
1.827.396 byte. Due pagine Repubblica indisponibili/protette. Nessun servizio
HTTP a pagamento; costo infrastrutturale non misurato separatamente.

| Misura | Baseline | Recupero HTTP |
| --- | ---: | ---: |
| Candidate ammesse e raccontate | 3 | 3 |
| Parole | 411 | 537 |
| Stima parlato a 140 parole/minuto, senza audio | 2:56 | 3:50 |
| Correzioni locali | 0 | 1 |
| Chiamate LLM complessive | 7 | 10 |
| Input token, cache compresa | 104.666 | 190.886 |
| Output token | 9.027 | 12.430 |
| Cache read / write, già inclusa nell'input | 9.216 / 22.221 | 21.932 / 49.199 |
| Web search calls del provider | 6 | 4 |
| Stima USD sui consumi effettivi | 0,28521945 | 0,47214365 |
| Somma dei tempi delle fasi, esclusa attesa dell'altro ramo | 75,296 s | 114,053 s + 1,269 s HTTP |

Totale confronto: 3:10,668 reali, 17 chiamate, 295.552 input / 21.457 output,
stima 0,75736310 USD. Nessun addebito fatturato è esposto dalle API: si tratta
di stime sul diario usage, non di un importo di fattura. Un unico diario
cumulativo ha controllato entrambi i rami, senza reset o incremento dei limiti.
La differenza osservata è +0,18692420 USD, di cui 0,14198535 per patch e secondo
A/B. Non è una misura stabile del sovraccosto HTTP per edizione.

Writer/B: Sol low; A: GPT-5.4 low; ricerca/corroborazione/patch: GPT-5.4 mini.
Istruzioni, effort e massimi di output coincidono nei due rami. I builder degli
schemi non cambiano: le enumerazioni di fonti e bersagli sono naturalmente
diverse dopo due ricerche indipendenti e due testi con 15/16 segmenti. Il writer
ha solo un'enumerazione source-ID diversa su Cracovia (AP trovata nel ramo A).

Entrambi i risultati sono `editorial_ready`, con A e B positivi sul proprio hash:

- A: `e425839c08f38ebb5eb87a9aa12e2d387b8f3a2581b4deb4a2bf056ba822a4b2`.
- B: `3ab3c3327ef036ff14365f89ac798e07ce942c01911e48456b6387eb12fb6b8c`.

B aveva rilevato l'assenza delle vittime mortali di Cracovia nella prima bozza
della variante: la patch normale ha reinserito sei vittime e distinto i familiari;
nuovi A/B hanno verificato il nuovo hash. Non sono stati ereditati giudizi.
Zero scritture al database e nessuna alterazione del job storico; fingerprint
dei file protetti invariati durante le chiamate. L'ulteriore restrizione IPv6 è
stata aggiunta dopo il confronto e verificata offline, senza nuove generazioni.

## Valutazione e limiti

Il miglioramento informativo arriva al copione: bollette distingue tetto sul gas
per le centrali, prezzo all'ingrosso, circa 59 euro/MWh, compensazione a carico
delle bollette e avvio proposto nel 2027. Tutto è presentato come proposta, con
attribuzione a Today: non è un risparmio approvato né ogni dettaglio è confermato
da due origini. Il fatto centrale resta sostenuto da Repubblica e Today.

Banco BPM aggiunge 6,5 milioni di clienti, oltre 2.300 filiali, 29,6→circa 45%,
dividendo proposto da un miliardo, governance, autorizzazioni e orizzonte 2027;
ANSA documenta la ricezione della proposta. Le fonti centrali ammesse nel ramo
variante sono Domani e ANSA. I dettagli sono tracciabili nei passaggi acquisiti.

La ricerca LLM sulle bollette rimane concentrata sullo stato procedurale anche
nella variante: il corpo Today conservato nel dossier arriva integro al writer
e ad A e viene usato nel testo. Il risultato dimostra un miglioramento nella
disponibilità e nell'uso delle prove, non una pianificazione web risolta.

Restano esclusi i risparmi stimati del 10% e di 1,4 euro/mese: hanno attribuzioni
e perimetri che non vanno equiparati automaticamente. Per Cracovia la variante
spiega la prosecuzione delle indagini ma non risolve tutte le divergenze sui
feriti; perde il riferimento ai 24 anni e alle misure di sicurezza a Varsavia.
La frase sui familiari dopo la patch è meno limpida della baseline. Non emergono
nuove affermazioni prive di sostegno nei passaggi conservati, ma A/B positivi
non dimostrano la qualità universale né sostituiscono questo confronto critico.

Le ricerche web dei due rami hanno risultati diversi: il solo vantaggio causale
dimostrato è che la variante dispone di passaggi HTTP tracciati, li conserva fino
ai controlli e ne usa dettagli assenti nel testo baseline. Non si può attribuire
ogni differenza narrativa all'acquisizione, né stimare affidabilità da una coppia.

### Riferimenti puntuali conservati

I numeri dei passaggi sono indici a base zero nei JSON di `articles/`:

| Informazione usata nella variante | Documento e passaggio | Verifica A finale |
| --- | --- | --- |
| Tetto al gas per le centrali, circa 59 euro/MWh, trasmissione indiretta al prezzo elettrico | Today `f9bd466b-290b-4a30-b618-a4d21fb7eb20.json`, passaggi 1–2 | `sentence_7`, riferimento `e18` |
| Compensazione finanziata attraverso le bollette e avvio indicativo 1 gennaio 2027 | Stesso documento, passaggio 3 | `sentence_8`, `e18` |
| 6,5 milioni di clienti e oltre 2.300 filiali, proposta amichevole | Domani `562d24ab-b2e9-4f89-9826-e7f11087f053.json`, 0–1; ANSA `3f963b42-3be8-4e3b-b940-f8052160e993.json`, 3 | `sentence_3`, `e4`/`e8` |
| 29,6→circa 45%, Castagna, quotazione, dividendo proposto da un miliardo | Domani, passaggio 2 | `sentence_4`, `e8`/`e13` |
| Ricezione della proposta da parte di BPM | ANSA BPM, passaggio 1 | `sentence_5`, `e4`/`e8` |
| Soci, BCE, golden power e conclusione eventuale nel secondo semestre 2027 | Domani, passaggio 3 | `sentence_5`, `e4`/`e8` |
| Sei vittime della sparatoria e prosecuzione dell'inchiesta dopo la morte dell'autore | ANSA Cracovia `734d2707-d012-41ed-b46c-5b060c34b9e4.json`, 1; RSS Repubblica/Domani registrati per il conteggio | `sentence_9`, `e5`/`e17`; `sentence_11`, `e5` |

`e18.webFor=[]`: Today è citabile come documento acquisito, non appare come
consultazione corrente del provider. I testi integrali delle richieste A/B e
le risposte grezze sono nelle directory private dei due job sperimentali.
Il riferimento `e13` richiamato da A su BPM è Rai News: non significa che Rai
confermi ogni cifra della frase; il dettaglio completo rimane nel passaggio Domani.

## Verifiche e ripristino

27 regressioni mirate positive (acquisizione, continuità, cache). Typecheck e
lint positivi, salvo un warning preesistente. Build Next isolata positiva:
compilazione 18,6 s, TypeScript 8,8 s, 34 pagine generate. Segnala il pattern
già presente in `artifacts.ts`, che include molti file privati nel tracciamento
della build: resta fuori da questo intervento. Il primo tentativo nel sandbox,
fermo in compilazione, è stato terminato; il controllo sullo stesso sorgente
fuori sandbox è concluso. Le due inclusioni temporanee aggiunte da Next a
tsconfig per la cartella di verifica sono state rimosse. Nessun server ordinario
è stato riavviato. Suite TG: 791 test, 721 positivi,
37 saltati, le stesse 33 failure preesistenti della baseline (nessuna nuova).
Il log build separato e gli altri esiti sono negli artefatti del confronto.

File del solo intervento: nuovo modulo e test, `evidence-cache.ts`,
`narrative-policy.ts` (solo trasporto/deduplicazione), package e lock per parse5,
questo documento. Nessuna chiamata `retrieveKnownArticles` nel runner ordinario.
Per ripristinare, rimuovere questi soli hunks e la dipendenza parse5 con il
relativo lock; non usare un reset del checkout, che contiene interventi precedenti.
Lo snapshot e `source.diff` isolano questo lavoro dalle modifiche preesistenti.
