# Daily Italia · Verifica del recupero audio del 15 dicembre 2026

**Tutte le 12 registrazioni responsabili di 13 interruzioni in nove giornate hanno superato la sincronizzazione.** Il controllo precedente sui tempi nativi ha riprodotto l’errore su ciascuna. Con la misurazione locale attiva, il sistema ha ricavato la fine dell’ultima parola dalla pausa già presente nella registrazione. Si sono conservati il segnale audio originale, i tempi delle parole precedenti e l’inizio dell’ultima parola.

## Prove effettuate

| Prova | Risultato |
| --- | --- |
| Edizioni definitive dal 26 novembre al 15 dicembre | 20 su 20 con montaggio, WAV, MP3 e sottotitoli verificati |
| Bozze precedenti con tutte le registrazioni disponibili | 12 su 12 sincronizzate, 11 su 12 montate |
| Registrazioni distinte incluse nelle 32 versioni | 78 su 78. Tempi nativi conservati per 31, fine dell’ultima parola misurata localmente per 47 |
| Controlli sulle edizioni definitive | 1 h 34 min 27,4 s, 13.848 parole nello stesso ordine, 1.627 sottotitoli e 106 stacchi fra notizie |
| Riavvio dopo il recupero dei casi critici | 12 su 12 letti dalla cache con verifica della registrazione e dei tempi |
| Regola sui sottotitoli del Daily automatico italiano dal 16 dicembre | 20 su 20 accettati nel test isolato. Con la nuova sorgente dei tempi, il controllo negativo ha respinto la data precedente e la modalità manuale |

Le registrazioni sono le risposte originali archiviate. Per ogni passaggio sono stati verificati il testo inviato alla sintesi, la corrispondenza con il copione e l’impronta dell’audio. Le 47 correzioni comprendono anche problemi che in produzione avevano trovato una soluzione senza interrompere il lavoro. Cinque delle dodici registrazioni critiche appartengono a bozze successivamente sostituite. Sono rimaste fuori le bozze prive di una serie completa di risposte vocali corrispondenti.

## Edizioni definitive

La seconda colonna riporta le parole finali coinvolte nei blocchi documentati, comprese le bozze. Le colonne successive riguardano solo la versione definitiva. “Correzioni” conta le registrazioni per cui è stata misurata la fine della parola. “Traccia WAV” confronta il montaggio di prova con quello archiviato.

| Data | Parole coinvolte nei blocchi | Secondi | Parole | Sottotitoli | Correzioni | Traccia WAV |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| 26/11 | sorveglianza | 287,44 | 718 | 85 | 2 | Identica |
| 27/11 | — | 300,74 | 729 | 85 | 2 | Identica |
| 28/11 | votare (bozza) | 62,00 | 143 | 20 | 1 | Identica |
| 29/11 | — | 64,12 | 150 | 19 | 0 | Identica |
| 30/11 | — | 90,98 | 209 | 27 | 1 | Identica |
| 01/12 | — | 224,74 | 542 | 62 | 0 | Identica |
| 02/12 | — | 306,02 | 766 | 94 | 1 | Identica |
| 03/12 | — | 348,18 | 828 | 99 | 1 | Identica |
| 04/12 | marzo | 332,98 | 825 | 93 | 2 | Identica |
| 05/12 | 2025-2027 (bozza), 2025-2027 | 328,64 | 806 | 96 | 1 | Identica |
| 06/12 | — | 368,80 | 883 | 107 | 2 | Identica |
| 07/12 | — | 338,24 | 825 | 95 | 2 | Identica |
| 08/12 | cento | 358,40 | 868 | 102 | 1 | +0,46 s |
| 09/12 | risorse (bozza) | 414,02 | 1010 | 114 | 3 | Identica |
| 10/12 | — | 370,34 | 902 | 106 | 1 | Identica |
| 11/12 | — | 373,66 | 909 | 111 | 2 | Identica |
| 12/12 | Gaza (bozza), dicembre (bozza) | 404,30 | 973 | 111 | 1 | Identica |
| 13/12 | 2029, transito | 323,90 | 835 | 94 | 3 | +0,04 s |
| 14/12 | — | 204,94 | 523 | 61 | 1 | Identica |
| 15/12 | europei | 164,96 | 404 | 46 | 1 | Identica |

