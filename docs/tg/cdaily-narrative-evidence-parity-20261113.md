# Revisione narrativa: parità delle evidenze e provenienza

13 novembre 2026. **Correzione tecnica integrata; modifiche alle istruzioni
di attribuzione non adottate.** La vista ridotta del revisore e di B è stata
corretta. Il confronto integrato non dimostra un miglioramento narrativo
abbastanza affidabile da attivare anche le riscritture dei prompt: sul 13 A
blocca una nuova presupposizione non documentata sugli incarichi di Vance.
Non dichiariamo quindi risolto stabilmente lo stile da rassegna stampa.

## Causa concreta e correzione adottata

`narrativeEvidence` filtrava tutte le voci del dossier con `acquisition`.
Il commento intendeva escludere i payload tecnici HTTP e le ipotesi di selezione,
ma il filtro eliminava anche i passaggi normalizzati degli articoli. Il writer
li riceveva attraverso `writingEvidence`; il revisore no. Anche B usava la
vista ridotta quando riceveva la bozza originale per il confronto delle omissioni.

Ora `narrativeEvidence` proietta gli stessi `sources` e `retrievedContext` del
writer, senza filtrare gli articoli acquisiti. Conserva testo, URL, date,
provenienza, identificativo della ricevuta e limiti documentati. `writingEvidence`
mantiene il filtro sulle notizie selezionate ed esclude dalla proiezione le
strutture operative delle ricevute; ipotesi di selezione e riserve non vengono
aggiunte alla vista narrativa. L'intero dossier persistito rimane invariato.
Una provenienza editoriale non viene trasformata in prova indipendente e una
fonte ufficiale non riceve priorità automatica.

Esempi reali recuperati dal congelato del 13:

- Il paragrafo Rai con «oltre 250 interventi», assente nel breve RSS ricevuto
  prima dal revisore, compresi ambito territoriale e periodo dell'evento.
- Il paragrafo ANSA che cita la portavoce di Lutnick a NBC sull'accettazione
  di presentarsi alla commissione: non una conferma di una data di audizione.
- La catena ANSA–Tass per la dichiarazione di Kushner, utile a riconoscere
  che quella specifica frase non dispone di una trascrizione primaria autonoma.
- Il comunicato del governo sull'incontro di Dublino, distinto dalle
  interpretazioni giornalistiche sui negoziati.

Non sono state aggiunte ricerche, origini, classificazioni o chiamate produttive.
Nessun filtro dipende dai nomi delle testate.

## Attestazione e cache di B

Il vecchio digest del report non distingueva esplicitamente la diversa vista
proiettata dallo stesso dossier. Una risposta conservata sul contesto ridotto
non deve certificare quello completo.

Il validatore registra ora, nel blocco `preservation` già esistente,
`documentedContextSha256`, calcolato localmente sulla vista effettivamente
fornita a B. Il produttore controlla questa impronta prima di riusare un
risultato e la include nella chiave della cache del confronto con l'originale.
L'assenza della ricevuta impedisce al produttore di riusare il vecchio controllo.
Il campo è aggiuntivo nei metadati persistiti: lo schema richiesto al modello,
i criteri, le soglie e l'esito di B non cambiano.

Il digest del report già compreso dalle Redazioni distribuite rimane identico;
la diversa chiave della cache e la nuova ricevuta appartengono al produttore.
È stata verificata in locale la lettura di un nuovo report reale con il codice
precedente: l'impronta coincide e il lettore lo accetta. Non servono un deploy
della GUI o un nuovo componente. I controlli storici non vengono migrati,
riscritti o riapprovati: un'eventuale ripresa deve rispettare i controlli
applicabili, senza spacciare il vecchio contesto per quello completo.

File produttivi modificati: `narrative-revision.ts`, `script-review.ts`,
`production-runner.ts`, `types.ts`. La policy del writer è ripristinata
byte per byte; anche tutte le istruzioni narrative del revisore coincidono
con quelle precedenti.

## Unica validazione integrata reale

Invio esplicitamente autorizzato dei dossier, copioni ed estratti congelati
dell'8, 10 e 13 novembre. Tredici chiamate: tre writer, tre revisioni, sei A/B,
un controllo negativo. Nessuna nuova ricerca o rigenerazione di media.
Le revisioni correnti sono riutilizzate come confronto, non rigenerate.

