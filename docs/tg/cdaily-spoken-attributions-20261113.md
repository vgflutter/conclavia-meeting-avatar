# Conclavia Daily — attribuzioni nel parlato, 13 novembre 2026

> Intervento successivo nello stesso giorno: la vista ridotta di revisore/B e la
> relativa cache sono state corrette. Le istruzioni narrative precedenti restano
> in vigore dopo una nuova prova integrata con regressioni.
> [Stato tecnico attuale e validazione](cdaily-narrative-evidence-parity-20261113.md).

**Decisione: variante non adottata.** La prova reale autorizzata è conclusa:
tre revisioni, sei A/B e un controllo negativo, dieci chiamate su dieci.
Produzione, scheduler, job, media e pubblicazione restano invariati. La prossima
run ordinaria mantiene la regola narrativa esistente, oltre alle modifiche già
integrate in precedenza; questo intervento non ne disattiva nessuna.

Il problema editoriale resta aperto. La nuova formulazione migliora singole
catene di attribuzione, ma non produce un vantaggio generale convincente.
Il servizio sul maltempo che ha motivato la richiesta rimane identico alla
revisione attuale. Altrove la variante introduce nuove citazioni o ripristina
un tramite che la revisione attuale aveva già eliminato.

## Diagnosi: dove nasce il tono da rassegna

Nella bozza originale del writer del 13 novembre sono già presenti «AGI
segnalava», «Rai riferisce» e «l’aggiornamento ANSA ... indica». Il revisore
conserva i primi due e trasforma l'ultimo in «secondo l’aggiornamento ANSA».
Non sono aggiunte del recupero A/B: il tono nasce nel writer e passa attraverso
una revisione conservativa.

Il writer ha già istruzioni per raccontare direttamente i fatti accertati,
conservare la provenienza completa nei metadati e mantenere nel parlato autore
e qualificazioni sostanziali di accuse, stime e interpretazioni. Il dossier
propone spesso i fatti nella forma «testata riferisce»; tali proposte sono
esplicitamente etichettate come ipotesi da verificare, ma costituiscono comunque
un modello di formulazione disponibile al writer. Non manca un generico invito
a scrivere come un giornalista.

La regola del revisore, invece, consente di eliminare il tramite soltanto
«quando l'origine documentata resta chiara». Non esplicita la distinzione fra
conferma del nucleo dell'evento e riscontro indipendente del singolo dettaglio,
né quella fra autore di una dichiarazione e catena degli intermediari.
Questo è il solo punto decisionale modificato nella prova.

## Che cosa distingue davvero il dossier

Le fonti conservano URL, editore, date, estratti e gruppi di provenienza; il
dossier aggiunge passaggi acquisiti e brief con limiti e contraddizioni. La
corroborazione sul nucleo di una notizia non è un'attestazione indipendente di
ogni frase o cifra. Un gruppo editoriale non è, da solo, prova di un'origine
giornalistica indipendente. Non esiste un'etichetta affidabile per ogni singola
asserzione che autorizzi automaticamente la rimozione del nome della testata.

Nel maltempo del 13 novembre:

- Circa cento residenti di Casette e Forno impossibilitati a rientrare è la
  stima del resoconto AGI del mattino del 12.
- Oltre 250 interventi nello Spezzino è il dettaglio del singolo articolo Rai
  acquisito. La frase non identifica un comunicato originario dei soccorritori.
- Sedici soccorsi a Ventimiglia è l'aggiornamento ANSA delle 21:03 del 12,
  successivo a resoconti discordanti. Non diventa automaticamente un bilancio
  finale indipendentemente confermato.

La conferma generale delle frane e degli allagamenti non basta a certificare
separatamente tutti e tre i bilanci. Non sarebbe corretto togliere tutti i nomi
o inventare un'attribuzione diretta alle autorità.

