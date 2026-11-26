# Corroborazione — correzione circoscritta, 29 ottobre 2026

## Diagnosi verificabile

Job precedente `7ba468f07c29be14f8f824d8`, 12 candidate. L'operazione `tg_research_corroboration` ha restituito una risposta Responses API non completata, motivo `max_output_tokens`, dopo 1,355 s, con usage input/output zero. Non era 429, timeout o budget interno. Non c'è SDK OpenAI in questo percorso: `fetch` nativo, parser locale, controllo di `status` e `incomplete_details.reason`, quindi `ProviderResponseError` permanente. La classificazione blocca senza consumare revisioni editoriali.

**Il motivo interno dell'arresto rapido non è dimostrabile dai dati salvati.** Mancano richiesta integrale, risposta grezza e ID API; le ricerche web erano solo nel memo di processo e quindi manca anche parte del materiale con cui ricostruire esattamente il payload. Non è corretto chiamarlo consumo effettivo dei 10.000 token o affermare che 20.000 avrebbero risolto.

Difetto locale provato: 135.719 byte di schema, di cui 127.020 attribuibili alle liste URL ripetute nelle 12 definizioni. La [documentazione Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs) impone limiti a enum, stringhe e struttura; non si può attribuire retroattivamente l'errore a una soglia specifica senza il vecchio elenco web completo. Ora richiesta e risposta TG, status HTTP e x-request-id vengono conservati nel percorso privato esistente, senza header di autorizzazione né chiavi.

## Modifica minima

- Stessa singola corroborazione, stesso modello ed effort e stesso limite output di 10.000. Nessun batch supplementare o nuovo retry.
- Uno schema condiviso in `$defs` e riferimenti numerici, non URL ripetuti. Per candidata: decisione, ambito, motivo breve solo se necessario, massimo quattro riferimenti alle prove. Prove e URL originali restano nel dossier e compaiono una volta nell'input.
- L'ammissione attesta ancora fatto centrale, indipendenza e attualità; non è implicita nella validità del JSON. Localmente vengono rifiutati ID mancanti/estranei, riferimenti fuori candidata, una sola origine, motivazioni negative mancanti. I risultati sono convertiti nel contratto SourceEditorCheck esistente: nessun nuovo stato o gate.
- Il memo esistente scrive atomicamente ogni ricevuta su disco prima di completare il singolo lookup, quindi prima della corroborazione. Una nuova istanza verifica chiave, hash, contenuto originale e data, riusando soltanto ricevute valide; corruzione blocca senza una nuova chiamata implicita. Non si cambia la data di recupero.
- La CLI privata attiva il percorso di trace già disponibile. Nessuna modifica a programmazione, modelli, budget ordinari, writer, A/B, avatar o media.

## Regressione completa offline

Fixture congelata della vera selezione fallita: 12 candidate, fonti RSS e catalogo originali. **Risposte web/A/B simulate**, non notizie approvate né verifiche reali.

Il vero runner invoca 12 ricerche simulate e conserva tutte le ricevute. La corroborazione riceve un timeout HTTP simulato; il normale retry limitato ricrea il runner e il memo. Ripresa: zero RSS, zero selezione e zero ricerche ripetute; corroborazione completa, otto notizie, writer una sola volta, bozza consultabile, A e B indipendenti sullo stesso hash finale, controllo di attualità e `editorial_ready`. Nessuna approvazione, media o pubblicazione. Tentativi 2, revisioni 0; nessun reset.

Hash finale della simulazione: `742830f78449e7873815b8084cfe92c5f946ed5b53e2de2fa5cc29f41694c27d`.

Il test separato riproduce la risposta incompleta a usage zero: conserva payload e request-id, classifica l'errore correttamente e non ritenta aumentando l'output. Le regressioni di dossier e del precedente ciclo completo con patch locale rimangono positive.

## Preflight senza spese

