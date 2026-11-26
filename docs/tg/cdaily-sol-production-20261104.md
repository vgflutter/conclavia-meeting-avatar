# Daily — attivazione Sol, 4 novembre 2026

Decisione dell’utente: adottare gli identificativi già verificati nelle prove del 4 novembre. Nessun nuovo benchmark o invio ai provider durante l’attivazione.

| Operazione | Modello | Effort |
| --- | --- | --- |
| Writer Daily `tg_script`, formato `cdaily-v1` | `gpt-6.1-sol` | `low` |
| Revisore B `tg_script_review_b` | `gpt-6.1-sol` | `low` |
| Revisore A `tg_freshness_audit` | `gpt-5.4` | `low`, invariato |
| Selezione, ricerca, corroborazione, patch, singolo slot di riserva | configurazione precedente | invariato |

Il modello condiviso rimane `gpt-5.4-mini`. Non va cambiato per attivare Sol: gli override sono nelle richieste esistenti di `agents.ts`. `DAILY_SCRIPT_REVIEW_GENERATION`, in `narrative-policy.ts`, è condiviso con la chiave di riuso di B nel runner; un vecchio B mini non viene presentato come un nuovo B Sol. I giudizi storici e i contatori non vengono modificati. Un’edizione già verificata non viene riaperta dall’attivazione.

## Percorso produttivo

LaunchAgent `me.conclavia.daily-production`, directory `/Users/vins/work/conclavia-meeting-avatar`, tick ogni 60 secondi. Il tick avvia `scripts/tg/mac-agent.mjs`, poi `daily-agent.ts` e il worker, che importano `runProductionJob` e gli adapter `writeEdition` / `reviewEditionScript`. Ogni processo ricarica il sorgente corrente tramite `tsx`: non occorre reinstallare launchd, modificare il database o riavviare un job in corso. Il prossimo avvio ordinario resta alle **06:45 Europe/Rome**.

Gli override sono persistenti nel sorgente, non nelle variabili di un terminale o nella copia temporanea dell’esperimento. Restano invariati prompt, schemi, A/B sullo stesso hash, salvataggio bozza, recupero, budget, approvazione manuale del testo e revisione privata dei video. Nessuna pubblicazione automatica è stata abilitata.

## Contabilità

`llm-provider.ts` conserva modello effettivo, input, cached input, cache write, output e reasoning nelle ricevute esistenti, anche nelle risposte incomplete tramite `provider-failure.ts`. Il diario e il riepilogo conservano cache write come parte dell’input; reasoning rimane parte dell’output.

`editorialCostEstimate` riconosce `gpt-6.1-sol` e l’eventuale suffisso datato `-AAAA-MM-GG`. Tariffe standard verificate il 4 novembre: per milione di token, input ordinario 2 USD, cache read 0,10, cache write 2,50 e output 10. Oltre 272.000 input, moltiplicatori 2 per input/cache e 1,5 per output. Fonti: [modelli](https://developers.openai.com/api/docs/models/gpt-6.1-sol), [prezzi](https://developers.openai.com/api/docs/pricing).

La formula scorpora letture e scritture dall’input totale; non aggiunge nuovamente il reasoning. Esempio delle usage reali già conservate: 21.727 input, 21.724 cache write, 3.597 output, di cui 28 reasoning → **0,090286 USD stimati**, non un importo fatturato.

Prima dell’invio, la riserva tratta prudentemente l’input Sol non in cache come cache write e utilizza il limite output già esistente. La risposta sostituisce la riserva con le usage disponibili; il consumo sconosciuto rimane riservato e distinto anche alla ripresa. I tetti non cambiano: 80 richieste, 1.600.000 input e 150.000 output come default; resta valido l’eventuale tetto input configurato e lo stesso limite monetario autorizzato.

## Rollback immediato, non attivato

Il profilo precedente era **writer GPT-5.4 low, A GPT-5.4 low, B sul modello condiviso GPT-5.4 mini con effort none**. Tornare al writer GPT-5.4 non richiede cambiare il modello condiviso.

Per ripristinare esattamente i due ruoli precedenti:

1. In `agents.ts`, riportare l’override del solo writer da `gpt-6.1-sol` a `gpt-5.4`; riportare B a `openai:{reasoningEffort:'none',verbosity:'low',timeoutMs:240000}`.
2. In `production-runner.ts`, riportare l’identità del modello B a `process.env.PODCAST_OPENAI_MODEL||process.env.OPENAI_MEETING_MODEL||'gpt-5.4-mini'`; rimuovere l’import di `DAILY_SCRIPT_REVIEW_GENERATION` da runner e adapter e la sola costante non più usata in `narrative-policy.ts`.
3. Conservare il supporto contabile Sol: serve per rileggere ricevute e riserve già registrate. Non cancellare log, contatori, prove o risultati. Aggiornare le aspettative di routing dei test alla configurazione ripristinata e rieseguire le verifiche pertinenti.

Il diff inverso dei soli tre file di routing è conservato in `.tg-artifacts/sol-production-adoption-20261104/rollback-routing.patch`; `git apply --check` ne verifica l’applicabilità senza applicarlo. Non usare un reset generale del repository: il workspace contiene altri interventi precedenti.

## Verifiche offline

- `tests/tg/sol-production.test.ts`: payload effettivi di tutti gli adapter; solo writer/B richiedono Sol, A resta GPT-5.4; usage di successo e incomplete, ID datati, tariffazione senza sovrapposizioni, riserve/ripresa e identità della cache B nel runner.
- Regressioni degli adapter narrativi, indipendenza delle fonti, A/B e persistenza privata; nessuna risposta generata viene trattata come nuova approvazione reale.
- Typecheck, lint e build dell’app, in directory separata dal server attivo. I provider sono disabilitati nell’ambiente del solo comando build.
- Log e confronto con baseline in `.tg-artifacts/sol-production-adoption-20261104/`; gli eventuali errori già presenti prima dell’intervento sono separati dalle regressioni.

Nessuna garanzia di qualità universale è dedotta dai test offline: la prossima edizione ordinaria osserverà il comportamento dei modelli già scelti, senza nuovi esperimenti automatici.

### Esito dell’attivazione

Typecheck e lint positivi; build completa positiva fuori sandbox (compilazione 8,9 secondi e TypeScript 6,8 secondi). Il primo build era rimasto fermo nella sandbox e ne è stato interrotto soltanto il compilatore, senza toccare server o job.

I quattro test specifici Sol sono positivi. Le suite eseguite dopo l’intervento totalizzano 172 test positivi, un test d’integrazione saltato e cinque fallimenti già riprodotti sulla baseline: il caso di B negativo parziale in `budget-attention.test.ts` e quattro casi di `detail-resolution.test.ts` relativi al campo `change_2` e al checkpoint della patch. Anche la fixture `full-product-rehearsal.test.ts`, eseguita sulla baseline, si ferma già nel parsing del catalogo simulato. Questi sei fallimenti preesistenti non sono stati corretti o nascosti durante l’attivazione; in particolare non si dichiara risolto ogni caso di recupero locale. Nessuna nuova regressione nelle suite confrontate.

Controllo operativo in sola lettura: database collegato, configurazione e job esistente invariati, zero scritture; `productionTime=06:45`, `timezone=Europe/Rome`, `textReviewMode=manual`. Nessun invio API, costo aggiuntivo zero. Diff dell’intervento, confronto baseline e ricevute sono in `.tg-artifacts/sol-production-adoption-20261104/`.
