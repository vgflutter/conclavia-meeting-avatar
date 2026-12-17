# Motore podcast — 11 dicembre 2026

Questa revisione migliora il motore usato dalla GUI, senza generare nuovi
dialoghi, voci o video a pagamento e senza riaprire budget o ricevute storiche.
Il codice grafico condiviso rimane nel Kit canonico; player, persistenza e regia
applicativa rimangono nel consumer Meeting.

## Render e attenzione

Il precedente limite RAF azzerava il riferimento a ogni disegno. In una
simulazione numerica di dieci secondi contava 204 disegni a refresh di 60 Hz,
250 a 75 Hz e 246 a 90 Hz, anziché circa 300. Il nuovo `StudioFramePacer` conserva
la scadenza assoluta e la frazione dell'intervallo: nei test produce 300 disegni
agli stessi refresh e a 30/120/144/165 Hz. Sono verifiche della cadenza del
scheduler, non una promessa di prestazioni hardware in ogni condizione.

Lo Stage usa lo stesso clock audio esplicito del consumer; il pacer non inventa
tempo di programma. Un ritardo salta i disegni persi, senza raffiche di recupero.
L'API pubblica è `@conclavia/avatar-kit/studio`, l'implementazione è nella feature
`studio` ed è documentata nel suo manifest.

Con due voci realmente udibili, la camera automatica mostra la loro coppia anche
se il turno indicava ancora un terzo personaggio silenzioso. Gli ascoltatori
seguono prima la voce attiva se udibile, poi un'altra voce con PCM positivo; una
pausa interamente silenziosa conserva il turno. Inquadrature e sguardi espliciti
rimangono autorevoli. Nessuna modifica al permesso di parlare o al labiale.

## Stop e ripresa

Un'interiezione breve può terminare prima della coda della voce precedente. Il
cursore `onHeard` ora avanza soltanto lungo il prefisso di interventi tutti
completamente ascoltati. Fermare in quel momento non salta la coda precedente:
la ripresa usa gli interventi salvati e le cache esistenti. Non è una ripresa
al campione all'interno di una parola e non certifica una nuova idempotenza del
provider TTS.

Le callback audio, i clock, gli handoff e i risultati di generazione di una
sessione fermata non possono più pubblicare nuovi aggiornamenti della sessione.
Il cleanup avviene subito all'abort, una sola volta. Un caricamento vecchio che
ignora il segnale e termina più tardi non ripubblica il cleanup e non azzera una
sessione nuova: il caso è riprodotto con due sessioni e callback condivise.

## Regia e provider

La regia fuori onda usa il `defaultModel` salvato, compresi i selettori espliciti
Claude, e la domanda centrale effettiva. Prima poteva deviare un default Claude
verso Gemini e sostituire la domanda con il solo argomento generale.

JSON non valido da Claude o Gemini viene riconosciuto all'interno
dell'osservazione del provider: l'operazione è registrata come fallita, con
consumi e modello ricevuti ancora disponibili sull'errore, senza retry pagati o
testo parziale utilizzabile. I brevi turni e la sola regia podcast
`conclavia_editorial_review` usano ragionamento `low` sui quattro nuovi selettori
Claude/Gemini espliciti. Il limite della regia resta 2.200 token; alias, altre
operazioni e pipeline Daily conservano le proprie impostazioni.

## Verifiche

Il Kit supera 346 test, typecheck, `check:features` e `check:consumers`.
Il consumer supera 105 test engine/sicurezza/player e 85 test TypeScript podcast;
ESLint mirato e `git diff --check` sono positivi. Log in
`.local/podcast-engine-20261211/{kit-tests,podcast-tests,podcast-ts-tests}.tap`.
Le regressioni usano clock, PCM e provider simulati: nessuna chiamata AI, TTS o
scrittura nel database effettivo. Il Daily, le pubblicazioni, i copioni e i media
già prodotti non sono stati rigenerati.

Chrome headless monta il vero `StudioStage` con React e 600 callback RAF
controllate: 300 disegni, contro 204 della condizione precedente, mantenendo ogni
render sul tempo media esplicito di 12,5 secondi. Il frame verificato mostra la
coppia udibile e il personaggio silenzioso soltanto nell'inserto centrale. Sono
fixture sintetiche senza server applicativo o audio generato; non sono misure di
fps hardware. Ricevuta e schermata ispezionata nel Kit:
`.local/studio-engine-browser-20261211/{verification.private.json,audible-pair.png}`.

Build Meeting e Onboarding positive, entrambe su
`.next-build-podcast-engine-20261211`, con configurazioni ripristinate byte per
byte. Kit prima/dopo identico:
`26c0548b09ac843e43f5e439754a0c5590f8e69b5bcf886c60034e222ce1a2f2`.
Onboarding senza warning; Meeting conserva tre warning di tracing per media Daily
storici mancanti, senza errori di compilazione. Ricevute:
`.local/podcast-engine-20261211/meeting-build-summary.private.json` in Meeting e
`.local/podcast-engine-20261211/build-proof.json` in ciascun consumer. Le build
disabilitano provider e worker e mantengono intatto il server GUI 3107.