| Operazione | Schema byte | Enum | Caratteri vincolati schema | Output massimo configurato |
| --- | ---: | ---: | ---: | ---: |
| tg_source_selection | 21487 | 478 | 2285 | 16.000 |
| tg_research_corroboration | 1684 | 11 | 457 | 10.000 |
| tg_script | 12522 | 180 | 3119 | 20.000 → 30.000 solo risposta troncata |
| tg_freshness_audit | 54763 | 519 | 24694 | 14.000 → 20.000 solo risposta troncata |
| tg_script_review_b | 761 | 9 | 156 | 3.000 → 6.000 solo risposta troncata |

Misure del caso congelato con 240 articoli per selettore e 12 candidate in corroborazione; writer/A/B sulle otto ammesse simulate. Schema corroborazione −98,76%. La risposta completa simulata per 12 candidate è inferiore a 4.000 byte. Proprietà richieste, additionalProperties, riferimenti, enum, dimensione stringhe e profondità degli schemi controllati offline. Questo non certifica il reasoning/output futuro del provider né il costo reale: il budget e i normali arresti restano attivi. Le dimensioni input delle prove simulate non sono presentate come payload web reali recuperati.

Test pertinenti: 25 pass, 0 fail; typecheck e lint pertinente passati (un import inutilizzato rimosso). Build isolata passata. Il primo tentativo di build era rimasto nella compilazione sotto sandbox ed è stato interrotto; la stessa build fuori sandbox è completata, senza cambiare codice o chiamare provider. Nessuna suite generale da 400 test né chiamata a pagamento durante questi controlli.

## Materiale recuperabile e prova reale da autorizzare

Restano catalogo originale, dodici candidate, 46 fonti RSS, cronologia e ricevute di consumo. **Zero delle dodici risposte web risultano disponibili su disco**; nessun dossier viene inventato dagli estratti RSS. Il vecchio snapshot ha inoltre superato la validità ordinaria di 30 minuti: le regole attuali non consentono di riutilizzarlo come selezione corrente. Il vecchio job e i suoi contatori restano intatti.

La prova reale proposta deve quindi ripetere raccolta/selezione e ricerca, non soltanto la corroborazione, poi proseguire con writer, A/B e recuperi locali già esistenti fino al gate manuale. Stima 1–2 USD, tetto aggiuntivo proposto 3 USD tramite il limite monetario esistente, senza cambiare i limiti ordinari. Non è fatturato né promessa di successo. Nessuna nuova chiamata reale prima dell'autorizzazione esplicita; niente media o pubblicazione. Non introdotto un nuovo percorso di recupero della sessione terminale privata.

## Esito dell'unica prova reale autorizzata

Autorizzazione ricevuta: massimo 3 USD aggiuntivi. Job `5b993d39d20c2564a2022a2f`, partito il 29 ottobre alle 17:02:58 Europe/Rome, con notizie/orario reali. Nessun intervento manuale durante il giro. Stato finale **blocked**, non `editorial_ready`.

La corroborazione ha superato il precedente problema: schema reale **1.770 byte per 13 candidate**, risposta completata HTTP 200, 1.573 output token al primo giro (989 reasoning inclusi), senza aumentare il limite 10.000. Il primo verdetto aveva due ammissioni con sole pagine dello stesso ente (Governo/BCE); il validatore le ha respinte e il normale retry ha ripetuto soltanto la corroborazione. Tredici ricevute su disco riutilizzate integralmente: RSS, selettore e tredici ricerche non ripetuti. Secondo verdetto valido, otto notizie selezionate e writer eseguito una sola volta.

**Copione completo disponibile ma NON approvato:** `/Users/vins/work/conclavia-meeting-avatar/.tg-artifacts/private-editorial/2026-10-29/5b993d39d20c2564a2022a2f/draft-narration.txt`. Ultima bozza: 406 parole, circa 2:45 a 150 parole/minuto più pausa iniziale; nessuna durata audio reale, essendo vietati i media. È sotto il target di cinque minuti: non considerare raggiunto l'obiettivo di prodotto.

