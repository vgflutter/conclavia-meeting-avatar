# Conclavia Podcast: proposta e PoC del 10 dicembre 2026

Le due prove registrate, le relative trascrizioni e i dossier completi rimangono sul Mac di produzione. Un clone nuovo usa i testi sintetici di `src/lib/podcast/pilot-lines/index.ts`. Quando presente, il file locale escluso da Git `src/lib/podcast/pilot-lines.ts` ha precedenza durante la riproduzione del pilota. I campioni sintetici non sono una puntata da pubblicare.

La proposta è **Salotto**: una conversazione illustrata fra tre identità riconoscibili, con domande brevi, risposte rivolte a qualcuno e reazioni visibili di chi ascolta. Il primo episodio proposto è **Bitcoin: cosa compri davvero?**. Alex tiene il filo, Lia argomenta l'utilità tecnica e Nico verifica conseguenze e rischi. Il finale può conservare un dissenso preciso.

**Lavorazione successiva del 10 dicembre:** disponibile una prima puntata montata di 2:54 (solo sul Mac, `bitcoin-episode-01-20261210.md`), generata dal motore e distinta dal pilota. Contiene 14 interventi, le tre voci, master e teaser verticale verificati. Il pacchetto è ancora locale e da approvare per la pubblicazione.

La prova montata dura **74,660 secondi** e contiene dodici interventi, tre voci distinte, audio, labiale derivato dal PCM, sottotitoli e regia. Serve a valutare il prodotto; la conversazione dimostrativa preparata non viene presentata come una sessione generata autonomamente dal vivo. Il motore recuperato di dialogo, già separato dalla grafica, gestisce interlocutori, prospettive private, destinatari, domande aperte e memoria.

## Cosa aprire

- Studio interattivo locale: `http://localhost:3107/podcast/lab`.
- Prima puntata predisposta nel normale editor: `/podcast/new?template=bitcoin`. Aprirla non salva né avvia generazioni.
- [Video completo del pilota](../../public/podcast/pilot-bitcoin/conclavia-bitcoin-salon.mp4).
- [Prova verticale con le prime tre voci](../../public/podcast/pilot-bitcoin/conclavia-bitcoin-salon-portrait-preview.mp4).
- Dossier e scaletta della puntata completa (solo sul Mac, `bitcoin-first-episode.md`).
- [Esportazione, ricevute e confronto LiveAvatar](export-poc.md).

## Strade confrontate

| Direzione | Risultato | Decisione |
| --- | --- | --- |
| Salotto | Ambiente caldo, tre adulti illustrati distinti, tavolo e microfoni, primi piani e reazioni. | Proposta principale per il podcast. |
| Editoriale | Ritratti e composizione chiara, fondo carta, più spazio alla spiegazione. | Alternativa utile anche per contenuti informativi. |
| Segnale | Personaggi dichiaratamente sintetici e gerarchia grafica digitale. | Esperimento confrontabile nello studio; meno accogliente per questa prima conversazione. |

Le tre direzioni sono renderer effettivi: il selettore dello studio riproduce lo stesso audio e lo stesso dialogo. Non sono semplici immagini di presentazione. Le prime prove con tre teste sfaccettate del rig sono state scartate perché rigide e troppo simili. La successiva versione illustrata riusa i disegni originali senza duplicarne l'implementazione. Le iterazioni successive hanno corretto primi piani troppo aggressivi, testo lungo nei titoli, tagli di camera dentro una stessa risposta e lampi del totale nelle pause.

Sul telefono il programma passa a una composizione verticale: chi parla occupa il ritratto principale, gli altri due restano nelle reazioni. La trascrizione testuale completa rimane disponibile. Le parole a schermo seguono i tempi della registrazione, mentre la forma della bocca resta una stima dichiarata basata su testo, parole misurate e PCM.

## Recupero concreto

Il progetto sul ramo `feat/podcast-studio` contiene già libreria, editor, regia e motore di conversazione. Il nuovo modulo condiviso vive nel Kit, `src/features/studio`, con ingressi `@conclavia/avatar-kit/studio`, `/studio/react` e `/studio/contracts`. Riceve identità, voce, intenzione e clock dall'applicazione; non contiene provider, database o politiche editoriali.

La GUI precedente ora usa il nuovo palco per tre AI senza ospite, con il vero terzo indice e il suo clock PCM. Le configurazioni a due AI o con ospite conservano il percorso precedente. L'export dimostrativo nuovo produce effettivo audio e video; la vecchia registrazione grafica silenziosa non viene spacciata per una registrazione completa.

Il primo provider vocale ha restituito un problema di credenziale. La produzione del pilota ha proseguito con ElevenLabs già configurato, tre voci dell'account e ricevute conservate. Totale: dodici tentativi di sintesi compreso quello Inworld incerto, 1.574 caratteri inviati e 657 crediti ElevenLabs confermati. Nessun reinvio automatico o nuova clonazione. Il preset dell'editor è una preparazione editoriale: i suoi selettori Inworld ereditati non certificano una connessione vocale live funzionante. Per questa proposta la strada verificata è il montaggio con la voce ElevenLabs registrata.

LiveAvatar resta una possibile strada per un volto più realistico e una distribuzione in diretta. Non è stato riattivato o collaudato con tre sessioni. Per la prima pubblicazione montata scegliamo la superficie che controlliamo già: camera, testo, audio, identità e file finali verificabili. Il confronto documentato riguarda le capacità ufficiali, non una promessa di qualità percettiva non provata.

## Verso la prima puntata entro il 12 dicembre

La scaletta da dieci minuti e le tre personalità sono già predisposte. La lavorazione della puntata completa deve produrre una vera sessione del motore, poi confrontare il dialogo con le fonti, eliminare ripetizioni e conservare obiezioni e qualificazioni. Seguono montaggio delle tre voci, rendering, controllo del video intero, copertina e approvazione editoriale del pacchetto. Il pilota non costituisce l'approvazione o la pubblicazione di quella puntata.

Le quotazioni e le previsioni non servono alla promessa scelta. Eventuali notizie di sicurezza devono essere aggiornate prima della pubblicazione. Durata, cast e ritmo restano scelte editoriali: nessun riempitivo è necessario per raggiungere dieci minuti.

## Riutilizzo per il Daily

Il modulo grafico supporta anche un solo personaggio e formati orizzontali e verticali. Esiste una prova visiva con un singolo presentatore; il produttore Daily non è stato convertito. Un'adozione richiede prima un campione con l'audio e i sottotitoli ufficiali, una verifica della leggibilità e la misura dei tempi di rendering. Il nuovo podcast non diventa una dipendenza della run quotidiana.

## Verifiche

Sono verificati voci distinte, confini misurati, file decodificabili, sottotitoli, identità dei file, audio del video senza spostamento di campioni, ripresa senza nuove chiamate e controllo reale nel browser. Le prove private sono in `.local/podcast-poc/20261210`; il confronto grafico e la build Onboarding sono in Kit `.local/studio-audit-20261210`. I test sintetici non usano provider pagati o dati cliente. Non sono stati avviati invii social, upload Spotify o pubblicazioni esterne.
