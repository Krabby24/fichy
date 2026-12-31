const test = require("node:test"),
  assert = require("node:assert/strict");
const {
  rules,
  key,
  validBets,
  reset,
  cards,
  settle,
  awards,
} = require("../game");
const { local, bank, deal } = require("../questions");
test("all facts in six languages, unique, enough plausible distinct slots", () => {
  assert.ok(bank.length >= 300);
  assert.equal(new Set(bank.map((q) => q.id)).size, bank.length);
  for (const lang of ["it", "en", "es", "fr", "de", "pt-BR"])
    for (const item of bank) {
      const q = local(item, lang);
      assert.ok(
        q.question &&
          q.answer &&
          q.hint &&
          q.answer.length <= 40 &&
          !q.question.includes("@"),
        q.id,
      );
      assert.equal(cards(q, {}).length, 4, q.id);
      for (const a of q.aliases) assert.equal(key(a, q), key(q.answer, q));
    }
});
test("100 decks: six categories, two numbers, no repeats on rematch", () => {
  for (let i = 0; i < 100; i++) {
    const h = [],
      r = [];
    for (let j = 0; j < 2; j++) {
      const deck = deal(i % 2 ? "en" : "it", h, r);
      assert.equal(
        new Set(deck.map((q) => bank.find((x) => x.id === q.id).cat)).size,
        6,
      );
      assert.equal(deck.filter((q) => q.numeric).length, 2);
    }
    assert.equal(new Set(h).size, 12);
  }
});
test("duplicate numbers, split, all-in and re-entry", () => {
  const q = { numeric: true, answer: "88", fakes: ["91", "93", "94", "95"] };
  const pool = cards(q, { a: "88", b: "ottantotto", c: "90", d: "ninety" });
  assert.equal(pool.length, 4);
  assert.deepEqual(pool.find((c) => c.isCorrect).authors, ["a", "b"]);
  const k = pool.find((c) => c.text === "90").id;
  const t = pool.find((c) => c.isCorrect).id;
  for (const x of [
    null,
    [],
    { [k]: -1 },
    { [k]: 1.2 },
    { [k]: 21 },
    { [k]: 16, [t]: 5 },
    { missing: 3 },
    { [k]: "3" },
  ])
    assert.equal(validBets(x, pool, 20), false);
  assert.equal(validBets({ [k]: 3 }, pool, 2), false);
  assert.ok(validBets({ [k]: 15, [t]: 5 }, pool, 20));
  const players = {};
  for (const id of "abcd") {
    players[id] = { id, name: id };
    reset(players[id]);
  }
  players.a.fiches = 5;
  const r = {
    q,
    players,
    pool,
    bets: { a: { [k]: 5 }, b: { [t]: 10 } },
    round: 1,
  };
  const res = settle(r);
  assert.deepEqual(res.allIns, ["a"]);
  assert.equal(players.a.fiches, 3);
  assert.equal(players.b.fiches, 30);
  assert.equal(players.c.fiches + players.d.fiches, 45);
  assert.equal(Math.abs(players.c.fiches - players.d.fiches), 1);
  assert.equal(awards(r).find((a) => a.field === "gain").value, 10);
  r.round = 6;
  players.a.fiches = 5;
  settle(r);
  assert.equal(players.a.fiches, 0);
});
test("a guest's history excludes facts across languages when fresh facts remain", () => {
  const { token } = require("../questions");
  const history = new Set(deal("en", [], []).map((q) => token(q.id)));
  for (const lang of ["it", "en", "fr", "es", "pt-BR", "de"]) {
    const deck = deal(lang, [], [], [{ history: new Set() }, { history }]);
    assert.ok(deck.every((q) => !history.has(token(q.id))));
    deck.forEach((q) => history.add(token(q.id)));
  }
});
test("all localized answers and fillers refer to the same entity, preserving music names", () => {
  const { label, languages } = require("../answers");
  for (const q of bank.filter((q) => q.kind === "name")) {
    for (const lang of languages) {
      assert.equal(label(q, q[lang].answer, "en"), q.en.answer, q.id);
      assert.equal(label(q, q.en.answer, lang), q[lang].answer, q.id);
      for (const f of q.en.fakes)
        assert.equal(label(q, label(q, f, lang), "en"), f, q.id);
    }
  }
  assert.equal(label({ cat: "music" }, "Queen", "it"), "Queen");
  assert.equal(label({ cat: "music" }, "London", "it"), "London");
  assert.equal(label({ cat: "music" }, "The Doors", "fr"), "The Doors");
  assert.equal(
    label({ cat: "geography" }, "München", "it"),
    "Monaco di Baviera",
  );
  assert.equal(label({ cat: "places" }, "Naples", "it"), "Napoli");
  assert.equal(label({ cat: "brands" }, "Brasil", "en"), "Brazil");
  assert.equal(label({ cat: "brands" }, "USA", "fr"), "États-Unis");
});
test("55 six-round games with a fresh browser history, switching rooms and languages", () => {
  const { token } = require("../questions");
  const history = new Set();
  for (let game = 0; game < 55; game++) {
    const deck = deal(game % 2 ? "de" : "es", [], [], [{ history }]);
    assert.ok(deck.filter((q) => q.numeric).length >= 2);
    for (const q of deck) {
      assert.ok(!history.has(token(q.id)), q.id);
      history.add(token(q.id));
    }
  }
  assert.equal(history.size, 330);
});
test("do not recycle a count when other unseen numbers exist", () => {
  const { token } = require("../questions");
  const history = new Set(
    bank.filter((q) => q.kind === "count").map((q) => token(q.id)),
  );
  const deck = deal("en", [], [], [{ history }]);
  assert.ok(deck.every((q) => q.kind !== "count"));
  assert.ok(deck.filter((q) => q.kind === "year").length >= 2);
});
