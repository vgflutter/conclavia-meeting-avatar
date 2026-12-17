# Daily automatico Italia

Dal 13 dicembre 2026 il Mac avvia il Daily automatico alle **06:00 Europe/Rome**.
Il flusso delle **06:00** deve pubblicare sul sito appena i file sono pronti
e verificare l’uscita. L'obiettivo è concludere prima delle **07:00**.
Il timer principale ha un avvio esplicito alle 06:00 e ricontrolla il piano
nel database ogni 60 secondi. La riserva delle 07:00 ha un proprio timer
e può avviare il recupero anche se il produttore principale è fermo.

## Costi delle due richieste

Il Daily usa GPT-6.2 Sol per la selezione e GPT-6.3 Astra per il copione.
Entrambe le richieste usano `prompt_cache_options.mode = "explicit"` con
input testuale senza punti di salvataggio. In questa modalità OpenAI
[esclude la lettura e la scrittura della cache del prompt](https://developers.openai.com/api/docs/guides/prompt-caching).
Il selettore legge la raccolta dell'edizione. Il confronto con i giorni
precedenti resta confinato alla scelta delle notizie. Le ricevute locali
del lavoro consentono di recuperare le fasi già pagate della stessa edizione.

Per la stesura breve, i riferimenti alle fonti usano identificativi locali
come `s0`. Astra riceve testata, data, titolo, estratti e paragrafi.
Gli URL restano nel dossier e sul sito. Il sistema ripristina gli ID
originali prima del salvataggio e della verifica delle citazioni. Quando
il contesto richiede gli URL per attribuire i passaggi, conserva il formato
completo nella stessa chiamata.

Il registro `provider-calls.jsonl` riporta i token per fase. Per verificare
il risparmio controllare `inputTokens`, `outputTokens`, `cachedInputTokens`
e `cacheWriteTokens`. Le prenotazioni di budget rimangono prudenziali
anche in assenza di valori di utilizzo. Per le prove usare le
[modalità private a fase singola](cdaily-private-editorial.md).

## Obiettivo editoriale

Chi ascolta per la prima volta deve poter capire la notizia anche senza vedere
lo schermo. Si parte dallo sviluppo principale, spiegando chi è coinvolto e
che cosa cambia quando le fonti lo documentano. Si chiariscono sigle, ruoli
e termini tecnici. I numeri essenziali conservano unità e periodo di riferimento.
Si distinguono le proposte dalle decisioni e dagli effetti già osservati.

La stesura apre con il fatto e le sue conseguenze. Nelle storie che proseguono
racconta lo sviluppo e dà a chi ascolta per la prima volta il contesto essenziale.
Le reazioni di protocollo e gli elenchi di passaggi istituzionali lasciano spazio
alla spiegazione. Dal 14 dicembre la voce e le grafiche evitano i nomi delle
testate. Dalla revisione del 14 dicembre il copione esclude anche i richiami
indiretti come «il quotidiano riferisce». La stessa indicazione vale per
titoli, schede, descrizione e Short. Si indica chi ha fatto la dichiarazione
o prodotto i dati. Se le ricostruzioni divergono, si espone quanto condiviso
con le cautele necessarie e si omettono i dettagli che richiederebbero un
credito alla testata. Ogni segmento conserva i riferimenti per il sito.

Il tempo dedicato a un fatto dipende da quanto serve per capirlo. Anche
l'apertura può essere breve. Per le scadenze, specificare a chi si applicano
e distinguere l'adesione dal pagamento. Se mancano le condizioni, descrivere
solo il perimetro documentato ed evitare indicazioni operative.

La data del comunicato va distinta dal periodo a cui si riferiscono i dati.
Se manca la data della rilevazione, si descrive quanto riferito dal rapporto
senza presentarlo come un conteggio di oggi. Una sintesi breve può omettere
limiti importanti. Se la portata di una dichiarazione è incerta, si conserva
solo il punto sostenuto dal testo disponibile, con attribuzione.
La seconda frase facoltativa della scheda viene conservata solo se corrisponde
a una frase completa del parlato dello stesso servizio, entro 110 caratteri.

Il Daily automatico Italia può includere fino a otto notizie. Si chiude
quando il servizio successivo aggiungerebbe poco. Il selettore confronta
la notizia più debole in scaletta con le migliori escluse, anche su altri
temi. A parità di rilevanza viene prima un cambiamento concreto per le persone.
Contano le conseguenze documentate per chi lavora, paga un affitto o una bolletta,
riceve una pensione, risparmia, paga le tasse o accede alle cure. Il semplice
argomento non dà punti. A ulteriore parità si preferisce un fatto che susciti
curiosità o risponda a una domanda del pubblico. Il catalogo conserva gli stessi limiti.
Il copione può finire appena le notizie sono chiare. La durata indicativa
è tra due minuti e mezzo e tre minuti, incluse le sigle e la data. Non c'è
un numero di parole da raggiungere. Il claim resta senza durata.
La selezione considera la rilevanza pubblica e la novità rispetto agli
ultimi sette giorni. Il suggerimento su cosa cambia per chi ascolta resta separato dalle prove
documentali. Il modello di scrittura sviluppa tutte le notizie e, nella stessa
risposta, indica fino a due servizi autonomi in ordine di preferenza.
Gli Short si ricavano dai servizi interi di 15–90 secondi effettivi.
Le preferenze mancanti o inutilizzabili non bloccano il Daily e non causano
una terza chiamata. [Regole di distribuzione](cdaily-distribution-covers.md).

Il titolo dell'edizione può combinare due argomenti distinti e conserva le
precisazioni indispensabili. Il sistema aggiunge la data. Il singolo Short
mantiene il proprio titolo. Nella grafica di un servizio, un importo o una
percentuale nel titolo può essere evidenziato quando il valore e l'unità
corrispondono al parlato misurato. Il titolo rimane leggibile per intero.
L'intero audio misurato, incluse sigle e pause, deve durare meno di 600 secondi.
Se il master raggiunge il limite, il sistema conserva il copione e segnala la
durata invece di ripetere la stessa sintesi.

### Aperture e scelta degli estratti dal 17 dicembre 2026

Le due richieste esistenti usano le [istruzioni del Daily breve](../../src/lib/tg/source-based-brief.ts).
La sigla resta separata. Per ogni servizio Astra rilegge mentalmente le prime
parole senza schermo, titolo o passaggio precedente. L'obiettivo è riconoscere
il tema o le persone coinvolte nei primi tre secondi. Se l'apertura è generica,
la riscrive nella stessa risposta. La prima frase dà il fatto, l'eventuale
proponente e le cautele essenziali. Le conseguenze seguono subito.
I tre secondi sono un obiettivo di scrittura. Nessun taglio o nuovo controllo
blocca la pubblicazione.

Ogni servizio risponde a una domanda centrale. Si tolgono le digressioni e si
indica il prossimo passaggio solo quando è utile e documentato. Il pubblico
riceve una risposta completa anche guardando il singolo Short. Un titolo
preciso per ciascuna altra notizia offre un motivo per aprire il Daily
attraverso il campo esistente `excerpt.youtubeShort.otherStories`.
La proposta resta riconoscibile come tale anche nel titolo dell'edizione.

Dopo la stesura Astra confronta le parole effettive di apertura di tutti
i servizi, compresi gli ultimi. Privilegia una storia comprensibile da sola,
coerente dal titolo alla conclusione e utile da condividere o discutere.
A pari qualità cerca due argomenti complementari. L'ordine del Daily resta
quello della selezione. Restano invariati gli intervalli audio misurati,
le copertine del 14 dicembre, la trasparenza sull'AI e il contratto Work.

Per il periodo 17–30 dicembre confrontare le metriche per singolo video
a pari età e formato, distinguendo le copertine precedenti al 14 e i giorni
con collegamento verificato all'integrale. La procedura YouTube già descritta
nel [contratto Work](cdaily-work-publication-task.md) copre le edizioni
fino al 17 incluso. Questa revisione non estende il periodo di quella prova.

### Movimenti di Alex dal 17 dicembre 2026

Il [profilo di produzione](../../src/lib/tg/daily-render-profile.ts) attiva
`motion: 'phrased'` per il Daily breve automatico Italia con Alex in rame
e sigle `cdaily-bookends-alex-rame-v1`. Conta la data dell’edizione anche
in caso di recupero. L’avvio delle 06:00 e la riserva delle 07:00 usano
lo stesso profilo. Le edizioni fino al 16 conservano la regia precedente.

Il motore condiviso distribuisce i gesti dei servizi sulle parole misurate,
rispettando mood, intenzioni e accenti del copione. La voce, le sigle,
l'invito ai commenti e la grafica di produzione restano invariati.
Gli Short ereditano la regia dal master verticale. Non servono altre
richieste editoriali, vocali o interventi di Work.

La ricevuta locale `render-profile.json` registra `"motion":"phrased"`
dopo il rendering. L’impronta per il recupero comprende già le opzioni
di regia e il renderer. Il manifest di consegna conserva il suo formato.

### Attivazione e riscontro del 13 dicembre

Il Mac e il publisher calcolano la stessa impronta della copia per i canali.
Il titolo dell’edizione e l'ordine delle preferenze Short fanno parte della
verifica. Le ricevute senza preferenze mantengono il calcolo storico.
Il publisher attivato è `site-1797181658505-60285faa`. La versione precedente
è `site-1797100088588-237a6bed`. In caso di ripristino, mantenere allineate
le funzioni di calcolo del titolo e dell’impronta sui due lati.

La verifica dopo l'aggiornamento ha confermato il collegamento al database,
il timer attivo e le impronte invariate di indice, ultima edizione, pagina
e release del 13. Anche gli identificativi delle app sono invariati.
Work ha mantenuto il calendario esistente e le regole di deduplicazione.
Nei bilanci già previsti distingue il formato dal 14 da quello precedente.

Nella prova privata sui master del 13, una risposta simulata con le preferenze
bollette ed emissioni ha prodotto due estratti completi di 19,667 e 43,209
secondi con i rispettivi WebVTT. Il titolo di prova è stato fornito manualmente.
La verifica riguarda il passaggio dei dati e la resa dei media. La scelta
editoriale reale dipende dalle fonti e dalla risposta del modello del giorno.

### Sigle e regia

Dal 15 dicembre 2026 le nuove edizioni automatiche brevi del Daily Italia
usano [Alex Rame](../../assets/tg/daily-bookends-alex-rame-v1/README.md)
nelle sigle e nei servizi. La revisione `cdaily-bookends-alex-rame-v1`
mantiene il volto di Alex A, la voce Alex 2 e i 5,92 secondi dell'apertura
«Ciao, sono Alex. Questo è Conclavia Daily. Le notizie che contano, spiegate bene.»
e 7,32 secondi alla chiusura «Quale notizia vorresti approfondire? Scrivicelo nei
commenti. Trovi le fonti su daily.conclavia.me.» L'indice e la freccia puntano
in basso su «commenti». La data apre il parlato variabile insieme al primo
servizio. Il montaggio copia i frammenti 16:9 e 9:16 a 50 fotogrammi al secondo.
Il sistema verifica file e impronte prima della voce e riusa la revisione
salvata nelle riprese del render. Le sigle precedenti rimangono disponibili.
L’edizione del 14 dicembre conserva i [video di Alex A](../../assets/tg/daily-bookends-alex-v1/README.md)
con revisione `cdaily-bookends-alex-v1`. Entrambe le revisioni riusano le tracce
e i tempi di `cdaily-bookends-brief-v1`. Le copertine verticali di Rame
privilegiano un fotogramma che comprende il mento e il giunto magnetico.
Ambra resta disponibile per prove private, senza attivazione programmata.

Nella stessa richiesta di scrittura, Astra sceglie per ogni passaggio delle
notizie emozione, sfumatura, intensità, intenzione, tono, ritmo e un eventuale
accento testuale. La regia traduce queste indicazioni in gesti usando i tempi
delle parole nella traccia montata. Un accento ambiguo viene ignorato senza
scartare la notizia. Il conteggio sulle dita richiede un elenco e il numero
pronunciato. L'invito finale è parte della sigla fissa.

La normalizzazione delle indicazioni, la scelta dell'accento misurato e la
pianificazione dei gesti usano [lo stesso motore del Podcast](../podcast/shared-performance-20261213.md)
in `@conclavia/avatar-kit/performance`. Le due richieste editoriali e le
sigle del Daily restano indipendenti dal formato della conversazione.

## Produzione e rilascio

1. Raccogliere le notizie recenti dal catalogo di fonti configurato e leggere
   le pagine originali disponibili. Quando una pagina non è accessibile,
   usare soltanto il contenuto effettivamente presente nel feed.
2. Selezionare le notizie e scrivere una singola versione del copione con i
   relativi riferimenti. Attribuire dati e dichiarazioni alle fonti. Se un
   dettaglio non è disponibile, la stesura lo omette o conserva l'incertezza.
3. Produrre la voce e i due formati video. La durata segue il materiale raccolto.
   Il copione, la timeline e i file del pacchetto devono corrispondere.
4. Il publisher controlla identità dell'edizione, file e checksum e pubblica
   automaticamente. La ricevuta pubblica indica modalità `source-based`,
   data di raccolta e integrità tecnica. Copione e fonti sono consultabili.

Il nuovo percorso non esegue corroborazione indipendente, A/B, rinnovo di
attualità, correzioni iterative o giudizio AI finale sul video. La data di
raccolta descrive i riferimenti disponibili durante la produzione. Le prove
private, le edizioni manuali e le ricevute dei Daily precedenti mantengono il
proprio contratto.

### Copertura e consumi

Il percorso ordinario usa una richiesta per la selezione e una per la stesura.
I tentativi tecnici e l'eventuale trascrizione della voce possono generare
altre richieste. Il numero di operazioni editoriali non è un tetto di spesa.
Dal 13 dicembre 2026, dopo il rilascio il Mac accoda soltanto Short e
copertine. Anche il recupero segue questa regola. Il produttore non avvia
rubriche aggiuntive e non ne aggiorna i manifest.

Nel formato breve il Mac legge fino a quattro pagine in parallelo, una per
gruppo editoriale, anche dopo un reindirizzamento. La stesura riceve una
versione compatta delle evidenze riconosciute e uno schema con definizioni
condivise. I paragrafi, i riferimenti e i vincoli per notizia rimangono
disponibili. La memoria settimanale mantiene il budget del confronto con ieri.
L'archivio conserva gli originali. Vedi le [prove del 13 dicembre](cdaily-optimizations-20261213.md).

Dal 13 dicembre la selezione automatica usa `gpt-6.2-sol` e il copione
usa `gpt-6.3-astra`, entrambi con ragionamento `low`. La coppia è definita
in `SOURCE_BASED_GENERATION` in `src/lib/tg/narrative-policy.ts`.
Il comando `npm run --silent daily:mac -- status` espone i due valori in
`editorialModels.selection` ed `editorialModels.writer`. Il campo singolare
`editorialModel` resta il valore generale del piano per i percorsi che
non indicano un modello specifico. Il recupero usa lo stesso produttore
e conserva i risultati già salvati. Il diario registra il modello richiesto
e, quando il fornitore lo restituisce, il modello della risposta.

Il selettore conserva il catalogo bilanciato e le descrizioni RSS disponibili
fino a 550 caratteri. Se la codifica compatta lascia spazio, il produttore
aggiunge in coda riferimenti recenti esclusi per dimensione. Conserva i gruppi,
l'ordine e gli identificativi originali. Ogni riga aggiunta occupa il suo spazio
completo, estratto compreso. Restano i limiti in byte e di 980 riferimenti.

I feed di Corriere della Sera, La Stampa e della home del Sole 24 Ore usano
lo spazio residuo del catalogo italiano automatico. Un URL già raccolto
da una sezione mantiene la propria priorità anche quando la home fornisce
una versione più recente. Se mancano articoli
recenti dalle fonti abituali, partecipano direttamente alla raccolta ordinaria.

### Prime pagine e scaletta

Quando il feed Rai News contiene la fotorassegna del giorno, il Mac legge
fino a dieci copertine con Vision tramite `scripts/tg/press-headlines.swift`.
Le scansioni rimangono in memoria sul Mac. Il limite è di cinque secondi
per i download e quindici complessivi. Se la galleria, una pagina o il
riconoscimento mancano, si procede con il materiale disponibile.
Le righe riconosciute possono contenere errori. Entrano nella prima
richiesta per individuare possibili omissioni. Anche se molte testate aprono
con lo stesso fatto, questo non dà punti né precedenza in scaletta.
Ogni notizia deve avere riscontri nel catalogo degli articoli.
Il rapporto privato indica il numero di pagine lette in
`acquisition.frontPagesRead`, anche quando è zero.

Il selettore restituisce la scaletta che manderebbe in onda e indica le
alternative nel confronto separato. La capacità tecnica di 18 proposte
rimane invariata. Per ciascuna notizia il selettore si chiede cosa
perderebbe chi ascolta se il Daily la omettesse. Contano le conseguenze
pratiche, i fatti che aiutano a capire il mondo e gli eventi eccezionali
anche nella scienza, nello sport e nella cultura. Un vertice tra partiti
merita spazio se la posta in gioco è rilevante per il pubblico, anche
quando l'esito è ancora aperto. Prima di assegnare un secondo servizio
allo stesso dibattito si confronta ciò che aggiunge con la migliore
alternativa su un altro tema. Nessuna quota per argomento.

I promemoria ricorrenti hanno poco peso, soprattutto quando la data era
già stata annunciata. Una regola cambiata o un'ultima occasione con
conseguenze serie possono meritare spazio. Si spiega chi è coinvolto
e cosa rischia di perdere. Un'emergenza grave può meritare una breve
anche con pochi dettagli. Per gli aggiornamenti può bastare una frase
che racconti lo sviluppo o le conseguenze attuali.
La stesura taglia gli incontri da confermare e mantiene il condizionale
per gli effetti di una proposta fino alla fine del servizio.

Il punteggio sceglie al massimo **otto** notizie ammissibili. Fra queste si
conserva l'ordine narrativo proposto nel primo passaggio, con apertura forte,
argomenti collegati vicini e nessun posto riservato alla chiusura o agli Short.
La stesura, le schede, i titoli e la descrizione seguono la stessa sequenza.
Il parlato rende esplicito un nesso documentato. Al cambio di argomento
introduce subito il nuovo soggetto. Ogni servizio rimane autonomo.

### Confronto con la settimana

Nel blocco già destinato al confronto il selettore riceve il parlato di ieri
e i titoli delle sei giornate precedenti, secondo il calendario di Roma.
Entrano solo edizioni italiane pubblicate e solo giornate intere che rientrano
nei 12.000 byte disponibili. Bozze, identificativi e annotazioni private
restano esclusi. Una singola ricevuta illeggibile esclude solo quel giorno
dal confronto. Se l'archivio manca la selezione procede sui feed correnti.
La consegna del Daily automatico già approvato in modalità `source-based`
usa `loadSiteHistory` per evitare di ricaricare la settimana. Le verifiche
del pacchetto e i requisiti di archivio degli altri percorsi restano invariati.
La modifica lato server è inclusa nel codice del prossimo rilascio del
publisher. La versione `site-1797181658505-60285faa` legge ancora l'archivio.

Il confronto serve a valutare quanto si impara oggi. Il risultato di un voto
annunciato ieri può aprire la puntata. Il rilancio dello stesso dato lascia
spazio a uno sviluppo più importante. Un’emergenza ancora in corso può
restare in scaletta per le conseguenze attuali. Nessuna esclusione automatica
per tema o somiglianza del titolo. La motivazione della scelta resta nel
rapporto privato. La memoria non è una fonte citabile e non viene inviata
alla stesura. Ogni fatto deve avere riferimenti nella raccolta corrente.

Fra le fonti di ogni servizio il recupero delle pagine segue l’ordine dei fatti
citati, iniziando dal fatto centrale. La scelta precede il raggruppamento per
editore. Restano al massimo due pagine per servizio e sedici in totale.
Gli altri estratti RSS citati restano disponibili anche se la pagina non si apre.

La raccolta deve contenere fonti recenti. Di norma ogni notizia cita una
fonte delle ultime 24 ore. Un annuncio precedente può sostenere un evento o
una scadenza previsti per la data dell'edizione quando l'appuntamento è
riconoscibile sia nel fatto proposto sia nel titolo o estratto della fonte
citata per quel fatto. Per “domani”, “dopodomani” e i giorni della settimana
conta la data di pubblicazione dell'articolo nel calendario di Roma.
L'eccezione conserva l'attribuzione e lo stato di programma annunciato.
Sono riconosciute anche forme esplicite come «scadrà» e «dovranno pervenire».
Un annullamento inequivocabile riferito allo stesso appuntamento nella frase
immediatamente successiva può invalidare l'annuncio.
La sola data non dimostra che l'evento si sia tenuto. Un'espressione non
riconosciuta può restare esclusa. Il [caso ex Ilva](cdaily-dated-candidates-20261108.md)
è riprodotto nelle prove locali con le citazioni archiviate.

Il rapporto privato `selection-report.md` distingue gli annunci ammessi per
oggi (`scheduled-today`), le esclusioni temporali (`source-window`) e le
proposte oltre l'ottava ammissibile (`composition-limit`). Il rapporto riguarda
le proposte ricevute. Non consente di attribuire una motivazione a ogni
articolo che il modello non ha proposto.

Nella simulazione iniziale del 6–12 dicembre, per ogni giorno si sono presi
l'ultimo catalogo con risposta e le prime 12 proposte per importanza, entro
il limite precedente. Su 84 proposte, 26 citavano almeno un articolo
più vecchio di 24 ore e 10 citavano esclusivamente articoli oltre la soglia.
Tre di queste figuravano fra le prime otto del rispettivo giorno. La prova
ha riusato le risposte precedenti, senza prevedere le scelte del nuovo percorso
né ricostruire le scalette effettivamente pubblicate.

## Ripresa automatica

Il primo flusso gestisce autonomamente le interruzioni temporanee. Un secondo
timer verifica i servizi dalle **05:55**. Dalle **07:00** controlla ogni cinque
minuti il database e, per una ricevuta o una partenza mancante, il sito.
Può eseguire direttamente il comando protetto anche se il timer principale
non è partito. Ignora l’ultimo messaggio del produttore. Entrambi usano
lo stesso Mac, il blocco di mutua esclusione, l’edizione del giorno e le sue
prenotazioni. Il controllo di riserva termina quando la consegna a Work è pronta.
[Procedura, prove e limiti del controllo](cdaily-readiness-20261213.md).

- Dal 15 dicembre il controllo iniziale delle 06:00 e la sonda indipendente
  delle 07:00 ritentano le letture fallite per timeout o uscita del processo
  dopo 2 e poi 5 secondi. La riserva controlla una sola volta il tunnel
  gestito. Rispetta una disattivazione esplicita, il blocco del produttore
  e la prenotazione corrente. Se la sonda non riesce, il timer resta attivo.
- Anche il controllo di identità della voce può riprovare due volte per
  problemi temporanei. Rispetta il tempo indicato dal provider e lascia
  al worker le attese oltre 5 secondi. Una quota esaurita resta bloccante.
- Dal 16 dicembre il Daily italiano automatico misura sul PCM la fine
  dell'ultima parola se il solo tempo finale è fuori durata e la pausa è
  distinguibile. Il [contratto della misura locale](cdaily-voice-direction.md#misura-locale-del-finale-per-le-edizioni-dal-16-dicembre-2026)
  conserva i controlli sul testo e sulle ricevute. Il percorso di
  trascrizione resta disponibile per le misure dubbie.
- Per la sintesi e la trascrizione automatiche, i due ritentativi a 2 e 5
  secondi sono possibili soltanto per errori accertati di risoluzione del
  nome o di apertura della connessione. Rimangono lo stesso marcatore e la
  stessa scadenza. Nessun reinvio per risposta persa, interruzione in lettura
  o esito HTTP ambiguo. Restano valide le regole per i rifiuti espliciti del
  provider. Per l'ultima parola può intervenire la
  [verifica locale della voce](cdaily-voice-direction.md#fine-del-parlato-del-15-dicembre-2026).
- Nello stesso giro il produttore può riprendere fino a due volte dallo
  stadio salvato. Serve un rinvio tecnico esplicito in coda. Rispetta la
  scadenza indicata dal database e rilegge lo stato prima di riprendere.
  Per attese oltre cinque minuti o ulteriori rinvii resta attivo il timer
  ordinario. Una produzione attiva conserva la propria prenotazione.
- Dopo un timeout del trasferimento o un’uscita temporanea 75, il produttore
  attende 5 e poi 15 secondi. Prima di riprovare verifica data, identità del
  lavoro e chiave del pacchetto. Se la ricevuta corrisponde, passa alla
  verifica pubblica. Per un indice tardivo ripete solo le letture dopo 2 e
  6 secondi. La conferma richiede indice e release della stessa edizione,
  chiave corrispondente e distribuzione abilitata.
- Il primo avvio automatico crea un diario esclusivo prima di prendere in
  carico una nuova edizione. Una caduta prima della prima richiesta lascia
  così una prova di consumo nullo. Dopo l'ammissione a budget, ogni richiesta
  editoriale registra il proprio avvio prima dell'invio. Se manca l'esito
  corrispondente, il produttore segnala un possibile addebito e sospende i
  nuovi invii. Il diario non viene ricreato alla ripresa.
- Prima della voce, anche alla ripresa, l'ordine dei servizi parlati deve
  corrispondere alle notizie selezionate. Titoli e schede vengono riordinati
  insieme. Un copione salvato con servizi mancanti o riferimenti assegnati
  al servizio sbagliato non viene usato per una nuova sintesi.
- Il produttore salva anche la selezione prima di leggere le pagine originali.
  Il confronto settimanale è facoltativo. Se l’archivio manca o è illeggibile,
  il selettore usa i feed correnti. Il produttore conserva il contesto iniziale
  anche se l’archivio torna disponibile durante la ripresa.
  A parità di lavoro, data, prodotto e configurazione del selettore,
  un'interruzione durante la lettura riprende dalla selezione integra con la
  data di raccolta originale. Le pagine possono essere richieste nuovamente.
  Quando il dossier completo è già disponibile, ha la precedenza.
- Crediti, limiti espliciti e addebiti incerti mantengono la protezione già
  configurata. Il lavoro riprende quando la dipendenza torna disponibile nei
  casi gestiti dai retry tecnici.
- Il sito pubblica l'integrale appena è pronto. Work riceve una sola consegna
  con integrale, copertine e slot Short quando il manifest la conferma.
  Il Mac può avviare gli Short appena verifica le copertine dell'integrale.
  A consegna completa continua il monitoraggio senza ripetere i derivati.
  Eventuali copertine arretrate restano in coda fino alla conferma.

`npm run daily:mac -- status` espone il calendario effettivo, il prossimo
avvio e lo stato dell'edizione. La [guida Mac](cdaily-mac-producer.md) descrive
i servizi. La [cronologia dei blocchi](cdaily-publication-simplification-20261211.md)
e il [registro del 12 dicembre](cdaily-run-20261212.md) conservano il percorso
precedente e le prove della pubblicazione.
