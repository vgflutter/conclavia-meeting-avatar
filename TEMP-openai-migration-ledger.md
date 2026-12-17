# Migrazione del modello di Conclavia Daily

## 13 dicembre 2026 · Daily automatico Italia

L’utente ha scelto la combinazione Sol 6.2 per scegliere le notizie e Astra
6.3 per scriverle fra le alternative a modello unico e misto. Un solo
intervento autorizzato, con prova privata sull’11 prima dell’attivazione.
La prova può eseguire al massimo una selezione e una stesura. Si riusano
le credenziali del produttore già autorizzate. Nessuna distribuzione di prova.

| Area | Decisione e verifica prevista |
| --- | --- |
| Selezione | GPT‑6.2 Sol, per il catalogo più voluminoso alla stessa tariffa di Sol 6.1. Verificare lo schema e l’ordine delle fonti. |
| Stesura | GPT‑6.3 Astra, per la comprensibilità del copione. Confrontare i consumi, le attribuzioni e i tempi con la prova precedente. |
| Recupero e costo | Conservare checkpoint, diari e dati incerti. Provare i costi Standard, cache e limiti senza modificare il budget. |
| Integrazione | Responses API diretta già presente, HTTP e risultati JSON completi con schema rigoroso. Nessun nuovo SDK, streaming o WebSocket necessario. Restano gli errori tipizzati, i timeout e il trattamento delle risposte incomplete. |
| Riservatezza | Nessuna variazione delle istruzioni del progetto, della residenza o della conservazione. Richieste indipendenti con `store: false`. Lo stato ZDR del progetto non si deduce da questa opzione. |
| Cache e stato | Prezzi Standard, cache implicita a 30 minuti e telemetria di letture e scritture esistenti. Nessuna chiave, durata estesa o separatore esplicito aggiunto. Ogni fase invia le proprie istruzioni. |
| Generazione | Ragionamento basso e verbosità invariata. Massimi iniziali di 16.000 e 20.000 token. Nessun trasferimento di ragionamento cifrato, riassunto del ragionamento, fase intermedia, compattazione o strumento del modello richiesto da queste due operazioni. |
| Altri percorsi | Nessun nuovo flusso approvato. Conservare A/B storici, programmi separati, media e provider alternativi. |

[Sol 6.2](https://developers.openai.com/api/docs/models/gpt-6.2-sol) · [Astra 6.3](https://developers.openai.com/api/docs/models/gpt-6.3-astra) · [Listino](https://developers.openai.com/api/docs/pricing)

### Esito del cambio

- **Attivato sul produttore locale.** La configurazione del ramo automatico è in `SOURCE_BASED_GENERATION`. `npm run --silent daily:mac -- status` conferma Sol 6.2 alla voce `editorialModels.selection` e Astra 6.3 alla voce `editorialModels.writer`. Il modello generale resta invariato. Il recupero usa la stessa configurazione e la chiave della selezione parziale comprende il profilo effettivo.
- **Prova privata del giorno 11.** Il tentativo con Sol 6.2 si è interrotto durante il trasporto. Nessun dato di consumo ricevuto, addebito incerto conservato. La seconda richiesta, dedicata ad Astra sul dossier già disponibile della prima prova con Sol 6.1, ha restituito otto servizi in 42,4 secondi. Il testo di 735 parole ha frasi più brevi. Il confronto sul materiale d’archivio indica ancora cautele su Gaza, sanità, Ucraina e iter del decreto. Stima di 0,343 USD per la sola scrittura. Entrambi i tentativi sono contabilizzati. Nessuna prova media o pubblicazione.
- **Verifiche.** Richieste del produttore ricostruite con trasporto simulato e hash identici alle due richieste di prova. Superati tutti i 262 controlli mirati, TypeScript e lint sui file interessati. Suite TG completa con 1.258 successi, 41 prove saltate e 37 errori riprodotti anche disattivando il cambio di modello in una copia isolata. Resta da osservare una selezione Sol 6.2 completa dal vivo.
- Il repository contiene interventi precedenti non registrati da cui dipende il ramo automatico. Le modifiche e il registro restano insieme nel workspace senza includere le altre lavorazioni in un commit.

## Configurazione storica

L’utente ha approvato la sostituzione permanente di GPT‑5.4 mini nel Daily con GPT‑6.1 Terra e GPT‑6.2 Sol come fallback tecnico. Lo scheduler Mac legge la configurazione versionata a ogni avvio.

| Percorso | Modello |
| --- | --- |
| Ricerca web, corroborazione, patch, slot delle riserve, controllo dei fotogrammi | GPT‑6.1 Terra |
| Corroborazione o patch con conteggio input anomalo | GPT‑6.2 Sol sullo stesso payload |
| Selezione, scrittura dell’edizione, controllo B | GPT‑6.1 Sol |
| Controllo fattuale A | GPT‑5.4 |

L’integrazione mantiene Responses API in modalità Standard, il trasporto HTTP con risultati completi, le richieste stateless con `store: false`, gli schemi JSON e i controlli locali di evidenza. La ricerca web usa `none`, il livello già implicito in Mini. I giudizi e le patch conservano `low`. Il diario registra input, letture e scritture in cache e output alle tariffe del modello effettivamente utilizzato.

Il cambio si applica ai modelli nelle richieste esistenti. Streaming, WebSocket, compaction, stato sul provider, preferenze di residenza e retention, configurazione dei tool e nuove opzioni di caching non fanno parte della migrazione approvata. [Listino OpenAI](https://developers.openai.com/api/docs/pricing) · [Scheda Terra](https://developers.openai.com/api/docs/models/gpt-6.1-terra)

## Verifica

- Replay privato, 28 novembre. Stesso dossier di 13 candidate, 70.614 token di input, JSON conforme e citazioni legate alla candidata. Terra ha ammesso 7 candidate contro 9 nel confronto con la risposta archiviata di GPT‑6.1 Sol. Le due divergenze riguardano la sufficienza delle fonti. Costo stimato della chiamata 0,095 USD, comprese le scritture registrate della cache.
- Chiamata di ricerca web con il percorso effettivo del Daily. Due azioni web e un comunicato Istat citato, con output strutturato utilizzabile. Costo stimato 0,042 USD.
- Metadati dei due modelli disponibili sul progetto configurato. I test simulati verificano l’inoltro a Sol solo al rilevamento dell’anomalia, il payload identico e il conteggio per modello.
