const { test } = require("node:test"),
  assert = require("node:assert/strict");
const { io } = require("socket.io-client");
const { createGame } = require("../index");
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn) {
  for (let i = 0; i < 200; i++) {
    if (fn()) return;
    await pause(10);
  }
  throw Error("Timed out waiting for state");
}
async function setup(t, n) {
  const game = createGame({ log: () => {}, grace: 80 });
  await new Promise((resolve) => game.server.listen(0, "127.0.0.1", resolve));
  const url = "http://127.0.0.1:" + game.server.address().port;
  const clients = [];
  t.after(() => {
    for (const c of clients) c.s.disconnect();
    game.close();
  });
  function client() {
    const s = io(url, { forceNew: true, reconnection: false }),
      c = { s };
    s.on("view", (v) => (c.v = v));
    c.send = (type, data = {}) =>
      new Promise((resolve, reject) =>
        s
          .timeout(1800)
          .emit(
            "action",
            {
              type,
              round: c.v?.round,
              phase: c.v?.phase,
              game: c.v?.game,
              ...data,
            },
            (err, reason, session) => {
              if (err) return reject(err);
              if (session) c.session = session;
              resolve(reason);
            },
          ),
      );
    clients.push(c);
    return c;
  }
  const a = client();
  await a.send("create", { language: "en", name: "A" });
  for (let i = 1; i < n; i++)
    await client().send("join", { name: "guest" + i, code: a.session.code });
  await until(() => a.v?.players.length === n);
  await a.send("start");
  await until(() => clients.every((c) => c.v?.phase === "answering"));
  return { clients, client, game };
}
for (const n of [2, 8])
  test("full match and rematch with " + n, async (t) => {
    const { clients } = await setup(t, n);
    for (let i = 1; i <= 6; i++) {
      await until(() =>
        clients.every((c) => c.v.phase === "answering" && c.v.round === i),
      );
      for (const [j, c] of clients.entries())
        assert.equal(await c.send("answer", { answer: "answer " + j }), null);
      await until(() => clients.every((c) => c.v.phase === "betting"));
      for (const c of clients) {
        assert.ok(c.v.cards.length >= 4);
        assert.ok(
          c.v.cards.every((x) => !("isCorrect" in x) && !("authors" in x)),
        );
        assert.equal(
          await c.send("bet", { bets: { [c.v.cards[0].id]: 1 } }),
          null,
        );
      }
      await until(() => clients.every((c) => c.v.phase === "results"));
      assert.deepEqual(clients[0].v.results, clients.at(-1).v.results);
      await clients[0].send("next");
    }
    await until(() => clients.every((c) => c.v.phase === "gameover"));
    await clients[0].send("start");
    await until(() => clients.every((c) => c.v.game === 2));
    assert.ok(clients[0].v.players.every((p) => p.fiches === 20));
  });
test("resume preserves identity, submitted action and remaining time; transfer host and skip offline", async (t) => {
  const { clients, client } = await setup(t, 3);
  const [a, b, c] = clients;
  await b.send("answer", { answer: "42" });
  await until(() => b.v.submitted);
  b.s.disconnect();
  await pause(25);
  const back = client();
  await back.send("resume", b.session);
  await until(() => back.v);
  assert.equal(back.v.me, b.v.me);
  assert.ok(back.v.submitted);
  assert.ok(back.v.remaining < b.v.remaining);
  a.s.disconnect();
  await c.send("answer", { answer: "43" });
  await until(() => back.v.phase === "betting");
  assert.equal(back.v.hostId, back.v.me);
  await back.send("bet", { bets: {} });
  await c.send("bet", { bets: {} });
  await until(() => back.v.phase === "results");
  assert.ok(!back.v.results.pool.some((x) => x.text === "???"));
});
