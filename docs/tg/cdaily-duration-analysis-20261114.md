# Conclavia Daily — durata e sintesi editoriale, 14 novembre 2026

## Giudizio

La durata di 7:34,78 dipende soprattutto da un copione già troppo esteso rispetto al riferimento editoriale di 5:30–6:00, non da una produzione audio che abbia dilatato artificialmente il testo. Il 14 il writer consegna già 1.066 parole; 36 si aggiungono nel recupero A/B. Il master finale ne contiene 1.102.

La voce dinamica procede a 147,2 parole/minuto, praticamente come il 10 novembre (147,3). Rispetto al 10, il 14 aggiunge 153 parole e 64,86 secondi: una scomposizione aritmetica al ritmo del 10 attribuisce 62,33 s alle parole, 0,23 s alla differenza residua di resa e 2,30 s al diverso montaggio. Non è una prova causale su testi identici, ma esclude un rallentamento macroscopico come spiegazione principale.

Non considero necessari tutti i 7:35 per rendere comprensibili questi otto servizi. Vi sono sottoargomenti laterali, repertori di nomi/istituzioni, cautele ripetute e una duplicazione accertata. Non significa che tutti i dettagli siano superflui o che il copione sia una semplice trascrizione dell'intero dossier.

## Metodo e limiti

Solo letture dei cinque job ordinari e analisi locale degli artefatti esistenti. Nessun job modificato, nessuna nuova chiamata LLM/ASR/TTS, nessuna rigenerazione o approvazione/pubblicazione. Le copie e i calcoli sono in `.tg-artifacts/duration-analysis-20261114/`.

Conteggio delle parole per token separati da spazi Unicode nei soli testi pronunciati: sigle, data e chiusura incluse; esclusi titoli, cartelli, descrizioni e direttive vocali. Sul 14 i 1.102 token corrispondono esattamente ai 1.102 anchor salvati. I servizi sono misurati dal primo all'ultimo anchor/cue, comprese le pause interne ed escluse le transizioni fra notizie. Questi tempi non equivalgono a secondi di sola fonazione.

Le misure acustiche non sono un giudizio soggettivo di ascolto, naturalezza o affaticamento. Le opportunità di sintesi sotto sono valutazioni editoriali; nessuna versione alternativa è stata generata o sottoposta ad A/B. Non è stata rifatta una verifica fattuale delle notizie: l'oggetto è il contenuto dei copioni archiviati.

## Confronto fra le edizioni effettive

Tutte hanno **otto notizie**. La durata non cresce in modo monotono: il 12 è più corto del 10 e dell'11. Nessuna delle cinque è entro 6:00.

| Edizione | Writer iniziale | Delta revisione | Delta recuperi | Finale | Master | Voce dinamica, parole/min |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 novembre | 949 | — | 0 | 949 | 6:29,92 | 147,3 |
| 11 novembre | 1036 | -29 | 0 | 1007 | 6:48,42 | 149,2 |
| 12 novembre | 934 | +10 | 0 | 944 | 6:21,52 | 149,9 |
| 13 novembre | 1056 | -1 | 0 | 1055 | 7:10,44 | 149,3 |
| 14 novembre | 1066 | +0 | 36 | 1102 | 7:34,78 | 147,2 |

La velocità dinamica usa le parole nei take nuovi, data compresa, e la loro durata PCM reale, pause naturali incluse; esclude le due sigle riutilizzate e le aggiunte applicative. I cinque manifest hanno la stessa impronta della configurazione vocale, provider ElevenLabs, modello `eleven_v4` e 50 fps. Sul master completo la media del 14 è 145,4 parole/minuto. Il campo configurato `product.seconds=300` non impone cinque minuti a questo profilo: resta un parametro tecnico/editoriale storico, mentre il percorso corrente accetta il master naturale sotto dieci minuti.

Il 10 non ha il passaggio narrativo introdotto dall'11; il suo recupero cambia testo e metadati senza aumentare le parole del parlato. Sull'11 la revisione toglie 29 parole, sul 12 ne aggiunge 10, sul 13 ne toglie una. Non emerge una revisione che allunghi sistematicamente i servizi.

Nel 13 i servizi più lunghi sono Manovra (159 parole, 68,47 s), Ucraina (151, 60,34 s) e Contratti (145, 58,28 s). Il problema della densità era quindi già presente prima del recupero del 14.

