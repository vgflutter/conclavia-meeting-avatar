# Fatto centrale e dettagli accessori — verifica dell’8 novembre 2026

## Esito

Non è emerso un difetto applicativo che giustifichi una modifica produttiva a
`sourceReviewContract` o `applySourceEditorReview`. Il percorso esistente accetta
già un’ammissione limitata al fatto centrale, conservando la limitazione esatta
per writer, A e patch. Non è corretto trasformare un giudizio `sources` in
`admit` interpretando la motivazione o il solo `coreSupported`.

## Caso originale

Job: `6af00c6d3a80c1de325ac3c4`.
Candidata: `c_35b4a918215825965e313140`, importanza 96.

- Il selettore propone raid e limiti tedeschi alle forniture Patriot; la sua
  motivazione distingue esplicitamente il contesto Patriot dalla conferma dei raid.
- Il giudizio conservato ha `coreSupported: true`, `coherentSources: false` e
  `decisionReason: corroboration`: è l’esito negativo del modello, non un
  `admit` respinto successivamente per la presenza di un dettaglio accessorio.
- In `sourceReviewContract`, `coreSupported` è una compatibilità derivata da
  `decision !== unsupported`. Un `sources` lo mantiene vero: non certifica da solo
  il fatto centrale. `applySourceEditorReview` richiede anche fonti coerenti.
- Rai riporta nuovi raid e un morto nell’aggiornamento dell’8 novembre; Euronews
  riporta attacchi del 7 novembre e cinque feriti. I passaggi conservati non
  stabiliscono inequivocabilmente che si tratti dello stesso episodio. Non è lecito
  sommare i due bilanci o dichiarare automaticamente due conferme del raid dell’8.
- Il Fatto e il manifesto riprendono l’intervista di Pistorius: due testate non
  dimostrano due origini indipendenti per la medesima dichiarazione originaria.

La frase «la parte sui raid è corroborata» nella motivazione non basta a
sostituire una decisione positiva circoscritta con riferimenti pertinenti.
L’esclusione potrebbe essere semanticamente troppo ampia, ma gli artefatti non
dimostrano una correzione deterministica sicura. L’inclusione automatica sarebbe
un indebolimento della corroborazione.

## Contratto già funzionante

Un `admit` con limitazione in `reason` conserva punteggio, riferimenti e proposte:
`writingEvidence` distingue `proposedFacts` da `corroboration.reason`;
`judgeEdition` invia la stessa limitazione in `corroboratedSources`, separatamente
da `reviewEvidence`; `patchEdition` riutilizza `writingEvidence`, senza perdere la
limitazione né ricertificare le proposte. Non sono introdotti nuovi campi o fasi.

## Regressioni e limiti

`tests/tg/fixtures/central-development-real-20261108.json` contiene proposte,
passaggi, date e giudizi normalizzati copiati dagli artefatti originali, con hash
dei file di provenienza. Non è una risposta grezza inventata del provider.

Sei regressioni nuove verificano: esclusione originale locale; cronologie distinte
visibili al modello; ammissione limitata nel ramo esistente; fatto centrale non
verificabile; origine unica/date scadute o future/riferimenti sconosciuti;
trasporto della limitazione nella richiesta patch effettiva. Il caso positivo
limitato è dichiaratamente un test controllato dell’adapter, non una nuova
corroborazione semantica delle notizie storiche. La cattura patch restituisce
deliberatamente un output incompleto e non applica né approva alcun testo.

Nessuna condizione produttiva aggiunta o eliminata, nessuna API a pagamento,
nessuna modifica al job originale. La capacità semantica del corroboratore di
circoscrivere correttamente il fatto centrale resta da osservare nella run reale.
