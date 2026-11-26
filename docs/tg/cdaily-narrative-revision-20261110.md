# Revisione narrativa dopo il writer — 10 novembre 2026

**Aggiornamento produttivo del 14 novembre:** le nuove edizioni usano nella
stessa chiamata narrativa sostituzioni locali delle sole attribuzioni superflue,
con `before/after` univoci e fonti pertinenti; tutto il resto resta identico.
Nessun edit è un esito valido. B controlla anche la completezza della bozza sul
dossier, senza il piano sperimentale: una regressione mantiene il fallback;
se l'unico problema è una lacuna già del writer e A è positivo, si conserva
l'editing e si passa al recupero ordinario. I campi bloccati e i gate rimangono.
Le regole sotto sulla riscrittura estesa descrivono il contratto antecedente al 14.
[Prova reale, attivazioni indipendenti e limiti](cdaily-independent-editorial-20261113.md).

**Qualità editoriale dal 12 novembre:** nessun altro blocco aggiunto al prompt
narrativo. Correzioni a copia pubblica, sottotitoli misurati e coerenza del
controllo finale; A/B, preservazione e fallback invariati.
[Diagnosi, verifiche e attivazione](cdaily-editorial-quality-20261111.md).

**Aggiornamento dell'11 novembre:** sostituito il paragrafo narrativo per rendere
operativi fatto nuovo, spiegazioni comprensibili e attribuzioni al servizio del
racconto; invariati editing selettivo e durata indicativa. Correzione separata
della priorità di aggiornamento nella ricerca esistente, senza nuove chiamate.
[Diagnosi, cronologia e nuova esecuzione privata](cdaily-narrative-freshness-20261111.md).

Dal **giorno di edizione 11 novembre 2026**, ogni nuova edizione `cdaily-v1`,
italiana o internazionale, usa il percorso:

writer e sintesi social esistenti → una revisione del parlato → A/B indipendenti
sul testo risultante → gate e produzione ordinari.

La revisione è attivata in `production-runner.ts` tramite
`narrativeRevisionEnabled(product, date)`. Il Mac avvia un processo `daily-agent.ts`
per ciascun tick: le prossime esecuzioni caricano il codice aggiornato.
Non sono cambiati timer, ambiente, provider, credenziali o database operativo.
Il job del 10 novembre e le altre edizioni archiviate non vengono rivisti.

## Contenuto fissato, forma modificabile

`narrative-revision.ts` usa GPT-6.1 Sol low, già impiegato per writer/B, tramite
`generateLlmJson`, trace e guard dei consumi esistenti. L'operazione
`tg_narrative_revision` entra nella contabilità ordinaria. Non ha retry per output
troncato: al massimo **una chiamata aggiuntiva per edizione**, non per ripresa,
patch o servizio. Nessun agente autonomo o nuovo giro di ricerca.

La richiesta contiene il parlato esistente e gli estratti/fonti del dossier
corroborato. Esclude proposte del selettore, riserve e payload grezzi HTTP:
le prove servono a verificare la fedeltà della riscrittura. Il dossier originale
rimane intero e invariato per A e per la persistenza.

Il risultato può sostituire soltanto il testo dei passaggi dei servizi.
Restano bloccati apertura, data, chiusura, numero/ordine/identità delle notizie,
fonti, score, voce, titoli, cartelli e descrizione social. Si mantengono anche i
confini dei passaggi espressivi già scelti dal writer, senza un nuovo planner.
I controlli locali verificano forma e campi bloccati; non pretendono di dimostrare
la conservazione semantica con un conteggio di numeri.

La revisione deve conservare informazioni sostanziali, confronti numerici,
condizioni, conseguenze e incertezze; può eliminare ripetizioni o dettagli
accessori senza introdurre materiale nuovo. Conservare una dichiarazione non
significa confermarne il contenuto. La rimozione indiscriminata delle testate
non è un obiettivo.

La revisione conserva per impostazione predefinita il testo già chiaro, concreto
e naturale. Valuta il contributo di ogni frase al fatto, al contesto e alle
conseguenze, eliminando ripetizioni e materiale accessorio senza perdere cifre,
condizioni, attribuzioni o spiegazioni essenziali. Può riscrivere un servizio
intero quando serve a renderlo comprensibile e scorrevole.
La sintesi resta subordinata alla completezza e alla chiarezza: nessun limite
editoriale rigido di parole o spazio uguale per tutte le notizie. Per otto notizie,
circa **5 minuti e mezzo–6 minuti complessivi** sono un riferimento non vincolante,
senza tagli che impoveriscano il racconto né testo aggiunto per raggiungerlo.
Il riferimento non modifica il clock tecnico, lo schema, la regia o i controlli
A/B e non introduce nuove chiamate o componenti.
Queste indicazioni non sono state sottoposte a una nuova generazione: la prova
storica riportata sotto riguarda la versione precedente delle istruzioni.

## Bozza conservata e ritorno sicuro

`TgJob.narrativeRevision` conserva bozza originale, hash e risultato:

| Stato | Comportamento |
| --- | --- |
| `ready` | Bozza salvata dal writer, nessuna chiamata narrativa ancora avviata. |
| `attempted` | Checkpoint prima della chiamata. Una ripresa in questo stato torna alla bozza, senza ripagare la revisione. |
| `applied` | Revisione valida localmente, con hash attestato (anche identico se nessun edit); A/B ancora obbligatori. |
| `fallback` | Bozza ai normali controlli, senza approvazione implicita. |

