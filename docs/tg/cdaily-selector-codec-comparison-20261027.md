# Confronto controllato selettore / codec — preparazione, 27 ottobre 2026

## Stato

Preparazione completata **offline**, zero chiamate reali. Esecuzione a pagamento in attesa dell'autorizzazione richiesta dall'utente. Nessun nuovo Daily, database, audio/video, approvazione o pubblicazione. Il grouping resta fermo e non viene inviato al modello. Selettore pubblicabile, prompt di produzione, configurazione e controlli A/B invariati.

Esiste un esecutore sperimentale isolato: `scripts/tg/compare-selector-codec.ts`, con helper in `scripts/tg/experiments/selector-codec.ts`. Nessun import dal worker. Riusa builder, schema, codec e validatore delle coppie esistenti; AJV già installato è usato soltanto per misurare la validità strutturale nel confronto. Nessuna dipendenza aggiunta.

## Protocollo congelato

Artefatti privati: `.tg-artifacts/selector-codec-comparison/20261027-frozen480/`.

- Catalogo esatto dei **480 articoli** del trace `real-editorial-59c9e765/research-trace/1793094928048-catalog-it.json`; nessun articolo eliminato o raggruppato. È un confronto su notizie storiche, non la preparazione di un'edizione attuale.
- Stesso prodotto archiviato, ordine degli articoli, handle `s0…s479`, data congelata `2026-10-27T09:54:10.944Z`, archivio del pubblicato vuoto e feedback del secondo giro ricostruito. Target 10 candidate, schema fino a 14, come nel builder applicativo per quel giro.
- **`gpt-5.4`, effort `low`, verbosity `low`, massimo 16.000 token output per chiamata**, identici. Il modello viene dal piano Daily attuale, non dal fallback `gpt-5.4-mini` dell'adapter. Non cambia alcuna configurazione privata.
- Istruzioni editoriali e schema output identici, con hash. Il solo braccio compatto sostituisce il catalogo con righe/colonne/dizionari e aggiunge una legenda di decodifica; la legenda è l'unica differenza di istruzione, inerente alla rappresentazione. Nessun criterio di ranking viene aggiunto.
- È verificato il roundtrip JSON esatto della vista realmente inviata al selettore, inclusi URL, date, origini, attribuzioni e campi opzionali. L'estratto di 550 caratteri è quello già applicato dal selettore attuale; gli originali completi restano nell'archivio privato di confronto.
- Il corpo HTTP storico originale non era stato salvato. Si confrontano due richieste riproducibili attuali sul medesimo archivio, senza dichiarare un replay byte per byte della chiamata storica. Il timestamp è l'avvio archiviato del giro.

Hash del protocollo da autorizzare:

```text
e373dd895632a4047bc9ce6ca663a7a70f8eeda6a7c21ad47d909d2af0c5db19
```

| Richiesta | Byte UTF-8 serializzati |
| --- | ---: |
| Attuale | 352.190 |
| Compatta, inclusa legenda | 288.898 |
| Riduzione | 63.292 / **17,97%** |

Sono byte misurati, **non token consumati**. Nessuna stima token viene usata come misura reale.

## Costo prima dell'autorizzazione

