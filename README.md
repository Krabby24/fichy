# Fichy · beta privata
Party game multilingue per 2–8 persone. Se non lo sai, inventalo: guadagni le fiches che gli altri puntano sul tuo bluff.

## Fichy Custom · beta privata
Scegli Classic o Custom quando crei la stanza. Per la modalità a tema con IA, consulta [configurazione, limiti e prove](CUSTOM.md). La chiave OpenAI serve soltanto sul server. Le regole di rotazione del catalogo qui sotto descrivono Classic.

## Prova locale indipendente
Node.js 22 o 24 e npm. Dalla radice (dove si trova package.json):
```
npm ci
npm test
npm run staging
```
Il server di prova serve anche il client. Sul PC: http://localhost:3100. Per gli amici apri **sul PC** l'indirizzo LAN indicato (es. http://192.168.1.5:3100), crea la stanza da lì e fai inquadrare il QR a chi è sullo stesso Wi-Fi. Se compare più di un IP, scegli la scheda Wi-Fi. Su HTTP locale la condivisione nativa può non esserci: usa il QR o il codice. Ctrl+C chiude tutte le stanze. Nessuna chiave richiesta.

## Build e pubblicazione
- npm start ricompila e serve dist + Socket.IO su PORT o 3001. GET /health restituisce versione e stanze in memoria. Usare **una replica**. Le stanze scadono dopo 30 minuti di inattività e si perdono al riavvio. Non eseguire deploy a partita in corso.
- Staging pubblico opzionale: servizio distinto collegato al ramo beta, con npm ci e npm start. Non usare l'indirizzo del backend v1. Per un unico dominio non impostare REACT_APP_SERVER_URL né CLIENT_ORIGIN.
- Per Netlify separato costruire con REACT_APP_SERVER_URL=https://dominio-del-backend-beta (senza slash finale) e npm run build; pubblicare dist. Impostare CLIENT_ORIGIN sul server con l'origine HTTPS esatta del frontend (eventuali altre separate da virgola, senza spazi). Il protocollo v2 richiede entrambi i lati: non fare merge con autodeploy del solo backend. Prima verificare su URL isolati, poi spostare il traffico a stanze chiuse. Rollback: ripristinare insieme client e backend v1.
- npm run simulate: strategie sintetiche descritte in scripts/simulate.js, non statistiche di utenti. Test browser facoltativo: con Playwright e Chromium installati eseguire npm run build e node scripts/browser.cjs.

## Regole beta
Sei round (40 s + 30 s). Si parte da 20 e si può puntare tutto anche sulla propria carta o su più risposte. Metà e ALL-IN si riferiscono al saldo ancora disponibile. Si può correggere prima di confermare. Gli all-in sono annunciati solo alla rivelazione. Puntata sulla verità: profitto pari alla posta. Un bluff trasferisce la puntata agli autori diversi dal puntatore; il resto indivisibile viene assegnato a sorte fra gli aventi diritto. Sulle carte del tavolo e sui propri bluff senza altri autori si perde la puntata. A zero si ricevono 3 fiches solo se resta un round. Un assente non crea una carta; dopo 7 s offline non trattiene chi ha finito. Si può riprendere la partita nella stessa scheda. Se l'host si scollega subentra un giocatore connesso.

Il logo torna alla home con conferma a partita in corso. Il tema musicale è attivo di default per chi crea la stanza, con controlli locali separati da quelli degli effetti. Il browser potrebbe richiedere un tocco per avviare il suono. La mascotte è assente in risposta e puntata. Toccando le carte nella home si sospende il movimento.

**Avatar e classifica.** Dalla home puoi scegliere uno degli otto personaggi o lasciare “Casuale”. La preferenza della home rimane nel browser. In ogni stanza il server assegna un avatar libero se non hai scelto o se il preferito è già in uso. Anche chi entra con QR può cambiare personaggio nella sala d’attesa per quel tavolo. L’avatar resta lo stesso durante la partita, alla riconnessione e nella rivincita. Dopo ogni round la posizione personale è calcolata sui saldi aggiornati: a parità di fiches si condivide la posizione (1, 1, 3). L’host prosegue dal pulsante sotto la risposta corretta.

