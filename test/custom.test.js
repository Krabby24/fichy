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
function fake({
  limit = 10,
  blocked = false,
  partial = false,
  broken = false,
  mode = "completed",
} = {}) {
  const calls = [];
  const loc = (fn) => Object.fromEntries(languages.map((l) => [l, fn(l)]));
  const rows = Array.from({ length: limit }, (_, i) => ({
    fact: "record " + i,
    angle: "section " + i,
    kind: i % 2 ? "term" : "count",
    questions: loc((l) => l + " Question " + i + "?"),
    options:
      i % 2
        ? ["Option" + i, "A", "B", "C"].map((x) =>
            languages.map((l) => x + " " + l).join("|"),
          )
        : [String(i + 1990), "2007", "2008", "2009"],
  }));
  if (broken) {
    rows[6].questions.es = "It is 1996?";
    rows[7].options.pop();
    rows[8].options[0] = "2007";
  }
  function reply(body) {
    if (body.model === "omni-moderation-latest")
      return {
        results: body.input.map((_, i) => ({
          flagged: blocked || (partial && i === 10),
        })),
      };
    const data = {
      allowed: true,
      titles: loc((l) => "Formula 1 " + l),
      items: rows,
    };
    return {
      object: "response",
      status: mode,
      usage: { input_tokens: 1000, output_tokens: 2800 },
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
test("custom: exactly one generation without tools, localization and correct card identity", async () => {
  const { calls, generate } = fake();
  const r = room();
  await createCustom({ generate, folder: null }).prepare(r, "ip", stages);
  assert.equal(r.custom.stage, "ready");
  assert.equal(calls.length, 3);
  const [before, request, after] = calls;
  assert.equal(before.model, "omni-moderation-latest");
  assert.equal(after.model, before.model);
  assert.equal(request.tools, undefined);
  assert.ok(request.max_output_tokens <= 6500);
  assert.equal(request.store, false);
  assert.equal(request.text.format.strict, true);
  assert.match(request.instructions, /dedicated experts/);
  assert.equal(r.custom.stats.output, 2800);
  const q = r.custom.questions.find((q) => q.answer === "Option1 en");
  assert.equal(q.source, undefined);
  assert.equal(label(q, "A it", "en"), "A en");
  const pool = cards(q, { a: "Option1 it", b: "Option1 es" });
  assert.equal(pool.length, 4);
  assert.deepEqual(pool.find((c) => c.isCorrect).authors, ["a", "b"]);
  const { deck, spares } = select(r, r.custom.questions);
  assert.equal(deck.filter((q) => q.numeric).length, 3);
  assert.equal(spares.length, 2);
});
test("custom: three bad cards and a flagged one still leave a playable 3+3", async () => {
  const { calls, generate } = fake({ broken: true, partial: false, limit: 9 });
  const r = room();
  await createCustom({ generate, folder: null }).prepare(r, "ip", stages);
  assert.equal(r.custom.stage, "ready");
  const { deck, spares } = select(r, r.custom.questions);
  assert.equal(deck.length, 6);
  assert.equal(spares.length, 0);
  assert.equal(calls.length, 3);
  const other = fake({ partial: true });
  const second = room();
  await createCustom({ generate: other.generate, folder: null }).prepare(
    second,
    "ip",
    stages,
  );
  assert.equal(second.custom.questions.length, 9);
  assert.ok(!second.custom.questions.some((q) => q.answer === "Option9 en"));
});
test("custom: Harry Potter and Disney, both levels, zero API traffic, history and flags respected", async () => {
  const { calls, generate } = fake();
  const api = createCustom({ generate, folder: null, daily: 0 });
  const ids = new Set();
  for (const title of ["Harry Potter", "Disney"])
    for (const level of ["fan", "expert"]) {
      const r = room();
      r.custom.settings = { title, level };
      await api.prepare(r, "ip", stages);
      assert.equal(r.custom.stage, "ready");
      const { deck, spares } = select(r, r.custom.questions);
      assert.equal(deck.filter((q) => q.numeric).length, 3);
      assert.equal(spares.length, 2);
      for (const q of [...deck, ...spares]) {
        assert.ok(!ids.has(q.id));
        ids.add(q.id);
        assert.ok(q.source.startsWith("https://"));
        for (const l of languages) assert.ok(q.variants[l].question);
      }
      r.players.a = { history: new Set(deck.map((q) => token(q.id))) };
      await api.prepare(r, "ip", stages);
      assert.equal(r.custom.error, "customFresh");
      delete r.players.a;
      await api.flag(deck[0].id);
      await api.prepare(r, "ip", stages);
      assert.equal(r.custom.stage, "ready");
      assert.ok(!r.custom.questions.includes(deck[0]));
    }
  assert.equal(ids.size, 32);
  assert.deepEqual(calls, []);
});
test("custom: blocked topics, malformed output and short batches never auto-retry", async () => {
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
  for (const opts of [
    { blocked: true },
    { limit: 5 },
    { mode: "incomplete" },
  ]) {
    const { calls, generate } = fake(opts),
      r = room();
    await createCustom({ generate, folder: null }).prepare(r, "ip", stages);
    assert.equal(
      r.custom.error,
      opts.blocked
        ? "customBlocked"
        : opts.mode
          ? "customUnavailable"
          : "customQuality",
    );
    assert.equal(calls.filter((x) => x.text).length, opts.blocked ? 0 : 1);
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
