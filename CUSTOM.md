# Fichy Custom · beta privata

**Prova** (Node 22 o 24, dalla radice). Installare con `npm ci`, eseguire `npm test`. La beta serve client e Socket.IO sulla stessa origine. In una shell con Railway CLI autenticata all'account del progetto:

```powershell
railway run --project <ID-PROGETTO> --environment production --service web --no-local npm run staging
```

Per una chiave già disponibile come variabile d'ambiente server `OPENAI_API_KEY` basta `npm run staging`. Non usare variabili REACT_APP_ per la chiave. Non incollarla nel client o nel repository. Se il server non trova la chiave, Classic resta giocabile e Custom può usare solo eventuali mazzi già disponibili in archivio. Il comando Railway esegue il gioco sul PC con le variabili del servizio, non fa un deploy.

Aprire dal PC l'indirizzo LAN Wi-Fi indicato sulla porta 3100. Crea stanza → Custom → scrivi il tema, scegli Appassionati o Esperti → Entra al tavolo. I link con theme e level precompilano la creazione, non avviano chiamate. Il QR in sala apre la stanza esistente. Quando il mazzo è pronto servono almeno due giocatori per iniziare. Per una rivincita Custom si torna in sala con lo stesso tema. Cambiare in Classic durante l’attesa interrompe il processo locale: il lavoro già inviato può essere fatturato.

## Generazione e controlli

- Il backend riceve solo il tema e il livello come parametri Custom. Nel flusso AI non invia nickname, codici stanza, storico dei partecipanti, risposte libere o puntate. Il tema viene inviato per la moderazione e la classificazione; usare solo argomenti pubblici, senza dati personali. Le domande generate sono oggetto di ricerche web. Valutare l’informativa sui servizi esterni prima del lancio.
- Modello di default gpt-5.4-mini, sostituibile con FICHY_MODEL solo con un modello compatibile con Responses, web_search e output strutturati. Servono credito e autorizzazioni per il modello, ricerca e omni-moderation-latest. Richieste con store:false e senza retry automatici. Nessun accesso del modello a comandi, filesystem, stato o funzioni del gioco.
- Si chiedono fino a 16 candidati. La ricerca riceve solo le domande, senza soluzioni. Si accettano solo righe con citazioni HTTPS annotate dal servizio. Una revisione automatica confronta le evidenze con risposte e alternative e richiede almeno 85/100. Il server non scarica gli URL. I link sono visibili alla rivelazione. Identificatori e punteggi prodotti dal modello non garantiscono esattezza: controllare sulle fonti, provare le due difficoltà con appassionati reali e usare Segnala domanda. Le segnalazioni tolgono l’elemento dall’archivio per gli utilizzi futuri, senza annullare tavoli già preparati.
- Inglese e cinque localizzazioni: selezione dopo validazione di testo, risposte e alternative. Per nomi invarianti e numeri viene imposto lo stesso valore. Il riconoscimento dei bluff copre risposte, alternative allineate e dizionari locali disponibili, non la traduzione universale di qualunque testo libero.
- Si selezionano 4 numeriche e 4 testuali con sottotemi distinti, al massimo due anni, evitando i fatti già visti dal gruppo. Una per tipo resta di riserva per il voto di sostituzione. All'avvio la selezione si ripete considerando gli ultimi arrivati. La cronologia dipende dal dispositivo e dagli identificatori dei fatti: le parafrasi possono sfuggire ai controlli. Nessuna promozione automatica nel catalogo Classic.

## Limiti e conservazione

Una sola replica, come Classic. Default: 2 generazioni contemporanee, 3 tentativi per preparazione, 120 s complessivi, FICHY_DAILY_JOBS=20 generazioni nuove al giorno UTC per archivio, FICHY_HOURLY_JOBS=5 per indirizzo di connessione ogni ora in memoria. Sotto proxy più persone possono condividere il limite; non vengono accettati IP dichiarati dal client. Impostare 0 per fermare nuove generazioni. Si prenota un tentativo anche in caso di rifiuto. Sono limiti alle richieste di mazzi, non soglie in euro. Un mazzo può richiedere più chiamate (fino a 4 richieste di ricerca con 5 utilizzi dello strumento ciascuna, oltre a generazione, traduzioni e controlli). Verificare l’utilizzo sul progetto OpenAI durante il pilota.

Archivio separato per tema e livello, fino a 40 combinazioni e 40 domande per combinazione. Scadenza logica dopo 30 giorni, pulizia al salvataggio successivo. Il file custom-v1.json contiene titoli normalizzati, domande, soluzioni, fonti e contatore giornaliero. Non pubblicarlo. Default .fichy-data/ fuori da dist; su Railway montare un volume privato e impostare FICHY_DATA_DIR sul punto di mount per non perdere archivio e quota ai redeploy. Non condividere il file fra più processi. Log evento custom: livello, stato, fase eventualmente fallita e durata, senza input o dettagli dell'API.

## Controlli riproducibili

- npm test: test Node, inclusa simulazione del trasporto HTTP dell'SDK OpenAI. Nessun addebito.
- Con Playwright e Chromium installati: npm run build, poi node scripts/browser.cjs e node scripts/custom-browser.cjs. Il secondo usa dati sintetici e verifica anche attesa, cambio domanda, multilingua, rivincita e recupero Classic.
- Prova reale prima del rilascio: verificare accesso al modello, durata e costo di due stanze, difficoltà e fonti di ogni risposta, cambio di lingua, ospite da QR e rivincita. Un esito customQuality significa che non è stato possibile costruire un mazzo conforme. Non abbassare la soglia per mascherare errori di verifica.