Tariffe Standard controllate nella [scheda ufficiale GPT-5.4](https://developers.openai.com/api/docs/models/gpt-5.4): per milione di token, input $2,50, input cached $0,25, output $15. Oltre 272.000 input il prezzo dell'intera richiesta passa a 2× input e 1,5× output. Finestra massima 1.050.000 token. Nessun tool web in queste due chiamate.

**Massimo prudenziale stimabile delle due chiamate: $11,22 USD, imposte escluse.** Calcolato assumendo, volutamente in eccesso, l'intera finestra di contesto per ciascuna richiesta, nessuna cache e tutti i 16.000 output alla tariffa lunga:

```text
2 × (1.050.000 × $5 / 1.000.000 + 16.000 × $22,50 / 1.000.000) = $11,22
```

Non è una previsione dei token: il catalogo storico aveva consumato 101.307 input e 4.193 output, cache zero, equivalenti a **$0,3161625** alle tariffe indicate. Due chiamate con quel medesimo consumo costerebbero $0,632325. Il codec può cambiare sia input sia output, quindi questo riferimento non garantisce il costo finale né un risparmio. A 100.000 input e al massimo di 16.000 output, una singola chiamata costerebbe $0,49 senza cache; il consumo input effettivo va misurato.

L'autorizzazione riguarda **al massimo due richieste**, una per braccio, senza retry. Timeout, credito esaurito e altri errori tecnici fermano l'esperimento; una richiesta persa può comunque essere fatturata. Un file di avvio creato in esclusiva impedisce di rilanciare accidentalmente lo stesso esperimento. Un'eventuale ripetizione richiede nuova valutazione e autorizzazione, non la cancellazione dei log. Nessuna pretesa di limite di spesa configurato nell'account OpenAI.

Il costo rendicontato sarà quello calcolato dall'usage reale e dalle tariffe pubblicate, con cache e contesto lungo separati. Non equivale a una fattura dell'account: sconti, imposte o addebiti non osservabili saranno dichiarati. Usage mancante resta sconosciuto, mai zero. Tier o modello non coperto dal listino congelato produce costo non determinabile e richiede verifica.

## Misure e valutazione editoriale dopo il consenso

Ordine predefinito: attuale, poi compatto, una sola esecuzione per braccio. Nessuna ricerca, scrittura del copione o giudice LLM aggiuntivo. Il primo braccio può influenzare la cache del secondo; schema/istruzioni condivisi possono già essere cached. Registrare il modello effettivo restituito da entrambi e non dichiarare controllato un confronto fra versioni diverse.

Ogni richiesta conserva corpo/hash, risposta integrale privata, response/request ID, inizio/fine e durata, stato, tier, usage completo, input/output/cached/reasoning token e costo attribuibile. Reasoning è parte dell'output dichiarato: non viene sommato due volte. I fallimenti tecnici restano nel journal `provider-calls.jsonl`; nessun retry nascosto.

La verifica locale misura schema, ID esistenti, mappatura verso URL e origini originali, coppia delle origini/date e riferimenti nei fatti. **Non dimostra** che due origini siano giornalisticamente indipendenti o che corroborino la medesima affermazione: ciò richiede lettura critica degli estratti forniti, attribuzioni e dei risultati. Nessun verdetto locale promuove automaticamente una candidata alla produzione.

Confrontare l'ordine restituito e l'importance dichiarata, mostrando titoli, fatti e coppie per ciascuna candidata. Le coppie identiche sono allineate automaticamente solo come riferimento; coppie diverse richiedono confronto manuale dei contenuti. Non utilizzare il raggruppatore per decidere equivalenze. Notizie non proposte non ricevono motivazioni inventate.

Usare come ausilio il riferimento già annotato di 46 famiglie (`.tg-artifacts/shadow/2026-10-27/reference-coverage.json`, SHA-256 file `c9492350fb5365083710c1b6a45a912e2ffd3f32c6c8553f2d2c2ef9b07f5fe7`), senza inserirlo nei prompt. Non è una graduatoria di importanza né un gold standard di eventi. Controllare almeno voto israeliano, tregua/attacchi in Ucraina come sviluppi distinti, Ilva, lavoro/Microsoft e sanità/Gimbe: temi già emersi nell'analisi prima dei nuovi output. Conservare anche spazio per importanti alternative non presenti in questa lista.

Per ogni differenza significativa valutare conseguenze pubbliche, novità, adeguatezza del riscontro, focus italiano ed eventuali grandi eventi internazionali. Una sostituzione può essere equivalente o migliore. Distinguere evento perso, sviluppo differente, semplice cambio di fonti e candidata esclusa correttamente per prove insufficienti. Annotare ciò che il solo RSS non permette di confermare, senza aprire nuove ricerche a pagamento.

Un campione per braccio non dimostra significatività statistica, superiorità stabile, né prestazioni su altri giorni. Non adotta automaticamente il codec nel Daily.

## Verifiche offline

`tests/tg/selector-codec-comparison.test.ts` copre: identità di policy/schema/parametri, roundtrip della vista, stima massima, costo con cache/contesto lungo e usage sconosciuto, schema e ID delle fonti, singolo tentativo su timeout/quota, preparazione senza rete, consenso legato all'hash e divieto di sovrascrittura. La CLI completa è provata con trasporto simulato e chiave sintetica: due chiamate simulate, rifiuto del rilancio; quota al primo braccio impedisce il secondo.

Test mirati 5/5 positivi; suite TG 261 casi, 233 passati e 28 integrazioni opzionali saltate, zero errori. Typecheck ed ESLint dei file interessati superati. Le nove impronte del runtime/configurazione confrontate con il preflight shadow sono invariate. Nessuna chiamata a pagamento nei test. Nessun componente applicativo da ricompilare o condiviso con l'avatar è stato modificato.

Preparazione riproducibile, con destinazione nuova per non sovrascrivere:

```sh
node --conditions=react-server --import tsx scripts/tg/compare-selector-codec.ts prepare \
 --trace=.tg-artifacts/validations/2026-10-27/real-editorial-59c9e765/research-trace/1793094928048-catalog-it.json \
 --job=.tg-artifacts/validations/2026-10-27/real-editorial-59c9e765/job-after-worker.json \
 --out=.tg-artifacts/selector-codec-comparison/NUOVO-NOME
```

Il comando `run` richiede `--authorize-sha256=HASH_PROTOCOLLO` e carica soltanto la credenziale privata esistente. **Il fatto che il comando sia disponibile non costituisce autorizzazione dell'utente. Non eseguirlo prima del consenso al preventivo.**

## Successiva generazione privata completa

Dopo il confronto e la sua valutazione: una sola esecuzione editoriale dal runner applicativo standard `scripts/tg/worker.ts --once --job=ID --no-schedule --no-publish --approved-daily`, su nuovo job isolato in Mongo temporaneo **URI esplicito `mongodb://127.0.0.1:27018`, database `conclavia_e2e_*`**. Preparazione una tantum del job e dello snapshot dell'archivio pubblicato, senza script datati per correggere o orchestrare le fasi. Preservare configurazione/modelli, soglie, lease, tre correzioni massime e verifica A/B sul medesimo hash finale. Forzare il solo stop tecnico editoriale tramite le opzioni già esistenti (`TG_EDITORIAL_ONLY=true`, sintesi e pubblicazione disabilitate), mantenendo il gate manuale.

Preflight immediatamente prima dell'avvio: isolamento, nessun job/lease incompatibile, produzione invariata, nuovo ID e directory privata. Il worker svolge raccolta, selezione, prove, scrittura, correzioni, A/B ed export; Codex avvia e legge i risultati, non interviene fra i cicli. Nessuna forzatura in caso di arresto.

Questa generazione ha **preventivo e consenso separati**, da completare dopo il confronto. Non è inclusa nei $11,22. Niente media o pubblicazione implicita. Rendicontare durata monotona totale, fasi sovrapposte, numero/chiamate/token/tier/cache/modelli reali, riprese e costi sconosciuti. Confrontare con 91:18 soltanto se l'editoriale arriva allo stesso punto A/B+export; un arresto tecnico non dimostra il target 10–15 minuti.
