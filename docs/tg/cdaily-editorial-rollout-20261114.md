# Conclavia Daily: pianificazione e materialità attivate

**ATTIVATO dal 15 novembre 2026** per le nuove edizioni del prodotto Daily corrente (`cdaily-v1`, profilo `event-italia-v1`). Un solo rollout governa writer e B: `EDITORIAL_ECONOMY_FROM='2026-11-15'`. Nessuna reinterpretazione degli archivi. Il controllo B finale richiesto è positivo sullo stesso hash già approvato da A.

## Risultato finale della validazione

Il copione privato del 12 conserva **905 parole**, hash `af0c8b7c49c8a8a6097078d18e7bf9b58148626baa71fd7cef20ae5ec834fce0`, circa **6:05,91** al ritmo storico naturale di Alex. Rispetto al definitivo storico da 944 parole: −39 parole. Nessuna modifica dopo A o B e nessun nuovo media.

Il recupero ha modificato soltanto due passaggi, mantenendo identici tutti gli altri testi, fonti, metadati e regia. Sono integrati una volta sola il confronto sanitario **138 milioni liberamente utilizzabili su oltre due miliardi aggiuntivi**, attribuito a de Pascale, e l'estensione dell'allerta rossa a Liguria ed Emilia-Romagna segnalata nel dossier congelato. Le condizioni e lo stato non approvato delle proposte sanitarie sono conservati.

**A positivo, B positivo, stesso hash.** B non rileva omissioni né criticità bloccanti. Un consiglio non bloccante riguarda due chiuse ripetitive già presenti: non viene applicato, rispettando il vincolo di non modificare il testo da 905 parole. Il dossier completo, la patch e A sono conservati integralmente.

La funzione ordinaria `produceTg`, in una copia temporanea con il protocollo candidato valido sulla data storica della sola prova privata, riconosce entrambi i giudizi, li riutilizza e raggiunge `editorial_ready`. Nessuna nuova chiamata A/B o altra patch, contatori/tentativi conservati, nessuna approvazione o generazione multimediale. Il risultato rimane file-only: il job storico del 12 non è stato aggiornato.

## Comportamento produttivo

Il writer esistente tratta lo spazio come risorsa dell'intera edizione: riferimento flessibile 6:15–6:30 per otto notizie, assegnazione diversa secondo importanza e complessità. Protegge il fatto centrale, contesto necessario, conseguenze, confronti e qualificazioni determinanti. Nessuna quota uniforme, troncamento o cambio di velocità. Il criterio non viene ulteriormente modificato in questo rilascio.

B applica la materialità alla comprensione della notizia: protegge condizioni, rapporti numerici decisivi, incertezze, attribuzioni e posizioni contrapposte necessarie; permette la sintesi dei dettagli collaterali. La presenza nel dossier o nella bozza non rende automaticamente obbligatorio un dettaglio. A resta indipendente e ogni nuova versione richiede i propri controlli.

Il recupero usa il contratto corretto con sostituzioni e assegnazioni per chiave: tutte le identità richieste, una destinazione autorizzata ciascuna, applicazione atomica e validatore globale invariato. Il fallback ordinario resta attivo. Nessuna fase o chiamata produttiva fissa aggiuntiva: writer, revisione corrente e A/B conservano modelli e massimali. Il recupero resta eventuale come prima. I costi monetari di ogni edizione dipendono comunque da usage, cache e recuperi; il rilascio non promette una spesa identica o una durata costante.

## Prove riutilizzate sulle altre edizioni

| Edizione | Risultato rilevante |
| --- | --- |
| 10 novembre | Negativi reali: 30% delle entrate permanenti e offerte ex Ilva vincolanti continuano a essere bloccati da B. Ulteriore posizione Tajani verificata nel dossier, senza riscrivere l'oracolo iniziale. |
| 12 novembre | Writer compatto e fallback conservato; recupero reale con il contratto corretto; finale 905 parole e A/B positivi. La lacuna sanitaria preesistente è corretta, senza attribuirla a una regressione della sintesi. |
| 13 novembre | 1.055→919 parole, ~6:16, A/B positivi sul congelato. Confronti e condizioni sostanziali conservati; alcuni servizi invariati o più lunghi dimostrano l'assenza di quote uniformi. |
| 14 novembre | Testo compatto recuperato da 941 parole, ~6:29, A/B candidati positivi; negativo sulle condizioni dei rinnovi correttamente bloccato. Le prove non sono state ripetute o ottimizzate ulteriormente. |

