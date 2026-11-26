# CDaily — linea editoriale per tutte le edizioni

> **Profilo corrente dal 29 ottobre: `italia-events-v3`.** Circa cinque minuti, nessuna quota nazionale/di categoria o numero obbligatorio di notizie; due origini, attualità, A/B e OK manuale invariati. Le vecchie numerosità nelle sezioni storiche sottostanti non governano le nuove edizioni. Fonte operativa: [entrata rapida](cdaily-quick-start.md) e [policy di selezione](cdaily-selection-policy-20261025.md). Le operazioni Daily già richieste e quelle ordinarie sono autorizzate entro i budget configurati: nessun consenso economico intermedio ripetuto.

> **Aggiornamento del 25 ottobre — decisione corrente:** [testo prima del video, limite sotto dieci minuti e verifica manuale configurabile](cdaily-editorial-standard-20261025.md). Il Mac parte alle 07:30. Nel percorso completo (`productionMode: full`), `textReviewMode: manual` aggiunge l’OK esplicito dell’utente dopo AI A/B e prima della voce; `ai` prosegue automaticamente dopo gli stessi controlli. La verifica manuale è attualmente attiva. `productionMode: editorial` resta un arresto tecnico separato. Work distribuisce solo un pacchetto effettivamente approvato e rilasciato sul sito.


Versione **2026-10-23**, consolidata dopo la revisione del pilota italiano r3 e l'approvazione dello stile dell'avatar. Punto di ingresso per ogni nuova puntata: [standard di produzione approvato](cdaily-production-standard.md).
Vale per Italia e World, nei due formati video. Le regole approvate qui
prevalgono sugli esempi dei vecchi piloti. Per la grafica il riferimento è la
[guida video](cdaily-video-guide.md); per ricerca, controlli e distribuzione è il
[flusso operativo](editorial-workflow.md). Leggere i tre documenti prima di
preparare una puntata. Questo documento non approva il pilota per l'uscita.

Il [riesame successivo del 23 ottobre](cdaily-italia-world-duration-review-20261023.md) supera l’obbligo «cinque minuti, cinque notizie»: Italia ha un baricentro italiano, World una selezione globale autonoma. Durata e conteggio seguono la sostanza della scaletta. Il pilota già esportato resta storico; il backend a clock configurato non è ancora una durata elastica implementata.

Il pilota **`2026-10-23-it-pilot-r3`**, media `1876a600e330`, è stato poi apprezzato come base delle nuove edizioni. Le [basi del formato](cdaily-format-foundation.md) consolidano la nuova apertura datata e la [direzione della recitazione](cdaily-acting-direction.md). L’approvazione del risultato non sostituisce i controlli prima della pubblicazione.

## 1. Promessa e pubblico

Un appuntamento che apre la giornata con le notizie rilevanti per il proprio pubblico, spiegate bene. Nessuna durata esatta o quantità di notizie obbligatoria. Pubblico curioso, senza conoscenze specialistiche richieste.
Italia e World scelgono le notizie per i rispettivi pubblici: World non è una
semplice traduzione dell'edizione italiana. Informale, agile, accurato; nessuna
impostazione da comunicato, comizio o lezione sulle procedure di verifica.

Italia privilegia fatti italiani e conseguenze concrete per il suo pubblico: lavoro, economia, salute, società, servizi, diritti, tecnologia e decisioni pubbliche. Europa ed estero entrano con un legame documentato oppure per eventi mondiali eccezionali motivati nel dossier; non basta una varietà geografica di facciata. World sceglie fatti di interesse globale e non riceve automaticamente gli scarti di Italia.

La promessa riguarda comprensione e utilità. Quattro fatti corretti ma poco
significativi non sono una buona scaletta. Anche la scelta di cosa raccontare
è un atto editoriale e va motivata, senza promettere imparzialità assoluta
perché autore e revisori sono AI.

## 2. Apertura e date

- Conservare il saluto breve «Ciao, questo è Conclavia Daily.» e aggiungere **«Oggi è il [giorno] [mese].»**, dalla data effettiva dell’edizione. Passare al
  fatto principale dopo un breve orientamento e due o tre anticipazioni reali.
  L’apertura è breve e accogliente; segue una **pausa pulita di 1–2 s** prima della prima notizia, compresa nella durata reale. I 18 s di parlato del pilota non sono un obbligo.
  Il tempo in più serve ad accogliere e orientare, senza rallentare la voce,
  aggiungere altro silenzio di riempimento o prolungare la musica oltre i primi quattro secondi.
  La data pronunciata deve concordare con metadati, pagina e testo social; l’anno completo rimane esplicito nei metadati. Non aggiornare la data di una registrazione già approvata senza rifarne il contenuto e i controlli pertinenti.
