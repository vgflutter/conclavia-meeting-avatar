# Qualità editoriale — intervento e validazione reale dell’8 novembre 2026

Tre task indipendenti hanno esaminato fatto centrale/accessori, ricerca esplicativa e qualificazione delle affermazioni. Nessun nuovo componente nella pipeline. I documenti di dettaglio sono `cdaily-central-development-audit-20261108.md`, `cdaily-research-explanation-20261108.md` e `cdaily-qualified-claims-20261108.md`.

## Interventi e limiti dimostrati

| Punto | Riscontro | Intervento |
| --- | --- | --- |
| Esclusione per dettaglio accessorio | Nel caso Ucraina storico non esiste un `admit` perso dall’adapter: la decisione è `sources`, con episodi e bilanci non riconciliati. Un’ammissione limitata raggiunge già writer, A e patch con la propria motivazione. | Nessuna modifica a corroboratore/admissione; sei regressioni conservano il caso reale e verificano limiti e casi negativi. Non reinterpretare automaticamente un giudizio negativo come un’ammissione. |
| Ricerca troppo legata ai fatti proposti | Le istruzioni prioritarie chiedevano soprattutto di confermare le affermazioni iniziali; la richiesta di contesto era separata. Non emerge un taglio applicativo dei passaggi raccolti. | In `agents.ts::retrieveAuditEvidence`, sostituito il solo punto sulla ricerca dei gap: stato attuale, antecedente/meccanismo e posta concreta. Rimosso il richiamo esplicativo duplicato in fondo. Le query di verifica A restano byte-identiche. Non è dimostrata una causa deterministica di tutte le omissioni del modello. |
| Attribuzioni/portata e cautele | Il parlato storico trasforma un sostegno parlamentare riportato da Rai in un requisito assoluto; la provenienza originaria della stima Gaza era invece assente nel dossier storico. | Sostituito un paragrafo di `DAILY_NARRATIVE_POLICY` e una frase di `judgeEdition`: conservare autore, portata e condizioni; non trasformare obiettivi pratici in requisiti assoluti. Versione cache A aggiornata, nessun nuovo gate. B e gli advisory stilistici non cambiano. |
| Data italiana | «Oggi è il otto» nasceva dalla formula applicativa. | `dailyGreeting` elide l’articolo davanti al giorno in vocale; i riconoscimenti della data e dei bookend accettano sia il formato precedente sia quello corretto. Nessuna nuova sintesi. |

Modelli, budget, numero di fasi, recupero, calendario, audio, renderer e pubblicazione invariati. Nessuna regola specifica su un argomento o un Paese.

## Singola run reale

Job privato: `fb6d77df645c2b92cd3eaef3`, edizione 8 novembre 2026. Avvio **10:37:02 CET**, arrivo a **editorial_ready alle 10:41:03 CET**, durata attiva **240,432 s**. Alimentazione hardware verificata e `caffeinate -ims` temporaneo durante l’esecuzione. Nuovi RSS, selezione, ricerche, corroborazione, writer e A/B; nessun riuso di job precedenti.

Le 106 impronte sorgente/configurazione prima e dopo la run coincidono. Il controllo d’isolamento riporta database operativo invariato, scheduler invariato, job privato assente dal DB e zero comandi di scrittura. Nessuna approvazione, voce, video o pubblicazione.

