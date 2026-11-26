# Ricerca esplicativa — intervento circoscritto dell’8 novembre 2026

## Evidenze originali

Job ordinario `6af00c6d3a80c1de325ac3c4`, dossier originale `research.json`; nessun artefatto o giudizio storico è modificato. La fixture `tests/tg/fixtures/research-explanation-real-20261108.json` conserva le due richieste, le risposte grezze del provider e i riferimenti RSS iniziali effettivi.

- **Trump/DOJ**, candidato `c_ea293d652596771f0329cc02`: richiesta di 5.999 byte; `open_page` sull’articolo Open e un’azione `search` con due query. Il riscontro conserva l’annuncio di indagini e l’assenza di atti giudiziari verificati, non il risultato delle midterm, il passaggio dei poteri parlamentari da gennaio o la connessione concreta fra i due sviluppi. Le sole fonti web osservate e citate rimaste sono Open e RaiNews. ANSA e Repubblica sono dichiarate nel JSON del modello ma non osservate fra i riferimenti web restituiti: vengono correttamente escluse da quel canale, senza perdere i rispettivi RSS originali. I risultati di ricerca contengono altri URL politici, ma la loro sola presenza non prova contenuto, pertinenza o indipendenza.
- **Iran**, candidato `c_6cbe3306b145d0623491dcca`: richiesta di 4.773 byte; `open_page` su Euronews del 7 novembre e un’azione `search` con query riferite al 7 novembre. Le prove conservate riguardano le incursioni del 6 novembre, con pubblicazione AP `2026-11-06T22:14:38Z` e Euronews il 7. Nessun passaggio documentale conservato descrive il successivo episodio del mercantile: non può essere ricostruito dal codice. Il brief chiama impropriamente AP «from the same day», pur conservandone la data corretta nei metadati; questa imprecisione storica non viene riscritta dal replay.

Entrambe le risposte usano due azioni sulle tre disponibili. Il codice non impone di spenderle tutte. Non emerge un troncamento applicativo: i brief e i passaggi pertinenti arrivano integralmente a `writingEvidence`. Non è dimostrato che i contenuti non conservati fossero presenti nel testo completo effettivamente restituito al modello dal tool.

## Modifica produttiva minima

In `src/lib/tg/agents.ts::retrieveAuditEvidence` viene **sostituito** il solo punto 3 della ricerca iniziale. Prima indirizzava le keyword alla conferma/contraddizione e agli aggiornamenti di ogni affermazione proposta; la richiesta di spiegazioni era separata e successiva. Ora la stessa ricerca sui gap riguarda lo stato attuale dell’evento e l’antecedente, meccanismo o posta concreta indispensabili per comprenderlo: le affermazioni proposte sono piste, non il confine dell’indagine. Il precedente richiamo esplicativo in fondo è rimosso, mantenendo esplicita la distinzione tra domande editoriali e prove.

È una correzione di priorità nel contratto della ricerca, **non la dimostrazione di una causa deterministica di quelle omissioni né una garanzia che il modello recuperi ogni spiegazione**. Non vengono inseriti esempi, parole chiave o risposte desiderate sui due eventi. Se mancano prove esplicative il modello deve continuare a dichiarare la lacuna, senza fabbricare contesto.

Restano immutati modello, istruzioni comuni, schema JSON, fonti candidate, tre azioni web, 10.000 token massimi di output, indipendenza e corroborazione, lookup di A, scadenze, cache e ricevute. Le query `purpose=verification` risultano byte-identiche al contratto precedente. La modifica alla ricerca iniziale cambia regolarmente la sua chiave di query, senza rinnovare ricevute storiche. Nessuna funzione, fase, chiamata, retry, criterio bloccante o stato nuovo.

Dimensione delle richieste iniziali nei due replay: **+70 byte / +11 parole** ciascuna. Nessuna previsione di costi reali o benefici editoriali viene ricavata da risposte simulate.

## Verifiche offline

Comando:

```sh
node --conditions=react-server --import tsx --test tests/tg/research-explanation-real.test.ts tests/tg/research-context-real.test.ts tests/tg/writer-context-real.test.ts tests/tg/evidence-relevance.test.ts
```

**24 test superati**, compresi i due output reali dell’8 novembre, il precedente caso ANAC, il trasporto dei passaggi al writer e i casi negativi di URL inventati, non citati, appartenenti ad altri eventi o osservati soltanto come hit. Tutto il traffico viene intercettato con credenziali sintetiche; zero API pagate. Il replay conserva il vecchio risultato, non simula un recupero riuscito di contesto assente. Due regressioni verificano il lookup di verifica invariato e il riuso del dossier valido senza un’ulteriore chiamata né aggiornamento di data o ID.

Lint mirato su `agents.ts` e sul nuovo test: positivo. La verifica generale e la successiva singola run editoriale autorizzata sono responsabilità dell’integrazione complessiva, non vengono avviate da questo task.
