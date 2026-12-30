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
async function setup(t, n, choices = [], lobby = false, custom, config) {
  const game = createGame({ log: () => {}, grace: 80, custom });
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
        s.timeout(1800).emit(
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
  await a.send("create", {
    avatar: choices[0],
    language: "en",
    name: "A",
    custom: config,
  });
  for (let i = 1; i < n; i++)
    await client().send("join", {
      name: "guest" + i,
      avatar: choices[i],
      code: a.session.code,
      language: "en",
    });
  await until(() => a.v?.players.length === n);
  if (lobby) return { clients, client, game };
  await a.send("start");
  await until(() => clients.every((c) => c.v?.phase === "answering"));
  return { clients, client, game };
}
test("avatar choices, duplicate preferences and lobby changes", async (t) => {
  const {
    clients: [a, b, c],
  } = await setup(t, 3, [0, 0, -1], true);
  await until(() => c.v?.players.length === 3);
  assert.equal(a.v.players[0].avatar, 0);
  assert.equal(b.v.alternateAvatar, true);
  const taken = a.v.players.map((p) => p.avatar);
  assert.equal(new Set(taken).size, 3);
  assert.ok(taken.every((x) => Number.isInteger(x) && x >= 0 && x < 8));
  assert.equal(await b.send("avatar", { avatar: 0 }), "avatarTaken");
  const free = [1, 2, 3].find((id) => !taken.includes(id));
  assert.equal(await b.send("avatar", { avatar: free }), null);
  await until(() => c.v.players[1].avatar === free);
  assert.equal(b.v.alternateAvatar, false);
  await a.send("start");
  await until(() => b.v.phase === "answering");
  assert.equal(await b.send("avatar", { avatar: taken[1] }), "invalid");
});
for (const n of [2, 8])
  test("full match and rematch with " + n, async (t) => {
    const { clients } = await setup(t, n);
    const avatars = clients[0].v.players.map((p) => p.avatar);
    assert.equal(new Set(avatars).size, n);
    for (let i = 1; i <= 6; i++) {
      await until(() =>
        clients.every((c) => c.v.phase === "answering" && c.v.round === i),
      );
      for (const [j, c] of clients.entries())
        assert.equal(
          await c.send("answer", {
            answer: c.v.numeric ? String(j + 1) : "answer " + j,
          }),
          null,
        );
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
    assert.deepEqual(
      clients[0].v.players.map((p) => p.avatar),
      avatars,
    );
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
  assert.deepEqual(
    back.v.players.map((p) => p.avatar),
    b.v.players.map((p) => p.avatar),
  );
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
test("majority swaps once, late answers rejected, all-in visible only at reveal", async (t) => {
  const {
    clients: [a, b, c],
    game,
  } = await setup(t, 3);
  const room = game.rooms.get(a.v.code);
  const original = room.q;
  assert.equal(await a.send("seen"), null);
  assert.equal(await a.send("seen"), "stale");
  assert.equal(room.q, original);
  assert.equal(await b.send("seen"), null);
  await until(() => c.v.revision === 1);
  assert.notEqual(room.q.id, original.id);
  assert.equal(room.q.kind, original.kind);
  assert.equal(await c.send("answer", { answer: "old", revision: 0 }), "stale");
  assert.equal(await c.send("seen", { revision: 1 }), "stale");
  for (const u of [a, b, c])
    assert.equal(await u.send("answer", { answer: "42", revision: 1 }), null);
  await until(() => [a, b, c].every((u) => u.v.phase === "betting"));
  const [x, y] = c.v.cards;
  assert.equal(
    await a.send("bet", {
      revision: 1,
      phase: "answering",
      bets: { [x.id]: 1 },
    }),
    "stale",
  );
  assert.equal(
    await a.send("bet", { revision: 1, bets: { [x.id]: 21 } }),
    "invalid",
  );
  assert.equal(
    await a.send("bet", { revision: 1, bets: { [x.id]: 12, [y.id]: 8 } }),
    null,
  );
  await until(() => a.v.placed);
  assert.equal(b.v.results, undefined);
  assert.equal(b.v.players.find((p) => p.id === a.v.me).fiches, 20);
  for (const u of [b, c]) await u.send("bet", { revision: 1, bets: {} });
  await until(() => [a, b, c].every((u) => u.v.phase === "results"));
  assert.deepEqual(c.v.results.allIns, ["A"]);
  assert.match(c.v.fact, /^[a-f0-9]{12}$/);
  await a.send("next", { revision: 1 });
  await until(() => c.v.round === 2);
  assert.equal(c.v.vote, null);
});
test("no swap after an answer", async (t) => {
  const {
    clients: [a, b],
  } = await setup(t, 2);
  await a.send("answer", { answer: "42" });
  assert.equal(await b.send("seen"), "stale");
});
test("one card and shared payout for London/Londra, with personal prompts, reveal and live language switch", async (t) => {
  const {
    clients: [a, b, c],
    game,
  } = await setup(t, 3);
  const r = game.rooms.get(a.v.code);
  const { bank, local } = require("../questions");
  const item = bank.find(
    (q) => q.cat === "geography" && q.en.answer === "Vienna",
  );
  r.q = local(item, "en");
  const before = r.deadline;
  for (const [client, language] of [
    [a, "it"],
    [b, "en"],
    [c, "fr"],
  ])
    await client.send("language", { language });
  await until(
    () =>
      a.v.question === item.it.question &&
      b.v.question === item.en.question &&
      c.v.question === item.fr.question,
  );
  assert.equal(r.deadline, before);
  for (const [client, answer] of [
    [a, "Londra"],
    [b, "london"],
    [c, "Vienne"],
  ])
    assert.equal(await client.send("answer", { answer }), null);
  await until(() => [a, b, c].every((x) => x.v.phase === "betting"));
  const card = a.v.cards.find((x) => x.text === "Londra");
  assert.ok(card.mine);
  for (const [client, text, correct] of [
    [a, "Londra", "Vienna"],
    [b, "London", "Vienna"],
    [c, "Londres", "Vienne"],
  ]) {
    assert.deepEqual(
      client.v.cards.map((x) => x.id),
      a.v.cards.map((x) => x.id),
    );
    assert.equal(client.v.cards.filter((x) => x.text === text).length, 1);
    assert.equal(client.v.cards.find((x) => x.id === card.id).text, text);
    assert.ok(client.v.cards.some((x) => x.text === correct));
    assert.ok(
      client.v.cards.every(
        (x) => Object.keys(x).sort().join() === "id,mine,text",
      ),
    );
  }
  await c.send("bet", { bets: { [card.id]: 10 } });
  await c.send("language", { language: "de" });
  await until(() => c.v.placed && c.v.language === "de");
  assert.equal(c.v.cards.find((x) => x.mine).text, "Wien");
  await a.send("bet", { bets: {} });
  await b.send("bet", { bets: {} });
  await until(() => [a, b, c].every((x) => x.v.phase === "results"));
  assert.deepEqual(a.v.results.deltas, {
    [a.v.me]: 5,
    [b.v.me]: 5,
    [c.v.me]: -10,
  });
  assert.equal(c.v.results.correctAnswer, "Wien");
  assert.equal(a.v.results.correctAnswer, "Vienna");
  assert.equal(a.v.results.pool.find((x) => x.id === card.id).text, "Londra");
  assert.equal(c.v.results.pool.find((x) => x.id === card.id).text, "London");
  await c.send("language", { language: "pt-BR" });
  await until(() => c.v.results.correctAnswer === "Viena");
  assert.deepEqual(a.v.results.deltas, c.v.results.deltas);
  assert.equal(c.v.results.hint, item["pt-BR"].hint);
});
test("Custom: protected topic, host transfer, abort and start Classic in the same room", async (t) => {
  const { createCustom } = require("../custom");
  let signal;
  const custom = createCustom({
    folder: null,
    generate: async (args) => {
      signal = args.signal;
      args.stage("checking");
      return new Promise((_, reject) =>
        signal.addEventListener("abort", () => reject(Error("abort")), {
          once: true,
        }),
      );
    },
  });
  const config = { title: "Motori", level: "fan" };
  const {
    clients: [a, b, c],
  } = await setup(t, 3, [], true, custom, config);
  await until(() => c.v?.custom?.stage === "checking");
  assert.doesNotMatch(JSON.stringify(b.v), /Motori/);
  assert.equal(await a.send("start"), "customPending");
  assert.equal(await b.send("classic"), "invalid");
  assert.equal(await a.send("leave"), null);
  await until(() => b.v.hostId === b.v.me);
  assert.doesNotMatch(JSON.stringify(b.v), /Motori/);
  assert.equal(await b.send("classic"), null);
  await until(() => !b.v.custom);
  assert.equal(signal.aborted, true);
  assert.equal(await b.send("start"), null);
  await until(() => c.v.phase === "answering");
  assert.equal(c.v.code, a.session.code);
  assert.equal(c.v.custom, undefined);
});
for (const title of ["Harry Potter", "Disney"])
  test(
    "Custom offline: six rounds, safe rematch and shared source for " + title,
    async (t) => {
      const { createCustom } = require("../custom");
      let calls = 0;
      const custom = createCustom({
        folder: null,
        generate: async () => {
          calls++;
          throw Error("unexpected");
        },
      });
      const {
        clients: [host, guest],
      } = await setup(t, 2, [], true, custom, { title, level: "fan" });
      await until(() => host.v?.custom?.stage === "ready");
      await host.send("start");
      const history = new Set();
      let nums = 0;
      for (let i = 1; i <= 6; i++) {
        await until(
          () =>
            host.v.phase === "answering" &&
            guest.v.round === i &&
            guest.v.phase === "answering",
        );
        history.add(host.v.fact);
        nums += Number(host.v.numeric);
        for (const c of [host, guest]) await c.send("answer", { answer: "99" });
        await until(
          () => guest.v.phase === "betting" && host.v.phase === "betting",
        );
        for (const c of [host, guest]) await c.send("bet", { bets: {} });
        await until(
          () => guest.v.phase === "results" && host.v.phase === "results",
        );
        assert.equal(host.v.results.source, guest.v.results.source);
        assert.ok(host.v.results.source.startsWith("https://"));
        await host.send("next");
      }
      assert.equal(nums, 3);
      assert.equal(history.size, 6);
      await until(() => host.v.phase === "gameover");
      await host.send("start");
      await until(() => host.v.custom.error === "customFresh");
      assert.equal(calls, 0);
    },
  );
test("Custom: late guest with history cannot trigger spending via start", async (t) => {
  const { createCustom } = require("../custom");
  const { token } = require("../questions");
  let calls = 0;
  const custom = createCustom({
    folder: null,
    generate: async () => {
      calls++;
      throw Error("unexpected");
    },
  });
  const {
    clients: [host],
    game,
    client,
  } = await setup(t, 1, [], true, custom, { title: "Disney", level: "expert" });
  await until(() => host.v.custom?.stage === "ready");
  const history = game.rooms
    .get(host.session.code)
    .custom.questions.map((q) => token(q.id));
  await client().send("join", {
    name: "Tom",
    code: host.session.code,
    history,
  });
  await until(() => host.v.players.length === 2);
  await host.send("start");
  await until(() => host.v.custom.error === "customFresh");
  assert.equal(calls, 0);
});