- Non introdurre il programma con «gli aggiornamenti di ieri sera», «le notizie
  verificate di ieri sera» o formule equivalenti. Il pubblico riceve il Daily
  che apre la giornata, non il resoconto del turno di ricerca.
- Questo non autorizza a chiamare «di oggi» un fatto precedente. Quando conta,
  indicare la data dell'evento, l'ora di un aggiornamento o il momento di validità
  di un provvedimento. Preferire date chiare quando «ieri» diventa ambiguo nei reel.
- Cutoff della ricerca, date delle fonti e controlli di attualità restano nei
  metadati e nel dossier. Un bollettino scaduto non diventa attuale cambiando il testo.

Esempio di impostazione, da completare solo con fatti realmente verificati:
«Ciao, questo è Conclavia Daily. Oggi è il [giorno] [mese]. [Due o tre anticipazioni dei temi reali]. [Passaggio al fatto principale].» Evitare un
secondo saluto o un sommario lungo ripetuto subito dopo. La frase di orientamento
non richiede un cartello aggiuntivo né una nuova identità grafica.

La scelta di un tono mattutino non modifica da sola gli orari configurati nel
worker: calendario e finestra di validità vanno allineati prima dell'attivazione.

## 3. Che cosa merita spazio nell’edizione

**Continuità chiarita il 24 ottobre 2026:** un tema importante può tornare anche
in giorni consecutivi se ci sono evoluzioni nuove e verificate. Si apre su
**che cosa è cambiato**; i fatti precedenti restano un contesto breve, datato e
utile a chi non ha seguito la puntata prima. Non riproporre lo stesso resoconto
invariato. Un fatto avvenuto dopo il precedente Daily può essere raccontato
nell’edizione del mattino successivo, indicandone correttamente la data: non
deve essere accaduto dopo mezzanotte per essere ammesso. La freschezza riguarda
lo sviluppo, non l’età del tema. [Regola e verifica](cdaily-news-continuity-20261024.md).

Valutare separatamente **ammissibilità fattuale** e **peso editoriale**. Una
fonte istituzionale o due riscontri non rendono automaticamente interessante
un fatto. Per ciascuna candidata rispondere:

1. Qual è lo sviluppo nuovo e verificato rispetto alle uscite precedenti?
2. Chi riguarda, in quale territorio, con quale conseguenza concreta documentata?
3. Perché il pubblico di questa edizione dovrebbe conoscerlo adesso?
4. Che cosa possiamo spiegare per farlo capire, oltre a ripetere il titolo?

Niente categorie obbligatorie o quarta notizia di riempimento. Economia,
società, mondo, scienza, tecnologia e cultura competono per interesse reale.
Non sostituire sistematicamente il meteo con una curiosità tecnologica debole.
Se le candidate sono deboli, ricercare entro il budget e poi ridurre la scaletta o fermare l’edizione: non inventare importanza per raggiungere un numero.

### Meteo ed eventi locali

Nel Daily generalista **non entra il normale bollettino meteo locale**, né un
elenco di colori, zone e scadenze. Il caso Liguria del pilota r3 non giustifica,
nel materiale presentato, uno dei quattro spazi: andava escluso dalla scaletta.
La precisione degli orari non risolve questo errore di selezione.

Entrano invece eventi con conseguenze eccezionali documentate: alluvioni,
evacuazioni, gravi interruzioni, oppure una minaccia severa, attuale e credibile
che richieda attenzione. **Non serve aspettare che ci siano danni o vittime.**
L'eccezione deve essere motivata dalle prove e dal pubblico interessato, non
dal colore dell'allerta o dalla ricerca di immagini spettacolari. Conservare
ambito geografico e validità temporale, senza amplificare il rischio.

Lo stesso criterio vale per qualsiasi cronaca locale: la dimensione locale
non la esclude, ma occorre un impatto che giustifichi la presenza in questa edizione.

## 4. Spiegare senza dare conoscenze per scontate

Ogni notizia deve consentire di capire **cosa cambia**, **chi è coinvolto** e
**perché conta**, anche a chi non ha seguito gli episodi precedenti.

- Introdurre il ruolo dei protagonisti, non solo il loro cognome. Omettere le
  persone che non aiutano a capire il fatto centrale.
- Dare una breve frase di contesto prima dei dettagli di un negoziato, una
  decisione economica o una scoperta. Non ripercorrere tutta la vicenda.
- Spiegare sigle e termini necessari al primo uso; eliminare quelli superflui.
  Non usare una spiegazione per introdurre conseguenze che le fonti non sostengono.
- Scegliere pochi numeri utili con unità e confronto comprensibili. Niente
  cataloghi di importi, partecipanti, territori o passaggi procedurali.
- Distinguere fatto, dichiarazione e incertezza nel punto pertinente. Una
  precisazione utile vale più di tre avvertenze che ripetono lo stesso limite.
