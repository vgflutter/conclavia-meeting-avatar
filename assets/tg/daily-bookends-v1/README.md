# Daily — sigle riutilizzabili v1

Audio e video dell’apertura e della chiusura approvati dall’utente il 6 novembre 2026. Alex 2 / eleven_v4; pianoforte fornito dall’utente, volume approvato +1,5 dB. Nessuna nuova sintesi per creare questi asset.

Le impronte, i tempi nativi e lo score sono in `config/tg/daily-bookends-v1.json`. I PCM vocali sono separati dal mix, per mantenere il labiale indipendente dalla musica. La sorgente strumentale `opening-piano-only.wav` è recuperata dal mix approvato sottraendo la voce originale invariata sullo stesso clock stereo 48 kHz: la produzione non dipende da file mobili nei Downloads o sul Desktop.

**Stacco scelto e approvato all’ascolto il 10 novembre 2026:** `news-soft-cue-v1.wav`, tono caldo originale di 0,46 s creato localmente, PCM stereo 48 kHz/24 bit. Il file è già al livello approvato: guadagno di riproduzione **1**, senza la precedente attenuazione 0,42 del pianoforte. Provenienza, ricetta, impronte e conferma «perfetto aggiorna la doc» sono in `news-soft-cue-v1.source.json`. Conservare il file esatto.

Bilanciamento approvato: circa 0,10 s dopo la fine acustica della voce, suono da solo per 0,46 s, circa 0,54 s prima del nuovo parlato. Nessuna sovrapposizione; preservare tutto il PCM vocale. L’asset e il raccordo pilota sono approvati; il loro archivio non installa il suono nel percorso ordinario o nei master completi. [Specifica corrente e campione](../../../docs/tg/cdaily-voice-direction.md#suono-e-bilanciamento-rivisti--10-novembre-2026).

**Prova sonora respinta all’ascolto il 10 novembre 2026:** `news-piano-break.wav` contiene due secondi di solo pianoforte, ricavati da `opening-piano-only.wav` a partire da 0,12 s, con attacco di 15 ms, rilascio di 250 ms e picco 0,50; nella prova il mixer usa guadagno 0,42. Provenienza, ricostruzione e impronte restano in `news-piano-break.source.json`. I file storici `piano-bed.wav`, `news-sting.wav`, `news-sting-audible.wav` e `news-theme-sting.wav` contengono anche la voce dell’apertura e non vanno usati come sorgenti di sola musica.

Stato tecnico del recupero precedente all’approvazione del nuovo suono: il percorso ordinario conserva il take continuo originale fra notizie, senza silenzi o stacchi musicali aggiunti nel corpo (`stingStarts: []`). Il controllo delle sole finestre delle parole non garantiva la continuità di respiri e rilasci. Asset e funzioni delle prove precedenti restano archiviati per riprodurre i montaggi storici: [cronologia del recupero](../../../docs/tg/cdaily-voice-direction.md#ripristino-della-continuita-dopo-il-rifiuto-dascolto--10-novembre-2026).

Gli asset sono parte del prodotto, non una pubblicazione di una puntata. Conservare le registrazioni originali e le rispettive ricevute nella directory privata `.tg-artifacts/daily-bookends-20261106/`.

I quattro frammenti MP4 di produzione contengono soltanto video H.264. Il parlato/mix resta nei file audio separati: evita che il priming AAC sposti di circa un fotogramma il video nel concatenamento. I master di anteprima originali, con audio, rimangono nella directory privata. Nessuna ricodifica dei fotogrammi delle sigle durante il montaggio di una puntata.