Oltre alla correzione tecnica, il pacchetto provato sostituiva le clausole di
attribuzione già esistenti in writer e revisore: distinguevano fonte usata per
verificare, responsabile della dichiarazione e origine giornalistica necessaria,
senza considerare le riprese dello stesso resoconto come conferme indipendenti.
Non erano un nuovo blocco generale sullo stile. Entrambe le sostituzioni sono
state ritirate dopo il confronto; nessuna ulteriore variante è stata generata.

| Edizione | Revisione corrente | Nuovo writer | Nuova revisione | A | B |
| --- | ---: | ---: | ---: | --- | --- |
| 8 novembre | 737 parole | 730 | 721 | Positivo | Positivo |
| 10 novembre | 958 | 1.034 | 1.056 | Positivo | Positivo |
| 13 novembre | 1.055 | 956 | 980 | **Negativo** | Positivo |

Ogni A/B è vincolato al nuovo hash; B confronta la nuova revisione con la
rispettiva nuova bozza del writer. Le otto notizie, la loro identità e il loro
ordine rimangono quelli congelati; selezione e corroborazione non sono rieseguite.
Il writer può scegliere il contesto dal dossier: le differenze con l'archivio
non sono tutte attribuibili alla sola modifica stilistica. Non è un confronto
statistico o una prova d'ascolto, e non si usa il numero di nomi delle testate
come misura di successo.

Gli A riutilizzano le evidenze e l'orologio storici, con trasporto compatto
senza perdita già verificato nelle prove precedenti. Non certificano l'attualità
delle notizie oggi né rinnovano ricevute produttive. A negativo non viene
convertito in positivo e non viene simulato un fallback riuscito: il writer
sperimentale del 13 contiene già il problema, che richiederebbe i normali
controlli/correzioni produttivi. Il test privato non li forza.

## Risultati editoriali e regressioni

**Lutnick, 13 novembre, candidato non adottato.**

Il vecchio testo diceva «lo riferisce ANSA, citando NBC e la portavoce».
La nuova versione dice: «La portavoce ... ha detto a NBC che il segretario ha
accettato di rispondere alle domande della commissione bancaria».
La provenienza risulta leggibile e la frase non inventa un calendario definitivo.
L'estratto documentale ora disponibile a revisore e B consente di controllare
esattamente questa distinzione. La nuova bozza del writer aveva già scelto
questa formulazione: il beneficio non è attribuito artificiosamente al revisore.

**Tajani, 8 novembre.**

Nella nuova bozza: «Secondo quanto riportato da ANSA citando il quotidiano».
La revisione elimina il tramite ANSA mantenendo il Fatto Quotidiano,
il condizionale e l'incertezza tecnica; attribuisce esplicitamente anche la
notizia dell'indagine. È una semplificazione locale legittima. L'8 non contiene
articoli `acquisition`: qui la vista non cambia, quindi il vantaggio non prova
l'effetto del filtro corretto.

**Colloqui, 10 novembre.**

L'articolo acquisito documenta che la Casa Bianca ha parlato telefonicamente
con più media, fra cui Adnkronos. La nuova versione attribuisce al funzionario
americano il contenuto della sessione, senza trattare l'agenzia come autore
della dichiarazione. Questo aiuta a distinguere una dichiarazione resa ai media
da una ricostruzione esclusiva. Non certifica il contenuto negoziale come
accordo raggiunto.

**Attribuzioni necessarie conservate.**

Repubblica rimane responsabile delle cifre non confermate a Gaza l'8; ANSA
del successivo bilancio dei soccorsi a Ventimiglia; l'OMS del bilancio Nasser;
l'esercito israeliano della versione sull'obiettivo del raid, con assenza di
prove pubbliche. Stime, accuse e ricostruzioni non diventano fatti accertati
soltanto perché scompare un nome di giornale.

**Maltempo del 13: più diretto, ma non per una semplice rimozione di nomi.**

La nuova bozza racconta frane, strade e isolamento, mantenendo ANSA per i sedici
soccorsi. Omette la stima dei cento residenti e i 250 interventi: parte della
riduzione delle citazioni deriva dalla diversa selezione del contesto. Non
prova che quei due numeri si possano pronunciare senza la rispettiva attribuzione.

**Regressioni che impediscono l'adozione delle nuove istruzioni.**

- Sul 13 A blocca: «Non è chiarito se e a chi passerebbero eventuali incarichi
  negoziali finora affidati a Vance». Le fonti non documentano quegli incarichi
  preesistenti o un trasferimento formale. Una frase apparentemente prudente
  contiene comunque una presupposizione non provata. Era già nella nuova bozza.