## Cosa è cambiato

- **28 novembre.** La bozza da 52,10 secondi ha recuperato «votare» e tutte le 122 parole. Si è poi fermata al minimo storico di 60 secondi. Il profilo automatico attuale non impone quel minimo. L’edizione definitiva di 62 secondi ha superato anche la generazione completa dei due video.
- **8 dicembre.** Il recupero ha mantenuto la registrazione originale che termina con «cento». Il montaggio storico usava una seconda registrazione. La durata aumenta di 0,46 secondi e cambiano i tempi interni del parlato.
- **13 dicembre.** Il recupero ha conservato 30 millisecondi in coda a «transito» che la vecchia lavorazione aveva tagliato. La durata del montaggio, arrotondata ai fotogrammi, aumenta di 0,04 secondi.
- **15 dicembre.** Dopo il recupero di «europei» coincidono al byte l’audio grezzo, il mix WAV, l’MP3 e il file dei sottotitoli. Coincidono anche i tempi delle 404 parole e tutti i dati del montaggio, salvo il contrassegno di prova privata.

Il testo dei sottotitoli coincide in tutte le edizioni. Sette file WebVTT sono identici al byte. Nei restanti tredici cambiano i tempi. Tutti rispettano le misure del rispettivo audio e i limiti di due righe e 42 caratteri per riga. Dopo «cento» e «transito» restano brevi impulsi di circa 25 millisecondi già presenti nelle registrazioni originali. Il controllo strumentale li distingue dal parlato. La loro percepibilità all’ascolto resta da valutare.

## Connessione e ripartenza

Nel test di integrazione è stata simulata la configurazione audio automatica del 16 dicembre, mantenendo isolati gli archivi storici. Sul testo del 15 il servizio simulato ha restituito prima un errore temporaneo di risoluzione del nome e poi una connessione rifiutata. Dopo le attese previste di 2 e 5 secondi, il terzo tentativo ha ricevuto l’unica risposta vocale. Gli altri 11 casi hanno usato direttamente le risposte archiviate.

Una seconda esecuzione sui 12 casi ha riutilizzato i file locali senza ulteriori richieste di sintesi o trascrizione. I due errori simulati avvengono prima della connessione. Questa prova non attribuisce alla rete la causa delle interruzioni storiche. Una richiesta già inviata con esito economico incerto conserva la protezione contro addebiti duplicati.

## Video e limiti della verifica

- Per l’edizione definitiva del 28 novembre sono stati rigenerati entrambi i video completi, in orizzontale e verticale, Full HD a 50 fotogrammi al secondo. Le tracce audio decodificate coincidono.
- Per 11 registrazioni critiche arrivate al montaggio sono state generate 22 clip in due formati, con 2.240 fotogrammi e audio coincidente per ciascuna coppia. La bozza breve del 28 novembre è esclusa.
- Per il 15 sono stati decodificati i due video completi archiviati, abbinati in prova all’MP3 e ai sottotitoli rigenerati. Il controllo tecnico del pacchetto con la regola del 16 dicembre ha verificato entrambe le durate di 164,96 secondi, l’audio comune, gli stacchi e i 46 sottotitoli. La copia di prova resta esclusa dalla pubblicazione.

Le prove si sono svolte in locale, senza chiamate a pagamento, modifiche alle edizioni originali o pubblicazioni. Coprono la lavorazione dal copione ai media. Restano esterni alla prova lo scheduler, la raccolta delle notizie, le risposte dei servizi in diretta e il rilascio sul sito.

I risultati tecnici privati si trovano in `.daily-agent/historical-audio-test-20261215/` nei file `verified.json`, `integration.json`, `samples.json`, `edges-mix.json` e `bundle.json`.
