# Conclavia Daily — semplificazione e prova reale del 29 ottobre 2026

**Esito: NON PRONTO al rilascio operativo.** Il percorso offline completo passa, ma l’unica prova reale autorizzata si ferma nella corroborazione, prima di writer e A/B. Nessun copione reale da approvare. Nessuna seconda esecuzione, media o pubblicazione.

## Modifiche circoscritte

- Routing statico: GPT-5.4 mini per selezione, ricerca, corroborazione, writer e B; GPT-5.4 per A. Writer/A low, B none. Nessun router, agente o escalation.
- A: una sola chiamata con tutti i target e il dossier pertinente, anziché batch più lettura globale duplicata. Citazioni, attualità, indipendenza delle origini, copertura dei target e hash restano validati. Nessuna motivazione ripetitiva richiesta per i target positivi.
- B: un giudizio completo con rilievi sostanziali o consigli non bloccanti, anziché risposta ridondante per ogni clausola. Comprensione gravemente compromessa o imparzialità restano bloccanti.
- Nessuna quota globale/per-notizia di parole; target cinque minuti e normalmente 6–8 notizie. Dopo esclusioni motivate è ammessa una puntata completa più breve, con minimo tecnico tre notizie e un minuto audio, sempre sotto dieci minuti.
- Riutilizzo limitato delle prove statistiche ufficiali datate non provvisorie Istat/Eurostat fino a trenta minuti; tutte le ricevute mantengono l’istante originale. Le notizie in evoluzione restano soggette alla verifica recente.
- Bozza immediata e correzioni locali esistenti conservate. Nessun nuovo stato, revisore o recupero. Mac alle 06:45 e OK manuale testo/media invariati.

## Verifica offline, separata dalla prova reale

- `tests/tg/full-product-rehearsal.test.ts`: vero runner e adapter, fixture storica del 29 con traslazione temporale dichiarata alle 06:45 del 30; non notizie reali del futuro. Selezione e writer una volta, bozza salvata, A/B negativi, una patch locale, nuovi A/B sullo stesso hash finale, `editorial_ready`, ricevuta di approvazione sintetica soltanto nella fixture, voce una volta, due formati e stop `needs_review`. Nessun outbox o pubblicazione.
- Regole testate: consigli stilistici non bloccano, vero problema globale blocca, copertura A/B incompleta e URL non pertinenti rifiutati. I mock non dimostrano affidabilità fattuale del provider.
- Suite TG: 326 pass, 0 fail, 34 skip espliciti (integrazioni DB non eseguite e vecchio confronto codec flagship non corrispondente al piano mini). Provider/podcast: 39 pass. Typecheck, lint pertinente e build isolata passati. Ultima sincronizzazione della sola stringa di policy verificata con 11 test pertinenti e typecheck, senza rieseguire inutilmente tutta la suite.
- Rendering locale reale: due secondi da audio/timestamp storici già disponibili; 1920×1080 e 1080×1920 a 50 fps, audio identico SHA-256 nei due file, decodifica pulita, etichetta storica visibile nei frame ispezionati. Durata totale 7,166 secondi, chiamate a pagamento zero. Non è una produzione completa con ElevenLabs reale.
- Artefatti renderer: `.tg-artifacts/validations/2026-10-29/simple-product/{landscape,portrait}.mp4` e `render-report.json`.

## Unica prova reale autorizzata

- Job `7ba468f07c29be14f8f824d8`. Comando `TG_EDITORIAL_ADDITIONAL_USD_LIMIT=3 npm run daily:test`. Stima preventiva 1–2 USD; autorizzazione massima stimata 3 USD. Nessun aumento dei normali limiti token/richieste.
- Avvio 29 ottobre 2026, 15:27:50.526 Europe/Rome; arresto della pipeline 15:29:08.301: **77,636 secondi** di produzione attiva. Tempo provider cumulativo maggiore del tempo trascorso perché le ricerche sono concorrenti. Tempo di preflight/Codex escluso.
- Raccolta: 1.248 elementi grezzi; 982 articoli conservati, 240 nel catalogo del selettore e 742 fuori catalogo. Questi ultimi non hanno giudizi individuali inventati. 14 proposte, 2 rifiuti di validazione, 12 candidate conservate con 46 fonti RSS originali. Il verdetto di corroborazione non è arrivato: non sono dodici notizie approvate.

| Operazione | Chiamate | Intervallo reale s | Input | Cache inclusa | Output | Reasoning incluso | Web | Stima USD |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| tg_source_selection | 1 | 24.082 | 56168 | 0 | 4423 | 1160 | 0 | 0.062030 |
| tg_web_evidence | 12 | 44.844 | 183071 | 44800 | 13251 | 1880 | 21 | 0.376693 |
| tg_research_corroboration | 1 | 1.355 | 0 | 0 | 0 | 0 | 0 | 0.000000 |

**Totale noto:** 14 richieste, 239.239 input (44.800 cache), 17.674 output (3.040 reasoning inclusi), 21 invocazioni web; **0,43872225 USD stimati**, non fatturato. Riserva finale pendente e per uso sconosciuto zero secondo il diario. La risposta fallita riporta zero token: questa è l’osservazione conservata, non una dimostrazione del costo contrattuale nullo.

