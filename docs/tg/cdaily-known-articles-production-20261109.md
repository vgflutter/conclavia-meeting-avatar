# Recupero degli articoli noti: attivazione produttiva

Decisione esplicita dell'utente del **9 novembre 2026**, efficace dalla prossima
esecuzione programmata: **10 novembre 2026, 06:45 Europe/Rome (05:45 UTC)**.
Il confronto precedente rimane documentato in
[validazione del componente](cdaily-known-articles-experimental-20261109.md).
Non ripetere quel PoC né altri benchmark come condizione per usare il flusso.

## Percorso attivo

RSS → catalogo → selettore → arricchimento RSS → recupero HTTP limitato degli
articoli associati → ricerca web → corroborazione → writer → A/B sullo stesso
hash → produzione configurata → **revisione manuale prima della pubblicazione**.

`researchAndCorroborateEdition` in `agents.ts`, nella callback `verify` del
recupero della copertura, chiama `retrieveKnownArticles` soltanto per
`italia-events-v3`. Lo fa **dopo** `mergeCoverageCandidates`, che stabilizza gli
ID; non agganciare documenti agli ID temporanei del selettore. Unisce le ricevute
HTTP al dossier prima di `retrieveAuditEvidence` e `corroborateResearch`.
I percorsi legacy non acquisiscono questa chiamata e i job già conservati non
vengono migrati, riselezionati o approvati.

Il componente validato conserva i suoi limiti: due famiglie editoriali per
candidata, sedici URL per invocazione, dodici secondi per documento, due redirect,
2 MB e 20.000 caratteri di passaggi. Non è un crawling del catalogo. Le fonti
sono considerate nell'ordine già stabilito, senza nuovo ranking.
Se il recupero di una pagina fallisce, la ricerca LLM prosegue normalmente;
non ci sono ricerche supplementari, nuovi retry o nuove chiamate LLM.
I giri di copertura e i limiti di tempo/costo/token restano quelli esistenti;
ogni invocazione è identificabile nei log, senza promesse di costo fisso per TG.

Protezione SSRF, DNS pubblico fissato alla connessione, redirect rivalidati,
canonico esatto, date originali, hash e limiti di accesso restano invariati.
Un documento acquisito non è una conferma: A e corroboratore ricevono materiale
datato da verificare. Non rinnova le ricevute live né vale automaticamente come
seconda origine. Restano finestra di 72 ore, indipendenza e pertinenza al medesimo
fatto centrale, cronologia e verifica dello stato corrente.

## Tracciamento della prossima edizione

Nel `selection-trace/` privato del job, gli artefatti `article-acquisition`
conservano orari reali, durata, limiti, ogni tentativo (URL, esito, byte, durata,
ID candidata) e i documenti recuperati con HTML, passaggi, offset e hash.
Il diario `provider-calls.jsonl` contiene già nome, dimensione e hash di questi
artefatti. Un fallimento del salvataggio diagnostico viene segnalato senza
trasformare un risultato editoriale in un retry a pagamento.

Il dossier salvato conserva `acquisition` distinta da `retrieval`; le richieste
di ricerca ricevono `previouslyRetrievedEvidence`. Writer e A ricevono i passaggi
tramite i trasporti già validati; `datedAcquiredArticles` non alimenta
`latestSourceUrls`. Le fonti dei segmenti del copione consentono di risalire ai
documenti citati. **Citare una fonte non dimostra che ogni suo passaggio sia stato
usato:** quantità e qualità delle nuove informazioni vanno valutate confrontando
quei passaggi con il testo finale, senza inventare una metrica semantica automatica.

Il report di consumo esistente registra chiamate, token, cache, correzioni e
tempo complessivo; il diario conserva tutte le revisioni e gli hash A/B.
Le richieste HTTP non sono chiamate LLM e non hanno un addebito provider;
il testo aggiunto aumenta comunque i token delle chiamate successive. Nessuna
prenotazione viene contata come consumo effettivo o azzerata all'integrazione.

## Operatività e rollback

Il LaunchAgent del Mac avvia il worker dal checkout corrente; non serve
riavviare server o installare di nuovo lo scheduler. Nessuna edizione manuale
viene avviata per questa attivazione. Le prove restano offline, con rete e
provider simulati, e non producono approvazioni editoriali reali.

Modelli invariati: Sol low per selettore, arricchimento, writer e B; GPT-5.4 low
per A; mini per ricerca/corroborazione/patch. Non sono modificati prompt, schema
dei modelli, budget, calendario, database o gate media/pubblicazione.

Rollback immediato: rimuovere il blocco `if(eventItalia(product))` di acquisizione
e il relativo import da `agents.ts`. Il componente e il supporto delle ricevute
possono restare installati, così i documenti già conservati rimangono leggibili.
Non cancellare artefatti, non azzerare budget e non migrare job storici. Diff e
verifiche dell'attivazione sono in
`.tg-artifacts/known-article-production-enable-20261109/`.
