# Recupero editoriale: contratto completo delle omissioni

**Stato aggiornato:** il B finale è stato autorizzato con la sola riserva privata a 2,5 milioni ed è positivo. Pianificazione e criterio B **attivati dalle nuove edizioni del 15 novembre**. [Decisione, consumi e configurazione effettiva](cdaily-editorial-rollout-20261114.md). I consuntivi intermedi sotto restano evidenze storiche, non lo stato attuale.

**Esito conclusivo: NON ATTIVATO.** La nuova patch è valida e A è positivo sul testo corretto; B è stato fermato prima dell'invio dal tetto privato di riserva input. Writer invariato; nuovo writer/criterio B rimangono spenti. L'estensione di un invio è stata autorizzata e registrata: due invii effettivi su tre previsti, cumulativo 31/32, senza retry. Nessun'altra generazione avviata.

## Consuntivo reale della ripresa autorizzata

Riutilizzati il copione da 880 parole dopo il fallback, i suoi A/B già completati, il dossier congelato e tutti i contatori. La patch con il contratto corretto è stata accettata dai validatori e applicata atomicamente alla sola copia privata: due sostituzioni, `sentence_9` e `sentence_13`, ognuna con la propria identità. Sono recuperati estensione dell'allerta rossa e confronto sanitario **138 milioni/oltre due miliardi**, attribuito a de Pascale, una volta sola. Ogni altro testo, metadato, fonte e regia è identico alla bozza conservata.

Il testo è di **905 parole**, contro 944 dello storico, durata stimata **6:05,91** al ritmo naturale misurato di Alex. Nessuna accelerazione o nuovo audio. Copione: `.tg-artifacts/recovery-contract-v2-20261114/lettura/copione-905-in-attesa-B.txt`.

**A finale positivo**, senza rilievi, sullo stesso hash del copione corretto `af0c8b7c49c8a8a6097078d18e7bf9b58148626baa71fd7cef20ae5ec834fce0`. **B finale non inviato**, quindi nessuna coppia finale positiva e nessuna approvazione implicita.

Il vincolo interno applicato a B richiede 284.499 token di riserva conservativa (byte di istruzioni, input, schema e margine). Dopo patch e A, i consumi noti sono 1.771.903: totale prenotabile **2.056.402**, oltre il tetto autorizzato di **2.000.000**. Mancano **56.402** unità di riserva. Il consumo effettivo futuro di B non è noto e non viene sostituito con una previsione più favorevole per aggirare il guard.

Il dossier completo promosso dal normale recupero rende l'input B più ampio rispetto alla precedente cattura sulla bozza. La richiesta è stata costruita ma bloccata localmente: nessun `sending` o HTTP B. Non sono stati ridotti il dossier, le evidenze o i controlli, aumentati i limiti, azzerati i consumi o inventati giudizi positivi.

Consumi effettivi aggiuntivi: **due chiamate**, 112.400 input, 6.148 output, usage completo. Costo aggiuntivo **stimato 0,272565 USD**, non fattura. Cumulativo: **31/32 chiamate**, 1.771.903 input, 79.426 output, **5,132476 USD stimati**. Un invio autorizzato resta inutilizzato; il limite di riserva input ne impedisce l'esecuzione. Il fallimento locale non viene contato come una chiamata provider o un addebito incerto.

La correzione del contratto ha quindi superato anche la prova reale del generatore; rimane insoddisfatto il requisito del B finale. **Nessuna attivazione generale**, nessun ulteriore ciclo, job storici/media/scheduler/pubblicazione invariati. Lettura Mongo: cinque job identici agli snapshot, nessuna edizione futura già iniziata; non è stato comunque modificato il rollout. Le prove tecniche precedenti sul medesimo sorgente restano valide.

Le sezioni seguenti conservano diagnosi, correzione e piano formulati prima dell'autorizzazione; il consuntivo corrente è quello sopra.

## Causa effettiva

La risposta reale respinta sul 12 era conforme allo schema allora inviato: due elementi dell'array `changes`, entrambi con l'identità meteo. Il primo ricopiava `sentence_8` senza cambiarla, il secondo modificava `sentence_9`. Mancavano sia l'identità sanitaria sia il confronto 138 milioni/oltre due miliardi.

Lo schema ammetteva una delle alternative di destinazione per ogni elemento, limitando il numero massimo degli elementi. Non imponeva l'unicità e la copertura delle identità nell'intera risposta. Istruzioni e validatore chiedevano invece ogni omissione una sola volta. La verifica locale globale ha correttamente respinto il batch; non è stata indebolita.

Il caso è riprodotto dalla fixture reale `multiple-omission-repair-20261112.json`: vecchio schema positivo sulla risposta nativa, validatore negativo. Non è un difetto della pianificazione del writer e non dimostra una nuova perdita di contenuto nella sintesi.

## Intervento minimo

Il generatore ordinario delle patch, quando riceve omissioni strutturate, usa due oggetti con chiavi obbligatorie e chiuse:

```text
replacements: campo autorizzato → sostituzione completa oppure null
resolutions: identità di ogni omissione obbligatoria → una destinazione ammessa
```

Ogni identità ha un solo posto nel risultato; ogni campo ha una sola sostituzione. L'omissione sanitaria non può essere esclusa scegliendo due volte quella meteo in un array. Ogni destinazione è vincolata dallo schema ai segmenti del servizio corretto. Più fatti distinti possono assegnarsi allo stesso segmento, condividendo una sola sostituzione combinata.

Il decoder pretende esattamente tutte le chiavi previste. Non inventa assegnazioni, non corregge risposte respinte e non accetta il precedente formato array al posto del nuovo. Un'identità assegnata a un campo null, a un testo invariato o a un servizio errato viene respinta. Nel recupero di sole omissioni sono respinte anche ulteriori sostituzioni prive di un'identità assegnata.

