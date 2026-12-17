# Daily Italia del 13 dicembre 2026

Verifica eseguita la sera del 12 dicembre. Tutti gli orari sono di Roma.
Il piano persistente prevede l’avvio automatico alle **06:00**. L’obiettivo
è pubblicare sul sito entro le **07:00**. La prima esecuzione reale del nuovo
percorso deve ancora avvenire.

## Cosa succede al mattino

| Ora | Azione | Riscontro |
| --- | --- | --- |
| 05:55 | Il servizio indipendente controlla il piano nel database e il servizio principale. Se la lettura fallisce verifica il tunnel Mongo gestito. | Ricevuta privata del controllo e servizi Mac |
| 06:00 | Il produttore seleziona le notizie, scrive il copione, produce i media, pubblica sul sito e verifica l’uscita. Gestisce i rinvii tecnici e le interruzioni temporanee del trasferimento. | Un’edizione per data e conferma della stessa chiave nell’indice e nella release pubblica |
| Ogni minuto | Il timer ordinario verifica se può proseguire. Il sito pubblica appena riceve il pacchetto tecnico completo. | Ricevuta del database, indice del giorno e release con la stessa chiave |
| Dalle 07:00 | Il timer di riserva verifica ogni cinque minuti la consegna. Se necessario esegue direttamente il comando protetto per la data corrente. | `mac-last-recovery.json` distingue attività, attesa tecnica, sito pubblicato, consegna pronta e blocchi |
| Alle ore 06:25, 07:25 e poi ogni ora fino alle 22:25 | Work cerca la consegna completa per i canali autorizzati. Il controllo del funzionamento di Work è programmato al minuto 50. | Esiti reali di Work e delle singole piattaforme |

Il servizio di recupero usa l’ora di Roma e i dati dell’edizione corrente. Una
produzione che avanza può superare le 07:00. Il timer di riserva funziona anche
se il servizio `me.conclavia.daily-production` non si è avviato o ha scritto
un messaggio recente prima di fermarsi. Usa lo stesso blocco di esclusione
e i risultati già salvati. Rispetta pause,
richieste temporaneamente rinviate, blocchi permanenti e addebiti incerti.

## Blocchi già osservati e copertura

Le 28 date dal 15 novembre al 12 dicembre hanno tutte una ricevuta di
pubblicazione. Per 20 date il contatore supera un tentativo. Conta le prese
in carico, comprese le riprese assistite. Non misura da solo gli errori.
Il 12 dicembre il rilascio è arrivato alle 15:55 dopo 36 tentativi.
La [cronologia fino all’11](cdaily-publication-simplification-20261211.md)
e il [registro del 12](cdaily-run-20261212.md) riportano le cause e i limiti
della ricostruzione.