È emerso anche un limite distinto di trasporto: `narrativeEvidence` esclude le
voci del dossier con `acquisition`. Il writer riceve gli estratti normalizzati
degli articoli; il revisore, e B quando confronta la bozza originale, ricevono
gli estratti registrati e i brief web, ma non questi ulteriori passaggi. Nel
caso Rai manca quindi nella loro vista il paragrafo sui 250 interventi; nel caso
Lutnick manca il paragrafo ANSA con la citazione della portavoce a NBC. Il testo
originale può riportare quei dettagli, ma non equivale a una fonte indipendente.
La vista non è stata cambiata durante questa prova: correggere contemporaneamente
il trasporto avrebbe impedito di isolare l'effetto della regola sulle attribuzioni.
Non dichiariamo risolto questo limite né deduciamo che spieghi da solo il tono
del writer, che già riceveva gli estratti.

## Modifica sperimentale esatta

Nel solo prompt privato del revisore è stata sostituita questa clausola:

> Integra naturalmente le attribuzioni necessarie: conserva chi sostiene stime,
> accuse e ricostruzioni; elimina un tramite giornalistico soltanto quando
> l'origine documentata resta chiara.

Con:

> Decidi le attribuzioni sul singolo fatto, non sul numero di testate che
> trattano l'evento. Racconta direttamente i fatti riscontrati in documenti
> primari o in origini indipendenti pertinenti; più riprese dello stesso
> resoconto non bastano. Per dichiarazioni, stime, accuse e valutazioni conserva
> il soggetto responsabile documentato, senza recitare la catena dei tramiti.
> Mantieni la testata quando resta l'unica origine di una ricostruzione o di
> un'informazione non verificata autonomamente. Non sostituire attribuzioni
> superflue con cautele impersonali.

La sostituzione aggiunge 369 caratteri, senza un nuovo blocco generale di stile.
Writer, altre istruzioni del revisore, dossier, modello Sol low, parametri,
schema, scaletta, identità e numero delle notizie, A/B, fallback e approvazione
manuale non cambiano. La regola numerica produttiva resta quella esistente:
la variante numerica precedente non è stata riattivata.

## Confronto reale controllato

Tre edizioni congelate, otto servizi ciascuna. Le tre revisioni attuali sono
riutilizzate senza ripagarle: le loro richieste coincidono con quelle ricostruite
dal componente corrente. Per ogni variante cambia soltanto la clausola sopra;
input e schema sono identici al rispettivo controllo. Nessuna ricerca nuova.

| Edizione | Parole revisione attuale | Parole variante | A | B |
| --- | ---: | ---: | --- | --- |
| 8 novembre | 737 | 734 | Positivo | Positivo, nessuna omissione sostanziale |
| 10 novembre | 958 | 981 | Positivo | Positivo, nessuna omissione sostanziale |
| 13 novembre | 1.055 | 1.021 | Positivo | Positivo, nessuna omissione sostanziale |

I controlli sono legati ai nuovi hash, e B attesta l'hash della rispettiva
bozza originale. Apertura, data, chiusura, titoli, cartelli, fonti, regia e tutti
i campi diversi dal testo modificabile coincidono con la bozza. Questi confronti
non sono prove d'ascolto di un nuovo audio né misurazioni su ascoltatori.

Gli A usano le evidenze e l'orologio storici: 8 novembre 05:47:45.800Z,
10 novembre 05:52:04.136Z e 13 novembre 05:51:23.605Z. È riutilizzato il
trasporto compatto A già verificato nelle prove precedenti, con ricevuta della
trasformazione senza perdita. Nessuna soglia o istruzione di A/B è allentata.
I report hanno l'ora reale delle nuove chiamate; non rinnovano l'attualità delle
edizioni archiviate e non ne autorizzano la pubblicazione.

## Esempi reali e verifica delle rimozioni

**Tajani, 8 novembre: alleggerimento corretto.**

Prima: «Secondo il Fatto Quotidiano, citato dall’ANSA, il gruppo di hacker
Noname057 avrebbe pubblicato dati e offerto denaro per ottenere altre
informazioni anche sul procuratore di Roma Francesco Lo Voi».

Dopo: «Secondo il Fatto Quotidiano, il gruppo di hacker Noname057 avrebbe
pubblicato dati e offerto denaro per ottenere informazioni anche sul procuratore
di Roma Francesco Lo Voi».

