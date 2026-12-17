# Daily Italia · Verifica del 13 dicembre 2026

Le modifiche sono attive sul Mac per l'edizione del 14 dicembre. Prossimo avvio
alle **06:00** di Roma e Zurigo. Il Mac controlla il piano ogni 60 secondi e
ha anche un avvio esplicito all'ora prevista. Dalle **07:00** il servizio di
riserva può avviare il recupero in autonomia. Entrambi controllano la data,
i lavori in corso e le ricevute per evitare una doppia pubblicazione.

## Risultati delle prove private

| Fase | Riferimento | Dopo la modifica | Come leggere il risultato |
| --- | --- | --- | --- |
| Creazione dei due video | circa 780,8 s | 414,55 s | Circa 6 min e 6 s recuperati sulla puntata intera del 13 |
| Lettura degli articoli | 9,71 s | 3,14 s | Simulazione con i tempi registrati del 13, 16 tentativi e gli stessi 11 articoli recuperati |
| Richiesta di scrittura | 323.516 byte | 217.736 byte | Somma di istruzioni, dati e schema su tre edizioni, −32,7% |
| Sincronizzazione della voce | Tre passaggi problematici il 13 | 797 parole su 797 allineate | Prova con la voce e le trascrizioni brevi già disponibili, senza richiedere trascrizioni integrali |

L'intervallo storico del video va dalla scrittura della traccia audio al
completamento del verticale. La nuova misura comprende la creazione dei due
video e la finalizzazione locale, a partire dalla stessa traccia. Le condizioni
di carico possono variare. Il confronto esclude selezione, sintesi della voce,
trasferimento e pubblicazione. Sul 13 l'attesa più lunga era dovuta a un blocco
audio. Il guadagno sul video da solo non avrebbe risolto quel ritardo.

### Copertura e spesa

Le due richieste editoriali ordinarie restano la selezione con `gpt-6.2-sol`
e la stesura con `gpt-6.3-astra`. Rimangono invariati il catalogo di selezione,
il confronto con il giorno precedente e la regia assegnata dal modello.
Le letture degli articoli dopo la scelta arrivano a quattro in parallelo, una
per gruppo editoriale. L'ordine di risposta dei siti non decide la priorità.

Nei campioni dell'11, 12 e 13 dicembre la stesura conserva 71 riferimenti RSS,
20 pagine e 198 paragrafi. Sono stati rimossi duplicati tecnici e riunite
definizioni identiche dello schema. Per le evidenze non riconosciute rimane
la rappresentazione estesa. L'archivio mantiene gli originali.

| Edizione | Byte prima | Byte dopo |
| --- | ---: | ---: |
| 11 dicembre | 92.287 | 64.782 |
| 12 dicembre | 84.679 | 55.282 |
| 13 dicembre | 146.550 | 97.672 |

I byte misurano il volume dei dati preparati per la scrittura. Per quantificare
la spesa serviranno i token effettivi delle produzioni ordinarie, inclusi output,
eventuali tentativi tecnici, voce e trascrizione. Le prove locali non hanno
generato nuovi copioni tramite il fornitore e non misurano la qualità di una
nuova risposta editoriale.

### Voce e video

Il recupero della parola finale richiede riscontri sul testo, sull'inizio della
parola e sulla continuità del parlato prima del silenzio. Nei due passaggi di
prova si sono riusate le registrazioni e le misure brevi archiviate. Con le
sigle, la ricostruzione del 13 comprende 835 parole, 30 indicazioni di regia
e 7 stacchi in 323,84 secondi. Gli addebiti incerti e i limiti continuano a
impedire ripetizioni non autorizzate.

La prova video ha usato la traccia originale di 323,86 secondi e le otto
notizie del 13. Entrambi i formati sono stati decodificati fino alla fine.
Verticale, MP3, sottotitoli e manifest coincidono byte per byte con i file
storici. L'orizzontale ha un hash diverso, con audio identico, stessa durata,
stessa risoluzione e 16.193 fotogrammi a 50 fps. L'indice di somiglianza
strutturale SSIM sul video è 0,999987 in media e 0,998311 nel punto peggiore
su una scala in cui 1 indica coincidenza. Il controllo visivo del fotogramma
con lo scarto maggiore non ha mostrato cambiamenti di contenuto.

Sul campione sintetico del nuovo formato del 14, lungo 22,64 secondi, un
errore indotto durante il verticale ha fatto scattare il recupero in sequenza.
Una seconda prova ha tolto solo il verticale dalla copia privata. In entrambi
i casi il Mac ha conservato l'orizzontale e ripristinato gli stessi cinque
file di riferimento. Questa prova include le ultime protezioni sulla chiusura
degli encoder e sulla traccia di ingresso.

### Produzione e recupero

- Il Mac usa `TG_DAILY_PARALLEL_RENDER=true` in `.env.local`. Per il Daily
  automatico del giorno le due uscite hanno processi separati e una sola
  finalizzazione. Con `false` il montaggio torna sequenziale al prossimo avvio.
- Il riuso richiede la stessa edizione, la traccia, il manifest, la regia,
  le sigle e l'identità del renderer. In una ripresa parziale il Mac verifica
  anche l'integrità e la decodifica del video che intende conservare.
- Il sito ha la precedenza. Il Mac può avviare gli Short appena il sito
  conferma le copertine della stessa pubblicazione. A consegna completa
  continua a controllare lo stato senza rilanciare lavori già conclusi.
  Le code arretrate rimangono recuperabili. Nessuna modifica al calendario social.
- Al controllo finale risultavano attivi i quattro servizi Mac, la connessione
  al database, la voce configurata, il parallelo e la pubblicazione automatica.
  L'edizione del 13 risultava consegnata. Il Mac era alimentato dalla rete.

Sono passati **433 test** su ambiente isolato, i controlli TypeScript ed ESLint
e le verifiche dei 25 elementi dell'identità visiva. Nessun invio a pagamento
e nessuna ripubblicazione durante le prove. I servizi esterni, la connettività,
l'alimentazione e la sessione del Mac rimangono dipendenze operative.

### Pacchetto del server e archivio delle edizioni

La build standalone di Meeting dell’11 dicembre occupava circa 19,4 GiB.
Next includeva copie dell’archivio locale e dello stato dello scheduler.
Due collegamenti a filmati intermedi di vecchie prove causavano avvisi
durante la copia. I percorsi delle edizioni e delle registrazioni private
vengono ora risolti durante l’esecuzione. L’app e il produttore devono
continuare a vedere lo stesso archivio in `TG_ARTIFACT_DIR`.

La build isolata del 13 dicembre occupa circa 220 MiB, senza avvisi.
Queste misure riguardano la cartella `standalone` su disco. Il contenuto
pubblico e i file statici vengono distribuiti separatamente. Il risparmio
riguarda la preparazione del server e lo spazio delle build locali.

Nella prova offline sono passati 142 test e due verifiche sul pacchetto.
Nessuno degli 87 manifest delle route contiene percorsi delle cartelle
`.tg-artifacts`, `.daily-agent`, `.tg-test-artifacts` o `.local`.
Con un database isolato e file creati dopo l’avvio, il server ha restituito
i due video, l’audio, i sottotitoli e il manifest anche per intervalli di byte.
Le risorse di entrambi gli avatar controllati coincidono con gli originali.
I log sono in `.local/daily-tracing-20261213-s0H0mW`. Nessuna distribuzione
o modifica al calendario di produzione durante la prova.

[Vedi il flusso automatico](cdaily-automatic-release.md) · [Guida operativa del Mac](cdaily-mac-producer.md)