## Contenuti
facts.json: gruppi con riferimento editoriale indicativo, tipo, righe [id, domanda IT, domanda EN, risposta IT, risposta EN, nota IT, nota EN]. I riferimenti sono indici di partenza: prima del lancio verificare singoli fatti, alias, distrattori, difficoltà e traduzioni. La copertura delle equivalenze non è universale. Le scelte di riserva derivano da alternative per categoria e numeri vicini, non da giocatori fittizi. translations.json aggiunge ES, FR, DE e PT-BR agli stessi ID.

**Partite multilingue.** Il selettore personale cambia anche domanda, carte, spiegazione e comandi senza azzerare timer o puntate. Tutti condividono ordine, identificativi delle carte e saldi. I nomi delle città e dei Paesi riconosciuti vengono ricondotti allo stesso testo di riferimento anche quando sono bluff. Nomi di gruppi e nomi inventati non vengono tradotti automaticamente. Risposte numeriche in cifre, con rimozione degli zeri iniziali. Non viene inviata alcuna risposta a un traduttore esterno. Il lessico usa il catalogo, Intl.DisplayNames, esonimi comuni e i nomi delle città di Unicode CLDR 49.1.0 (cityNames.json: IT, EN, ES, FR, DE, PT; licenza in UNICODE-LICENSE.txt).

**Rotazione.** Ogni browser salva fino a 350 codici già dalla comparsa della domanda, anche se si esce prima del risultato. Il server combina gli storici all’ingresso, cerca fatti nuovi per tutti e tiene conto di stanza, categorie, risposte e ultimi 100 fatti sul server. Almeno due domande numeriche per partita, con anni in alternativa alle quantità se esaurite. Quando i fatti nuovi non bastano, si preferiscono quelli già visti da meno giocatori e meno di recente. Lo storico è specifico per browser e origine: usare sempre lo stesso indirizzo, anche nei test in LAN. Nessuna garanzia di unicità dopo cancellazione dati, con altri dispositivi o a catalogo esaurito. Nella stessa partita non si ripete un fatto nemmeno con il cambio a maggioranza.

Entro 10 secondi, prima della prima risposta, la maggioranza assoluta dei connessi può sostituire una domanda una volta per partita. Si riavvia il timer. Una domanda numerica viene sostituita da una numerica.

- In locale, con OPENAI_MODEL e OPENAI_API_KEY impostati solo per il lavoro editoriale, node scripts/editor.js propone un lotto di cinque fatti in sei lingue in candidates.json (consuma API, una chiamata senza ritentativi automatici; un file esistente impedisce altre chiamate). Nessuna richiesta AI durante il gioco.
- Controllare le fonti effettive, rimuovere i fatti duplicati anche semanticamente, verificare lingua, unicità, alternative e varianti. Aggiungere reviewed:true a ciascun candidato accettato. node scripts/editor.js approve integra in approved.json. Archiviare i candidati, eseguire npm test e rivedere il diff prima della pubblicazione.
- Log JSON: room, start, rematch, round, swap, flag, complete. Nessun nome, token o risposta dei giocatori nei log applicativi. Per ogni fatto: presenze, risposte, risposte esatte, bluff distinti, fiches guadagnate dai bluff e durata fase. Segnalazioni manuali dalla rivelazione. Nessuna analisi di ritorno su giorni diversi.

## Prova con gruppi
Provare telefono reale, schermo bloccato, rete interrotta, pareggi, due risposte equivalenti e invito QR. Annotare tempi, segnalazioni e rivincite spontanee. La modalità locale è per gruppi fidati. Prima di aprire al pubblico: collaudo di carico, verifica editoriale, privacy e limiti operativi.

