# Prova audiovisiva privata del 27 ottobre — arresto preliminare

## Esito

**Fermata prima del rinnovo A/B e prima di audio/video**, rispettando l'istruzione dell'utente di interrompere in presenza di problemi di attualità senza rigenerare il copione.

Approvazione ricevuta per il solo copione del 27 ottobre, revisione 26, hash `18b70b70c1a7e121bf8fc3df89611f5e59d9eaec071538a53365541f28e586a0`, esclusivamente per la prova audiovisiva privata con Alex 2. L'approvazione è documentata come istruzione dell'utente; non è stata emessa una ricevuta applicativa che dichiari controlli freschi inesistenti.

Il controllo locale `requireFreshCandidates`, usato da `produceTg` prima delle fasi AI/media, ha restituito alle **15:24:02 Europe/Rome** (`14:24:02.082Z`):

```text
c_b937d2c0585668446a4b47da: nessuna fonte nuova nella finestra dell’edizione
```

La candidata è **Rapporto Bes 2026, cresce la longevità ma milioni di italiani rinunciano alle cure**. Nella versione congelata nessuna delle sue fonti ricade nelle ultime 24 ore al momento del controllo:

| Fonte conservata | Pubblicazione UTC | Età al controllo |
| --- | --- | ---: |
| Quotidiano Sanità | 26 ottobre, 11:00:00 | 27,40 ore |
| Istat, prima pagina del registro | 26 ottobre, 09:00:30 | 29,39 ore |
| Istat, seconda pagina del registro | 26 ottobre, 09:00:00 | 29,40 ore |

Il cutoff era **26 ottobre alle 14:24:02 UTC**. Le due pagine Istat appartengono alla medesima origine. Il problema deterministico è l'assenza di una fonte recente sullo sviluppo nel registro congelato, non una nuova verifica della verità dei dati Bes. Non sono state cercate o aggiunte nuove fonti né modificati il periodo della notizia o l'orologio della verifica per superare il blocco.

Per questo riscontro è stata usata la finestra minima locale di 24 ore senza un nuovo caricamento dell'archivio del pubblicato. Il precedente pubblicato può soltanto restringere questa finestra; non può rendere recente una fonte già fuori dalle 24 ore. **Non si dichiara effettuato un nuovo controllo di deduplicazione o un rinnovo A/B.** La riproduzione offline della medesima funzione e dello stesso istante è temporizzata nel JSON di preflight; non è una misura dei tempi della produzione audiovisiva, che non è partita.

## Operazioni e consumi

- Identità grafica verificata dal comando esistente: **17 impronte approvate corrispondono**.
- Copione originale invariato; nessuna selezione, scrittura, patch o correzione automatica.
- Nuove chiamate provider: **0**. Consumo provider osservato per questa prova: **$0**.
- A/B nuovi: non avviati. Restano conservati i precedenti esiti positivi del mattino, ormai scaduti.
- Sintesi Alex 2, allineamento, montaggio, rendering e revisione finale: non avviati.
- Durata reale del master e tempi di generazione: **non disponibili**.
- MP4 portrait 9:16 e landscape 16:9: **non generati**, nessun percorso finale da consegnare.
- Nessuna pubblicazione o distribuzione; nessun cambiamento al calendario del 28, ai provider/modelli/effort, al codice, ai prompt o all'architettura.

## Artefatti privati

Directory: `.tg-artifacts/rehearsals/2026-10-27/alex2-r26-private/`.

- `preflight-result.json`: errore esatto, finestra, fonti, età, tempo della riproduzione locale, zero chiamate e impronte di nove file runtime/configurazione invariate.
- `approved-script.json`: copia del testo approvato per questa prova, con il medesimo hash applicativo; il job originale rimane intatto.
- `authorization.json`: ambito dell'approvazione effettiva dell'utente, distinto da una ricevuta applicativa di controllo superato.

La prova del 26 rimane separata e non modificata. Nessun job di produzione è stato acquisito o aggiornato. Non sono state introdotte eccezioni per trasformare il blocco in un esito positivo.
