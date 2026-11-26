# Tre interventi indipendenti — integrazione del 14 novembre 2026

**Precisazione successiva della stessa notte:** la differenza fra dati e la sua
rilevanza editoriale sono valutate separatamente. Un'approssimazione comune
fedele non va bloccata per la sola discordanza residua; i valori esatti rimangono
nelle prove. Criterio integrato e verificato solo localmente, senza nuove chiamate
private: [configurazione finale per le 06:45](cdaily-readiness-20261114.md).

**Attivi per le nuove edizioni dal 14 novembre:** B indipendente sul dossier,
confronto esplicito delle evidenze discordanti e revisione delle attribuzioni con
sostituzioni locali. La validazione privata autorizzata è conclusa: 13 chiamate,
tutte completate, nessun retry. Il piano narrativo sperimentale del writer resta
spento (`EDITORIAL_CONTENT_FROM` non impostato).

Non viene dichiarato un nuovo TG completo approvato: la prova riguarda nove
servizi storici e un conflitto fattuale. Nessun nuovo writer, ricerca, job, media,
pubblicazione o modifica delle edizioni precedenti. Il produttore ordinario
mantiene modelli, budget, selezione, scaletta, chiamate previste e approvazione
manuale. L'edizione archiviata del 13 con 3.788 resta da correggere prima di poter
essere approvata.

| Intervento | Attivazione indipendente | Decisione |
| --- | --- | --- |
| B diretto sul dossier | `DOSSIER_REVIEW_FROM = 2026-11-14` | Attivo |
| Conflitti nella corroborazione | `EVIDENCE_CONFLICT_FROM = 2026-11-14` | Attivo |
| Editing locale delle attribuzioni | `SELECTIVE_ATTRIBUTION_FROM = 2026-11-14` | Attivo |
| Piano contenuti sperimentale del writer | `EDITORIAL_CONTENT_FROM` | Escluso |

## B: bozza e dossier hanno funzioni distinte

La richiesta B esistente verifica ogni notizia nel dossier completo anche senza
`contentPlan`. `dossierChecks` impone una voce per ogni notizia selezionata.
Le omissioni devono identificare l'informazione, il danno concreto alla
comprensione e riferimenti effettivamente presenti e pertinenti. Non è richiesto
pronunciare ogni dato, cifra o dettaglio accessorio.

- **Regressione della revisione:** un fatto sostanziale supportato era nella
  bozza e manca nella revisione. Rimane in `substantialOmissions`, blocca
  l'approvazione e conserva il fallback ai normali controlli sulla bozza.
- **Completezza del writer:** l'informazione sostanziale manca già nella bozza
  rispetto alle prove. Entra in `dossierPreservation.writerOmissions`, con le
  fonti risolte localmente. Se è l'unico problema e A è positivo, il runner
  conserva l'editing sicuro e invia il rilievo al normale recupero editoriale,
  evitando di tornare a una bozza con la stessa lacuna.

Una risposta incompleta o con riferimenti estranei non è un positivo. Le lacune
del writer diventano rilievi bloccanti di comprensione associati ai passaggi
reali. Altri problemi sostanziali o fattuali mantengono il comportamento
conservativo precedente. Una prova attraversa `produceTg`: senza recupero locale,
il processo si blocca, senza media o approvazione implicita.

La ricevuta attesta protocollo, contesto e notizie esaminate. Cache e currentness
richiedono il nuovo contratto per il 14; il digest base del report resta
compatibile con i lettori Redazione. Un vecchio B senza la ricevuta nuova non è
riutilizzabile dal produttore.

### Due controlli negativi reali

Sono stati eliminati la proporzione delle entrate permanenti e «vincolanti»
utilizzando la stessa fixture reale del 10 novembre, senza piano del writer:

| Caso | Originale passato a B | Risultato reale |
| --- | --- | --- |
| Lacuna iniziale | Già impoverito, uguale al candidato | Due omissioni del writer; nessuna regressione attribuita al revisore |
| Perdita nella revisione | Bozza completa | Due regressioni in `substantialOmissions`; nessuna omissione del writer |