- Chiudere la notizia con un passaggio successivo confermato o una domanda
  realmente aperta; nessuna previsione aggiunta per sembrare conclusivi.

Prova di comprensione del revisore: dopo un solo ascolto, una persona non
esperta può spiegare che cosa è successo e perché la riguarda? Se per capirlo
deve cercare chi siano i protagonisti o che cosa significhi il termine centrale,
il testo va riscritto. Questo è un criterio editoriale da collaudare con il
pubblico, non un punteggio automaticamente dimostrato dai test.

## 5. Transizioni e ritmo

Evitare «seconda storia», «terza storia» e la numerazione delle storie in
generale. Se serve un ordinale, dire **«seconda notizia»**. Preferire passaggi
naturali come «Passiamo all'economia» o un attacco diretto sul fatto nuovo.
Non ripetere la stessa formula cinque volte. In inglese vale lo stesso
criterio: transizioni sul tema, senza una successione di “second story”.

Ritmo agile, voce amica e frasi collegate. Il contesto deve rendere il racconto
più scorrevole, non più scolastico. Distribuire il tempo secondo peso e
complessità: nessun obbligo di cinque blocchi uguali. Saluto e chiusura sono
inclusi. Non riempire una durata prefissata con prudenza ripetitiva o pause lunghe.

## 6. Opinione finale dell'AI — proposta da discutere, non attiva

L'utente ha chiesto di valutarla insieme: **non è approvato un commento libero
ricorrente**, e non va introdotto automaticamente nei prossimi Daily.

Proposta da confrontare con una versione senza commento: una sola **«Lettura
dell'AI»** di 10–15 secondi, facoltativa, su una notizia o un legame realmente
documentato tra notizie. Dichiarazione esplicita nel parlato e nella grafica;
una conseguenza ragionata o una domanda aperta, con ragioni e limiti. Nessun
nuovo fatto, certezza predittiva, intenzione attribuita o consiglio di voto.
Le ipotesi interpretative restano distinte dai fatti anche quando convincenti.

Se si decide di provarla, resta **dentro i 300 s**, prima dell'invito finale,
ridistribuendo la scaletta. Va verificata da un altro ruolo AI e confrontata
con il formato base per interesse, chiarezza e percezione di parzialità.
Non deve diventare un quinto blocco obbligatorio o una morale inventata per
ogni giornata. Un confronto più libero fra punti di vista si presta meglio
al podcast di approfondimento distinto dal Daily.

La spiegazione di implicazioni documentate dentro una notizia resta già
ammessa: non richiede un commento finale né l'etichetta di opinione.

## 7. Continuità grafica e recitazione

Riutilizzare identità e asset della [guida video](cdaily-video-guide.md), senza
ridisegnare a ogni edizione studio, Alex, logo o font. Un titolo breve per
notizia, leggibile su telefono; grafica che aiuta a capire, senza replicare
tutto il parlato. Date visibili dove materialmente necessarie. Sottotitoli
separati, composizioni proprie 9:16 e 16:9.

Ogni segmento di senso porta mood e intensità; viso e corpo accompagnano il
contenuto, con transizioni e recuperi. Nessun sorriso sulle tragedie, nessuna
espressione accusatoria che aggiunga un giudizio assente dal testo. Musica solo
nei primi quattro secondi facoltativi, poi voce sola. Conservare la chiusura
ricorrente con invito ai commenti e il relativo gesto verso il basso.

## 8. Scheda obbligatoria per ogni edizione

Creare un Markdown datato dedicato sotto `docs/tg/`, senza sovrascrivere la
revisione precedente. Il dossier deve riportare:

- lingua, data, durata, versione di questa linea e riferimenti grafici riusati;
- candidate incluse/escluse, motivo concreto e peso assegnato a ogni selezionata;
- fonte primaria, riscontri, sviluppo nuovo, cutoff e confronto con il pubblicato;
- frase di contesto per chi non conosce il tema, termini da spiegare e dettagli eliminati;
- apertura, transizioni, chiusura, ripartizione dei secondi e mood;
- verifiche fattuali ed editoriali distinte, correzioni, limiti rimasti;
- versione del copione, take vocale e master, collegamenti ai due formati e stato di uscita.

Non confondere «fatti sostenuti» con «buona scelta editoriale». La selezione e
la comprensibilità devono avere una valutazione esplicita, anche quando la
verifica dei fatti è positiva.

## 9. Testo di accompagnamento di ogni Daily

**Obbligatorio per ogni puntata**, in italiano per Italia e in inglese per World.
Il video e il suo riassunto scritto fanno parte della stessa revisione editoriale.
Il testo deve funzionare anche da solo, per chi legge il post senza riprodurre
il video. Non è una trascrizione e non descrive come è stato prodotto il file.