| Rischio | Comportamento del 13 |
| --- | --- |
| Corroborazione, A/B, correzioni ripetute, riscontro di attualità scaduto, giudizio AI finale | Il contratto `source-based` usa selezione e stesura con attribuzione. Nessuna verifica indipendente dei fatti. La ricevuta espone le verifiche effettivamente svolte. |
| Annunci precedenti e selezione | La soglia ordinaria è di 24 ore. Una fonte precedente può sostenere un appuntamento esplicitamente previsto per oggi. Il selettore confronta fino a 18 proposte, con un massimo di otto notizie in scaletta. [Criteri e limiti](cdaily-automatic-release.md#copertura-e-consumi). |
| Copione troppo lungo, frasi fisse | Lo schema riserva sette segmenti per apertura, data e chiusura entro i 70 ammessi. Il writer riceve il limite del master inferiore a dieci minuti. Resta determinante il tempo audio misurato. |
| Titoli disordinati con identificativi numerici | Titoli e schede seguono lo stesso ordine del parlato. Il caso con quattro identificativi misti produce la stessa scaletta sul sito e nelle copertine. |
| Database o controller interrotto | Compressione zlib, letture limitate nel tempo, recupero dal punto salvato. Due letture riuscite a distanza di tre minuti con la stessa revisione e senza prenotazione consentono al produttore di chiudere il proprio gruppo di produzione rimasto appeso. Un errore di lettura azzera il conteggio. |
| Voce, allineamento e crediti | Riutilizzo delle registrazioni valide e dei tempi misurati. Nessun azzeramento di contatori o reinvio automatico di una sintesi con addebito incerto. |
| Browser o encoder fermo | Dopo 180 secondi senza completare un singolo passaggio o lotto di fotogrammi, il worker può registrare un errore tecnico e riprendere dal master salvato. Il limite si rinnova durante il lavoro. Un formato incompleto può richiedere un nuovo render. |
| Trasferimento interrotto o ricevuta persa | I prefissi verificati si riusano. Con una ricevuta registrata e corrispondente il timer verifica direttamente la chiave pubblica, anche quando lo stato interno è ancora `ready`. |
| Copertine o Short in attesa | L’integrale rimane pubblico. Work attende la consegna congiunta, incluse le assenze motivate. Il controllo confronta `delivery.releaseSha256` con `release.sha256`. «Ma quindi?» è indipendente. |

## Prove e limiti

- Piano letto da Mongo, nessuna edizione del 13 prenotata in anticipo,
  indice univoco per data ed edizione, cinque ping da 30 a 36 ms. Il test
  del calendario consente la partenza dalle 06:00 e la ripresa alle 07:00.
- Alle 21:35 hanno risposto 30 feed su 31. Libero non era disponibile.
  Sono stati raccolti 1.035 articoli distinti, 583 nelle ultime 24 ore.
  La raccolta reale userà i dati disponibili alle 06:00.
- Alle 23:12 hanno risposto di nuovo 30 feed su 31. La preparazione locale
  della richiesta ha incluso 955 riferimenti invece di 946 sullo stesso
  insieme di 1.036 articoli. Dei 584 recenti sono rimaste fuori solo 11
  copie con testo e origine già rappresentati. Nessun invio al modello.
- Sui sette cataloghi finali del 6–12 dicembre il confronto locale ha aggiunto
  51 riferimenti lasciando intatti quelli già visibili. Riutilizzando le proposte
  archiviate, le otto scelte per giorno hanno conservato ordine e citazioni.
  La prova non anticipa la risposta del modello al nuovo testo di selezione.
- Dopo la modifica sono passati i 98 test mirati su selezione, produzione,
  pianificazione e consegna, oltre a TypeScript ed ESLint sui file interessati.
  La selezione estesa di 300 test include quattro fallimenti riprodotti anche
  in una copia isolata con i moduli editoriali precedenti. Due riguardano il
  modello atteso e le riserve geografiche di `event-catalog-real`. Altri due
  riguardano il bersaglio di una correzione A/B in `ilva-recovery-real`.
  La prova sulla scadenza ex Ilva nel nuovo percorso è superata.
- Modelli OpenAI raggiungibili, saldo residuo non verificato. Alex 2 e
  modello vocale disponibili, 46.024 unità residue al controllo. Verificati
  25 elementi dell’identità visiva. Circa 98 GiB liberi sul Mac e 10,8 GB
  sul server al controllo.
- Publisher del sito attivo e compatibile con il nuovo formato. L’artefatto
  ricompilato corrisponde byte per byte a quello attivo. Controllati pagina,
  indice, release e accessibilità dei quattro media del 12. Nessuna
  sostituzione o nuova pubblicazione.
- Il LaunchAgent di recupero è registrato al login. Primo avvio e controllo
  automatico delle 21:45 conclusi in attesa del 13. In Mongo isolato due
  richieste concorrenti hanno creato un solo lavoro. Un’interruzione al
  render è stata recuperata alle 07:00 simulate senza ripetere stesura o
  voce. Una seconda prova ha verificato il vero comando di lettura del
  supervisore con entrambe le prenotazioni, attese, blocchi e ricevute.
- Superati 200 test mirati Meeting e, separatamente, la prova di integrazione
  del supervisore su Mongo temporaneo. In Deploy sono passati 104 test Node,
  87 Python e il controllo Caddy. Nessuna inferenza a pagamento nei test.
- Nella prima esecuzione delle suite storiche estese sei test non sono
  stati superati. Riguardavano
  una soglia del vecchio profilo v2, due messaggi di rifiuto, un limite alle
  revisioni ritirato, un controllo del precedente archivio nell’invio social
  diretto e un test che tratta due URL ANSA come fonti indipendenti.
  Sono percorsi separati dal Daily automatico da fonti con pubblicazione sul sito.

## Ultima verifica della sera del 12 dicembre

- Nel campione delle 23:37 hanno risposto 30 feed su 31, con 1.036 articoli
  distinti da 20 gruppi di origine. Libero ha risposto HTTP 404. Si è mantenuto
  l'indirizzo configurato. Alla soglia delle 06:00 del 13 dicembre sarebbero
  ancora recenti 526 riferimenti, di cui 515 presenti nel catalogo preparato.
  Tutti i 495 gruppi con riferimenti recenti avevano almeno un articolo
  rappresentato. La prova riguarda quel campione, non le notizie della mattina.
- I sette master del 6–12 dicembre durano da 338,24 a 414,02 secondi,
  con mediana 370,34 secondi. L'ordine dei capitoli segue il parlato in tutti
  e sette. I tempi sono stati misurati prima del cambio di metodo.
- Superate 271 prove con Mongo temporaneo e cinque prove separate di connessione
  e timeout, senza salti. Fra queste, la presa in carico dopo un'interruzione
  prima della raccolta, l'addebito incerto, le scadenze esplicite, l'ordine
  dei capitoli, il limite di durata e il recupero delle 07:00. Superati anche
  TypeScript ed ESLint sui file interessati. Nessuna richiesta AI o vocale
  a pagamento e nessuna nuova edizione creata in produzione.
- Il test sul vecchio limite di tre correzioni ora segue la
  [decisione del 3 novembre](cdaily-revision-budget-20261103.md) e verifica
  separatamente i limiti ai tentativi tecnici e l'autorizzazione esplicita.
  I cinque casi storici rimanenti non fanno parte di questa verifica mirata.
- Le prove locali sono in `.local/daily-last-review-20261213/`.

## Verifica del 13 dicembre prima delle 06:00

Alle 01:11 il piano effettivo indicava avvio alle 06:00, produzione automatica
e nessuna edizione del 13 già creata. Entrambi i timer erano caricati. Il Mac
risultava collegato all’alimentazione. La lettura usata per la selezione ha
recuperato gli otto servizi del 12. Anche lo storico richiesto dal publisher
del sito era leggibile per tutte le date dal 6 al 12 dicembre.

Superati 302 test mirati, TypeScript ed ESLint sui file interessati. Le prove
hanno simulato le due partenze da zero, la ripresa nello stesso giro dopo un
rinvio tecnico, la perdita della risposta dopo il trasferimento, un indice in
ritardo e due processi che trovano contemporaneamente un blocco abbandonato.
Le verifiche delle prenotazioni hanno usato Mongo temporaneo. Nessuna
generazione o pubblicazione reale in queste prove. Esito dei test in
`.local/daily-primary-20261213/validated.tap`.

## Condizioni operative

Il Mac deve restare con coperchio aperto, sessione attiva, connessione e
alimentazione. Per questa notte è stata aggiunta una protezione temporanea
contro lo stop per inattività. Termina alla consegna completa, al 25% di
batteria o entro le 07:30 del 13 dicembre. Non cambia le preferenze di
sistema e non sopravvive al logout. Un Mac spento o sospeso non può produrre.

Le ricevute tecniche locali sono in `.local/daily-recovery-20261213/`.
Per lo stato corrente usare `npm run daily:mac -- status` in Meeting.
[Guida Mac](cdaily-mac-producer.md) · [Contratto del Daily](cdaily-automatic-release.md)
