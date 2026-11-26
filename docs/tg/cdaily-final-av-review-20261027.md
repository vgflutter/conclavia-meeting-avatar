# CDaily — review finale audiovisiva e preparazione del 28 ottobre

L’utente ha delegato la review finale e le correzioni necessarie per utilizzare la base Combinata nel giro di domani. Non è un’approvazione editoriale di una nuova puntata o una richiesta di pubblicazione.

## Esito

La base audiovisiva è utilizzabile per la prossima produzione. Ho rivisto la preview adattiva nei due formati, i passaggi di regia e i cartelli; ho inoltre campionato apertura, tutte le sette notizie e chiusura dal manifesto storico, attraverso il profilo del produttore ordinario. Quaranta fotogrammi di scena e due fotogrammi della tenuta sui commenti: nessun overflow, intersezione testo–testa/mani o box fuori quadro. Il gesto verso il basso è leggibile nella tenuta. Non ho rilevato altri difetti visivi bloccanti nei campioni esaminati.

Il volto e il busto conservano l’impostazione frontale della base approvata. Non ho modificato ulteriormente la recitazione o riaperto il design. Il campionamento non certifica ogni frame di un master completo futuro.

## Correzioni concrete

1. **Il produttore ordinario non usava le opzioni della preview.** `renderMedia` ora legge gli stessi timestamp nativi conservati in `word-timings.json` e passa `direction: adaptive` e `performance: conversational` al renderer locale del Mac. È il profilo `cdaily-combined-adaptive-v1`. Il renderer restituisce il profilo effettivamente preparato; un renderer vecchio viene rifiutato prima dell’encoder, senza ripiegare silenziosamente sulla versione statica. Tempi mancanti, impossibili o riferiti a un testo diverso bloccano il rendering senza nuove richieste vocali.
2. **Cartelli numerici:** il “24” nell’attribuzione “Il Sole 24 Ore” poteva diventare un dato grafico. I numeri interni ai nomi degli editori sono ora esclusi. Le date conservano il mese scritto nel fatto originale: “3 novembre”, non un “3” isolato. Test di regressione sul caso.
3. **Cartelli delle nuove edizioni:** le etichette brevi fornite esplicitamente restano supportate. Nel percorso automatico vengono usati soltanto fatti completi già verificati, entro 84 caratteri; l’eventuale attribuzione iniziale al medesimo editore viene spostata nella fonte già visibile. Non vengono tagliate qualificazioni, negazioni, attribuzioni personali o clausole. Un fatto lungo resta nel copione e nelle prove ma non diventa un cartello denso: Alex occupa la composizione centrale. Non è una modifica della selezione editoriale e non richiede un riassuntore AI.

La ricevuta privata `render-profile.json`, scritta soltanto dopo il successo dei due video, conserva profilo, hash del manifesto, hash dei tempi, opzioni di delivery e testi delle schede. Non è un nuovo asset pubblico.

Sul manifesto storico, il piano automatico ammette due schede: “3 novembre” e “83,7 anni”. La scheda “9,6%” della preview resta un esempio con etichetta breve esplicitamente preparata; il fatto integrale è troppo lungo per il fallback automatico e viene mantenuto nel parlato. Questa differenza è deliberata e non viene spacciata per un’identità delle didascalie di prova con quelle di ogni futura edizione.

## Verifiche completate

- 19 test unitari pertinenti passati: profilo di produzione (3), regia e numeri/attribuzioni (5), Alex 2 (6), gate storici (5).
- 4 test locali reali passati: entrypoint standard con fixture sintetica di due secondi nei due formati e rifiuto di un renderer precedente; controllo dell’etichetta sui pixel codificati landscape/portrait e della sua assenza nei frame ordinari.
- Il test standard ha realmente prodotto H.264/AAC 9:16 e 16:9 con `renderMedia` e il server Mac, senza Codex come orchestratore dei singoli frame. È un test tecnico su fixture, non una generazione editoriale autonoma con provider reali.
- Build finale Meeting con `.next-build-avatar`, typecheck, lint mirato, `git diff --check` positivi. Identità: tutti i 17 asset/impostazioni corrispondono. Nessuna modifica nuova al kit, a Onboarding o ai componenti di corpo/viso/gestualità.
- Controllati il copione e tutti i 785 ancoraggi reali del manifesto storico con il nuovo preparatore; fonte congelata immutata. Nessun marker incerto o take cancellato o rigenerato.
- Il campionamento delle scene ha richiesto 72,77 s; i due fotogrammi aggiuntivi della tenuta 4,41 s. Il test dell’entrypoint ordinario, compreso il rifiuto del renderer vecchio, circa 6,31 s. Non sono stime di un Daily completo.
- Due problemi iniziali del solo harness (fixture priva dell’intento e interop ESM/CommonJS) sono stati corretti prima dei risultati positivi. Nessun provider è stato chiamato nei test.

Dati e fotogrammi privati: `.tg-artifacts/rehearsals/2026-10-27/alex2-r26-historical/final-readiness-review/report.json`, `closing-report.json`, `landscape-overview.png`, `portrait-overview.png`. Le preview adattive esistenti sono state riusate, non renderizzate di nuovo. Nessun Daily completo generato.

## Stato effettivo per domani

Verifica di sola lettura del Mac, eseguita fuori dalle restrizioni di rete del sandbox:

- Alimentazione AC, batteria al 100%; Node, FFmpeg, FFprobe, SSH, Chrome e configurazione privata presenti.
- Servizi `daily-mongo`, `daily-awake`, `daily-production` caricati; database connesso.
- Prossimo avvio: **28 ottobre 2026, 07:30 Europe/Rome**, equivalente a `2026-10-28T06:30:00Z`.
- Configurazione invariata: `full`, `textReviewMode: manual`, produzione alle 07:30, obiettivo pubblicazione 08:15. Il giro corrente del 27 risulta `editorial_ready`, in attesa di conferma; non è stato ripreso o sostituito.
- Presenza della configurazione AI/voce e ricevuta Alex 2 verificate. Nessuna nuova interrogazione del saldo o prova di generazione ai provider: crediti, disponibilità e tempi reali restano da osservare nell’esecuzione ordinaria.

Domani parte la preparazione del copione con i controlli A/B; la produzione audiovisiva segue **il vero OK dell’utente su quel testo**. Non è stata inventata una conferma né tolto il gate per ottenere un video automatico. Obiettivo 08:15 e finestra 08:45 invariati; nessuna garanzia di uscita prima del controllo reale dei provider e dei tempi editoriali.

Nessuna nuova edizione, voce, richiesta OpenAI/ElevenLabs, pubblicazione, modifica al calendario o ai modelli. La prossima esecuzione ordinaria resta il test dei tempi e dell’autonomia editoriali.
