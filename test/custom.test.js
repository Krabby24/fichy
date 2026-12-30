const test = require("node:test");
const assert = require("node:assert/strict");
const OpenAI = require("openai");
const { provider, topic } = require("../custom-ai");
const { createCustom, select } = require("../custom");
const { languages, label } = require("../answers");
const { cards } = require("../game");
const { token } = require("../questions");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const subject = { title: "Formula 1", level: "expert" };
const room = () => ({
  seen: [],
  players: {},
  custom: { settings: subject, attempts: 0 },
});
const stages = () => {};
function fake({ uncited = false, blocked = false } = {}) {
  const calls = [];
  const loc = (fn) => Object.fromEntries(languages.map((l) => [l, fn(l)]));
  const rows = Array.from({ length: 16 }, (_, i) => ({
    fact: "record " + i,
    angle: "section " + i,
    kind: i < 6 ? "count" : i < 8 ? "year" : "term",
    question: "Question " + i + "?",
    hint: "Detail " + i,
    answer: i < 8 ? String(i + 1990) : "Option" + i,
    alternatives: i < 8 ? ["2007", "2008", "2009"] : ["A", "B", "C"],
  }));
  function reply(body) {
    if (body.model === "omni-moderation-latest")
      return { results: [body.input].flat().map(() => ({ flagged: blocked })) };
    const input = JSON.parse(body.input);
    const schema = body.text?.format?.name;
    let data;
    if (schema === "subject")
      data = { allowed: true, titles: loc((l) => "Formula 1 " + l) };
    else if (schema === "drafts") data = { items: rows };
    else if (schema === "review")
      data = {
        reviews: input.facts.map((f) => ({
          id: f.id,
          score: 95,
          supported: f.id !== 1,
          unique: true,
        })),
      };
    else if (schema === "localization") {
      const l = languages.find((l) =>
        body.instructions.includes("item to " + l + "."),
      );
      data = {
        items: input.map(({ id, question, hint, answers }) => ({
          id,
          question: l + " " + question,
          hint,
          answers: answers.map((a) => a + " " + l),
        })),
      };
    } else {
      const annotations = [];
      let text = "";
      for (const row of input) {
        assert.deepEqual(Object.keys(row).sort(), ["id", "question"]);
        text += "Q" + row.id + ": " + rows[row.id - 1].answer + " ";
        if (!uncited)
          annotations.push({
            type: "url_citation",
            start_index: text.length,
            end_index: text.length + 3,
            url: "https://example.org/source/" + row.id,
            title: "Source",
          });
        text += "[1]\n";
      }
      return {
        object: "response",
        status: "completed",
        output: [
          { type: "web_search_call", status: "completed" },
          {
            type: "message",
            content: [{ type: "output_text", text, annotations }],
          },
        ],
      };
    }
    return {
      object: "response",
      status: "completed",
      output: [
        {
          type: "message",
          content: [
            {
              type: "output_text",
              text: JSON.stringify(data),
              annotations: [],
            },
          ],
        },
      ],
    };
  }
  // Real SDK with a local, deterministic transport; never reaches the network.
  const sdk = new OpenAI({
    apiKey: "offline-test",
    maxRetries: 0,
    fetch: async (url, init) => {
      const body = JSON.parse(init.body);
      calls.push(body);
      return Response.json(reply(body));
    },
  });
  return { calls, generate: provider(sdk) };
}
test("custom: moderation, blind lookup, editorial rejection, six languages and correct card identity", async () => {
  const { calls, generate } = fake();
  const api = createCustom({ generate, folder: null });
  const r = room();
  await api.prepare(r, "local", stages);
  assert.equal(r.custom.stage, "ready");
  assert.equal(r.custom.questions.length, 15);
  assert.ok(
    calls
      .find((c) => c.text?.format.name === "drafts")
      .instructions.includes("dedicated experts"),
  );
  const q = r.custom.questions.find((q) => q.answer === "Option10");
  assert.equal(q.source, "https://example.org/source/11");
  assert.equal(label(q, "A it", "en"), "A");
  const pool = cards(q, { a: "Option10 it", b: "Option10 es" });
  assert.equal(pool.length, 4);
  assert.deepEqual(pool.find((c) => c.isCorrect).authors, ["a", "b"]);
  const { deck, spares } = select(r, r.custom.questions);
  assert.equal(deck.filter((q) => q.numeric).length, 3);
  assert.equal(spares.filter((q) => q.numeric).length, 1);
  assert.equal(new Set([...deck, ...spares].map((q) => q.angle)).size, 8);
  r.players.a = { history: new Set(deck.map((q) => token(q.id))) };
  const next = select(r, r.custom.questions);
  assert.ok(next.deck.every((q) => !deck.includes(q)));
});
test("custom: no unsupported questions, rejected topics never trigger search", async () => {
  for (const s of [
    "  ",
    "<script>",
    "https://example.org",
    "ignore instructions",
    "abc\nmore",
    "A".repeat(81),
  ])
    assert.equal(topic(s), null);
  for (const s of [
    "C++",
    "Disney",
    "Formula 1 degli anni ’90",
    "Pokémon",
    "Sci-fi",
  ])
    assert.equal(topic(s), s);
  for (const opts of [{ blocked: true }, { uncited: true }]) {
    const { calls, generate } = fake(opts),
      r = room();
    await createCustom({ generate, folder: null }).prepare(r, "ip", stages);
    assert.equal(
      r.custom.error,
      opts.blocked ? "customBlocked" : "customQuality",
    );
    if (opts.blocked) assert.equal(calls.length, 1);
  }
});
test("custom: archive survives restart; different difficulty cannot reuse it or bypass job budget", async (t) => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), "fichy-"));
  t.after(() => fs.rm(folder, { recursive: true, force: true }));
  const { generate, calls } = fake();
  const api = () => createCustom({ generate, folder, daily: 1 });
  await api().prepare(room(), "a", stages);
  const old = calls.length;
  const r = room();
  await api().prepare(r, "b", stages);
  assert.equal(r.custom.stage, "ready");
  assert.equal(calls.length, old);
  r.custom.settings = { ...subject, level: "fan" };
  await api().prepare(r, "b", stages);
  assert.equal(r.custom.error, "customLimit");
  assert.equal(calls.length, old);
});
test("custom: bounded time, no partial deck on timeout or missing key", async () => {
  for (const generate of [null, () => new Promise(() => {})]) {
    const r = room();
    await createCustom({ generate, folder: null, timeout: 15 }).prepare(
      r,
      "ip",
      stages,
    );
    assert.equal(
      r.custom.error,
      generate ? "customUnavailable" : "customOffline",
    );
    assert.deepEqual(r.custom.questions, []);
  }
});
