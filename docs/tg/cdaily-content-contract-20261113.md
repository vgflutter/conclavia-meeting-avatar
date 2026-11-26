# Contenuto prima del writer — esito del 13 novembre 2026

**Esito successivo del 14 novembre:** il piano dei contenuti del writer descritto
qui resta spento. Sono invece attivi B diretto sul dossier, confronto delle
versioni discordanti e editing locale delle attribuzioni, validati separatamente
nel [nuovo incarico indipendente](cdaily-independent-editorial-20261113.md).
Le decisioni e i consumi di questa precedente prova rimangono storici.

**Implementato e validato privatamente, ma NON ATTIVATO in produzione.**
`EDITORIAL_CONTENT_FROM` resta non impostato. Il 10 supera i nuovi A/B; il 13
supera A ma viene bloccato da B per omissioni sostanziali. Il controllo negativo
intercetta entrambe le perdite già sfuggite nella precedente prova. Questo
conferma un miglioramento della protezione, non un miglioramento narrativo
stabile. Non viene attivato separatamente un sottoinsieme non collaudato.

La produzione ordinaria mantiene le correzioni già integrate sulle evidenze,
la revisione narrativa precedente, A/B, fallback, approvazione manuale e stacchi.
Il job del 13 e tutti i media storici restano intatti. Il suo dato 3.788 deve
ancora essere corretto prima dell'approvazione; questa prova non lo approva.

## Causa delle omissioni precedenti

Nella precedente prova integrata, il 30% delle entrate permanenti e la qualifica
«vincolanti» erano già assenti dalla nuova bozza del writer del 10. B confrontava
la revisione con quella bozza, non con il copione storico. Il confronto poteva
quindi risultare positivo senza rilevare una perdita avvenuta prima della
revisione. A verifica le affermazioni presenti, non una completezza assoluta.

Il materiale del writer mescolava proposte del selettore, fatti, dichiarazioni
e formule degli articoli. La corroborazione attestava l'evento centrale, ma
non restituiva una selezione strutturata dei contenuti essenziali per writer e B.

## Intervento tecnico esistente, a percorso disattivato

La **stessa chiamata di corroborazione** può restituire `contentClaims` per
candidata: testo supportato, ruolo `fact`/`statement`/`reconstruction`,
attribuzione documentata, essenzialità e riferimenti esatti. Sono giudizi del
modello sui passaggi disponibili, non classificazioni per nome della testata.
Le regole precedenti su ammissione, indipendenza, date e selezione non cambiano.

Il decoder risolve i riferimenti soltanto entro la candidata e conserva le
prove collegate in una tabella `references`: titoli, estratti e passaggi acquisiti
verbatim. Gli identificativi dei contenuti sono stabili. Sono rifiutati
riferimenti estranei, dichiarazioni/ricostruzioni senza attribuzione,
duplicati e ammissioni senza almeno un essenziale. Questi controlli di struttura
non certificano la correttezza semantica delle categorie.

Nel percorso nuovo, il writer riceve i contenuti suddivisi per ruolo, separati
dalle fonti; le proposte testuali grezze del selettore non sono il suo riferimento
di composizione. Il dossier originale resta intatto e le prove complete restano
consultabili. Una fonte di verifica non diventa automaticamente una fonte da
pronunciare; dichiarazioni e ricostruzioni conservano la provenienza necessaria.
Nessuna quota numerica e nessuna nuova variante della sintesi numerica respinta.

Il revisore riceve lo stesso piano accanto alla bozza e alle evidenze complete.
Valuta la funzione delle attribuzioni, senza aggiungere notizie o recuperare
arbitrariamente contenuti persi dal writer. B confronta invece ogni contenuto
essenziale con il nuovo testo, anche quando manca già nella bozza o quando la
revisione va in fallback. Deve consultare i passaggi collegati: una sintesi
abbreviata del piano non autorizza a perdere un rapporto numerico determinante.

B restituisce una cella `contentChecks` per ogni ID essenziale. Una risposta
incompleta non è positiva; un contenuto non preservato entra nei rilievi
bloccanti di comprensione e nei recuperi esistenti. Non sono aggiunte chiamate
ordinarie, modelli, stadi o agenti. Eventuali recuperi rimangono quelli già
previsti e soggetti ai budget precedenti.

