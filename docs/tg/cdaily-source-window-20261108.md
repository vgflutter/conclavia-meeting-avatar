# Finestra delle fonti e compatibilità TG — 8 novembre 2026

## Regola attiva

`CENTRAL_EVIDENCE_HOURS = 72` e `CENTRAL_EVIDENCE_WINDOW_MS` in `editorial-profile.ts` governano l’ammissibilità temporale delle due origini indipendenti che sostengono il medesimo fatto centrale. Eliminati la finestra concorrente di 36 ore e l’obbligo aggiuntivo di una fonte entro 24 ore. Non è una certificazione semantica: contenuto pertinente, origine effettiva, cronologia e stato corrente restano obbligatori. Le fonti di contesto possono essere più vecchie senza fornire la seconda origine attuale.

Il ricercatore conserva esattamente la richiesta precedente e la priorità agli ultimi aggiornamenti: nessuna modifica alle query iniziali/di A o alle loro cache. Solo il contratto di ammissione inviato al corroboratore e la variante stretta legacy del selettore descrivono la nuova soglia. La normale richiesta candidate-only continua ad accettare piste RSS datate fino a sette giorni: nessun filtro anticipato aggiuntivo. Ricevute 5 minuti, eccezione statistica 30, orari, hash e gate A/B non sono ampliati.

## Percorsi verificati

| Percorso/chiamanti | Effetto e compatibilità |
| --- | --- |
| `researchEdition` → `requireSourcePair`, `validateResearch`, `requireFreshCandidates` | Candidate-only invariato; il percorso stretto usa 72 ore. Nessuna citazione inventata né ammissione semantica implicita. |
| `corroborateResearch` → `sourceReviewContract` → `applySourceEditorReview` | Stessa soglia di pubblicazione per origini ammesse e gate. Copie sindacate e riferimenti estranei non acquistano valore probatorio. |
| `recoverDailyCoverage`, report e `sourceEvidenceStatus` | Stessa classificazione temporale; modelli, giri e persistenza preesistenti invariati. |
| `usableReserves`, `composeStoryRecovery` e `pipeline.produceTg` | Pubblicazioni entro 72; giudizio della riserva ancora entro 30 minuti. Prima del writer, esclusione locale e ricomposizione attraverso funzioni esistenti; dopo il writer resta il recupero già presente. |
| `judgeEdition` → `validateFreshness` | A valuta lo stato attuale e cita la coppia effettiva; rimosso soltanto il requisito temporale duplicato. Ricevute e latest restano obbligatori. |
| `review`, `daily-agent`, `publishing`, `site-publication` → `freshnessIsCurrent` | Stesso hash e giudizio positivo obbligatori, scadenza del rapporto invariata. Nessuna migrazione di vecchi audit, approvazioni o timestamp. Un giudizio negativo resta negativo. |
| Workshop legacy senza `editorialRecovery` | Nessun recupero attivato implicitamente: il precedente arresto resta esplicito. |
| Profili breve/240/300, cdaily-v1 senza profilo, italia-morning-v2, italia-events-v3 | Conservati i rispettivi vincoli di copertura e composizione, inclusa prevalenza italiana nei vecchi profili e massimo otto nel corrente. La variazione condivisa intenzionale è solo l’età ammissibile delle prove. |

## Raffinamenti necessari rispetto alla bozza

Il checkpoint reale non modifica l’oggetto job passato al runner. Il ramo pre-writer conserva quindi anche in memoria la storia delle esclusioni, evitando che una successiva fase riparta dal vecchio stato. Le riserve promosse mantengono il proprio contesto originale. Identificativi duplicati e collisioni tra fonti diverse restano problemi globali: non si risolvono eliminando o sovrascrivendo silenziosamente righe. Nessun nuovo agente, stato, verificatore, dipendenza o ciclo.

## Verifiche offline

33 nuove regressioni: Tajani originale; coppie a 25/48/72 ore e oltre limite; origine unica/sindacata/sconosciuta; fonti future; contesto vecchio; ricevute/latest scaduti; hash; tutti i profili; riserve correnti/scadute; recupero prima del writer; mancata provenienza; errori globali. La cattura del writer dimostra il passaggio dei dati, non la qualità generativa o un’approvazione A/B reale.

Suite completa prima: 664 test, 593 passati, 34 falliti, 37 saltati. Dopo: 697 test, 626 passati, gli stessi 34 falliti e 37 saltati. Nessun nuovo nome di fallimento. I fallimenti preesistenti includono anche fixture del runner/recupero storico: non sono dichiarati irrilevanti né corretti incidentalmente. Elenco e log in `.tg-artifacts/source-window-integration-20261108/compatibility-result.json` e `baseline-suite.log`/`final-suite.log`.

Typecheck superato. ESLint sui file modificati: zero errori, un warning preesistente (`TgJob` inutilizzato in `workflow-stop-review.test.ts`). Le regressioni negative che usavano 37–48 ore come scadenza ora usano oltre 72; i replay storici restano identici, ma aspettano il risultato della regola attuale. Non è una nuova approvazione delle vecchie edizioni.

## Limiti

La semantica di pertinenza, indipendenza effettiva e stato corrente resta responsabilità dei giudizi produttivi: il test offline non ne prova l’infallibilità. La finestra più ampia permette notizie meno recenti e richiede ancora una corretta valutazione dello stato corrente. Una riserva storica priva di provenienza o con vecchio giudizio non viene rietichettata corrente; può restare inutilizzabile. Materiale complessivo insufficiente, registro non verificabile, provider/budget e impossibilità di approvare il medesimo hash rimangono cause legittime di arresto.

Nessuna scrittura sui job storici, database o scheduler, nessuna approvazione o pubblicazione. Il confronto privato originale/arricchito prosegue separatamente con candidate congelate, stessi modelli/prompt e consumi precedenti inclusi nei limiti; nuovi riscontri solo dove richiesti dalla freschezza corrente. I vecchi job bloccati rimangono intatti.