Occorre distinguere lo sforamento del formato dall’aumento sull’ultimo giorno: rispetto al 13, il writer iniziale cresce soltanto di 10 parole (1.056→1.066); la revisione del 13 ne aveva eliminate una. Delle 47 parole di differenza finale, **36 (76,6%) provengono dal recupero A/B del 14**. Questo recupero contribuisce quindi molto al salto giornaliero, pur non spiegando da solo perché il formato sia già oltre sei minuti. Senza quelle 36 parole, alla medesima resa media si resterebbe intorno a 7:20: è una stima, non un audio alternativo prodotto.

### Scomposizione dell'aumento rispetto ai giorni precedenti

| Confronto del 14 con | Secondi totali in più | Parole in più al ritmo precedente | Residuo di resa dei take | Differenza di montaggio |
| --- | ---: | ---: | ---: | ---: |
| 10 novembre | 64,86 | 62,33 | 0,23 | 2,30 |
| 11 novembre | 46,36 | 38,20 | 5,80 | 2,36 |
| 12 novembre | 73,26 | 63,26 | 7,70 | 2,30 |
| 13 novembre | 24,34 | 18,89 | 5,99 | -0,54 |

È una scomposizione contabile, non l'esito di nuove sintesi controllate. Il residuo di resa include articolazione, lessico, pause e scelta dei passaggi vocali: non va attribuito automaticamente a un parametro del provider. Rispetto al 13, 18,89 s dei 24,34 aggiuntivi si spiegano con le 47 parole in più; circa 6 s restano nella resa naturale, mentre il montaggio accorcia di 0,54 s.

## Quanto pesa la produzione audio del 14

I quattro take nuovi durano **117,92 + 133,20 + 136,32 + 46,24 = 433,68 s**, comprese data e pause naturali. La cache del primo take è riutilizzata integralmente; il recupero dei timestamp non ne cambia campioni, testo o durata.

| Componente | Secondi |
| --- | ---: |
| Quattro take dinamici, già comprensivi delle pause del provider | 433,680 |
| Apertura riutilizzata | 8,420 |
| Chiusura riutilizzata | 9,640 |
| Quattro raccordi aggiunti da 0,18 s | +0,720 |
| Correzione del passaggio dalla data alla prima notizia | −0,265 |
| Adattamento netto dei sette intervalli per gli stacchi | +2,580 |
| Allineamento della chiusura a un frame a 50 fps | +0,005 |
| **Master** | **454,780** |

Le sigle includono parlato e non sono 18 secondi di silenzio eliminabile. I sette intervalli acustici fra notizie durano 7,70 s: 3,22 s di suono e 4,48 s di margini. Sostituiscono 5,12 s di pause già presenti, quindi il costo netto è 2,58 s, non 7,70 aggiunti da zero. Tutto il montaggio oltre a take e sigle pesa **3,04 s netti**. La concatenazione non spiega lo scarto di 94,78 s dal riferimento di sei minuti.

Con `ffmpeg silencedetect`, soglia −35 dB e durata minima 350 ms, il master presenta 79 intervalli quieti per 48,01 s, il 10,56% del totale; il più lungo è circa 0,98 s. Nei cinque giorni la quota equivalente è fra 10,39% e 11,41%. Sono respiri, pause e tratti quieti, non un elenco di silenzi sicuramente eliminabili. Non c'è evidenza di un accumulo anomalo di vuoti tecnici. Non si devono leggere i 92,63 s fra gli anchor come altrettanti secondi di silenzio: gli anchor non delimitano con precisione tutta la fonazione.

Nel 14, 656 delle 1.058 parole del corpo hanno indicazione `measured`, 402 `flowing`, nessuna `brisk`; nel 13 erano rispettivamente 487, 446 e 78. È una differenza di regia da considerare, ma non un esperimento controllato: le notizie e la loro densità cambiano. Non giustifica accelerare la voce per far entrare il testo.

## Distribuzione del 14

| Ordine | Servizio | Parole | Secondi del servizio | Parole/min nel servizio |
| --- | --- | ---: | ---: | ---: |
| 1 | Ucraina, squadra europea per i negoziati con Italia e Polonia | 148 | 55,64 | 159,6 |
| 2 | Stati Uniti, revocato dopo circa quattro ore il blocco dei voli | 142 | 57,21 | 148,9 |
| 3 | Manovra, Meloni annuncia il ritiro della misura sulla scuola | 132 | 52,13 | 151,9 |
| 4 | Allarmi bomba, niente evacuazioni automatiche per le sole email seriali | 139 | 53,34 | 156,4 |
| 5 | Microsoft dichiara ripristinati i servizi dopo il guasto globale | 105 | 45,11 | 139,7 |
| 6 | COP31, resta il contrasto sulla transizione dai combustibili fossili | 123 | 47,04 | 156,9 |
| 7 | Farmaci innovativi, oncologi: fino a 400 giorni per le gare regionali | 164 | 68,52 | 143,6 |
| 8 | Sanità privata, proposti rinnovi in continuità dei contratti | 105 | 46,44 | 135,7 |

