# Edizione del 13 novembre — verifica del feedback editoriale

Job `6af6a3fc3a80c1de325ac69f`, ancora privato in `needs_review` al controllo. Analisi in lettura di copione, bozza originale, dossier, catalogo e richieste effettive. Nessuna modifica al job, ai prompt o ai media e nessuna generazione LLM/TTS/ASR. Le verifiche web descritte sotto sono successive alla produzione e non costituiscono nuovi A/B sulla run.

## Dove nasce la densità

La revisione narrativa è stata realmente applicata. La bozza contiene 1.056 parole, il testo finale 1.055, conteggiate sul parlato con suddivisione per spazi. Questo confronto non misura da solo la qualità: sono rilevanti le trasformazioni concrete.

| Servizio | Writer | Revisione finale |
| --- | --- | --- |
| Scuole | 3.788 istituti; poi 77 evacuazioni e 36 riprese in una seconda frase | Mantiene tutti e tre i numeri e li riunisce nella stessa frase; la nuova disposizione arriva dopo |
| Sanità | 2,36 miliardi, 380 milioni, 300 milioni e 138 milioni | Conserva i quattro importi e la successione; ritocca soprattutto lessico e apertura |
| Nvidia | Dimissioni, successione, testimonianza e infine tema dei controlli sulle esportazioni | Mette subito Huang al centro dell'apertura; conserva il collegamento con le esportazioni nell'ultima frase |

Il carico numerico nasce nella scelta del writer; nel servizio scuole la revisione aumenta inoltre la concentrazione locale delle cifre. Nei due servizi numerici non opera una gerarchia più netta fra confronto determinante e voci accessorie. Non risulta una mancata esecuzione della revisione.

Le istruzioni selettive e di sintesi sono attive, insieme a «Non sostituire cifre concrete con espressioni generiche». Quest'ultima formulazione può scoraggiare la sintesi di cifre accessorie: è una tensione nelle istruzioni, non una dimostrazione delle motivazioni interne del modello. La variante specifica di sintesi numerica del 12 novembre **non era stata adottata** dopo il confronto negativo su tre edizioni; il 13 usa quindi il comportamento produttivo precedente. Non è una modifica approvata e poi persa.

B ha confrontato la revisione con la bozza, restituito `passed: true`, zero `substantialOmissions` e dichiarato di aver letto tutte le 24 unità. I quattro importi mantenuti non costituiscono un'omissione: un controllo di conservazione può passare senza dimostrare una migliore gerarchia all'ascolto. Anche A ha approvato il dato scuole ora contestato; il positivo precedente non risolve la discordanza fattuale riscontrata nella presente verifica.

## Scuole: errore accertato rispetto alla nota originale

