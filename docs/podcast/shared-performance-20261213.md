# Regia condivisa tra Podcast e Daily

## Chi decide cosa

Nel Podcast ogni partecipante virtuale usa il modello che gli è assegnato.
OpenAI, Claude e Gemini ricevono le stesse istruzioni strutturate nel turno
in cui scrivono il testo. Ogni frase porta il mood e l'intensità di chi parla
e di chi ascolta, due sfumature indipendenti, l'intenzione e l'eventuale
parola da sottolineare. Il catalogo comune comprende otto mood, otto
sfumature e otto intenzioni semantiche. Le indicazioni per chi ascolta
riguardano esclusivamente i personaggi virtuali. Nessuna chiamata
supplementare per la regia. I metadati aumentano leggermente i token.

L'applicazione conserva il copione, i vincoli della conversazione, il cast,
il modello e la scelta delle voci. Le sigle, il saluto di Alex e il gesto
sui commenti appartengono al Daily. Il Podcast mantiene il proprio formato.
Con un profilo vocale compatibile, ElevenLabs riceve anche la sfumatura di
chi parla entro i limiti delle indicazioni vocali già previste.

## Un solo motore

- `@conclavia/avatar-kit/performance` normalizza le istruzioni, associa
  l'accento alle parole misurate e pianifica il movimento per frase.
  Sono disponibili il conteggio di due o tre elementi, il confronto fra
  i palmi, il contenimento, l'apertura, la convergenza, la mano al petto,
  l'accento verticale, il movimento laterale e l'ascolto. Un conteggio
  richiede che il numero indicato corrisponda alla parola pronunciata.
- `@conclavia/avatar-kit/speech/browser` espone i tempi sul clock dell'audio
  riprodotto. Ogni voce ha la propria posizione nelle sovrapposizioni.
  `src/lib/podcast/performance-playback.ts` collega questi tempi al piano
  comune. Per le registrazioni usa le parole dell'audio effettivo. Se i
  tempi sono incompleti, la progressione è stimata e il numero sulle dita
  non viene dedotto dal testo.
- `@conclavia/avatar-kit/studio` applica il piano a corpo, viso, postura e
  mani. Chi ascolta reagisce senza ripetere il gesto di chi parla. I controlli
  manuali restano disponibili. Studio, prova voci, finestra di uscita, Lab
  ed esportazione usano la stessa regia. La finestra di uscita nello stesso
  browser usa le indicazioni del copione salvato e riceve i tempi della
  sessione corrispondente. In pausa non ricomincia il gesto.

## Movimento e continuità

La regia espressiva condivisa prepara gli accenti con lo sguardo e le
sopracciglia. Il movimento di collo, spalle e busto prosegue oltre l'accento
e si smorza gradualmente. Il volto di chi ascolta mantiene la propria
sfumatura anche senza un gesto delle mani. Nel volto tridimensionale le
palpebre seguono lo sguardo e le pupille restano stabili durante il battito.

Nel Daily breve una pausa interna alla stessa frase mantiene la traiettoria
del gesto. L'audio continua a governare la bocca. Il montaggio indica al
motore quando raccogliere le mani per il raccordo con la chiusura già
registrata. Le sigle, i tempi della voce e le scelte del modello rimangono
invariati.

## Compatibilità e prova

Dal 14 dicembre il modello di puntata in `/podcast/new?template=bitcoin`
assegna **Grafite** ad Alex. Nel set **Fumetto realistico** con **Cast
contemporaneo**, Alex siede al tavolo con la giacca grafite, il collo alto
e l’anello sospeso. Lia e Nico conservano i colori e le caratteristiche
del proprio personaggio e usano le stesse articolazioni di Alex per
viso, spalle, braccia, polsi e dita. Lia porta la giacca ocra e Nico
quella verde petrolio. In ascolto hanno tempi di risposta distinti.
Il disaccordo si vede nello sguardo e nel movimento laterale della testa.
Le mani tornano in appoggio quando il turno passa a un altro relatore.

Il ritratto di Lia o Nico richiede il nome e l’aspetto previsti dal modello.
I partecipanti personalizzati e gli altri stili mantengono la propria
illustrazione, con la regia dei gesti condivisa. La scelta dei ritratti è
indipendente dall’ordine dei posti, dalle voci e dalla durata dell’audio.

L’editor salva `studioPortrait: "alex-graphite"` sul singolo partecipante.
L’anteprima e l’esportazione usano lo stesso campo e lo stesso motore
`StudioRenderer`. Nei nuovi programmi su file il laboratorio lo usa per
il Salotto. Le registrazioni precedenti conservano il loro aspetto anche
quando avevano già il nome Alex e la voce Alex 2.

Il formato salvato resta alla versione 1. I copioni precedenti con mood validi
li conservano. Il testo storico privo di regia resta invariato, con recitazione
neutra esplicita. Nessuna riscrittura di puntate o registrazioni già pubblicate.

Per verificare in locale usare i test `podcast-performance-playback`,
`podcast-pilot-timeline`, `podcast-studio-frame` e `podcast-recorded-episode`
in `tests/scripts` e le prove browser `podcast-moods` e
`podcast-studio-performance`. Il campione tecnico del 13 dicembre usa
l'audio e i tempi originali delle prime due battute della puntata su Bitcoin,
con indicazioni di esempio predisposte in locale. Non è una nuova generazione
da un provider né un aggiornamento della puntata pubblicata.
