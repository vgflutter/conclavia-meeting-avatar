# Conclavia Daily — configurazione per il 14 novembre 2026, ore 06:45

Verifica effettiva del produttore alle **00:41 Europe/Zurich**.

- **Attivo:** B rafforzato sul dossier, distinto fra lacune del writer e perdite
  della revisione, con normali recuperi e fallback.
- **Attiva:** gestione delle versioni contrastanti nella corroborazione esistente,
  conservate nelle evidenze e trasmesse ai componenti successivi.
- **Attivo:** editing narrativo con sostituzioni locali delle attribuzioni
  superflue; testo restante, fatti e condizioni conservati.
- Il piano sperimentale del writer resta spento. Modelli, schema, numero di
  chiamate ordinarie e architettura non cambiano.

## Precisione e rilevanza delle differenze numeriche

Un criterio comune ai componenti esistenti distingue il conflitto nei dati dalla
sua rilevanza editoriale. Il writer e il normale recupero possono preferire una
formulazione approssimata fedele a tutte le versioni attendibili e pertinenti
allo stesso indicatore, periodo, popolazione e unità, conservando significato,
ordine di grandezza e confronti essenziali. A/B non devono respingerla soltanto
per la discordanza residua. Non serve raccontare all'ascoltatore una controversia
irrilevante della verifica.

Per **3.778/3.788**, «quasi 3.800 scuole» è una rappresentazione comune ammissibile
quando l'esatta differenza non cambia la notizia. Le due cifre rimangono nel
dossier: l'approssimazione non dichiara risolto il conteggio esatto.

Rimangono obbligatori precisione quando determinante, condizioni, qualifiche
legali, basi di confronto e soglie. Nessuna tolleranza numerica automatica,
media inventata o passaggio fra grandezze diverse. Un valore controverso non può
essere presentato come esatto; una formula generica non può nascondere una
contraddizione sostanziale.

La precisazione riusa la policy di risoluzione dei dettagli nel writer/patch,
il confronto delle evidenze e i controlli A/B. Le cache A/B considerano la nuova
policy. Lo schema e i validatori non vengono allentati. L'editing delle
attribuzioni resta locale: non acquisisce un altro compito di riscrittura.

## Verifiche e sicurezza operativa

- LaunchAgent canonico caricato, Node con `--import tsx` sulla working copy
  `/Users/vins/work/conclavia-meeting-avatar`; codice corrente a ogni esecuzione,
  senza build o riavvio.
- Servizi produttore, tunnel Mongo e awake caricati; database collegato.
- Prossima partenza letta dal produttore: **14 novembre 05:45 UTC = 06:45 locali**.
- **Approvazione media manuale obbligatoria. Autopubblicazione sito e social spenta.**
- 134 test locali: **133 positivi, zero fallimenti, uno opzionale Mongo saltato**.
  Typecheck positivo; lint completo senza errori, con il warning già presente in
  un file non modificato.
- Test sul trasporto della discordanza e accettazione locale di una sintesi
  fedele, oltre alle regressioni su omissioni sostanziali, cache e fallback.
  Il giudizio semantico del nuovo criterio non è stato sottoposto a nuove chiamate
  LLM, come richiesto dall'utente.
- **Zero nuove chiamate private, generazioni o run avviate.** Dodici impronte dei
  file storici tutelati verificate; vecchi job, media, scheduler e configurazione
  operativa invariati. Il diario della precedente prova resta a 13 invii conclusi.

Modifiche mirate in `narrative-policy.ts`, `selection-review.ts`, `script-review.ts`
e `agents.ts`. Evidenze della sola verifica locale:
`.tg-artifacts/editorial-materiality-20261114/result.json`, stato del produttore,
entry LaunchAgent e log dei controlli. La validazione precedente dei tre
interventi rimane documentata nel [rapporto dedicato](cdaily-independent-editorial-20261113.md).