La [nota di Palazzo Chigi del 12 novembre](https://www.governo.it/it/articolo/riunione-del-comitato-interministeriale-la-sicurezza-della-repubblica/33098) indica **3.778**, qualificati come dati provvisori, insieme a 77 evacuazioni e 36 riprese dell'attività. Lettura HTTP diretta della pagina: 200; il testo contiene 3.778 e non 3.788. La lettura diretta è stata necessaria perché lo strumento web non riusciva ad aprire l'URL.

La [pagina ANSA](https://www.ansa.it/sito/notizie/politica/2026/11/12/palazzo-chigi-allarmi-bomba-in-3.788-scuole-solo-77-evacuate_729bfd9b-5d6f-40b5-bde5-f3fe26c6e741.html) riporta 3.788 nel titolo ma 3.778 nel testo attribuito alla nota. Non è una semplice ipotesi di divergenza: la fonte primaria permette di stabilire quale dato provvisorio comunicava il governo.

Traccia nel materiale congelato:

- Il catalogo raccolto contiene già la nota Governo.it, ID `0e4e23489082f62bb6b0`, con 3.778 nell'evidenza e data `2026-11-12T16:39:47.000Z`.
- Tale fonte non compare nel sottoinsieme `research.sources` effettivamente trasmesso al writer. La storia consolidata indica invece 3.788.
- Il riferimento ANSA selezionato `3c29c18f1c04e69afa35` ha 3.788 nel titolo e un breve estratto sulle evacuazioni, senza il totale discordante nel corpo.
- La richiesta writer `1794548996524-tg_script-38014373-ee80-45c5-9972-9b5d2c369326.request.json` contiene 3.788, non contiene 3.778 e non include l'URL della nota primaria.
- Il writer pronuncia 3.788, il revisore lo mantiene e i controlli lo approvano.

La discordanza si è quindi persa prima del writer, pur essendo disponibile nel catalogo iniziale. Il problema fattuale non può essere risolto soltanto attraverso un'istruzione di stile. Questa analisi identifica il punto di perdita nel materiale trasmesso; non ricostruisce le motivazioni interne di selettore, ricercatore o auditor.

Per una futura correzione del parlato, «quasi 3.800 scuole» è un'approssimazione fedele del dato primario. La correzione esatta 3.778 e la discordanza vanno comunque registrate nel dossier. Arrotondare non deve servire a nascondere un conflitto irrisolto. L'effetto delle nuove indicazioni sulle evacuazioni resta una valutazione attribuita al governo, non una causalità dimostrata autonomamente.

## Nvidia e testimonianza: due precisazioni

Il [comunicato ufficiale Nvidia del 12 novembre](https://investor.nvidia.com/news/press-release-details/2026/NVIDIA-Announces-CEO-Transition/default.aspx) conferma dimissioni immediate di Huang, Kress ad interim e ricerca di un successore permanente. Non occorre dedurre le ragioni delle dimissioni dal comunicato.

Il collegamento fra la testimonianza e i controlli sulle esportazioni di chip in Cina è **già presente nell'ultima frase del copione**. Può emergere prima, come domanda cui l'audizione deve rispondere; non è corretto descriverlo come totalmente assente. La [lettera pubblicata dalla commissione bancaria del Senato l'11 novembre](https://www.banking.senate.gov/newsroom/minority/senators-warren-and-coons-direct-lutnick-rubio-and-miller-to-preserve-nvidia-records-following-reports-of-foreign-intelligence-operation-targeting-ceo-jensen-huang) documenta i quesiti su esportazioni e sicurezza nazionale; accuse e indagini non sono conclusioni giudiziarie.

I resoconti NBC ripresi da [AOL](https://www.aol.com/articles/howard-lutnick-agrees-testify-bipartisan-024527000.html) e [AFP/NAMPA](https://www.nampa.org/text/23065152), disponibili nei risultati indicizzati, citano la portavoce Kristen Eichamer: Lutnick ha accettato di comparire volontariamente. Sono anche riportate richieste di date a dicembre, fra cui il 10 per Lutnick. È quindi più di una semplice richiesta del Congresso. Non è stata verificata in questo controllo una convocazione definitiva nel calendario ufficiale: non presentare la data richiesta come appuntamento confermato. NBC diretto era bloccato dal lettore web; le aperture complete AOL/NAMPA non erano disponibili. L'accettazione è verificata a livello dei resoconti attribuiti e indicizzati, non tramite una dichiarazione primaria del Dipartimento letta direttamente.

La formulazione più precisa sarebbe attribuire alla portavoce l'accettazione a testimoniare, mantenendo distinto il calendario. Il testo attuale dice «è prevista», senza indicare una data: non risulta la falsa affermazione di un appuntamento già calendarizzato.

## Sanità e conclusione

Il [resoconto dell'audizione UPB](https://www.quotidianosanita.it/governo-e-parlamento/manovra-upb-rafforzare-il-ssn-non-sembra-una-priorita-finanziamento-al-58-del-pil-nel-2029/) distingue incremento 2027 di 2,365 miliardi e 138 milioni senza vincoli, e riporta le due misure da 380/300 milioni. È fondato privilegiare il confronto fra incremento e disponibilità libera, valutando se le singole voci aggiungano un significato distinto. Per il parlato circa 2,4 miliardi è un arrotondamento fedele; il disegno di legge resta in esame e i rilievi sui costi vanno attribuiti ai rispettivi organismi.

La densità segnalata è riscontrabile nei testi, ma non autorizza a recuperare la variante numerica bocciata, né prova da sola che una sostituzione di prompt migliorerebbe tutte le edizioni. Il caso scuole richiede una correzione fattuale prima del via libera; la naturalezza di ascolto richiede una gerarchia editoriale migliore, conservando confronti e condizioni determinanti. Questa verifica non modifica approvazioni e non certifica nuovi asset: qualsiasi cambio di testo invalida i precedenti giudizi e deve seguire il normale percorso prima di eventuali nuovi media.