I servizi occupano complessivamente **425,42 s**; apertura/data, chiusura, margini e transizioni occupano gli altri **29,36 s**. La media è 132,25 parole e 53,18 s per notizia. I cinque servizi più lunghi assorbono 286,84 s, quasi il 63,1% dell'intero TG. Il servizio farmaci, settimo nell'ordine, è il più lungo: può meritare spazio per complessità, ma una parte dello spazio è occupata da una duplicazione e da procedure secondarie.

## Valutazione di ogni servizio

### 1. Ucraina — 148 parole, 55,64 s

**Messaggio principale:** scelta di una squadra europea per i negoziati, con Italia e Polonia, al posto dell'inviato unico. **Indispensabili:** composizione e ruolo comprensibili, stato effettivo del formato, assenza di un accordo già concluso con Mosca. **Valore reale:** spiegare che il nuovo formato europeo non equivale all'accettazione russa, mantenendo attribuite le valutazioni sui progressi.

**Da riesaminare:** la contrapposizione squadra/inviato è spiegata nell'apertura e ripetuta nella frase di 25 parole sulla decisione e sulla posizione precedente di Meloni (9,23 s). Il repertorio completo dei Paesi, i luoghi degli incontri e la catena di incontri Kushner-Putin-Zelensky ampliano il quadro oltre il cambiamento centrale. Non vanno eliminati a prescindere, ma non sono tutti necessari insieme. Possibilità ragionata di sintesi: circa 30–45 parole, senza cancellare il ruolo italiano o trasformare una valutazione in un accordo.

### 2. Blocco dei voli USA — 142 parole, 57,21 s

**Messaggio:** stop revocato dopo circa quattro ore, con disagi residui. **Indispensabili:** problema alle comunicazioni del controllo aereo, revoca, ricadute operative e collegamenti europei/italiani. **Valore reale:** distinguere il guasto dal distinto problema Microsoft e mantenere come dichiarazione delle autorità l'esclusione di un attacco informatico.

**Accessori:** l'arrivo cancellato da Dallas è un caso particolare; la richiesta di 50 miliardi al Congresso apre un secondo filone politico-infrastrutturale. Quest'ultima occupa 28 parole e 10,44 s da sola. Se si conserva, deve restare una richiesta, non uno stanziamento. Non è obbligatorio raccontarla per spiegare la riapertura dei voli. Area possibile: 35–45 parole.

### 3. Manovra/scuola — 132 parole, 52,13 s

**Messaggio:** Meloni annuncia il ritiro della misura sul personale scolastico; la Cgil mantiene lo sciopero. **Indispensabili:** annuncio e stato legislativo distinti; nuove assunzioni/posti di lavoro presentati come spiegazione della premier, non come fatto accertato dall'avatar; ragione dello sciopero.

**Valore reale:** relazione con il calo degli studenti, se resa essenziale. **Accessori:** dettaglio del luogo del confronto e coda sulle risorse sanitarie/Cisl/Uil/Giorgetti. Questa coda contiene 33 parole e circa 12,41 s di intervalli delle due frasi: è un altro sviluppo della manovra, poco concreto e non necessario alla notizia scolastica. Area possibile: 25–40 parole.

### 4. Allarmi nelle scuole — 139 parole, 53,34 s

**Messaggio:** niente evacuazioni automatiche per sole minacce seriali, salvo elementi concreti di pericolo. **Indispensabile:** la condizione di rischio; la notizia non può diventare un invito generale a ignorare le segnalazioni. **Valore reale:** esempio di oggetto sospetto e proposta ANP di un avviso centralizzato, perché chiariscono il comportamento operativo.

**Accessori:** il passaggio informativo alle opposizioni e i fascicoli di Milano/Linate, complessivamente 40 parole e 13,19 s nelle due frasi. Il secondo paragrafo accumula tre sviluppi istituzionali quando il cuore è una regola operativa. Anche la definizione di serialità e la frase «Non è quindi un invito…» si possono integrare senza ripetere la medesima cautela. Area possibile: 30–40 parole.

