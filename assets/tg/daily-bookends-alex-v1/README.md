# Video di Alex A per il Daily Italia

Il 13 dicembre 2026 l’utente ha scelto la variante A senza barba. Dal
14 dicembre il Daily Italia automatico usa `cdaily-bookends-alex-v1`.
Il file [di configurazione](../../../config/tg/daily-bookends-alex-v1.json)
registra percorsi e impronte SHA-256 dei quattro MP4 senza audio.

| Sequenza | Durata | Fotogrammi a 50 fps | Contenuto |
| --- | ---: | ---: | --- |
| Apertura | 5,92 s | 296 | Saluto di Alex e claim senza durata |
| Chiusura | 7,32 s | 366 | Invito ai commenti con indice verso il basso e rimando al sito |

Il renderer condiviso disegna Alex A con la stessa identità dei servizi,
definita in `src/components/tg/daily-alex-studio-video-identity.ts`.
Ogni sequenza è stata resa in 1920×1080 e 1080×1920. La data apre
la parte dinamica. Le copertine usano i fotogrammi del video montato.

Per entrambe le sequenze il montaggio riusa i [file originali di Alex 2](../daily-bookends-brief-v1/README.md),
inclusi voce, mix, musica, stacco e tempi. Questa revisione cambia solo i
video. Per i montaggi precedenti conservare le sigle della revisione salvata.

Per la verifica locale eseguire `node scripts/tg/check-video-identity.mjs` e
`node --conditions=react-server --import tsx --test tests/tg/reusable-bookends.test.ts`.
