const test = require("node:test");
const assert = require("node:assert/strict");
const { settle, reset, cards } = require("../game");

function round(n, answers, betsFor) {
  const players = {};
  for (let i = 0; i < n; i++) {
    const id = "p" + i;
    players[id] = { id, name: "Player " + i };
    reset(players[id]);
  }
  const q = { answer: "88", numeric: true, fakes: ["83", "84", "85", "86"] };
  const pool = cards(q, answers);
  const bets = betsFor((value) => pool.find((c) => c.text === value).id);
  return settle({ players, pool, q, bets, round: 2 });
}
test("a shared bluff, a table decoy and split bets pay exactly the server recipients", async () => {
  const { planReveal } = await import("../client/src/reveal-plan.mjs");
  const results = round(4, { p0: "93", p1: "93", p2: "88" }, (id) => ({
    p0: { [id("93")]: 6 },
    p2: { [id("93")]: 13, [id("88")]: 7 },
    p3: { [id("88")]: 5 },
  }));
  const { frames, order, flights, payAt } = planReveal(results);
  const truth = results.pool.find((c) => c.isCorrect);
  assert.equal(order.at(-1), truth.id);
  assert.equal(order.at(-2), results.pool.find((c) => c.text === "93").id);
  assert.equal(
    frames.find((f) => f.phase === "hold").shown,
    results.pool.length - 1,
  );
  assert.ok(frames.find((f) => f.phase === "truth").at < payAt);
  const translated = {
    pool: results.pool.map((c) => ({ ...c, text: "localized" })),
  };
  assert.deepEqual(planReveal(translated).order, order);
  for (const c of results.pool) {
    const paid = {};
    for (const f of flights.filter((f) => f.card === c.id)) {
      paid[f.id] = (paid[f.id] || 0) + f.value;
      assert.ok(payAt + f.delay + f.duration < frames.at(-1).at);
    }
    assert.deepEqual(paid, c.payouts);
  }
});
test("no bets: reveal the answer but don't show fictional wins", async () => {
  const { planReveal } = await import("../client/src/reveal-plan.mjs");
  const plan = planReveal(round(2, {}, () => ({})));
  assert.deepEqual(plan.flights, []);
  assert.deepEqual(
    plan.frames.slice(-2).map((f) => f.phase),
    ["truth", "done"],
  );
});
test("eight players, nine cards and multiple all-ins keep a bounded animation", async () => {
  const { planReveal } = await import("../client/src/reveal-plan.mjs");
  const answers = Object.fromEntries(
    Array.from({ length: 8 }, (_, i) => ["p" + i, String(60 + i)]),
  );
  const results = round(8, answers, (id) =>
    Object.fromEntries(
      Object.keys(answers).map((player, i) => [
        player,
        { [id("88")]: 9, [id(String(60 + ((i + 1) % 8)))]: 11 },
      ]),
    ),
  );
  const plan = planReveal(results);
  assert.equal(plan.order.length, 9);
  assert.equal(
    plan.flights.reduce((n, f) => n + f.value, 0),
    160,
  );
  assert.ok(plan.frames.at(-1).at < 16000);
  assert.equal(new Set(plan.order).size, 9);
});