### 5. Microsoft — 105 parole, 45,11 s

**Messaggio:** Microsoft dichiara ripristinati i servizi dopo un guasto globale di circa 18 ore. **Indispensabili:** servizi/utenti interessati, ripristino dichiarato e causa attribuita all'azienda. **Valore reale:** dimensione pratica del disservizio e conseguenze italiane.

**Accessori:** repertorio completo di prodotti, istituzioni e Paesi, più spiegazione dettagliata della riattivazione graduale e dei sovraccarichi. Quest'ultima è una frase di 20 parole e 8,81 s; la lista di settori italiani e portoghesi ne aggiunge altre 24. Il servizio è relativamente corto per parole, ma lessico e elenchi richiedono articolazione. Area possibile: 20–30 parole; non serve accelerare Alex.

### 6. COP31 — 123 parole, 47,04 s

**Messaggio:** stallo sui fossili e richiesta di limitare entità e durata del superamento di 1,5 gradi. **Indispensabili:** contrasto fra le posizioni, significato della soglia, attribuzione a Guterres dell'avvertimento; negoziato ancora aperto. **Valore reale:** spiegare perché il consenso necessario renda difficile un accordo.

**Accessori:** conteggio di quasi duecento Paesi e chiusura generica sui finanziamenti per l'adattamento, senza una decisione o un importo concreto. La sola frase finale occupa 23 parole e 6,68 s e apre un altro tema. Area possibile: 20–30 parole. La soglia di 1,5 gradi non è un numero da cancellare per semplificare.

### 7. Farmaci innovativi — 164 parole, 68,52 s

**Messaggio:** tra riconoscimento nazionale e acquisto regionale esistono ritardi, nonostante risorse disponibili rimaste inutilizzate. **Indispensabili:** periodo misurato Aifa→gara regionale, ordine di grandezza dell'attesa e dei fondi, tre miliardi in nove anni, attribuzione agli oncologi; evitare di presentare quei giorni come attesa misurata di ogni paziente.

**Valore reale:** relazione tra disponibilità delle risorse e accesso concreto. **Accessori/ridondanze:** il dato sui tre miliardi compare due volte; la seconda occorrenza, dalla parola «mentre», è di **23 parole e 8,64 s**, ed è già segnalata da B. Gamma 100–400 giorni e media 165 vanno valutate per il loro contributo distinto, non protette entrambe automaticamente. Data/luogo del congresso, elenchi regionali e registri, più appello conclusivo, espandono lo stesso concetto di accesso non uniforme. Area possibile: 40–55 parole, conservando una sola occorrenza del dato economico e il perimetro corretto delle attese.

Il dossier contieneva anche elenchi di regioni e un distinto tema statunitense sui prezzi, che il writer ha già escluso: non è corretto affermare che abbia raccontato letteralmente tutto. È però significativo che la bozza dedicasse già 128 parole al servizio e omettesse proprio i tre miliardi. Più spazio non aveva garantito una migliore gerarchia dei fatti.

### 8. Sanità privata — 105 parole, 46,44 s

**Messaggio:** proposte di rinnovo dei contratti esistenti senza nuove gare, contestate dai sindacati. **Indispensabili:** proposta non approvata; differenza fra rinnovi e nuovi fabbisogni; condizioni/verifiche e ragione del dissenso. **Valore reale:** rapporto fra continuità del servizio, qualità e lavoro, senza confondere i requisiti proposti con l'effettiva disponibilità di controlli.

Qui la possibilità di eliminare informazioni è più limitata. Si possono rendere meno burocratiche le catene di sostantivi e integrare gli elenchi di requisiti; non è opportuno cancellare le condizioni o la posizione sindacale per guadagnare secondi. La velocità misurata, 135,7 parole/min, è la più bassa del corpo, ma questo non prova una scelta sbagliata della voce: il testo è tecnicamente denso. Area possibile: 0–10 parole di vera eliminazione, oltre a una formulazione più semplice da valutare in futuro.

### Quanto si può ragionevolmente guadagnare

Le aree indicate individuano circa **200–295 parole da riesaminare**, non un elenco di tagli già approvati. L'intervallo corrisponde grossolanamente a 1:20–2:00 al passo osservato, ma una riscrittura cambia lessico e pause: non è una promessa cronometrica. Per ottenere circa sei minuti servirebbe intervenire anche sulla selezione dei sottoargomenti, non soltanto pulire ripetizioni e nomi di fonti. Togliere la sola duplicazione dei farmaci lascia un'edizione intorno a 7:26.

