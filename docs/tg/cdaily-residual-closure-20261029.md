# Daily — matcher e coerenza temporale, 29 ottobre 2026

Modifiche adottate esclusivamente nel matcher e nella convalida locale dei tempi delle prove. Nessuna chiamata API a pagamento, nuovo Daily, modifica del job storico, media o pubblicazione. Modelli/effort, prompt writer/A/B, patch, budget, checkpoint, approvazioni e programmazione 06:45 invariati.

## Raggruppamento prima/dopo

Il confronto usa le stesse due fixture reali `evaluation-archived-20261025.json` e `evaluation-final-archived-20261018.json`: 35 articoli, tutte le 13 coppie positive e le nove negative annotate prima di questo intervento. Non sono nuove fixture favorevoli, ma non costituiscono neppure una valutazione cieca o un censimento completo degli eventi.

| Fixture reale | Coppie positive prima → dopo | Falsi accorpamenti prima → dopo |
| --- | ---: | ---: |
| 18 ottobre | 0/5 → 3/5 | 0/4 → 0/4 |
| 25 ottobre | 0/8 → 3/8 | 0/5 → 0/5 |
| Totale | **0/13 → 6/13** | **0/9 → 0/9** |

Riconosciuti: le coppie annotate sulla rielezione del segretario, sul Dpcm relativo agli aumenti, sull'attacco con droni e sulla stessa partita. Mancano ancora sette collegamenti, fra cui formulazioni molto diverse sul voto brasiliano, lo studio oncologico e una denuncia di violenza. Non sono forzati sulla base del solo tema/nome. Non è dimostrato un ranking finale migliore: nessuna nuova chiamata al selettore.

Il matcher richiede entro 24 ore almeno due entità/luoghi concordanti, tre termini significativi condivisi nel titolo, cinque nel contenuto e una famiglia di azioni esplicitata in entrambi i titoli. In alternativa rimangono titoli sostanziali identici o lo stesso incontro sportivo con avversari e giorno coincidenti. Coppie di soggetti esplicitamente differenti e date dell'episodio discordanti impediscono l'associazione. Nessun nome, Paese o evento obbligatorio. L’impronta della configurazione del matcher è aggiornata nel meccanismo esistente per non riusare una richiesta preparata con il vecchio indice; nessuna migrazione dei job storici. Un articolo entra in un gruppo solo se compatibile con **tutti** i membri, evitando catene transitive. Questi restano indizi, non approvazioni fattuali né dichiarazioni d'indipendenza delle testate.

Le varianti includono titolo ed estratto: due titoli diversi con corpo RSS vuoto non diventano lo stesso sviluppo. Originali, URL, timestamp, attribuzioni e varianti sono conservati. Il budget del catalogo viene misurato conservativamente con righe singole, evitando di ripetere il matcher per ogni prefisso; il raggruppamento finale non può aumentare tale misura.

È stata esaminata anche ogni nuova associazione nei tre cataloghi completi. Una prima variante troppo permissiva, **non adottata**, univa due diverse partite, due concorsi differenti e due liveblog con sviluppi principali diversi. Sono stati rimossi il criterio della sola alta similarità e l'uso delle azioni trovate soltanto nello sfondo del corpo. I tre casi originali completi sono ora regressioni negative aggiuntive, separate dalle nove annotazioni preesistenti.

## Catalogo e dimensioni

Stesso input congelato, stesse istruzioni/schema della selezione, nessun altro modello. Byte ricostruiti di **istruzioni + input + schema**, non token API o consumi fatturati.

| Raccolta | Gruppi prima → dopo | Articoli presentati | Coppie proposte archiviate visibili | Byte prima → dopo |
| --- | ---: | ---: | ---: | ---: |
| 25 ottobre | 190 → 181 | 192 → 192 | 12/12 → 12/12 | 89.555 → 89.539 |
| 27 ottobre | 479 → 464 | 479 → 479 | 10/10 → 10/10 | 140.882 → 140.854 |
| 29 ottobre | 238 → 228 | 239 → 239 | 14/14 → 14/14 | 119.281 → 119.263 |

Zero riferimenti precedentemente esposti persi, zero testi originali alterati; ordine inverso degli input produce lo stesso risultato. Riduzione dei byte trascurabile: il beneficio misurato è l'associazione di alcune riprese, non compressione o maggiore rilevanza della scaletta. Il numero di gruppi non certifica il numero esatto degli eventi reali.

Rimangono rischi di omissione: parafrasi non riconosciute, eventi senza identità sufficiente, limiti di contesto/riferimenti e scelte del selettore reale. Il catalogo conserva le fonti senza promuovere un evento perché ha più riprese. Il miglioramento precedente 4/10 → 10/10 nella visibilità delle coppie del 27 è mantenuto.

Confronto completo, ID originali, gruppi nuovi e hash dell'implementazione precedente: `.tg-artifacts/residual-closure-20261029/matcher-before-after.json`.

## Coerenza temporale

La causa era precisa: il riuso ammetteva alcune statistiche definitive per 30 minuti, ma `validateFreshness` e il gate applicavano cinque minuti alla ricevuta più vecchia dell'intero insieme. Prove live appena rinnovate non impedivano il rigetto causato dalla statistica ancora valida.

Ora cache e gate usano la **stessa funzione** di validità, conservata nel modulo `freshness` e riesportata dalla precedente posizione. Nessuna nuova fase. Cinque minuti per notizie in evoluzione, dati provvisori e casi non classificabili; trenta soltanto per la già prevista categoria ristretta di pubblicazioni statistiche ufficiali datate e non provvisorie. Non è stata allargata questa categoria.

Il rapporto A riceve **localmente**, dopo la risposta del modello, una mappa opzionale `evidenceRetrievedAt` con i tempi originali di tutte le ricevute. `evidenceCheckedAt` resta il minimo effettivo, mai rinnovato artificialmente. Il gate controlla copertura, tempi futuri, corrispondenza del minimo e validità per notizia. Le notizie live non ereditano i 30 minuti. I rapporti legacy senza mappa conservano la regola rigorosa dell'involucro a cinque minuti. Hash del testo, fonti, archivio e giudizi indipendenti restano obbligatori. Uno scadere effettivo può richiedere il rinnovo previsto dal runner, senza nuovi cicli o approvazioni.

La riproduzione con il dossier reale misto prima respinto dopo sei minuti ora arriva al gate manuale: la statistica conserva il suo timestamp, vengono rinnovate solo le ricevute live scadute, il B positivo ancora valido è riusato e non ripartono selezione/writer/patch. Confermati i rifiuti per prove live scadute, statistica oltre 30 minuti, statistica provvisoria e metadati temporali incompleti. I provider dei test sono simulati: ciò verifica il contratto, non riapprova i fatti storici.

## Impatto e adozione

Nessuna chiamata LLM aggiunta, nessuna soglia economica modificata. La correzione temporale evita il blocco dell'insieme misto e la ricerca ripetuta della statistica ancora valida. Le ricerche davvero necessarie sulle notizie in evoluzione restano obbligatorie. Non è certificato un risparmio USD né una nuova durata reale.

Test pertinenti: 64 positivi, tre integrazioni opzionali saltate, zero errori; typecheck e lint mirato positivi. Nessuna suite multimediale o nuova build completa. Log privati nella stessa directory del confronto. Il job ordinario usa lo stesso runner; non sono stati toccati né il servizio Mac né la configurazione delle 06:45.

**Verdetto:** adottati il matcher più restrittivo che migliora le misure e il gate temporale coerente. Miglioramento parziale e verificato, non riconoscimento semantico completo o prova della migliore scaletta possibile.
