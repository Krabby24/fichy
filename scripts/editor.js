// Offline editorial workflow. Never imports generated material into live games.
const fs = require("node:fs");
const { bank, local } = require("../questions");
const { cards, norm } = require("../game");
const langs = ["it", "en", "es", "fr", "de", "pt-BR"];
const file = "candidates.json";
function validate(items) {
  const ids = new Set(bank.map((q) => q.id));
  const texts = new Set(
    bank.flatMap((q) => langs.map((lang) => norm(q[lang].question))),
  );
  for (const q of items) {
    if (
      typeof q.id !== "string" ||
      !q.id.trim() ||
      q.id.length > 200 ||
      ids.has(q.id) ||
      !bank.some((x) => x.cat === q.cat && x.kind === q.kind) ||
      !/^https:\/\//.test(q.source)
    )
      throw Error("Check id, category, type and source");
    ids.add(q.id);
    for (const lang of langs) {
      const x = q[lang];
      if (
        !x?.question ||
        !x.answer ||
        !x.hint ||
        typeof x.answer !== "string" ||
        x.answer.length > 40 ||
        x.question.length > 160 ||
        texts.has(norm(x.question)) ||
        (q.kind === "name" &&
          [x.answer, ...(x.aliases || [])].some(
            (a) =>
              norm(a).length > 2 &&
              (
                " " +
                norm(x.question).replace(/[?!,:;«»“”]/g, " ") +
                " "
              ).includes(" " + norm(a) + " "),
          )) ||
        !Array.isArray(x.aliases) ||
        !Array.isArray(x.fakes) ||
        x.fakes.length < 4 ||
        (q.kind === "name" && x.fakes.length !== q.en.fakes.length) ||
        (q.cat === "music" &&
          (x.answer !== q.en.answer ||
            x.fakes.some((v, i) => v !== q.en.fakes[i]))) ||
        x.fakes.some((f) => !f.trim() || f.length > 40) ||
        /^\d+$/.test(x.answer) !== (q.kind !== "name") ||
        cards(local(q, lang), {}).length !== 4
      )
        throw Error("Review " + q.id + " " + lang);
      texts.add(norm(x.question));
    }
    if (
      q.kind !== "name" &&
      langs.some((lang) => q[lang].answer !== q.it.answer)
    )
      throw Error("Numbers differ");
  }
}
async function run() {
  if (process.argv[2] === "approve") {
    const items = JSON.parse(fs.readFileSync(file));
    validate(items);
    if (!items.every((q) => q.reviewed === true))
      throw Error("Mark each verified item reviewed=true first");
    fs.writeFileSync(
      "approved.json",
      JSON.stringify([...require("../approved.json"), ...items], null, 2),
    );
    return;
  }
  if (!process.env.OPENAI_API_KEY || !process.env.OPENAI_MODEL)
    throw Error("Set OPENAI_MODEL and OPENAI_API_KEY offline");
  if (fs.existsSync(file)) throw Error("Archive previous candidates first");
  const OpenAI = require("openai");
  const avoid = bank.slice(-40).map((x) => x.en.question);
  const result = await new OpenAI({ maxRetries: 0 }).responses.create({
    max_output_tokens: 10000,
    model: process.env.OPENAI_MODEL,
    input: `Genera 5 domande inedite per Fichy, gioco di bluff.
OBIETTIVO PRINCIPALE:
Anche chi NON conosce la risposta deve riuscire a inventare subito diverse risposte false credibili su cui gli altri sarebbero disposti a puntare fiches.

REGOLA FONDAMENTALE:
Se un giocatore medio che non conosce la risposta non riuscirebbe a pensare rapidamente ad almeno 3 risposte false credibili, scegli un'altra domanda.

La domanda deve essere breve, semplice e immediatamente comprensibile.

PREFERISCI:
- argomenti familiari: paesi, città, aziende, marchi, sport, cinema, musica, cibo, animali, oggetti comuni, personaggi famosi, spazio e cultura generale;
- fatti non ovvi dentro argomenti conosciuti da tutti;
- domande in cui molte risposte diverse sembrano plausibili;
- risposte che sorprendono senza richiedere conoscenze specialistiche.

EVITA:
- risposte banalissime o di dominio comune;
- argomenti specialistici, oscuri o troppo specifici;
- curiosità arbitrarie che chi non conosce può solo indovinare a caso;
- dettagli, retroscena e spiegazioni narrative nella domanda;
- la risposta o una sua variante nella domanda, anche se compare in una traduzione, un soprannome o un nome composto;
- indizi o associazioni che fanno emergere una sola risposta anche per chi ignora il fatto;
- formulazioni lunghe;
- fatti controversi, ambigui o con più risposte corrette.

Non raccontare la curiosità nella domanda.
La domanda deve contenere SOLO ciò che serve per capire cosa viene chiesto.
I dettagli interessanti appartengono all'hint. Conserva però il riferimento che rende la risposta unica: la scena precisa, la versione o l'evento (per esempio brevetto o primo utilizzo). La risposta deve soddisfare esattamente il legame chiesto.

Prima di scegliere la domanda chiediti:
1. Chi non sa la risposta può bluffare facilmente?
2. La risposta non è ovvia?
3. La domanda è breve?
4. Anche senza conoscere il fatto, chi vota potrebbe credere a più di un bluff?
5. La domanda identifica una sola risposta corretta?
Se una risposta è NO, scegli un'altra domanda. Scarta anche riformulazioni dello stesso fatto già chiesto.



VARIETÀ NUMERICA:

Per anni e quantità, scegli fatti familiari che diano un riferimento per inventare numeri credibili. Varia tra anni e quantità quando possibile.

ESEMPI GIUSTI:
Prendi questi esempi come modelli di struttura e non riutilizzare i relativi fatti:
"Quale azienda automobilistica diede a un suo modello il nome di una tempesta atlantica?"
"In quale anno fu inviato il primo SMS?"
"Quanti tasti ha un pianoforte moderno standard?"

ESEMPI DA EVITARE:
"Quale paese ha inventato la pizza moderna?"
→ troppo ovvia.

"Quale animale dà il nome ai Chicago Bulls?"
→ basta tradurre il nome, anche senza sapere nulla di basket.

"Quale oggetto da cucina fu inventato dopo che Percy Spencer notò gli effetti delle microonde?"
→ la domanda anticipa il nome dell'oggetto; sposta il retroscena nell'hint.


Genera solo un array JSON di cinque fatti. Ogni fatto: id stringa univoca, cat e kind abbinati come in ${JSON.stringify(Object.fromEntries(bank.map((q) => [q.cat, q.kind])))}, source URL di riferimento da verificare, it, en, es, fr, de e pt-BR ciascuno con question, answer (stringa), hint esplicativo, aliases (array di varianti corrette), fakes (almeno 4 bluff credibili falsi). Tutte le versioni devono avere lo stesso significato. Per geography, olympics e places la risposta è una città, per football e brands un paese o una nazionale, per music il nome originale di un gruppo. I fakes devono rappresentare le stesse entità nello stesso ordine in tutte le lingue. Includi un anno, una quantità e tre nomi. Non ripetere questi fatti: ${JSON.stringify(avoid)}. Nessun markdown.`,
  });
  const items = JSON.parse(result.output_text);
  if (!Array.isArray(items) || items.length !== 5)
    throw Error("Expected 5 facts");
  for (const q of items) q.reviewed = false;
  fs.writeFileSync(file, JSON.stringify(items, null, 2), { flag: "wx" });
  validate(items);
}
run().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