## Revisione, A/B e attribuzioni: responsabilità distinte

**Writer:** è la causa primaria del volume. Il percorso attivo `italia-events-v3` dice esplicitamente che il corpo segue la spiegazione documentata utile senza target di parole o cinque minuti; protegge lo sviluppo delle notizie ed ha solo il tetto tecnico di 1.350 parole/sotto dieci minuti. La policy contiene già buoni criteri di selezione e invita a togliere accessori, ma la risorsa d'ascolto desiderata non è effettivamente espressa nel ramo attivo del writer. La presenza di `product.seconds=300` non corregge questa discrepanza.

**Revisione:** dal 14 il ramo attivo è l'editing selettivo delle attribuzioni. Consente zero modifiche e vieta riscritture generali, riassunto dei numeri e cambi al resto del servizio. Il riferimento 5:30–6:00 esiste nell'altro ramo narrativo; non va attribuito al passaggio effettivamente usato il 14. Originale e uscita narrativa hanno lo stesso hash. Questo spiega l'assenza di sintesi, non un suo allungamento.

**A/B:** i dati non dimostrano che costringano normalmente a raccontare tutto. Le regole B consentono espressamente di omettere statistiche accessorie e tramiti giornalistici. Nel 14 la richiesta dei tre miliardi è pertinente: cambia la comprensione della relazione fra ritardi e risorse inutilizzate. La correzione porta il servizio da 128 a 164 parole e il TG da 1.066 a 1.102 (+36; circa 15 s al passo locale, stima senza nuova sintesi).

La catena del recupero mostra un punto operativo concreto: un'unica omissione del dossier viene associata dall'adattatore a tutti i segmenti della notizia (15 e 16); il journal di patch la presenta due volte, una per campo; la patch inserisce il dato in entrambi. Questo favorisce una riparazione duplicata; non implica che lo imponga sempre. B successivamente riconosce la ripetizione come advisory, mentre la completezza torna positiva. Non è B a chiedere di pronunciare lo stesso dato due volte. La revisione narrativa, già consumata prima di A/B, non passa nuovamente sul servizio corretto.

**Attribuzioni:** nel parlato definitivo del 14 non ci sono citazioni di ANSA, AGI, Rai, Euronews o altre testate. Vi sono attori/soggetti responsabili: Microsoft, autorità, Meloni, oncologi, sindacati, Guterres. Queste attribuzioni spesso proteggono il grado di certezza e non vanno eliminate insieme ai tramiti. Il peso principale non è una rassegna stampa. Sul 13 esistevano invece formule da testata, documentate nell'analisi privata delle attribuzioni: non trasferire automaticamente quel difetto al 14.

## Realismo del riferimento 5:30–6:00

Al ritmo misurato del 14, conservando circa 21,10 s oltre ai take nuovi e le 38 parole delle sigle riutilizzate, il modello di pianificazione è:

`secondi ≈ (parole totali − 38) / 147,205 × 60 + 21,10`.

Per 5:30–6:00 corrisponde a circa **796–869 parole totali**, ossia indicativamente **800–870**. Sono 752–825 parole di corpo al netto anche della data, una media di circa 94–103 per otto notizie, non una quota per servizio. Il 14 ha invece 1.058 parole di corpo: bisogna scegliere circa 230–305 parole in meno per arrivare a quell'intervallo a voce naturale.

Otto notizie sono quindi compatibili con il formato, ma non se tutte diventano servizi da quasi un minuto con due paragrafi pieni. Alcuni fatti complessi possono meritare 50–60 s, altri 20–35. Non sono vincoli automatici: quando le informazioni indispensabili richiedono più tempo, la durata maggiore è legittima e va motivata editorialmente. Sei minuti sono più realistici come riferimento ordinario di cinque e mezzo; cinque e mezzo richiedono una selezione più incisiva dei sottoargomenti.

## Modifica generale consigliata, da non implementare ora

Cambiare il criterio con cui il dossier diventa un servizio: **una scelta esplicita del messaggio centrale, delle condizioni che impediscono fraintendimenti e dello spazio che quell'angolo merita nell'intera edizione**. Non aggiungere semplicemente un'altra frase «sii sintetico» e non intervenire sul parlato a sintesi già pagata.