Il RSS ANSA e il brief congelati identificano il Fatto come origine della
ricostruzione. La variante elimina il tramite ANSA, mantenendo il Fatto,
«avrebbe» e l'incertezza tecnica su autori ed esposizione. Non presenta
l'attribuzione agli hacker come verificata autonomamente.

**Lutnick, 13 novembre: più scorrevole, con un limite da non ignorare.**

Prima: «... una testimonianza al Congresso del segretario al Commercio Howard
Lutnick: lo riferisce ANSA, citando NBC e la portavoce del segretario».

Dopo: «... una testimonianza al Congresso del segretario al Commercio Howard
Lutnick, confermata dalla sua portavoce».

Il paragrafo ANSA acquisito documenta effettivamente la portavoce a NBC
sull'accettazione di presentarsi al Committee. La catena si accorcia e resta il
soggetto responsabile. Tuttavia quel paragrafo non era nella vista del revisore;
«confermata» richiede inoltre prudenza: accettare di presentarsi non dimostra
un calendario definitivo. Non viene aggiunta una data di audizione. Questo
vantaggio locale non basta a validare il nuovo criterio su tutte le notizie.

**Kushner, 13 novembre: rimozione non sufficientemente dimostrata sicura.**

Prima: «Kushner parla di “progressi significativi”, secondo quanto riportato
dall’agenzia russa Tass: è una sua valutazione, non l’annuncio di un accordo
di pace».

Dopo: «Kushner parla di “progressi significativi”, ma la sua valutazione non
equivale all’annuncio di un accordo di pace».

Il responsabile della valutazione e il limite sull'accordo restano, ma lo
specifico estratto acquisito è ANSA che scrive «Lo annuncia l'agenzia russa
Tass». Non è presente una trascrizione pubblica primaria o un riscontro
indipendente di quella dichiarazione. Secondo il criterio stringente richiesto,
non consideriamo dimostrata la sicurezza di togliere il canale unico. Non è una
nuova affermazione di pace raggiunta; è una perdita di provenienza che gli A/B
positivi non risolvono editorialmente. La valutazione è distinta dal caso
Tajani, in cui la testata all'origine della ricostruzione rimane.

**Sanità, 10 novembre: regressione editoriale.**

Prima: «Sul finanziamento sanitario, la Corte rileva che dei 2,4 miliardi di
euro di aumento del Fondo soltanto 138 milioni possono essere utilizzati dalle
Regioni senza una destinazione già stabilita».

Dopo: «Sul finanziamento sanitario, Quotidiano Sanità riporta un altro
rilievo della Corte: dei 2,4 miliardi di euro di aumento del Fondo sanitario,
soltanto 138 milioni possono essere usati dalle Regioni senza una destinazione
già stabilita».

Le cifre e la Corte restano corrette rispetto al congelato. La variante
reintroduce il tramite invece di migliorare una frase che già funzionava.
Il RSS stesso attribuisce il rilievo alla Corte; non emerge un nuovo motivo
documentale per pronunciare di nuovo il nome della testata.

**Maltempo, 13 novembre: nessun cambiamento.** La sequenza AGI–Rai–ANSA resta
identica. Le attribuzioni locali hanno una funzione di delimitazione delle
evidenze, ma la variante non ne migliora l'integrazione narrativa. Anche il
servizio sugli aiuti italiani del 10 conserva la successione di spiegazioni
ANSA–Repubblica–ANSA e una costruzione passiva più pesante.

La variante aggiunge inoltre Adnkronos ai tre familiari trovati morti a
Cracovia, ANSA all'indagine sulle minacce alle scuole e Euronews ai danni ai
reparti dell'ospedale Nasser. Sono precisazioni coerenti con il singolo
resoconto, ma non costituiscono un miglioramento generale del ritmo. Non si
giudica la qualità contando i nomi: si verifica la loro funzione concreta.

