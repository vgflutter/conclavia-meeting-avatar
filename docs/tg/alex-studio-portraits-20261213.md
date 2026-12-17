# Alex in primo piano · 13 dicembre 2026

Il ritratto **Alex A**, scelto il 13 dicembre per il Daily Italia, riprende la luce di Ambra con taglio corto, mandibola definita, viso senza barba, spalle più ampie e cravatta. Il laboratorio lo mostra come **Alex**. La voce resta Alex 2.

## Proposte iniziali

Le due prime proposte grafiche nascono per la ripresa frontale del Daily. Nella versione classica, parte del volto appare grigia nella luce calda dello studio. Il bordo del naso si stacca dalla guancia e lo sguardo risulta poco leggibile alla scala di un telefono.

**Ambra** usa una superficie avorio calda, occhi nocciola, ciocche scolpite e inserti di ottone. La camicia chiara e la pochette conservano la formalità della giacca petrolio.

**Titanio** usa una superficie perlacea, iridi azzurre e giunti sulle guance. I dettagli delle tempie riprendono la luce fredda della calotta e il collo alto in maglia segue la giacca.

## Confronto

Il laboratorio si apre su **Alex Rame**, con la cravatta a righe e la spilla dorata. **Alex Grafite** mostra il collo alto e la spilla argentata del [cast podcast](../podcast/shared-performance-20261213.md). Entrambi usano la sospensione magnetica. Scegli **Seduto · confronto** per vedere le mani sul tavolo.

In `/podcast/tg/avatar`, scegliere **Alex**, **Alex magnetico**, **Alex classico**, **Ambra** o **Titanio**. Fermare il lettore su una parola, cambiare ritratto e confrontare la chiusura della bocca e le palpebre. **Primo piano** mostra il viso e il collo. **Mezzo busto** rende visibili anche i gesti. La sezione delle espressioni permette di provare gli otto mood senza richiedere una nuova voce. La prova spaziale a tre quarti rimane su **Finitura Studio**.

**Alex magnetico** è una variante privata di Alex A. Il motore condiviso sostituisce il collo con un anello sospeso e proietta una luce turchese sul mento e sul colletto. L’anello segue i cenni della testa indipendentemente dall’apertura della bocca. Quando un dito tocca il mento, la levitazione si attenua per preservare il contatto. La scelta nel laboratorio lascia invariati il Daily automatico e le sigle approvate.

Le registrazioni locali in `.local/alex-atelier-20261213/proposte` usano invece la voce del Daily del 13 dicembre. Il confronto affiancato dura 13,86 secondi. Le tre versioni usano la stessa posa su tutti i 693 fotogrammi. Ai bordi dei primi piani, i gesti ampi possono uscire dall’inquadratura. Le prove verticali di 39,16 secondi mostrano il corpo dinamico con la data e due servizi, senza sigle. La tavola delle espressioni isola ogni mood a parità di posa e a bocca chiusa.

## Integrazione

Le varianti usano `RobotPalette.studioPortrait` nel modulo condiviso `@conclavia/avatar-kit/characters/robot`. Il renderer `@conclavia/avatar-kit/formats/tg` offre `studioFraming: 'close-up'` per il primo piano. Nessun cambio ai dati inviati dal modello, ai movimenti programmati, alla voce o al percorso di pubblicazione.

Il [Daily automatico Italia](cdaily-automatic-release.md) del 14 dicembre usa `cdaily-bookends-alex-v1`. Dal 15 dicembre la revisione `cdaily-bookends-alex-rame-v1` applica Rame al ritratto `amber-square` nelle sigle e nei servizi. Le copertine derivano dal video. Le riprese di montaggi precedenti rispettano il ritratto salvato. Ambra, la variante con barba e i confronti tra voci e volti restano prove private.

## Seconda prova di Ambra · viso e mani

Il motore condiviso calcola dalla voce l’apertura delle labbra e la risposta più lenta di guance e zigomi. Quando la bocca si chiude, i denti e la lingua spariscono subito. Il movimento della guancia si esaurisce in modo graduale. I due lati del viso reagiscono separatamente alla posizione degli angoli della bocca. Il profilo delle narici e il riflesso sul labbro inferiore seguono la stessa espressione. Il tempo del lettore governa anche questi dettagli.

Ambra e Titanio mostrano questi movimenti nella ripresa frontale. Sulle mani anatomiche in piedi, la distanza tra le dita determina l’ombra sulle falangi. Il colore segue la finitura del viso e il polsino ha un bordo coordinato. La geometria, i contatti, i gesti e gli otto mood rimangono quelli del motore comune.

La cartella privata `.local/ambra-studio-20261213/proposte` contiene l’estratto verticale `Alex-Ambra.mp4` di 39,16 secondi, la tavola `Espressioni.png` e il confronto `Confronto.mp4`. Il confronto mostra gli ultimi 13,86 secondi dello stesso parlato a 50 fotogrammi al secondo. A 6,38 secondi si vedono bene labbra, zigomi e pollice anche nel fermo immagine `Dettaglio.png`. La traccia audio decodificata coincide campione per campione nelle due versioni. Per il profilo standard, 24 fotogrammi campionati prima e dopo l’intervento coincidono byte per byte. Nessuna nuova sintesi vocale, modifica delle sigle o pubblicazione.