B identifica il rapporto 30% permanente/70% non permanente e distingue offerte
vincolanti da manifestazioni d'interesse. Nel controllo positivo della sanità
non pretende invece di aggiungere la scomposizione 25%/45% o tutte le altre
statistiche del dossier: il rapporto fondamentale presente è sufficiente.
I due output nativi sono riprodotti offline nella nuova fixture di regressione.

## Evidenze: incompatibilità esplicite, senza graduatorie di autorità

La scelta avviene nella corroborazione. Prima, un'ammissione dell'evento poteva
non documentare una decisione sul dettaglio numerico discordante. La stessa
chiamata ora restituisce `evidenceConflicts`, indipendente dal piano narrativo:
fatto/perimetro, versioni con citazioni e riferimenti, risoluzione motivata oppure
stato irrisolto. Il decoder verifica le citazioni nelle fonti pertinenti.

Il giudizio considera origine, periodo, popolazione, unità, natura provvisoria e
cronologia degli aggiornamenti. Fonte ufficiale o articolo più recente non sono,
da soli, una risoluzione. Diverse misure non vanno sommate o trattate come
versioni della stessa misura. Un conflitto irrisolto non può avere una preferenza
nascosta per una delle fonti.

`TgStory.evidenceAssessment` raggiunge writer, revisione e controlli A/B. Il writer
non deve riprendere silenziosamente la proposta contestata; A valuta il conflitto
indipendentemente sui passaggi originali. Una risoluzione del corroboratore non
è una prova aggiuntiva. Un dettaglio non essenziale può essere omesso, conservando
nel dossier la discordanza; un valore sostanziale non può diventare certo per
semplice ripetizione.

L'annotazione non invalida ricerche già pagate né ne rinnova le date. Una citazione
di conflitto non validabile blocca localmente la candidata, senza sopprimere le
altre notizie corroborate: questa gestione degli errori è verificata offline.
Le regole precedenti su indipendenza, date, ammissione e composizione restano.

### Scuole: risultato effettivo

Il corroboratore ha mantenuto l'evento ammissibile e ha conservato:

- **3.778**, con la qualificazione provvisoria della nota di Palazzo Chigi;
- **3.788**, riportato dal titolo ANSA;
- conflitto **irrisolto**, senza fonte preferita e con un limite esplicito anche
  nel riepilogo destinato al writer.

A, sul testo storico che presenta 3.788 come dato assestato, restituisce negativo
in **parlato, descrizione e cartello**. Le altre parti del servizio non sono
scartate come false. Non viene scelta automaticamente la cifra governativa:
la discordanza rimane visibile e il dato non può essere approvato come certo.
Nessuna correzione del job archiviato è stata eseguita qui.

## Editing narrativo: sostituzioni locali, nessuna riscrittura obbligatoria

La revisione esistente restituisce `edits`: target, sottostringa esatta e univoca
`before`, sostituzione `after`, motivo editoriale e URL pertinenti. Zero edit è
valido. L'applicazione rifiuta target bloccati, riferimenti estranei, sostituzioni
ambigue o sovrapposte. Tutto il testo esterno agli intervalli resta identico;
fonti, score, voce, apertura/chiusura e accessori rimangono bloccati.

Questo percorso riguarda soltanto le attribuzioni superflue e il raccordo
sintattico necessario. Non seleziona nuovamente i fatti, non sintetizza numeri,
non aggiunge notizie e non riformula altri aspetti già efficaci. Dichiarazioni,
stime, accuse e ricostruzioni conservano responsabile e provenienza necessari;
nel dubbio il testo resta identico. È la stessa unica chiamata narrativa.
Le edizioni precedenti al 14 conservano il contratto antecedente.

## Confronto reale su nove servizi

Sono stati riusati tre servizi per ciascuna data, senza cambiarne testo di
partenza o ordine interno. Titolo/descrizione dei pannelli derivano dagli
accessori già presenti. Non sono tre nuove edizioni complete.

