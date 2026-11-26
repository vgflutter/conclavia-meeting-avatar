# Avvio Mac alle 06:45 dal 28 ottobre 2026

Decisione dell'utente applicata la sera del 27 ottobre 2026. Modifica limitata all'orario di produzione, alle relative aspettative nei test e alla documentazione del calendario.

| Impostazione | Prima | Dopo |
| --- | --- | --- |
| Avvio quotidiano | 07:30 | **06:45** |
| Fuso IANA | Europe/Rome | Europe/Rome |
| Uscita prevista / Work | 08:15 | 08:15 |
| Chiusura finestra | 08:45 | 08:45 |
| Modalità | full | full |
| Approvazione testo | manual | manual |

## Persistenza e servizio effettivo

Aggiornato soltanto `product.productionTime` in `config/tg/daily-agent.json`; applicato al backend esistente con `npm run daily:agent -- configure`, che conserva il controllo di revisione concorrente. Il confronto prima/dopo del prodotto salvato conferma che tutti gli altri campi sono identici.

`launchctl print gui/501/me.conclavia.daily-production` conferma il LaunchAgent caricato, con entrypoint `scripts/tg/mac-agent.mjs tick`, `run interval = 60 seconds`, `RunAtLoad` e ultimo exit code 0. Il servizio è normalmente inattivo tra due controlli. Il collegamento persistente in `~/Library/LaunchAgents` punta al plist gestito nel repository. Anche i servizi Mongo e awake risultano caricati.

Il plist non incorpora l'ora quotidiana: il processo legge dal backend il calendario `Europe/Rome` a ogni controllo. Non è necessario riscriverlo o riavviarlo per applicare le 06:45, né aggiungere un timer separato. Non sono stati eseguiti `tick`, `run`, `commission`, reinstallazioni o kickstart manuali durante l'intervento. La ricevuta originale `mac-installation.json` descrive l'installazione del 25 ottobre: il suo vecchio orario non è una schedulazione attiva.

**Prossima apertura della finestra applicativa verificata: 28 ottobre 2026, 06:45 Europe/Rome, `2026-10-28T05:45:00.000Z`.** Launchd espone l'intervallo di 60 secondi, non un appuntamento assoluto alle 06:45; il lavoro viene rilevato dal primo controllo utile da quell'ora, normalmente entro un minuto. La conferma deriva congiuntamente dallo stato effettivo launchd e dal calendario persistente letto tramite `daily:mac status`.

Registrazione persistente al login verificata, senza simulare un riavvio. Dopo un riavvio resta necessario l'accesso dell'utente, in particolare con FileVault; il Mac deve essere acceso, alimentato e con rete/database disponibili.

## Assenza di duplicazioni e protezioni

- Inventario di LaunchAgents utente, LaunchAgents e LaunchDaemons di sistema: un solo servizio Daily di produzione; gli altri due gestiscono esclusivamente tunnel e alimentazione. Nessun calendario alle 07:30 nei servizi Daily registrati.
- Elenco effettivo launchd: un solo `me.conclavia.daily-production`, non disabilitato. Nessuna crontab utente installata.
- Nessun job Italia del 28 ottobre già presente nel database: nessuno snapshot futuro mantiene il vecchio orario.
- Edizione corrente del 27 e ricevuta dell'ultima produzione identiche prima/dopo, ancora `editorial_ready` con revisione manuale. Nessun job è stato avviato dall'intervento.
- Lock locale, coda unica per data, lease, contatori, A/B e gate di testo/media/pubblicazione non modificati. Nessuna modifica a raccolta, selezione, writer, Alex 2 o rendering.

## Verifiche offline

Comando: `node --conditions=react-server --import tsx --test tests/tg/agent-schedule.test.ts tests/tg/schedule.test.ts` — **10 test superati**. Aggiornate esclusivamente le aspettative temporali del test che legge la configurazione corrente.

Verifica aggiuntiva con le funzioni di calendario esistenti, senza job o provider:

| Data | Ora locale Roma | UTC |
| --- | --- | --- |
| 28 ottobre 2026 | 06:45 | 05:45 |
| 27 marzo 2027 | 06:45 | 05:45 |
| 28 marzo 2027 | 06:45 | 04:45 |
| 30 ottobre 2027 | 06:45 | 04:45 |
| 31 ottobre 2027 | 06:45 | 05:45 |

Il 28 ottobre alle 06:44:59 locali la decisione è non dovuta, alle 06:45 è dovuta. Nessun offset UTC fisso aggiunto. Un primo comando diagnostico offline ha avuto un errore di import ESM/CommonJS; ripetuto con il loader CommonJS del progetto, tutti i controlli hanno superato gli assert. Nessun provider coinvolto.

Ricevute private prima/dopo, stato launchd e verifiche di calendario conservati in `.daily-agent/schedule-0645-20261028/`. Nessuna chiamata ai provider, consumo di crediti, audio, video o pubblicazione effettuata. Non è stata simulata una produzione completa.