A inizialmente ha ricevuto HTTP 520, transitorio con retry-after; B completato è stato conservato con il suo rilievo. Il backoff esistente ha atteso quattro minuti; le prove dei fatti in evoluzione hanno quindi superato cinque minuti e il controllo successivo ha effettuato otto aggiornamenti reali, conservando il materiale precedente. Questi non sono presentati come ricerche duplicate su prove ancora valide. Due attese tecniche complessive: sei minuti.

Sono state applicate due patch locali e respinte due proposte, senza riscrivere il writer. Il blocco finale è il limite esistente di due patch invalide, non il budget monetario o i token. A e B finali negativi sullo stesso hash `77fc3dae8b61478f7ebb005b091e598406c55eb858dd8b768dc99473cda38bd4`; nessuna approvazione manuale richiesta come se il testo fosse pronto.

### Consumi misurati e stime

| Operazione | Chiamate | Input | Cache inclusa | Output | Web | Tempo provider cumulato s | Stima nota USD |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| tg_source_selection | 1 | 56860 | 0 | 3904 | 0 | 24.507 | 0.060213 |
| tg_web_evidence | 21 | 293961 | 76160 | 21883 | 30 | 192.062 | 0.567536 |
| tg_research_corroboration | 2 | 79684 | 0 | 3088 | 0 | 19.962 | 0.073659 |
| tg_script | 1 | 30514 | 0 | 3291 | 0 | 15.248 | 0.037695 |
| tg_script_review_b | 3 | 20939 | 2176 | 885 | 0 | 8.436 | 0.018218 |
| tg_freshness_audit | 3 | 125390 | 20224 | 17951 | 0 | 162.124 | 0.537236 |
| tg_editorial_patch | 4 | 118770 | 44800 | 3507 | 0 | 19.286 | 0.074619 |

Totale: **677.086 s = 11:17 trascorsi**, di cui **317.056 s attivi = 5:17**, tre tentativi del medesimo job. 35 chiamate, 726,118 input (143,360 cache), 54,509 output, 30 invocazioni web. Costi standard noti **1.369176 USD**; includendo la riserva prudenziale dell'A 520 senza usage **2.002951 USD**, entro 3. Non sono importi fatturati. La riserva ignota è 169.510 input e 14.000 output, distinta dal consumo; riserve pendenti finali zero. Non è un prezzo misurato per una puntata approvabile. Tempo di sviluppo/preflight Codex escluso dai tempi sopra.

### Rilievi e difetti osservati, senza nasconderli

- A contesta l'attribuzione a Rai News delle due italiane ancora disperse: l'articolo Rai indicato riporta il ritrovamento, mentre altre fonti mantengono due disperse. Non risolvere manualmente l'incoerenza dichiarando un conteggio certo.
- A segnala inoltre sei notizie prive della citazione web effettiva richiesta sul fatto centrale. In un precedente giro il modello ha lasciato vuote le citazioni di molti positivi; il validatore li ha correttamente rifiutati. La sintesi dell'output non equivale all'esenzione dalle prove.
- B contesta precettazione e dettaglio sul successore BCE. Il rapporto ha anche un difetto di riferimenti verificabile: descrive ad esempio il testo della clausola 6 indicando indice 7; nel giro successivo usa 3 per la clausola 2 e 9 per la 8. Questi indici formalmente validi non identificano il testo descritto. La prima patch ha abbreviato la clausola 7 sul bilancio, lasciando intatta la frase Farnesina: non è una correzione riuscita del rilievo originario.
- Prima patch invalida: il modello assegna `sentence_3` al testo che si trova in `sentence_2` e `sentence_9` al testo della 8; `before` non coincide con i target autorizzati. Ultima patch invalida: include una sostituzione identica `before == after` su `sentence_12` (Verona), mentre il rilievo di B parla dello sciopero. La proposta atomica è stata respinta, anche se conteneva altri cambiamenti potenzialmente pertinenti. Gli errori sono ricostruibili nelle coppie `.request.json`/`.response.json`; non si imputano al limite di output.
- Il modello B non ha il dossier web completo e in parte contesta l'assenza di dettagli nei soli fatti selezionati. Non si considera la sua bocciatura una dimostrazione autonoma della falsità di quei dettagli.

