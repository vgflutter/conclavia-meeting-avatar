# Migrazione del modello di Conclavia Daily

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