- 1.163 elementi RSS grezzi, 1.139 articoli raccolti, 967 riferimenti esposti al selettore.
- 13 candidate: 10 corroborate, tre escluse; otto nella scaletta e due riserve corroborate (manovra e COP31).
- Scaletta: Israele 94, Cracovia 92, Trump/DOJ 90, Gaza 89, Oman 87, gasolio 85, Tajani/Lo Voi 84, Paraguay 82.
- Escluse: Ucraina 96 (Odessa nell’ANSA, nessuna conferma pertinente dello stesso episodio nel passaggio Rai); Riad/Yemen 88 (la seconda fonte riguarda un altro episodio); Europol 83 (una sola origine pertinente sulla riunione, altre fonti su allarmi diversi). La motivazione Europol mette impropriamente l’accento sui 35 allarmi, ma le prove disponibili non dimostrano due origini attuali per la riunione: non è un’ammissione forzabile.
- Copione: **773 parole**, stima **5:09 a 150 parole/minuto**, non durata audio misurata.
- Una sola correzione: titolo «Israele, a Eisenkot il mandato…» → «Israele, Herzog affiderà a Eisenkot il mandato…». Solo `headlines` cambia; tutte le frasi pronunciate rimangono identiche. A ha distinto correttamente l’annuncio dal conferimento ancora previsto.
- Nuovi A/B entrambi positivi sul medesimo hash finale: `820d3a6a32eab6ea2e8a098f6cca2c7bfa5db2fe28c882d89e475ff4b271f170`.
- Modelli effettivi: Sol low selettore/writer/B; GPT-5.4 low A; mini ricerca/corroborazione/patch, come configurazione attuale.

Consumo: **21 richieste**, **405.946 input** (67.043 cache-read, 112.244 cache-write, già parti dell’input), **34.203 output**, **24 azioni web**. Zero errori provider. Stima **1,09471 USD** dalle usage, usando `editorialCostEstimate` e i model ID effettivi; non un addebito certificato. Nessuna prenotazione residua. Ripartizione: selezione 0,26796; ricerca 0,41071; corroborazione 0,02567; writer 0,09732; B 0,02034; A 0,26791; patch 0,00480 USD.

Il job ordinario mattutino aveva circa 0,88674 USD di costo stimato. La differenza è circa 0,208 USD: più contesto nel selettore e un secondo giro A/B dopo la patch, compensati in parte dagli altri consumi. Due raccolte diverse non isolano un effetto causale delle istruzioni.

## Valutazione indipendente del testo

Miglioramenti osservati: il servizio Oman racconta il nuovo mercantile del 7 novembre, distinguendolo dai raid precedenti; Gaza identifica la fonte originaria delle 70mila tende e non ripropone le 700mila persone prive di origine chiarita; nessuna soglia di 61 presentata come obbligo assoluto; cartelli completi; data italiana corretta. La patch mantiene integralmente il racconto. Non sono prove di affidabilità universale né un confronto sul medesimo dossier.

Limiti rimasti:

1. **Contesto USA ancora insufficiente.** La ricerca sul DOJ utilizza una sola apertura TGcom24, pur avendo fino a tre azioni, e conserva l’annuncio senza ricostruire il risultato elettorale e i successivi poteri parlamentari. La spiegazione dell’impeachment è utile, ma non sostituisce quel contesto. Non emerge una perdita nel trasporto al writer: è un limite della raccolta generativa in questa risposta, non corretto deterministicamente dalle nuove istruzioni.
2. **Cracovia perde parte della dimensione dell’evento.** Racconta i familiari e il poliziotto ferito, senza chiarire il bilancio della sparatoria precedente. Il dossier registra però una divergenza tra ANSA e Fatto sul totale: non è corretto reinserire un numero come certo senza risolverla. La prudenza evita una certezza impropria, ma impoverisce la comprensione.
3. **Cautele ancora ripetitive.** Il secondo passaggio USA ribadisce che è Trump a dichiarare l’ordine; B lo segnala correttamente come advisory. B segnala anche Ben Gvir non identificato. Questi consigli non sono trasformati in correzioni obbligatorie; non è dimostrato che aggiungere altre regole migliori il testo.

Il giudizio è quindi: testo più aggiornato e meglio qualificato in alcuni punti, ma **non considero risolte la profondità esplicativa e la qualità comparativa della scaletta**. A/B positivi certificano il contratto corrente, non un notiziario perfetto.

## Difetto applicativo aggiuntivo emerso nella run