La nota corretta 3.778 contro il precedente 3.788 scuole del 13 resta un problema storico distinto, già documentato. Il positivo sui congelati non certifica una correzione rispetto alle evidenze recuperate dopo quella run. La produzione futura conserva gli interventi su acquisizione/evidenze e conflitti già attivi; nessun vecchio job viene approvato da questo rilascio.

## Configurazione effettiva verificata

- La data 15 è attiva nel modulo canonico. I request default del writer e di B selezionano le politiche validate senza override privati; il 14 mantiene il contratto precedente.
- Il LaunchAgent `me.conclavia.daily-production` è caricato e lavora in `/Users/vins/work/conclavia-meeting-avatar`. Avvia tramite `tsx` il codice canonico a ogni tick/worker. Nessun cambiamento a plist, calendario o scheduler e nessun avvio manuale di una produzione.
- Il produttore Mac mantiene `TG_MEDIA_REVIEW_MODE=manual`, `TG_PUBLISH_ENABLED=false`; il worker riceve `--no-publish`. La pubblicazione automatica resta disabilitata, con media destinati al gate umano.
- Limiti produttivi ordinari invariati: 80 richieste, 1.600.000 input, 150.000 output. L'estensione a 2.500.000 riguarda esclusivamente il guard della prova privata, non ambiente o configurazione produttivi.
- La Redazione locale sulla porta 3000 risultava spenta. È stata ripristinata con la build appena verificata, compatibile con le nuove ricevute: health e pagina Redazione 200. Loopback `127.0.0.1`, provider/worker/pubblicazioni disabilitati nel solo processo GUI, bot preview. File `.env.local` conservato. Nessun processo preesistente fermato.
- La GUI remota e il publisher VPS non sono stati distribuiti o modificati. Il prodotto è generato dal Mac; i file restano sul Mac fino alla futura conferma manuale. La Redazione locale aggiornata è il punto per verificare e confermare quei media. Nessuna edizione o notiziario pubblicato.

La GUI locale usa `.next-build-verify/standalone/conclavia-meeting-avatar/server.js`: preservare questa build mentre è in esecuzione, usando un diverso `NEXT_DIST_DIR` per successive verifiche. Non sono stati copiati né rigenerati i media storici.

## Consumi finali

Una sola nuova chiamata B, senza retry: **82.477 input**, **516 output**, cache read zero, cache write **82.474** (parte dell'input), tempo provider **9,790 secondi**. Usage completo.

Totale cumulativo preservato: **32/32 chiamate**, **1.854.380 input**, **79.942 output**, nessun addebito incerto o uso mancante. Il B ha utilizzato il dossier completo che prima era stato fermato dalla riserva conservativa: la sola riserva privata autorizzata è passata da 2 a 2,5 milioni.

Costo di B **stimato 0,211351 USD**, cumulativo **5,343827 USD** tramite l'estimatore del repository già utilizzato. Non sono importi fatturati. Il budget privato è esaurito; non sono autorizzate altre generazioni da questa prova.

## Verifiche finali

**94 regressioni positive**, quattro Mongo opzionali saltate; typecheck, lint senza errori e build isolata webpack positivi (un warning preesistente). Sono verificati i request default sulle date nuove, le ricevute degli archivi, il recupero, il fallback e il gate manuale. Il vecchio test writer già dimostrato fallente sulla baseline resta distinto e non è stato aggiustato cambiando le istruzioni.

Cinque contratti archivio: richieste, digest/cache e stato di validità esattamente uguali alla baseline, senza trasformare vecchi negativi in positivi. La lettura Mongo pre/post conferma i cinque job del 10–14 integralmente identici agli snapshot. Nessuna edizione futura già iniziata al controllo di attivazione. Nessun hash, ricevuta o artefatto storico riscritto.

Artefatti in `.tg-artifacts/daily-editorial-release-20261114/`: B nativo, consumi, configurazione effettiva, LaunchAgent, verifiche GUI locale, compatibilità archivi, pacchetto editoriale privato validato e prove del completamento ordinario. [Correzione del recupero e tentativi precedenti](cdaily-recovery-contract-v2-20261114.md) conservati separatamente.