Il report e la cache di B sono legati al piano/protocollo tramite
`contentPreservation.planSha256` e `scriptReviewCacheDigest`. Il digest base
rimane compatibile con i lettori Redazione. A non riceve il piano come prova
fattuale. `evidenceSourceDigest` esclude la sola annotazione derivata
`contentPlan`: aggiungerla non invalida ricerche già pagate né ne rinnova le date.

File: `types.ts`, `selection-review.ts`, `narrative-policy.ts`,
`narrative-revision.ts`, `agents.ts`, `script-review.ts`, `evidence-cache.ts`
in `src/lib/tg/`; regressioni in `tests/tg/content-contract.test.ts` e fixture.

## Esecuzione reale autorizzata e correzioni del decoder

Sono stati usati dossier e copioni congelati del 10 e 13, con bacini reali di
15 e 12 candidate. Le stesse otto notizie originali e il loro ordine sono stati
conservati in entrambi i casi. Nessuna ricerca aggiuntiva, media o pubblicazione.
Il contratto è stato attivato soltanto nel processo privato sulle date storiche.
Modelli, effort, schemi del writer e limiti di output sono rimasti quelli esistenti.

Le prime due richieste si sono interrotte durante il sonno del Mac: invio alle
17:01:45 locali, sospensione 17:02:00, risveglio/annullamento 17:18:02.
Non abbiamo response ID o usage: potrebbero essere state addebitate.
L'utente ha autorizzato esplicitamente due reinvii potenzialmente duplicati,
**entro lo stesso massimo complessivo di 13 invii**, mantenendo i due incerti.
Il piano è diventato: 2 incerti + 2 reinvii + 2 writer + 2 revisioni + 4 A/B +
1 negativo combinato. Non sono state effettuate altre inferenze.

I due reinvii identici hanno ricevuto risposte native. Il decoder iniziale
rifiutava `fact` con un'origine istituzionale valorizzata, benché la risposta
fosse consentita dallo schema. È stata rimossa questa restrizione locale
incoerente, senza cambiare il ruolo o cancellare l'origine restituita. Inoltre
le sintesi del piano erano troppo generiche: sono stati collegati i passaggi
originali già disponibili, evitando di affidare a una parafrasi la conservazione
di numeri e qualifiche. Le **stesse risposte pagate** sono state rielaborate
attraverso l'adattatore reale, senza un ulteriore HTTP o una nuova corroborazione.
Queste sono correzioni tecniche al decoder/trasporto, non altri test di stile.

Durante i controlli, due tentativi locali sono falliti in 39–47 ms nel sandbox
senza rete. Una verifica nello stesso ambiente dà `ENOTFOUND/getaddrinfo` per
`api.openai.com`; con la rete abilitata il medesimo endpoint raggiunge DNS/TLS.
I due errori locali restano nel diario originale e nella riconciliazione separata,
non sono contati come invii al provider. I due tentativi incerti durante il sonno
restano invece integralmente conteggiati e prenotati. I successivi A/B sono stati
eseguiti con rete consentita. Nessun contatore di produzione o budget è aumentato.

Le ricerche storiche sono state riusate con i loro passaggi e date; il controllo
privato applica l'orologio storico e associa localmente la nuova ricerca/copione
all'evidenza congelata. Non è una nuova ricerca corrente o una prova di freschezza
per pubblicare oggi. Sul 13 è stata aggiunta la nota primaria 3.778 già acquisita;
non è stato rieseguito l'intero nuovo arricchimento che nel precedente replay
esplicitava la discordanza nell'incertezza. Non è una nuova run completa di media
né una validazione end-to-end del produttore ordinario.

## Risultati nuovi A/B

| Edizione | Archivio | Nuovo writer | Nuova revisione | A | B |
| --- | ---: | ---: | ---: | --- | --- |
| 10 novembre | 949 parole | 946 | 989 | positivo | positivo |
| 13 novembre | 1.056 parole | 1.046 | 1.008 | positivo | negativo |

Conteggio uniforme sulle parole separate da spazi, apertura/chiusura incluse.
Gli hash effettivamente controllati sono:

- 10: `a6f30b44eb7b89e81ead536969d7960cc53c2828498ad51e4ae17fdd76b760cb`.
- 13: `3a045c6ea1ada983ae2a482d58cf40aa77824fd4e99d22548d426b0006425fd9`.

Il 10 conserva 30% permanente, confronto 2,4 miliardi/138 milioni e offerte
vincolanti. Sul 13 B blocca due lacune già presenti nel writer:

1. Restano 77 evacuazioni e 36 riprese, ma manca il numero degli istituti
   raggiunti nello stesso giorno. «Migliaia» nell'arco di due giorni non conserva
   quel rapporto. B segnala anche il conflitto 3.778/3.788 e chiede di risolverlo.
2. Restano i termini di sei mesi e trenta giorni dei rinnovi, ma manca la
   conseguenza salariale condizionata al loro rispetto: l'anticipo per i contratti
   scaduti e il rapporto con l'inflazione documentato dalla fonte.

A positivo non rende completo il testo; B negativo non viene convertito in
approvazione. In questa prova non sono state eseguite patch/fallback successivi
sul candidato: i relativi contratti sono verificati dalle regressioni, ma non
viene dichiarato un nuovo copione finale produttivo approvabile.

### Controllo negativo reale

Sulla variante del 10 sono stati rimossi la proporzione delle entrate permanenti
(e la relativa scomposizione) e «vincolanti» anche da card e titolo. Nel controllo,
bozza e revisione sono deliberatamente **lo stesso testo già impoverito**.
B blocca entrambe le perdite confrontandole con il riferimento precedente al writer:

- «Una quota ampia» perde il dato essenziale del 70% delle entrate non permanenti
  riportato nel titolo collegato; il 30% permanente del testo positivo esprimeva
  il medesimo rapporto, con la scomposizione supportata nel dossier.
- Senza «vincolanti» non si distingue lo stato delle offerte da semplici
  manifestazioni d'interesse, anche se resta chiaro che non c'è aggiudicazione.

Non è un verdetto simulato: richiesta, risposta nativa, usage e report sono
conservati. Le omissioni sono state introdotte solo nell'artefatto di controllo.

## Confronto editoriale

**Nvidia, 13 — miglioramento locale concreto.**
Prima: «lo riferisce ANSA, citando NBC e la portavoce del segretario».
Dopo: «ha accettato di rispondere alle domande [...] Lo ha detto la sua portavoce
a NBC News». Il fatto precede la catena delle fonti; restano responsabile e canale
originale della dichiarazione, senza affermare una calendarizzazione definitiva.

**Sanità, 10 — tramite superfluo rimosso, densità peggiorata.**
«Quotidiano Sanità riporta un altro rilievo della Corte» diventa «la Corte segnala
che dei 2,4 miliardi [...] soltanto 138 milioni [...]». Il rapporto è preservato,
ma il servizio aggiunge anche 25%, 45%, 300 milioni e 123,5 milioni: il problema
dell'accumulo di numeri non è risolto. La precedente revisione privata era già
più diretta nell'attribuzione e più selettiva; non attribuiamo quel beneficio
esclusivamente alla nuova struttura.

**Bollette, 10 — spiegazione più concreta, ancora impegnativa.**
Il nuovo revisore spiega i prelievi elettrici come quantità di elettricità
prelevata dalla rete e chiarisce il ruolo di Arera. Restano soglia di 58,90 €/MWh,
condizioni, benefici da quantificare e assenza di un tetto universale al gas.
La spiegazione è più accessibile ma non dimostra maggiore gradevolezza vocale.

**Attribuzioni da conservare.**
Restano Repubblica e ANSA per spiegazioni diverse del ritardo degli aiuti a Kiev;
Oxfam per la stima degli sfollati; l'esercito israeliano per la propria motivazione
non provata pubblicamente; gli inquirenti francesi per l'attribuzione dell'attacco;
ANSA sul bilancio serale aggiornato dei soccorsi. Il successo non è contato in
nomi eliminati. Alcune catene rimangono quasi identiche e la sanità del 13
continua a presentare quattro importi ravvicinati.