L’ex Ilva, ora visibile con spegnimento e scadenza delle offerte, è valutata **86/100** ma il selettore la lascia fuori dichiarando necessario un RSS nelle ultime 24 ore. I due riferimenti sono del 6 novembre, circa 38–39 ore prima: validi nel catalogo di sette giorni, insufficienti da soli per l’ammissione finale. Il requisito RSS24 nel prompt, insieme ai precontrolli RSS24/36, impedisce alla ricerca ordinaria di stabilire l’attualità dell’annuncio/scadenza.

La correzione successiva alla run è limitata all’ingresso `candidateOnly`: eliminata questa certificazione temporale anticipata, lasciando ai controlli finali già esistenti la decisione su prove attuali e indipendenti. Quattro occorrenze rimosse/sostituite: RSS24 nel prompt, RSS24 e RSS36 nel precheck, RSS36 nel validatore strutturale. Restano finestra strutturale di sette giorni, URL registrati, date e citazioni valide. L’identità dello snapshot cambia per non riutilizzare una selezione prodotta con il contratto precedente; nessuno storico viene alterato. Dettagli: [candidate datate](cdaily-dated-candidates-20261108.md).

Otto regressioni offline passano sul caso reale e sui negativi: l’ingresso può raggiungere la ricerca senza ottenere un’ammissione; vecchi RSS non bastano alla corroborazione; una sola origine corrente o due origini senza fonte nelle ultime 24 ore non passano il controllo finale; pubblicazioni future oltre la tolleranza originale, fonti oltre sette giorni, URL privati/non registrati ed estratti vuoti restano rifiutati. **La run conservata non ha usato questa correzione successiva e non dimostra che l’ex Ilva sarebbe stata corroborata.** Nessun secondo Daily viene avviato per ottenere un risultato desiderato.

## Verifiche integrate e artefatti

Prima della run: typecheck, lint mirato e build Next isolata positivi. Suite generale aggiornata: **650 test, 578 positivi, 37 saltati, 35 falliti già presenti nella baseline**; confronto per nome: zero nuovi fallimenti. La baseline aveva 36 fallimenti, ma quello assente ora è legato al percorso del test isolato `launch-motion`: non viene rivendicato come correzione. La suite complessiva non è tutta verde; i fallimenti preesistenti sono conservati e nominati in `general-comparison.json`.

Risultati tecnici e stima costi: `.tg-artifacts/editorial-quality/20261108/`. Copione, dossier, richieste e risposte effettive, correzione, A/B e isolamento: `.tg-artifacts/private-editorial/2026-11-08/fb6d77df645c2b92cd3eaef3/`.

Dopo la correzione del precontrollo RSS: nuova suite generale **658 test, 587 positivi, 37 saltati, 34 fallimenti preesistenti; zero nuovi nomi di test falliti** rispetto al confronto precedente. Il caso del 2 novembre sulle candidate conservate non fallisce più; quattro aspettative storiche sul precontrollo temporale sono state allineate alla responsabilità corretta, senza cambiare i negativi finali. Typecheck, lint mirato e nuova build Next isolata positivi. Le sole inclusioni generate dalla build in `tsconfig.json` sono state ripristinate al contenuto esatto precedente alla build. La suite complessiva resta non interamente verde; il dettaglio è in `general-postrun-comparison.json`.

La correzione del precontrollo RSS e le sue regressioni vanno lette separatamente dalla validazione reale qui descritta. Non sono cambiati job storici, contatori terminali, timestamp o prove archiviate. Le modifiche produttive di questo intervento sono solo in `agents.ts`, `narrative-policy.ts`, `editorial.ts`, `alex2-speech.ts`, `freshness.ts`, `selection-request.ts`, `selection-snapshot.ts`; il diff rispetto all’inizio dell’intervento è conservato in `production-changes.diff`, separato dalle numerose modifiche preesistenti nel checkout.
