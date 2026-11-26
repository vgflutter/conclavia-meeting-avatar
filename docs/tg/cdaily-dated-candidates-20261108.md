# Candidate datate e verifica corrente — 8 novembre 2026

## Causa dimostrata dalla run reale

La run privata `fb6d77df645c2b92cd3eaef3` ha ricevuto correttamente la descrizione
ANSA «Domenica termine per le offerte». Il selettore ha assegnato 86 all’ex Ilva,
ma l’ha lasciata fuori perché i due riferimenti risalivano al 6 novembre e mancava
un RSS pertinente nelle ultime 24 ore. Gli articoli avevano rispettivamente
38,88 e 38,16 ore all’istante della selezione, 09:37:02.891 UTC dell’8 novembre.

Era una condizione esplicita del prompt, confermata da due controlli applicativi
prima della ricerca: `requireFreshCandidates` richiedeva RSS entro 36 ore e uno
entro 24; `validateResearch` richiedeva ancora un riferimento RSS entro 36 ore.
Quindi un annuncio datato relativo a una scadenza attuale non poteva raggiungere
la ricerca già prevista per stabilire il suo stato corrente.

## Modifica minima

Solo il percorso `candidateOnly` cambia:

1. `selection-request.ts::buildSelectionRequest`: sostituito il requisito RSS24h
   con la distinzione fra annuncio datato e successiva verifica dello stato
   corrente. Il percorso non-candidate conserva l’istruzione precedente.
2. `freshness.ts::sourceIssues`: eliminate dal precheck candidate le due
   condizioni 36h/24h; restano i controlli finali originali e gli ID duplicati.
3. `editorial.ts::validateResearch`: sostituito il riferimento obbligatorio
   entro 36h con i riferimenti citati già validati. Restano URL pubblici realmente
   registrati, contenuto disponibile, date valide nella finestra esistente di
   sette giorni, legami fonte/fatto, ID e struttura.
4. `selection-snapshot.ts`: aggiornata l’identità del contratto attivo, così una
   selezione congelata con il requisito precedente non è riusata come corrente.

Sono rimosse quattro occorrenze del vincolo temporale anticipato: una nel prompt,
due nel precheck e una nel validatore strutturale. L’uscita dal ramo candidate
riutilizza il flag esistente; non è una nuova condizione bloccante. Nessun nuovo
campo, stato, validatore, retry, ricerca o fase.

## Garanzie rimaste

La semplice candidatura non certifica la notizia. Dopo la normale ricerca
restano obbligatorie due origini realmente indipendenti sul medesimo fatto
centrale, prove ammissibili entro 36 ore e un riscontro pertinente entro 24 ore,
verifica dello stato corrente, A/B positivi sullo stesso hash. Nessun timestamp
viene aggiornato per far risultare recente un articolo vecchio. Una pubblicazione
fuori dalla finestra di sette giorni o realmente futura resta invalida secondo
la tolleranza oraria originale, invariata.

## Prova e limiti

`dated-candidate-real.test.ts` usa i quattro record originali minimi e una
proposta sintetica esplicitamente dichiarata, costruita dai riferimenti della
vera alternativa. Gli otto test verificano ingresso nel percorso di ricerca con
date/punteggio/citazioni invariati, insufficienza finale dei vecchi RSS, requisiti
finali 24h e indipendenza, fonti future o oltre sette giorni, URL non registrati o
privati, estratti vuoti e invalidazione dei vecchi snapshot.

La risposta originale del selettore non è riscritta: la notizia esclusa resta
esclusa nello storico. Il test non dimostra che il modello la proporrà alla
prossima esecuzione né che le prove successive saranno sufficienti ad ammetterla.

La modifica è successiva alla run reale sopra citata: è validata offline, senza
un’altra run e senza API. Non aggiunge chiamate obbligatorie; una candidata prima
scartata può utilizzare la normale ricerca già prevista, entro gli stessi tetti.
Modelli, budget, A/B, audio/video, scheduler e job storici restano invariati.