Il decoder costruisce quindi una patch ordinaria e la sottopone al **medesimo validatore globale**, identico byte per byte, e alla validazione atomica esistente. Restano vincolati hash, testo originale, campi, fonti, regia e limiti tecnici. La copertura strutturale non sostituisce la verifica semantica: A/B sul nuovo hash devono ancora controllare che il fatto sia realmente e correttamente presente e che non compaiano ripetizioni o dettagli accessori.

Le istruzioni del generatore descrivono esattamente i nuovi oggetti: tutte le identità, un solo target ciascuna, null per campi invariati, nessun vecchio array `resolves`. Stesso modello, stessa chiamata e stesso massimale di output. Le patch senza omissioni strutturate e le interfacce assistite mantengono il precedente formato compatibile.

## Identità ed evidenze

L'identità locale è legata a hash del copione, digest del contesto documentato, servizio e **contenuto esatto del fatto mancante**. La formulazione della motivazione non crea un altro fatto. Per ripetizioni esatte nello stesso contesto vengono conservati tutti i riferimenti validi e le diverse motivazioni, con una sola richiesta di inserimento.

Ogni URL deve appartenere al registro del dossier per quel servizio. Un riferimento sconosciuto o assegnato al servizio sbagliato blocca il recupero prima dell’invio; il negativo non viene trasformato in positivo, omesso dal batch o recuperato parzialmente. Le proiezioni di compatibilità dello stesso fatto sui segmenti vengono consolidate tramite quell'identità, preservando rilievi indipendenti.

Non si usa somiglianza testuale, né la sola coincidenza di importi, nomi o URL. Affermazioni diverse, negazioni, periodi e servizi diversi restano distinti. Parafrasi prive di un'identità affidabile non vengono fuse per supposizione. I rilievi autonomi senza quel collegamento rimangono bloccanti: nessun filtro semantico per ottenere un positivo.

## Test e compatibilità

- **19 test mirati positivi**, compresi il caso reale a due omissioni, il precedente caso farmaci del 14 e le patch miste.
- **93 regressioni pertinenti positive**, quattro Mongo opzionali saltate. Compresi recupero, fallback, ricevute private/storiche, A/B obbligatori e contatori; nessun provider a pagamento.
- Sette nuovi gruppi di test coprono omissioni multiple, copertura mancante, identità sconosciute, destinazioni errate, duplicazione dell'assegnazione, campo null/immutato, inserimento aggiuntivo non assegnato, evidenze estranee, consolidamento di motivazioni/riferimenti e fatti diversi nello stesso paragrafo. Le invalidità non mutano il copione.
- Typecheck e build isolata webpack positivi. Lint zero errori, un warning preesistente.
- Un controllo più ampio incontra un vecchio test che si aspetta istruzioni di composizione del writer ormai diverse. Il medesimo fallimento è riprodotto sulla copia **precedente** all'intervento; non viene corretto modificando il writer. Log prima/dopo conservati.
- Impronte e confronto delle funzioni confermano writer, A, B, pipeline, criterio editoriale, velocità e formato invariati. Il validatore globale del recupero è identico. I sei diari precedenti sono intatti.

La correzione del contratto è ora usata dal generatore ordinario delle omissioni. Non introduce agenti, fasi o chiamate aggiuntive. L'attivazione della pianificazione e del nuovo criterio B resta separata e condizionata al recupero completo realmente validato.

## Ripresa minima preparata

Si riutilizzano la bozza compatta da 880 parole, il dossier congelato, A positivo e B negativo già completati sullo stesso hash. Non si ripetono writer, revisione, raccolta, corroborazione o quegli A/B. Si conservano anche richieste e invalidità registrate della precedente patch: nessun reset.

La risposta respinta non può essere recuperata offline: eliminando la riga meteo invariata rimarrebbe comunque assente l'intera informazione sanitaria. Non si modifica manualmente il copione per attribuire il risultato al generatore corretto.

Il minimo è **una nuova patch con il contratto corretto e due A/B sul relativo hash**. I due invii residui possono coprire gli A/B; occorre autorizzare **una sola chiamata aggiuntiva**, richieste cumulative **32**, input privato **2 milioni** e output **150.000** invariati, limiti produttivi invariati. Stima dell'intero passaggio a tre invii: **circa 0,40–0,50 USD**, non fattura o massimo monetario garantito. Per rispettare la riserva conservativa, i due revisori privati possono essere scaglionati, mantenendo input indipendenti; la concorrenza produttiva non cambia.

Una sola patch, nessun retry automatico o ulteriore ottimizzazione. Se patch e A/B sono positivi, verificare contenuto, contatori, assenza di duplicazioni/accessori, preservazione di condizioni e fonti e quindi attivare writer/B solo dalla prima nuova edizione futura non ancora prodotta. Se il passaggio non riesce, arresto con evidenze conservate, senza forzare l'adozione.

**Baseline del piano:** 29 richieste consumate su 31 allora autorizzate; estensione a 32 successivamente approvata come registrato nel consuntivo iniziale. Job storici, media, scheduler e pubblicazione non modificati. Il problema fattuale storico delle scuole del 13 resta distinto e non è sanato dai congelati.

Sorgenti: `src/lib/tg/editorial-patch.ts`, `editorial-recovery.ts`, adattatore `patchEdition` in `agents.ts`. Prove e piano: `.tg-artifacts/recovery-contract-v2-20261114/`. La [verifica precedente](cdaily-pipeline-recovery-20261114.md) conserva il fallimento originale, senza riscriverne i risultati.