Errori di richiesta, output incompleto o modifiche a campi bloccati conservano
la bozza. Un copione cambiato dopo il salvataggio non viene sovrascritto con una
revisione della versione precedente. Una bozza conservata con hash incoerente
blocca il percorso. Edizioni già salvate senza ricevuta narrativa non ricevono
retroattivamente questo passaggio.

Salvo il caso di sola completezza del writer con A positivo, introdotto dal 14,
se A o B respingono la prima versione revisionata il runner ripristina la bozza
e richiede i normali A/B sul suo hash. Le ricevute respinte e i consumi restano
negli artefatti/cache. Non c'è un'altra revisione narrativa. I recuperi editoriali
ordinari mantengono controlli e budget preesistenti.

## B verifica anche ciò che scompare

Per una bozza revisionata, B riceve entrambe le narrazioni e il contesto documentato,
mai il giudizio di A. Deve attestare l'hash originale e restituire
`substantialOmissions`, anche se vuoto. La perdita di una cifra essenziale,
condizione o conseguenza che impoverisce la comprensione è bloccante;
non viene declassata a preferenza stilistica. Non si richiede la conservazione
di ogni dettaglio accessorio o il ripristino di un'affermazione originale non
supportata.

Schema, digest e cache di B includono questo confronto. Un vecchio B positivo
privo dell'attestazione non può approvare una nuova riscrittura. I job storici
senza revisione mantengono il proprio contratto e le ricevute esistenti.

## Prova congelata del 10 novembre

Artefatti privati: `.tg-artifacts/narrative-revision-20261110/`.
Una sola revisione del copione originale, nessun nuovo writer, audio, ricerca
per l'edizione o aggiornamento del job completato.

| Versione | Parole |
| --- | ---: |
| Originale | 949 |
| Prima variante del writer | 1.074 |
| Priorità narrativa unica | 973 |
| Few-shot del writer | 1.024 |
| Revisione dopo il writer | **958** |

La nuova revisione conserva 30%, 2,4 miliardi/138 milioni, 58,9 euro/MWh,
8.622/4.450 dipendenti, natura vincolante delle offerte, condizioni e attribuzioni
essenziali. Non introduce controversie, reazioni o sviluppi laterali.
Le nove parole aggiuntive sono circa lo 0,95% del testo originale.

Miglioramenti verificabili dal testo: entrate che «non dureranno nel tempo» al
posto del «problema di durata delle coperture»; «voci di costo» al posto di
«componenti e corrispettivi»; soggetti e verbi attivi per Crosetto e per Arvedi;
cautele francesi integrate in una frase più diretta. Alcune attribuzioni da
rassegna restano e il cambiamento di coinvolgimento è limitato: la prova non
certifica la gradevolezza vocale o l'effetto uniforme di ogni futura generazione.
Si attiva il miglioramento di chiarezza e la separazione dei ruoli, con i controlli
di conservazione e il ritorno alla bozza descritti sopra.

Nuovi A/B positivi sull'hash
`2b8d8a46c95625736ccadf927f3008d2b1d3d80a9f78e10f9f60cff92d921272`.
B attesta la lettura dei 26 passaggi e il confronto con l'originale
`59e9a451f3ef89cc4ccc4df2410cd9bd1bd209664d6d80eedf056a60a0096de4`,
senza omissioni sostanziali o suggerimenti. Questo è distinto dalla valutazione
comparativa fatta leggendo i due testi.

Il replay di A mantiene tutte le prove e l'orologio storici. Solo nel trasporto
della prova privata, i duplicati testuali sono referenziati e gli schemi ripetuti
fattorizzati: decodifica identica al materiale iniziale e schema espanso identico
sono verificati localmente. Questo permette il rispetto delle prenotazioni
conservative del budget cumulativo, senza modificare A produttivo, togliere prove
o aumentare i limiti. Le nuove ricevute hanno l'ora reale dell'esecuzione e non
autorizzano la pubblicazione di materiale storico come aggiornato.

Consumi della prova: tre chiamate, 104.540 token input e 6.589 output; stima
0,351087 USD dello stimatore esistente, non fattura. La sola revisione usa
17.417 input/1.648 output, stima 0,060021 USD per questo campione.
Diario cumulativo conservato: 36 richieste, 1.445.267/1.600.000 input e
83.965/150.000 output, senza uso sconosciuto o prenotazioni residue.

## Verifica e limiti

Regressioni dedicate: modifiche al solo parlato; omissione del confronto sanitario;
digest/cache B legati alla bozza; ripresa `ready`/`attempted`; fallimento richiesta;
rigetto A/B con nuovi controlli sull'originale; campi bloccati; compatibilità storica;
singola richiesta senza retry; attivazione delle future edizioni in entrambe le lingue.
Nessun provider a pagamento nelle regressioni.

La suite complessiva contiene fallimenti preesistenti. È stata eseguita anche su
una copia isolata con gli esatti file antecedenti a questo intervento, preservando
le altre modifiche locali: il confronto dei fallimenti è negli artefatti privati.
Non presentare un conteggio parziale come suite interamente positiva.

Rollback: disabilitare soltanto la porta `reviseNarrative` e la preparazione della
ricevuta nel runner. Non cancellare bozze/ricevute già salvate, non modificare
copioni verificati né azzerare i consumi. Un risultato già revisionato richiede
comunque B con il confronto originale, anche dopo la disattivazione della porta.
