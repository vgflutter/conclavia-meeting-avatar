# Daily 10 dicembre: render ripetuto per un campo non visivo

**OTTIMIZZAZIONE NON IMPLEMENTATA.** Questa nota documenta un caso verificato in sola lettura. Il recupero automatico ha completato Daily ed estratti; non sono stati modificati job, ricevute, media, budget o codice produttivo per questa analisi.

## Causa verificata

Nel job `daily-20261210-cdeb98` la correzione ha sostituito soltanto `cards[5].change`: da «Le inondazioni aggravano la difficoltà di procurarsi acqua potabile.» a «Agli allagamenti si aggiunge la scarsità di acqua potabile.».

`editionManifest` in [media.ts](../../src/lib/tg/media.ts) trasferisce quel testo in `stories[].changedSinceYesterday`. Il profilo quotidiano `cdaily-combined-adaptive-v1`, attraverso [daily-render-sequence.ts](../../src/lib/tg/daily-render-sequence.ts) e [daily-render-direction.ts](../../src/lib/tg/daily-render-direction.ts), non consuma questo campo. Usa invece parlato e direzione dei cue, titoli, categoria, contesto e attribuzioni ricavate dai publisher, con i tempi misurati e gli asset dello studio.

[pipeline.ts](../../src/lib/tg/pipeline.ts) invalida comunque il manifest se cambia `cards.context` **o** `cards.change`. Il riuso del pacchetto precedente è limitato alla correzione della sola descrizione; in questo caso sono quindi stati rigenerati entrambi i master, per circa sedici minuti complessivi.

La prova sui due manifest reali ha prodotto una sequenza Combinata identica, SHA-256 `c1c4c453dc995029c98eac3c0f741f538ff7d27875713eea3a14530b99adf4db`, e un WebVTT atteso identico. Ripristinando soltanto `cards.change` nel nuovo copione si recupera esattamente il digest originale `401c720350c608172cf0fa4ff3996b8bb152dc809e6ada4319d3eda9d2037790`: il resto del copione è invariato secondo il suo contratto di hash.

## Identità dei file

Verifica diretta di byte e SHA-256 fra l’archivio privato `release-recovery/b34a19aaa95e288559fbce10198a98021e2f79e1975d5c649b1d95e689bc3e79` e i file rigenerati:

| File | Byte, identici prima e dopo | SHA-256, identico prima e dopo |
| --- | ---: | --- |
| `landscape.mp4` | 58.208.184 | `cf38d967647b3fafc2d933f3919bdedd7e246ebf72317da68ac33f50831ff481` |
| `portrait.mp4` | 65.059.526 | `78c81530535d30f2fdbd3370dc6e75b4fe1b752d317026dbc6a5039bcebacf92` |
| `audio.mp3` | 7.407.884 | `fd725653810461e87cad95759023b983ef49e9fc5541144bbd78b3b5970d2a70` |
| `captions.vtt` | 9.668 | `77af0231412ce67b3930f94d81f34dd2de60a8cf4869b963b922e76e15b3ec6d` |

Il manifest è cambiato correttamente: **802.929 → 802.920 byte**; SHA-256 originale `e399db81ad3c37f1f15efa681a881fc95844dc02f2bb2d6d7f1fe3960c7e1bc3`, aggiornato `c2cbb2cc7dcf25fea5488038239bfae5537c9d0dfa27bdedaeaf1f10197aeafa`.

## Eventuale intervento futuro, circoscritto

Ammettere soltanto una correzione del campo `change`, dimostrando il digest del copione originale dopo il ripristino di quel campo. Conservare identici tutti gli input visivi, il parlato, i titoli, le fonti, il clock, la voce e la sequenza Combinata. Verificare i quattro file reali prima del riuso, aggiornare `manifest.json` e registrare separatamente digest precedente e aggiornato: il riuso non è un nuovo rendering. Restano necessari A/B sul testo corretto, controllo finale sul nuovo pacchetto e attualità al rilascio. Qualunque mancata corrispondenza deve seguire il percorso ordinario.

**Limite di provenienza:** l’attuale `render-profile.json` identifica profilo, manifest e parole misurate, ma non registra il fingerprint del bundle e degli asset grafici effettivamente usati. Non basta quindi a provare equivalenza dopo modifiche del renderer. Inoltre la cache di `worker.render` riusa file integri sul digest del manifest senza quel confronto: una futura soluzione deve essere coerente anche con quel percorso e con il verificatore finale. Per mantenere semplice il sistema, questo giro si ferma alla diagnosi documentata, senza nuova porta, fingerprint, cache o opzione.