| Pannello storico | Parole prima → dopo | Passaggi modificati | A | B |
| --- | ---: | ---: | --- | --- |
| 8 novembre | 295 → 280 | 3 | Positivo | Positivo |
| 10 novembre | 392 → 390 | 1 | Negativo | Negativo |
| 13 novembre | 376 → 370 | 4 | Positivo | Negativo |

**Tutti gli otto passaggi effettivamente modificati sono supportati da A. B non
rileva alcuna omissione causata dalla revisione**, in nessuno dei tre pannelli.
Tre servizi su nove restano identici, senza una quota di editing imposta.

I negativi non sono forzati a positivi:

- Sul 10, A contesta «Non risulta confermato un successivo arrivo della firma»:
  l'ANSA già acquisita riportava invece l'annuncio di Tajani sulle firme. Il
  passaggio è identico all'originale. L'annuncio attribuito a Tajani non va
  trasformato in una verifica autonoma del contenuto delle firme. B segnala la conseguenza concreta del ritardo
  già assente dal writer: impossibilità di pubblicare il decreto e far partire
  gli aiuti. L'unico edit era nel diverso servizio sulla sanità.
- Sul 13, A è positivo; B chiede contesto sull'antecedente del «caso Nvidia»,
  già assente dalla bozza, con le attribuzioni e incertezze documentate. È un
  rilievo di completezza da affrontare nel normale recupero, non una perdita
  introdotta dall'editing o un'approvazione fattuale dell'informazione da aggiungere.

Questi copioni rimangono non approvabili finché i rilievi non sono risolti.
Nessuna patch o nuovo writer è stato eseguito per cercare un positivo. L'attivazione
si fonda sul comportamento dei singoli interventi: controllo delle omissioni,
conservazione dei conflitti e sicurezza/qualità degli edit. Non dipende da una
riscrittura generale che superi tutte le verifiche su testi già difettosi.

### Prima e dopo, con valutazione editoriale

**Tajani, 8.** «Secondo quanto riportato dall'ANSA, che cita il Fatto Quotidiano»
diventa «Secondo il Fatto Quotidiano». Rimangono l'origine della ricostruzione,
il condizionale e le incertezze. La frase è più facile da seguire perché elimina
un intermediario, conservando il contenuto dell'accusa come attribuito.

**Sanità, 10.** «Quotidiano Sanità riporta un altro rilievo della Corte» diventa
«la Corte formula un altro rilievo». Restano identici 2,4 miliardi, 138 milioni,
vincoli regionali, assunzioni e stato del disegno di legge. È un intervento
limitato: non trasforma il servizio né aggiunge altri numeri.

**Nvidia, 13.** «lo riferisce ANSA, citando NBC e la portavoce del segretario»
diventa «lo ha dichiarato la portavoce del segretario a NBC». Restano responsabile
e canale originario dell'annuncio, senza rielaborare il resto del servizio.
Il difetto di contesto segnalato da B rimane distinto.

**Gaza, 8.** Restano Repubblica, 700 mila persone/70 mila tende e l'assenza di
conferma indipendente delle cifre: togliere la provenienza altererebbe la certezza.
Gli aiuti a Kiev e l'ex Ilva del 10 restano interamente identici, con le diverse
ricostruzioni attribuite e la qualifica vincolante/condizioni delle offerte.

Il maltempo del 13 mette in primo piano frane e soccorsi, conservando circa cento
persone, oltre 250 interventi e sedici salvataggi, con l'aggiornamento ANSA serale
ancora attribuito. Nessuna somma o fusione di perimetri.

Il beneficio narrativo è circoscritto ma ripetibile sui servizi esaminati: meno
passaggi intermedi fra ascoltatore e fatto, con sostanza invariata. Non è un
voto alla voce o al ritmo del TG completo: non è stato generato/ascoltato audio.
La valutazione editoriale resta distinta dagli esiti fattuali A/B.

## Integrazione verificata e limiti

