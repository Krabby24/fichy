# Fichy Custom · beta privata

**Prova** (Node 22 o 24, dalla radice). Installare con `npm ci`, eseguire `npm test`. La beta serve client e Socket.IO sulla stessa origine. In una shell con Railway CLI autenticata all'account del progetto:

```powershell
railway run --project <ID-PROGETTO> --environment production --service web --no-local npm run staging
```

Per una chiave già disponibile come variabile d'ambiente server `OPENAI_API_KEY` basta `npm run staging`. Non usare variabili REACT_APP_ per la chiave. Non incollarla nel client o nel repository. Se il server non trova la chiave, Classic resta giocabile e Custom può usare i mazzi inclusi o in archivio. Il comando Railway esegue il gioco sul PC con le variabili del servizio, non fa un deploy.

Aprire dal PC l'indirizzo LAN Wi-Fi indicato sulla porta 3100. Crea stanza → Custom → scrivi il tema, scegli Appassionati o Esperti → Entra al tavolo. I link con theme e level precompilano la creazione, non avviano chiamate. Il QR in sala apre la stanza esistente. Quando il mazzo è pronto servono almeno due giocatori per iniziare. Per una rivincita Custom si torna in sala con lo stesso tema. Cambiare in Classic durante l’attesa interrompe il processo locale: il lavoro già inviato può essere fatturato.

## Generazione e controlli

- Per un test senza spese: impostare `$env:FICHY_DAILY_JOBS = "0"` in PowerShell e avviare `npm run staging`. Provare **Harry Potter** e **Disney**: otto carte locali con fonti per ciascuna difficoltà, disponibili senza chiave. Non sono un test dell’IA. Per riabilitare la generazione aprire un nuovo terminale o ripristinare il limite precedente.
- Ogni preparazione controlla prima le carte locali e l’archivio per tema e livello. Per un tema assente, la creazione della stanza può avviare una generazione. Se è rimasto un mazzo insufficiente, se entra un ospite con storico o in rivincita, nessun invio automatico: l’host può scegliere **Genera con l’IA** oppure Classic. Non ci sono retry interni. Il tasto di generazione può avviare un nuovo tentativo fatturato, anche se il primo è fallito.
- Un tentativo invia il titolo alla moderazione, poi al massimo **una** richiesta a Responses, quindi modera titolo localizzato e carte prima di salvarli. Default `gpt-6-luna`, ragionamento low, output massimo 6.500 token, store:false. Nessuna ricerca web o altro strumento. Una variabile server `FICHY_MODEL` già impostata prevale sul default: controllare prezzo e compatibilità (Responses, schema rigoroso, reasoning low) prima di usarla. Se il modello non è disponibile non si prova automaticamente un modello diverso. [Listino](https://developers.openai.com/api/docs/pricing) · [Moderazione](https://developers.openai.com/api/docs/guides/moderation).
- Per controllare una generazione nel terminale, cercare l'evento JSON `custom`: requests è il numero di invii a Responses, origin indica il percorso, input/output sono i token restituiti dall'API se disponibili. Stima standard in USD = (input × prezzo input per milione + output × prezzo output per milione) / 1.000.000. Non sostituisce la fattura: un timeout, un abbandono o una preparazione annullata possono costare anche senza contatori finali. candidates, valid, accepted e pool distinguono carte ricevute, valide, moderate e disponibili. failedStage, issue e http aiutano a riconoscere interruzioni ed errori del servizio.
- L’IA riceve il tema, istruzioni sul livello e fino a 16 domande precedenti dello stesso archivio come esclusioni. Non riceve nomi dei giocatori, ID stanza, cronologie individuali, puntate o bluff. Usare argomenti pubblici, senza dati personali.
- Si chiedono dieci candidati bilanciati in sei lingue. Si verificano formato, coerenza di numeri e alternative, anticipazioni della risposta e duplicati. Carte valide di una generazione insufficiente rimangono in archivio. **Il modello può sbagliare**: nessun controllo fattuale esterno sulle nuove domande IA. La schermata mostra la fonte per i mazzi locali e le vecchie carte con fonte, altrimenti segnala la provenienza IA. Le segnalazioni escludono l’ID dalle prossime preparazioni (ultimi 1.600 ID), senza cambiare partite in corso.
- Servono 3 numeriche e 3 testuali. Si privilegiano sottotemi distinti e al massimo due anni. Una riserva per tipo, se disponibile, permette il voto. I fatti già visti sul dispositivo o nella stanza vengono esclusi per ID: parafrasi con ID diversi possono sfuggire. Il riconoscimento multilingue dei bluff usa alternative allineate e dizionari locali, non una traduzione generale.

## Limiti e conservazione

Una replica, 2 generazioni simultanee, una per combinazione tema/livello alla volta, 3 tentativi per preparazione, 120 s complessivi, FICHY_DAILY_JOBS=20 nuove generazioni al giorno UTC per archivio, FICHY_HOURLY_JOBS=5 per indirizzo di connessione ogni ora in memoria. Sotto proxy più persone possono condividere il limite. Un tentativo si prenota anche in caso di rifiuto. Sono limiti alle richieste, non soglie in euro.

Archivio per tema e livello: fino a 40 combinazioni e 40 domande generate per combinazione. Scadenza logica dopo 30 giorni, pulizia al salvataggio successivo. Il file privato .fichy-data/custom-v1.json contiene titoli, domande, soluzioni, eventuali fonti, segnalazioni e contatore giornaliero. Su Railway montare un volume privato e impostare FICHY_DATA_DIR sul punto di mount per non perdere archivio e quota ai redeploy. Non condividere il file fra più processi.

## Controlli riproducibili

- npm test: partite Socket.IO con mazzi locali e simulazione del trasporto HTTP dell’SDK OpenAI. Nessun addebito.
- Con Playwright e Chromium installati: npm run build, poi node scripts/browser.cjs e node scripts/custom-browser.cjs. Il secondo usa dati sintetici per attesa, cambio domanda, multilingua, rivincita e recupero Classic.
- Prima del rilascio, provare un tema non incluso con una sola generazione abilitata. Verificare modello effettivo, tempi, costo e accuratezza delle risposte. Ricreare la stanza su dispositivi senza cronologia per controllare il riuso.