1. Nel writer esistente, assegnare ai 5:30–6:00 il ruolo di risorsa editoriale indicativa, calibrata sulla voce reale. Il numero 800–870 è una stima diagnostica, non un minimo o un tetto per tutte le edizioni. Gerarchizzare i servizi e scegliere i fatti necessari a quell'angolo; lasciare veri ma secondari sviluppi e repertori nelle fonti del sito.
2. Chiarire lo scopo della revisione esistente: l'editing attivo dal 14 riguarda soltanto le attribuzioni e non può essere considerato un correttore generale della sintesi. Un suo eventuale ampliamento richiede valutazione separata e controllo delle perdite; nessuna nuova chiamata o riattivazione implicita di varianti scartate.
3. Nel recupero, trattare l'omissione come problema del servizio e integrarla una sola volta nel punto migliore, controllando l'intero servizio corretto. Il caso 15/16 dimostra un difetto concreto da affrontare nelle future modifiche, ma vale meno di dieci secondi di duplicazione: da solo non riporta il TG a sei minuti.
4. Conservare A/B rigorosi su significato, unità, periodi, condizioni, attribuzione e certezza. Una omissione bloccante deve spiegare il fraintendimento concreto; non basta che il dettaglio sia vero o compaia nel dossier. Le regole lo prevedono già: la validazione futura deve dimostrare che vengono applicate bene alle sintesi scelte.
5. Prima della voce, confrontare volume e distribuzione con le edizioni reali: oltre sei minuti chiedersi quali servizi aggiungano comprensione e quali un secondo o terzo sottoargomento. L'esito può essere anche mantenere una durata maggiore, quando giustificata. Mai recuperare il tempo con accelerazione artificiale o tagli di silenzio indiscriminati.

La modifica principale è quindi nella selezione editoriale del writer e nella gerarchia dell'edizione. La riparazione della duplicazione è un secondo intervento circoscritto; alleggerire soltanto A/B o modificare la velocità non risolverebbe la causa primaria.

## Rischi e condizioni di qualità

- Un riferimento temporale trasformato in obbligo può eliminare proprio condizioni, negazioni e rapporti quantitativi essenziali: tre miliardi in nove anni, periodo Aifa→gara, carattere ancora proposto dei rinnovi. Non vanno spostati sul sito quando servono a rendere onesto il parlato.
- Un messaggio centrale troppo stretto può distorcere la notizia o cancellare una posizione rilevante. La gerarchia non è un'autorizzazione a scegliere solo il dettaglio più facile.
- Una revisione generale dopo l'editing selettivo può reintrodurre perdite o attribuzioni sbagliate; il risparmio di parole non è una validazione.
- Una serie numerica può essere accorciata senza diventare vaga: ma non si possono inventare medie, combinare indicatori o togliere confronti determinanti. La prova privata del 12, già conclusa e non adottata, aveva prodotto varianti più lunghe e perso dettagli sostanziali; non basta riproporla.
- Semplice eliminazione di parole e incisi può produrre una raffica telegrafica più faticosa. L'obiettivo è meno sottoargomenti e migliori relazioni, non frasi sempre più dense.

Una futura modifica andrebbe giudicata su entrambe le dimensioni: riduzione del carico di ascolto e conservazione della comprensione. Non è stata implementata o sperimentata in questa analisi.

## Evidenze e tracciabilità

- Snapshot privati dei cinque job, versioni iniziali/finali, misure per servizio e quiete: [cartella di analisi](../../.tg-artifacts/duration-analysis-20261114/).
- [Misure complete](../../.tg-artifacts/duration-analysis-20261114/measurements.json) e [frasi del 14 con tempi misurati](../../.tg-artifacts/duration-analysis-20261114/sentence-metrics14.json).
- Percorso writer: `src/lib/tg/format.ts::dailyWritingStructure`, `src/lib/tg/agents.ts::writeEdition`; ramo attivo `italia-events-v3`.
- Ramo narrativo attivo: `src/lib/tg/narrative-revision.ts::SELECTIVE_ATTRIBUTION_FROM`, `selectiveInstructions`.
- Associazione omissione→segmenti: `src/lib/tg/script-review.ts::validateScriptReview`; `src/lib/tg/editorial-recovery.ts`; journal e due draft del 14.
- [Prova numerica del 12, non adottata](cdaily-numeric-synthesis-validation-20261112.md); [analisi delle attribuzioni del 13](cdaily-spoken-attributions-20261113.md).

I cinque job restano nelle loro condizioni precedenti. Le osservazioni non approvano copioni, audio, video o pubblicazione.