I servizi già riusciti su Gaza e sicurezza informatica del 10 restano
identici. Altri passaggi vengono riformulati senza un vantaggio evidente;
sull'apertura israeliana si aggiunge anche una spiegazione già implicita sulla
maggioranza ancora da costruire. Non viene imposta alcuna quota di testo da
conservare o modificare.

## B e omissioni: controllo positivo e negativo

B non impone la conservazione dell'intera catena: la revisione attuale del 10
aveva già eliminato Quotidiano Sanità mantenendo la Corte, mentre quella del
13 aveva già eliminato ANSA mantenendo Tass nella frase su Kushner. I tre nuovi
B accettano le varianti con zero omissioni sostanziali dichiarate.

Il controllo negativo toglie Repubblica dalla frase dell'8 sulle 700 mila
persone e circa 70 mila tende, mantenendo cifre e assenza di conferma
indipendente. B lo blocca esplicitamente: per cifre non confermate,
la provenienza è una qualificazione sostanziale e la sua eliminazione le
trasforma in un'affermazione diretta del notiziario. Non è quindi necessario
allentare il controllo delle omissioni per eliminare un tramite superfluo.

Sull'8 B formula anche un suggerimento non bloccante per «il otto» nella data
storica registrata. È testo bloccato preesistente, non introdotto dalla
variante; non viene modificato retroattivamente.

Gli A/B positivi attestano i loro controlli sul materiale congelato, non
l'eliminazione di ogni rischio semantico o una superiorità narrativa. Il caso
Tass è un limite concreto evidenziato dal confronto editoriale ulteriore.

## Verifiche, consumi e stato produttivo

- 37 test mirati superati: revisione/fallback/hash, contesto writer, B,
  riferimenti A, qualificazioni e semantica delle origini.
- `npm run typecheck`: superato.
- Lint mirato sui componenti e test pertinenti: zero errori e zero avvisi.
- Venti impronte di codice/configurazione e artefatti storici protetti
  confrontate prima e dopo: invariate. Tutte le scritture della prova sono nei
  nuovi artefatti privati; nessuna scrittura a database o job, nessuna chiamata
  di voce, ASR, rendering, caricamento o pubblicazione.
- Dieci tentativi riusciti, nessun addebito incerto e nessun retry: 302.819 token
  input, 20.895 output. Stima dello stimatore esistente **1,036605 USD**, non
  fattura del provider. Chiamate dal 13 novembre 10:57:18.296Z alle
  11:01:40.552Z, circa 4 minuti e 22 secondi di intervallo complessivo.

Nessuna modifica narrativa viene integrata. Non servono build, deploy o riavvio
per attivare una variante che è stata respinta; non vengono toccati scheduler
o configurazione. Le istruzioni attuali, A/B, fallback, approvazione manuale,
stacchi approvati e correzione già integrata del trasporto delle evidenze
all'arricchimento restano in vigore. Il problema della vista ridotta del
revisore è documentato, non corretto o validato incidentalmente.

Il 3.788 delle scuole resta nel dossier storico e nei media del 13. I positivi
di questa prova non annullano la discordanza con il 3.778 della nota primaria
recuperata nella verifica precedente: la correzione del job richiede un
intervento separato prima dell'approvazione, qui non autorizzato né eseguito.

## Artefatti privati

Directory: `.tg-artifacts/attribution-review-20261113/`.

- `confronto-integrale.md`: testi integrali writer/attuale/variante e note su
  tutti i 24 servizi; `editorial-assessment.json`: valutazione strutturata.
- `manifest.json`, richieste `baseline-request.json` e `variant-request.json`:
  condizioni controllate e unica sostituzione di istruzioni.
- Per edizione: `variant-script.json`, richieste/risposte/report A e B,
  `audit-transport-proof.json`; per l'8 anche `negative-script.json` e report B.
- `result.json`, `usage-summary.json`, `provider-calls.jsonl`,
  `preservation-before-api.json`, `preservation-after-api.json` e log delle
  verifiche: esiti, hash, dieci chiamate effettive e perimetro conservato.

Le tre revisioni attuali riutilizzate non sono tre nuove chiamate. Nessun
ulteriore tentativo è autorizzato dal budget esaurito di questa prova.
