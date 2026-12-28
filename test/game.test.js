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
test("all facts bilingual, unique, enough plausible distinct slots", () => {
  assert.ok(bank.length >= 300);
  assert.equal(new Set(bank.map((q) => q.id)).size, bank.length);
  for (const lang of ["it", "en"])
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
test("duplicate numbers, split, cap and re-entry", () => {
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
    { [k]: 11 },
    { [k]: 6, [t]: 5 },
    { missing: 3 },
    { [k]: "3" },
  ])
    assert.equal(validBets(x, pool, 20), false);
  assert.equal(validBets({ [k]: 3 }, pool, 2), false);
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