Il produttore carica TypeScript dalla working copy canonica a ogni processo:
LaunchAgent `me.conclavia.daily-production`, Node 22.21.1, `--import tsx`,
`scripts/tg/mac-agent.mjs tick`, directory `/Users/vins/work/conclavia-meeting-avatar`.
Non serve una build Next o un riavvio per attivare questi moduli del produttore.
I tre gate sono produttivi dal 14 per `cdaily-v1`, anche in inglese, non override
ambientali lasciati attivi. I confronti editoriali reali qui sono solo in italiano.

La prova di rollout verifica:

- richiesta ordinaria della revisione identica a quella validata privatamente;
- richiesta B equivalente, salvo data reale dell'edizione e saluto registrato;
- digest base compatibile con il codice precedente e cache B precedente invalidata;
- percorso ordinario di corroborazione con lo stesso modello/schema/policy,
  rielaborando la risposta nativa già pagata senza un nuovo HTTP;
- `EDITORIAL_CONTENT_FROM` ancora disattivato.

Lo stato letto dopo l'integrazione mostra i tre servizi caricati, DB collegato e
prossima partenza **14 novembre alle 06:45 Europe/Rome** (05:45 UTC, stesso orario
locale di Zurigo). Revisione media manuale; autopubblicazione sito/social spenta.
Nessuna modifica a scheduler, configurazione operativa, job precedenti o media.

Resta una validazione di componenti testuali congelati, non una nuova produzione
completa con notizie del 14. Il comportamento quotidiano e la naturalezza vocale
restano da osservare. I giudizi di completezza sono semantici: ogni correzione
successiva deve ancora superare A/B sul proprio nuovo hash. Le ricevute private
usano l'orologio storico e le evidenze già raccolte, non certificano freschezza
per una pubblicazione corrente.

## Verifiche, consumi e artefatti

- **133 test pertinenti: 132 positivi, zero fallimenti, uno opzionale saltato**
  sulla persistenza sotto lease Mongo. URI temporaneo esplicito e nessun provider
  pagato nelle regressioni. Inclusi otto nuovi test e replay degli output nativi.
- Typecheck positivo. **Lint completo: zero errori**, un warning per un import
  inutilizzato in `tests/tg/workflow-stop-review.test.ts`, file non modificato.
- Dodici verifiche hash dei file storici tutelati positive. Regressioni su
  fallback, recupero, cache, riferimenti, gate manuali, stacchi e contratti vocali.
- Una citazione di conflitto malformata viene isolata sulla propria candidata;
  gli altri giudizi rimangono utilizzabili, senza creare una nuova conferma.
- **13 chiamate completate**, zero errori provider, zero retry e zero usage ignoto:
  1 corroborazione, 3 revisioni, 6 A/B dei pannelli, 2 B negativi e 1 A negativo
  sul conflitto. I due blocchi automatici iniziali non avviarono alcun processo API;
  lo sblocco esplicito è registrato. Il vecchio budget non è stato riaperto.
- Usage misurato: **215.639 input, 15.127 output**, cache-read 0, cache-write
  115.868 (già parte dell'input, non ulteriori token da sommare).
- **0,723323 USD stimati** con l'estimatore esistente, non fattura o costo
  incrementale di una normale edizione. Prezzi contrattuali/addebito non misurati.
- Tempo fra primo invio e ultimo controllo: **7 min 12 s**, dalle 23:59:12 del 13
  alle 00:06:25 del 14, Europe/Zurich. Tempo provider cumulato 3 min 56 s;
  il trascorso include le attese operative. Nessuna misura dei tempi media.

Artefatti privati: `.tg-artifacts/editorial-independent-20261113/`:
`result.json`, `confronto-integrale.md`, richieste/risposte/report nativi,
`controls/`, `conflict-A-report.json`, `rollout-proof.json`, stato produttivo,
LaunchAgent letto, test/typecheck/lint e copie del codice precedente.
`offline-examples.json` rimane una precedente dimostrazione manuale: i nuovi
risultati reali sono nei file `comparison.json` e `confronto-integrale.md`.
Il budget di questa prova è esaurito; nessun ulteriore invio automatico.