Non sono stati aumentati limiti, resettati contatori, modificati verdetti o avviati altri giri dopo il blocco. Le tre operazioni mancanti per un recupero affidabile sono ora concrete: riferimenti B al testo corretti, patch che rispetti esattamente i target, citazioni A effettive sui positivi. Non implementate come ulteriore sviluppo durante questa validazione. Il requisito di arrivare a `editorial_ready` **non è stato raggiunto**; il problema specifico della corroborazione e la conservazione delle ricerche sono invece verificati nel percorso reale.

### Selezione effettiva

| Titolo candidato selezionato | Punteggio |
| --- | ---: |
| Ex Ilva, la Cassazione conferma lo stop dell’area a caldo a Taranto | 96 |
| Arrestato a Milano un 22enne accusato di preparare attentati contro sinagoga e moschea | 94 |
| Dopo la tragedia ferroviaria in Spagna, restano disperse due italiane | 93 |
| Il governo approva la manovra 2027: resta aperto il confronto su sanità e fisco | 91 |
| Sciopero generale del 30 ottobre: trasporti, scuole e città italiane a rischio disagi | 90 |
| Verona, arrestato l’infermiere accusato di aver ucciso la moglie con l’insulina | 89 |
| Mps boccia la fusione con Mediobanca e le due Ops su Banco Bpm e Banca Generali | 88 |
| La Bce lascia i tassi invariati, ma Lagarde annuncia l’addio a febbraio | 82 |

Principali esclusioni/riserve registrate (nessuna motivazione inventata):

- Italgas chiude i nove mesi con utile sopra 585 milioni e investimenti record: reserve — c_c028e128bd3c30b4c71e0da6: riserva corroborata (budget e ampiezza della puntata); non è uno scarto fattuale
- A settembre crescono i contratti a termine e l’occupazione resta ferma: excluded — Il dato Istat su occupazione e disoccupazione è verificato, ma il passaggio sui contratti a termine “per la prima volta da febbraio 2022” non è corroborato dalle fonti aperte.
- Fegato grasso: un nuovo richiamo sulle diagnosi mancate in milioni di italiani: excluded — Manca una seconda origine indipendente che confermi il pezzo specifico sul fegato grasso e il numero indicato resta una stima divulgativa.
- A Milano il Csm chiede tutela per la gip Landoni dopo le critiche sul caso Siher: reserve — c_b8675ed77049679114fb879e: riserva corroborata (budget e ampiezza della puntata); non è uno scarto fattuale
- Meloni rivendica il rapporto con Trump e lo lega all’“interesse nazionale”: reserve — c_ce1b8bb25332b592f7bf9944: riserva corroborata (budget e ampiezza della puntata); non è uno scarto fattuale

### Isolamento e consegna

`isolation-result.json`: database operativo invariato, zero comandi DB di scrittura, schedulazione invariata, job privato assente dal database. Programmazione del 30 ottobre 06:45 Europe/Rome intatta. Nessun media, sito, social o approvazione implicita. La CLI privata produce file, non inserisce automaticamente una bozza nei job database della Redazione.

Artefatti: directory privata indicata sopra, con `draft-narration.txt`, `draft-script.json`, `draft-status.json`, cronologia `drafts/`, 13 ricevute di ricerca `evidence-story-*.json`, dossier aggiornato, `selection-report.json`, rapporti A/B in `session.json`, `provider-trace/`, diario provider e `editorial-consumption.*`. Log `/tmp/cdaily-corroboration-real.log`. `validation-summary.json` contiene le metriche estratte senza modificare il job.