Il confronto integrale contiene tutte le sedici notizie, ciascuna con archivio,
precedente prova privata riutilizzata, nuovo writer e nuova revisione.
Non è stato prodotto o ascoltato nuovo audio: le valutazioni sulla facilità
al primo ascolto sono inferenze editoriali dal testo, non risultati su ascoltatori.

## Limite concreto e decisione produttiva

Il nuovo controllo rende visibili omissioni prima invisibili, ma la **selezione
semantica del piano non è ancora abbastanza affidabile**. Il corroboratore
riporta ancora 3.788 attribuendolo a Palazzo Chigi tramite ANSA, pur avendo la
nota primaria con 3.778 nel materiale. Altrove produce essenziali generici come
«quota ampia» e «poche risorse libere»: il decoder recupera le prove esatte,
ma writer e B devono ancora interpretare un perimetro non esplicito. Il writer
può ripescare dettagli accessori dai passaggi completi o perdere una condizione
che B giudica sostanziale.

Non si risolve attribuendo sempre prevalenza automatica alla fonte ufficiale,
riclassificando localmente per nome o aggiungendo un'eccezione per le scuole.
La parità delle evidenze, già corretta, era necessaria ma non sufficiente.
Abbiamo risolto un difetto di confronto e identificato il componente che
continua a limitare il risultato; **non abbiamo dimostrato una soluzione stabile
alla narrazione da rassegna stampa né alla sintesi numerica**.

Perciò il nuovo percorso resta disattivato. Non viene abilitato per il 14 e non
viene forzato un positivo con ulteriori prompt o richieste oltre il consenso.
La prova non collauda una riparazione completa del nuovo writer sul 13: senza
quel riscontro non si presenta l'intervento come pronto per la produzione.

## Verifiche, costi e tempi

- 69/69 regressioni pertinenti positive, senza provider pagati nei test.
- Typecheck e lint mirato positivi anche dopo le correzioni locali del decoder.
- Due fallimenti separati di `editorial-contracts-real.test.ts` riprodotti anche
  sugli adattatori precedenti: frase di fixture e vecchio prefisso cache A.
  Nessun indebolimento dei test per farli passare; log `preexisting-baseline.log`.
- Otto verifiche hash degli input/artefatti storici positive, oltre ai controlli
  sulle impronte del codice durante le richieste. Nessun job o media modificato.
- Stato produttore letto alle 18:52 locali: tre servizi caricati, DB collegato,
  prossima partenza **14 novembre 06:45**, approvazione media manuale,
  pubblicazione sito/social automatica disabilitata. Il comando carica TS a ogni
  processo: non serve una build o un riavvio per il percorso rimasto invariato.
- **13 invii complessivi**, 11 completati e 2 incerti della sospensione;
  2 ulteriori errori DNS solo locali registrati separatamente. Nessun altro reinvio.
- Usage noto: **798.750 input**, **33.982 output**; 77.056 cached input sono già
  inclusi nell'input, 499.993 cache-write sono una diversa contabilizzazione
  della stessa parte input, non ulteriori token da sommare.
- **2,00685945 USD stimati per le 11 risposte note**, con l'estimatore esistente,
  non fattura; eventuali addebiti dei due tentativi iniziali sono sconosciuti.
  Non è il costo di una normale edizione o il costo incrementale del solo piano.
- Primo invio della ripresa alle 18:27:30, ultimo controllo
  concluso alle 18:51:54: **24 min 24 s trascorsi**, incluse diagnosi e attese
  operative. Tempi provider per singola operazione nel JSON; non sommarli per
  dedurre una durata produttiva, essendoci chiamate concorrenti. Nessuna misura
  della durata di media o della futura run. Output corroborazione reale circa
  3.850–4.050 token: stessa chiamata, ma il payload aggiuntivo non è gratuito.

Artefatti privati: `.tg-artifacts/content-contract-20261113/`:
`result.json`, `confronto-integrale.md`, `recovery/<data>/copione-*.txt`,
richieste/risposte/report A/B, negativo combinato, diari originali,
`local-network-reconciliation.json`, `decoder-correction.json`, test e stato
produttivo finale. Il consenso è registrato con `retryAuthorized: true`;
il percorso è concluso e il budget non è riutilizzabile. Il `caffeinate -i`
privato termina con i processi; il servizio ordinario non viene modificato.