Prezzi standard utilizzati: mini 0,75 USD/M input, 0,075 cache e 4,50 output; web 0,01 USD/invocazione. [Modello e prezzi token](https://developers.openai.com/api/docs/models/gpt-5.4-mini), [prezzi strumenti](https://developers.openai.com/api/docs/pricing). Input web già incluso nell’uso token: nessun doppio conteggio. Non è misurato il costo di un Daily completo.

## Blocco verificabile e conservazione

- Endpoint `POST /v1/responses`, operazione `tg_research_corroboration`, modello risolto `gpt-5.4-mini-2026-03-17`, `maxOutputTokens:10000`. Risposta non completata con motivo `max_output_tokens`; nessun 429 e nessun esaurimento del budget interno.
- Richiesta: istruzioni 9.757 byte, input 116.783 byte, schema 135.719 byte. Questi sono byte, non token consumati. La chiamata fallisce in 1,355 secondi e riporta input/output zero. Il corpo completo della risposta non è archiviato: non è possibile provare da questi log perché il provider abbia prodotto questo esito così rapidamente né che aumentare il limite lo risolverebbe.
- Il recupero opt-in per risposta troncata esiste su writer/A/B, ma questa operazione non lo configura. È quindi classificata permanente e arresta il job, senza retry o giri editoriali consumati. Worker 1 tentativo, 0 revisioni.
- Persistono catalogo, candidate, fonti RSS originali, selezione e ricevute di consumo. **I dodici risultati web di raccolta erano nel memo di processo e non sono stati persistiti prima del gate di corroborazione**; `TG_RESEARCH_TRACE_DIR` non era impostato nella CLI privata. Il dossier su disco viene scritto più avanti. Non è possibile promettere una ripresa integralmente senza ripagare queste ricerche.
- Nessun writer, A o B reale avviato. Le riduzioni di A/B sono dimostrate dal codice e dalla fixture, non ancora da un’edizione reale completata. Nessun confronto di costo/prestazioni completo con il precedente blocco 10:47/3,53 USD: qui manca tutto il lavoro successivo alla corroborazione.

## Candidate del selettore, non ancora corroborate

| ID | Titolo proposto | Punteggio del selettore |
| --- | --- | ---: |
| it1 | La Cassazione conferma lo stop all’area a caldo dell’ex Ilva | 98 |
| it6 | A Milano arrestato un 22enne per un presunto piano contro sinagoga e moschea | 93 |
| it2 | Il governo presenta la manovra 2027: Irpef al centro e nuove misure su famiglie e fisco | 90 |
| it4 | Mps boccia la fusione con Mediobanca | 88 |
| it3 | Lagarde lascia la Bce il 7 febbraio 2027 | 86 |
| it8 | La Farnesina aggiorna il bilancio dell’incidente ferroviario in Spagna: due italiane ancora disperse | 84 |
| it5 | Viminale: dispositivo per isolare i violenti nei cortei di domani | 82 |
| it7 | Ragusa, minorenne in comunità per propaganda jihadista sui social | 78 |
| it9 | Divieto social ai minori: l’Ue congela per un anno le leggi nazionali | 74 |
| it10 | Schillaci prende le distanze dal reintegro dei medici no vax | 73 |
| it12 | Tennis, a Vienna giornata forte per gli italiani | 68 |
| it13 | Virus Shamonda: il ministero dice che in Italia non ci sono casi umani | 61 |

Non presentare questi titoli come fatti accertati o come scaletta finale: nessuna validazione completa è disponibile. Report effettivo, con rifiuti strutturali e riferimenti: `selection-report.json` nella directory privata.

## Isolamento e stato per domani

- `isolation-result.json`: stato operativo e file di schedulazione invariati, zero comandi DB di scrittura, job privato assente dal database. Lock privato rilasciato.
- Status Mac post-test: Mongo connesso, tre servizi launchd caricati, prerequisiti disponibili, prossima partenza `2026-10-30T05:45:00Z` = **30 ottobre 06:45 Europe/Rome**. Conferma manuale testo e media; upload sito/social automatico disabilitato.
- Il job storico del 29 e i suoi consumi non sono stati modificati. Nessun audio ElevenLabs, video del nuovo test o pubblicazione.
- **Non dichiarato pronto:** restano il blocco concreto della risposta di corroborazione e la conservazione incompleta delle prove prima di quel gate. Nessuna ulteriore modifica di produzione o richiesta a pagamento eseguita dopo il blocco; occorre affrontare soltanto questi problemi prima di considerare superata la prova reale.

Artefatti: `.tg-artifacts/private-editorial/2026-10-29/7ba468f07c29be14f8f824d8/` con `session.json`, `selection-report.json`, `provider-calls.jsonl`, `editorial-consumption.*`, `editorial-block.json`, `isolation*.json`, `validation-summary.json`. Log completo CLI: `/tmp/cdaily-economical-real-test.log`.
