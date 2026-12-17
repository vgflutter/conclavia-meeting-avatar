# Sigle brevi di Alex · registrazioni e video originali

Dal 14 dicembre 2026 il Daily Italia automatico riusa l’audio e i tempi di
questa cartella con i [video di Alex A](../daily-bookends-alex-v1/README.md).
I quattro video originali rimangono disponibili per la loro revisione.

Questi frammenti appartengono al Daily automatico italiano. La copia e
le durate sono definite in `src/lib/tg/narrative-policy.ts` e
`config/tg/daily-bookends-brief-v1.json`. Le impronte SHA-256 identificano
due PCM di voce mono a 24 kHz, due mix WAV stereo a 48 kHz e quattro MP4
senza audio. Il montaggio usa i clip originali, con audio continuo separato.

* Apertura di 296 fotogrammi. Nuova registrazione una tantum del 13 dicembre,
  81 caratteri, voce Alex 2 - daily e modello ElevenLabs eleven_v4. I tempi
  nativi coprono tutto il parlato. Il pianoforte proviene da
  `../daily-bookends-v1/opening-piano-only.wav`, traccia strumentale ricavata
  dal mix fornito dall'utente. La dissolvenza si conclude prima della data.
* Chiusura di 366 fotogrammi. Prime tre frasi della registrazione del
  6 novembre. Taglio nel silenzio a 7,12 s e coda silenziosa di 0,20 s.
  L'accento dell'indice cade a 3,127 s sul tempo misurato di «commenti».
* Lo studio, il marchio, il font e il personaggio sono quelli di Conclavia
  Daily. Il kit condiviso gestisce postura, mani, sguardo ed espressioni.
  Lo stacco fra notizie resta `news-soft-cue-v1`.

Le ricevute della nuova registrazione e le anteprime restano nella cartella
privata `.local/daily-brief-20261214/`. Non risintetizzare la voce per
rigenerare il video. Per il controllo offline usare
`node --conditions=react-server --import tsx --test tests/tg/reusable-bookends.test.ts`.
