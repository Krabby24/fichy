const { randomInt, randomUUID } = require("node:crypto");
const rules = {
  rounds: 6,
  start: 20,
  reentry: 3,
  answer: 40,
  bet: 30,
};
function shuffle(items) {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const norm = (s) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[.'’]/g, "")
    .replace(/[-\s]+/g, " ")
    .trim();
const words = new Map();
for (let n = 0; n < 100; n++) {
  const it =
    "zero uno due tre quattro cinque sei sette otto nove dieci undici dodici tredici quattordici quindici sedici diciassette diciotto diciannove".split(
      " ",
    );
  const en =
    "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(
      " ",
    );
  const u = n % 10,
    d = Math.floor(n / 10);
  const a =
    "x x venti trenta quaranta cinquanta sessanta settanta ottanta novanta".split(
      " ",
    )[d];
  words.set(
    it[n] ?? (u === 1 || u === 8 ? a.slice(0, -1) : a) + (u ? it[u] : ""),
    String(n),
  );
  words.set(
    en[n] ??
      "x x twenty thirty forty fifty sixty seventy eighty ninety".split(" ")[
        d
      ] + (u ? " " + en[u] : ""),
    String(n),
  );
}
function key(text, q) {
  let v = norm(text);
  if (q.numeric) v = words.get(v) ?? v.replace(/^0+(?=\d)/, "");
  return q.aliases?.some((s) => norm(s) === v) ? norm(q.answer) : v;
}
function cards(q, answers) {
  const map = new Map(),
    truth = key(q.answer, q);
  function add(text, id) {
    const k = key(text, q);
    if (!map.has(k))
      map.set(k, {
        id: randomUUID(),
        text,
        isCorrect: k === truth,
        authors: [],
      });
    if (id) map.get(k).authors.push(id);
  }
  add(q.answer);
  for (const [id, text] of Object.entries(answers)) add(text, id);
  for (const fake of shuffle(q.fakes)) {
    if (map.size >= 4) break;
    add(fake);
  }
  return shuffle(map.values());
}
function validBets(slip, pool, balance) {
  if (!slip || typeof slip !== "object" || Array.isArray(slip)) return false;
  let total = 0;
  for (const [id, n] of Object.entries(slip)) {
    if (!Number.isSafeInteger(n) || n < 1 || !pool.some((c) => c.id === id))
      return false;
    total += n;
  }
  return total <= balance;
}
function reset(p) {
  Object.assign(p, {
    fiches: rules.start,
    correctStreak: 0,
    correct: 0,
    bluff: 0,
    lost: 0,
    gain: 0,
    hits: 0,
    plays: 0,
    against: {},
  });
}
function publicPlayers(r) {
  return Object.values(r.players).map(
    ({ id, name, avatar, fiches, connected }) => ({
      id,
      name,
      avatar,
      fiches,
      connected,
    }),
  );
}
function settle(r) {
  const { players: P, pool, bets, q } = r;
  const allIns = Object.entries(bets)
    .filter(
      ([id, slip]) =>
        Object.values(slip).reduce((a, b) => a + b, 0) === P[id].fiches,
    )
    .map(([id]) => P[id].name);
  const deltas = {},
    highlights = [],
    refills = [];
  for (const p of Object.values(P)) {
    deltas[p.id] = 0;
    const right = pool.some((c) => c.isCorrect && c.authors.includes(p.id));
    p.correct += Number(right);
    p.correctStreak = right ? p.correctStreak + 1 : 0;
  }
  const revealed = pool.map((c) => {
    const payouts = {},
      victims = [];
    for (const [id, slip] of Object.entries(bets)) {
      const n = slip[c.id];
      if (!n) continue;
      P[id].plays++;
      if (c.isCorrect) {
        P[id].hits++;
        deltas[id] += n;
        payouts[id] = n;
        continue;
      }
      deltas[id] -= n;
      P[id].lost += n;
      // A co-author cannot collect their own bet. Rotate the remainder via a fair shuffle.
      const others = shuffle(c.authors.filter((x) => x !== id));
      if (others.length) victims.push(P[id].name);
      others.forEach((pid, i) => {
        const part =
          Math.floor(n / others.length) + Number(i < n % others.length);
        if (!part) return;
        deltas[pid] += part;
        P[pid].bluff += part;
        payouts[pid] = (payouts[pid] || 0) + part;
        const a = (P[pid].against[id] ??= { times: 0, sum: 0 });
        a.times++;
        a.sum += part;
      });
    }
    const authorName = c.authors.map((id) => P[id].name).join(" & ");
    if (victims.length)
      highlights.push({
        type: "bluff_success",
        playerName: authorName,
        victimNames: victims,
        chipsWon: Object.values(payouts).reduce((a, b) => a + b, 0),
      });
    return { ...c, authorName, payouts };
  });
  highlights.sort((a, b) => b.chipsWon - a.chipsWon);
  for (const p of Object.values(P)) {
    p.fiches += deltas[p.id];
    if (!p.fiches && r.round < rules.rounds) {
      p.fiches = rules.reentry;
      deltas[p.id] += rules.reentry;
      refills.push(p.name);
    }
    p.gain = Math.max(p.gain, deltas[p.id]);
    if (p.correctStreak >= 3)
      highlights.push({
        type: "correct_streak",
        playerName: p.name,
        streak: p.correctStreak,
      });
  }
  const best = Object.values(P).sort((a, b) => deltas[b.id] - deltas[a.id])[0];
  if (deltas[best.id] > 0)
    highlights.push({
      type: "round_gain",
      playerName: best.name,
      delta: deltas[best.id],
    });
  return {
    allIns,
    correctAnswer: q.answer,
    hint: q.hint,
    source: q.source,
    pool: revealed,
    bets,
    deltas,
    players: publicPlayers(r),
    highlights: highlights.slice(0, 2),
    refills,
    round: r.round,
    total: rules.rounds,
    isLastRound: r.round === rules.rounds,
  };
}
function awards(r) {
  const ps = Object.values(r.players),
    out = [];
  for (const field of ["bluff", "correct", "gain", "accuracy", "lost"]) {
    const score = (p) =>
      field === "accuracy"
        ? p.plays >= 3
          ? Math.round((p.hits * 100) / p.plays)
          : 0
        : p[field];
    const max = Math.max(...ps.map(score));
    if (max && ps.some((p) => score(p) !== max))
      out.push({
        field,
        name: ps
          .filter((p) => score(p) === max)
          .map((p) => p.name)
          .join(" & "),
        value: max,
      });
  }
  const rival = ps
    .flatMap((p) =>
      Object.entries(p.against).map(([id, a]) => ({
        ...a,
        name: p.name,
        other: r.players[id].name,
      })),
    )
    .sort((a, b) => b.times - a.times || b.sum - a.sum)[0];
  if (rival?.times >= 2) out.push({ ...rival, field: "rival" });
  return out;
}
module.exports = {
  rules,
  norm,
  key,
  shuffle,
  cards,
  validBets,
  reset,
  settle,
  awards,
  publicPlayers,
};