Struttura del post:

1. Titolo della puntata e data.
2. Breve apertura informativa, senza clickbait.
3. Un punto sintetico per ognuna delle cinque notizie, nell'ordine del video:
   fatto essenziale e contesto utile, conservando attribuzioni e incertezze.
4. Invito breve a seguire Conclavia Daily e proporre approfondimenti.
5. Rimando a `https://daily.conclavia.me`, attribuzione AI e fonti pertinenti.

Il solo riassunto, salvato in `TgScript.description`, punta a **100–150 parole indicative, fino a circa 180 se necessario, senza minimo obbligatorio**, senza URL, firme, hashtag o inviti: l'applicazione aggiunge
invito, rimando al sito, attribuzione AI e crediti delle fonti usate nel parlato. I limiti del
post dipendono dal canale; la sintesi resta la stessa nei due formati video.
Non troncare una frase né eliminare di nascosto il riassunto per fare spazio
alle fonti. La sola lunghezza non blocca il copione; i limiti della piattaforma si verificano prima della pubblicazione della sintesi. La coerenza fattuale rimane obbligatoria.

Ogni punto riassume esclusivamente affermazioni presenti nella puntata. Nessun
fatto nuovo, commento aggiuntivo o certezza maggiore rispetto al parlato.
La verifica include il riassunto come testo fattuale pubblico, con riscontri;
la sua modifica invalida l'audit e il pacchetto approvato. Il posting non avvia
un'altra AI per inventare una caption diversa dopo i controlli.

La GUI della redazione espone già il testo nella sezione «Testo che verrà
pubblicato sui canali», con anteprima per piattaforma. Le produzioni pilota
conservano il testo anche in `caption.txt` accanto ai due MP4; i prossimi dossier
Markdown devono riportare il riassunto e il suo stato di verifica. Il worker
conserva il campo nel copione del job e lo usa per i post, ma l'esportazione
automatica di un `caption.txt` fra i suoi asset resta un'estensione distinta.

Lo schema di scrittura richiede ora il riassunto; la validazione ne richiede
presenza e limite, mentre completezza e correttezza di ciascun punto sono
giudizi semantici dell'audit. Una bozza precedente senza riassunto o con testo
oltre il limite non può riusare un audit positivo. Su Instagram il publisher
invia lo stesso testo mostrato in anteprima, senza duplicare il titolo o
tagliarlo nuovamente. Nessuna pubblicazione viene attivata da questa modifica.


## Applicazione nel codice e limiti

`DAILY_EDITORIAL_LINE` in `src/lib/tg/editorial.ts` è condivisa dalle istruzioni
di ricerca, scrittura e verifica; il revisore finale la riceve fra i criteri
editoriali. `dailyCopyIssues` intercetta le formule di riepilogo serale e la
numerazione delle storie, anche divise fra mood. Una risposta AI tutta positiva
non cancella quei rilievi; un vecchio audit positivo con tali formule non è riusabile.
Le date di eventi realmente accaduti la sera precedente restano ammesse.

La rilevanza, la gravità di un evento e la comprensibilità richiedono giudizio
semantico: le istruzioni non sono una certificazione né un filtro infallibile.
Il revisore editoriale B separato prima della voce, descritto nel flusso, resta
da completare; il controllo finale dei media non lo sostituisce. Il dossier
Markdown è una procedura da seguire per ogni nuova edizione, non un archivio
automatico già generato dal worker. Il pilota r3 rimane conservato come prova
precedente e **va rivisto prima di una pubblicazione**. Nessuna nuova voce,
nessun rendering, pubblicazione o modifica degli orari è avviata da questo riesame.

Verifica locale del 21 ottobre, inclusa l'estensione al testo social: suite TG con **73 test superati, zero fallimenti
e 15 integrazioni Mongo non eseguite**; TypeScript, ESLint sui file modificati e
controllo whitespace superati. I nuovi casi verificano formule divise fra mood,
date legittime degli eventi e impossibilità di riusare un audit positivo che
ignori le formule escluse. I casi sul riassunto coprono entrambe le lingue e
i quattro canali, testo completo entro i limiti, riassunti mancanti/troppo lunghi
e audit senza prove della sintesi. Sei test publisher ricontrollati dopo la
correzione Instagram: caption identica all'anteprima e titolo presente una sola
volta. Provider simulati, nessuna chiamata a pagamento o pubblicazione reale.

## Prova italiana a durata naturale, 23 ottobre

[Pilota Italia r3, durata naturale e verifiche](cdaily-italia-pilot-r3-20261023.md). I tool isolati del pilota seguono il take e mantengono la pausa reale e il gesto approvato; il worker generale conserva il clock configurato. La prova non abilita pubblicazione o autonomia end-to-end.