- Sul 10 scompare il 30% delle entrate permanenti; le offerte ex Ilva non sono
  più qualificate come vincolanti. Restano 2,4 miliardi/138 milioni e
  massimo 8.622/4.450 lavoratori, ma queste conservazioni non cancellano le perdite.
  La sanità aggiunge inoltre Gimbe e quasi 23 miliardi di confronto controfattuale:
  dettaglio documentato, ma il servizio cresce e non risulta chiaramente migliore.
- Rimangono cautele ripetitive e vengono riformulati molti passaggi già
  comprensibili. La qualità è discontinua; un A/B positivo non basta a dichiararla
  superiore.

Il writer produttivo conserva quindi le istruzioni precedenti, che già chiedono
fatti accertati diretti, provenienza nei metadati e attribuzioni sostanziali nel
parlato. Il tentativo di rendere più esplicita questa distinzione non è attivo.
Questo è un limite concreto rispetto all'obiettivo editoriale richiesto,
non una soluzione completa mascherata da successo tecnico.

## Controllo negativo, test e costi

Nel controllo negativo B riceve le cifre 700 mila persone/70 mila tende senza
Repubblica, mantenendo l'assenza di conferma indipendente. Le blocca come perdita
di provenienza sostanziale. I tre B ordinari non segnalano omissioni rispetto
alle nuove bozze; questo non misura le perdite del writer rispetto all'archivio,
che sono state esaminate separatamente sopra.

- 58 regressioni mirate superate, incluse tre nuove prove su estratti/provenienza,
  sole acquisizioni, cache e chiamate effettive degli adattatori con provider
  simulato; anche fallback, hash, gate manuale e stacchi restano coperti.
- Typecheck e lint mirato finali superati. Ripristinata anche l'asserzione
  precedente sulle qualificazioni del writer, senza indebolirla per il test.
- Tredici chiamate reali, nessun retry e nessun addebito incerto: 528.056 token
  input, 36.487 output. Stima dello stimatore esistente **1,765435 USD**, non fattura.
- Il contesto delle evidenze passa da 47.070 a 136.769 byte sul 10 e da 58.764
  a 137.680 sul 13; sull'8 resta 33.257. Si aumenta l'input disponibile, non il
  numero di chiamate o i limiti. Il costo quotidiano aggiuntivo dipenderà dal
  dossier; non è dichiarato nullo. I tetti esistenti restano invariati.

## Stato effettivo della prossima run

Verifica in sola lettura: i tre servizi Mac sono caricati, database connesso,
prossimo avvio **14 novembre 2026 alle 06:45 Europe/Zurich**
(`2026-11-14T05:45:00.000Z`). Il LaunchAgent esegue Node/tsx in questo checkout
a ogni processo; legge la correzione TypeScript corrente. Non servono build,
deploy o riavvio del produttore. Il timer a 60 secondi e il piano non cambiano.

La conferma manuale resta obbligatoria; pubblicazione automatica e social
rimangono disabilitati. Non sono avviate nuove run operative, riaperti job,
rigenerati media o pubblicati contenuti. Writer, altre istruzioni narrative,
modelli, limiti, selezione, scaletta, HTTP/ricerca/corroborazione e stacchi
approvati conservano i rispettivi percorsi precedenti. La correzione già
integrata dell'arricchimento non è annullata.

La prova reale ha esercitato la vista completa e gli A/B finali. Le istruzioni
delle generazioni sperimentali erano diverse da quelle ora ripristinate:
non dichiariamo quindi una nuova validazione narrativa completa della sola
configurazione finale. La parità della vista finale è provata sul payload
effettivamente inviato a writer/revisore/B, e i B corrispondono esattamente
alla richiesta del codice finale.

Il dato scuole 3.788 rimane nei materiali storici; il conflitto con 3.778 della
nota primaria è documentato nella verifica precedente e non viene corretto
retroattivamente qui. Nessuno dei candidati privati viene reso pubblicabile.

Artefatti: `.tg-artifacts/attribution-evidence-fix-20261113/`, con confronto
integrale dei 24 servizi, richieste/risposte reali, report A/B, ricevute e costi,
decisione, prove di parità e compatibilità, impronte protette, log dei test e
stato del produttore. Il budget di questa prova è esaurito; non sono previste
altre generazioni.
