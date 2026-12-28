const bank = [...require("./bank"), ...require("./approved.json")];
const { shuffle } = require("./game");
const aliases = [
  [
    "USA",
    "Stati Uniti",
    "United States",
    "United States of America",
    "Stati Uniti d’America",
  ],
  ["United Kingdom", "UK", "Regno Unito"],
  ["New York", "New York City", "NYC"],
  ["Paesi Bassi", "Olanda", "Netherlands", "Holland"],
  ["Washington DC", "Washington D.C.", "Washington"],
  ["Rio de Janeiro", "Rio"],
  ["Il Cairo", "Cairo"],
  ["AC/DC", "ACDC"],
  ["L’Avana", "Avana", "Havana"],
];
function local(item, lang) {
  const data = item[lang],
    answer = data.answer;
  const variants = Object.values(item)
    .filter((x) => x?.answer)
    .map((x) => x.answer);
  const also = aliases.find((a) => variants.some((v) => a.includes(v))) || [];
  let fakes = data.fakes;
  if (item.kind === "year" || item.kind === "count") {
    const n = Number(answer);
    const offsets =
      item.kind === "year"
        ? [1, 2, 3, 4, 5, 6, 8, 10]
        : [1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24];
    fakes = offsets
      .flatMap((x) => [n - x, n + x])
      .filter(
        (x) =>
          x > 0 &&
          (item.kind === "year" ? x <= 2025 : x <= Math.max(9, n * 1.5)),
      )
      .map(String);
  }
  return {
    ...data,
    id: item.id,
    kind: item.kind,
    source: item.source,
    numeric: item.kind !== "name",
    fakes,
    aliases: [
      ...data.aliases,
      ...also,
      ...variants,
      answer.replace(/^The /, ""),
    ],
  };
}
const { createHash } = require("node:crypto");
const tokens = new Map(
  bank.map((q) => [
    q.id,
    createHash("sha256").update(q.id).digest("hex").slice(0, 12),
  ]),
);
const token = (id) => tokens.get(id);
function choose(options, lang, seen, recent, players) {
  // Prefer a new fact for everyone, then the least exposed. Break ties at random.
  const history = new Set(seen);
  const histories = players.map(
    (p) => new Map([...p.history].map((id, i) => [id, i + 1])),
  );
  const scores = shuffle(options).map((q) => ({
    q,
    score:
      (history.has(q.id) ? 100000 + seen.lastIndexOf(q.id) : 0) +
      histories.reduce(
        (n, h) =>
          n +
          (h.has(token(q.id))
            ? 1000 + Math.min(350, h.get(token(q.id))) / 4
            : 0),
        0,
      ) +
      recent.lastIndexOf(q.id) +
      1,
  }));
  const q = scores.sort((a, b) => a.score - b.score)[0].q;
  seen.push(q.id);
  recent.push(q.id);
  if (seen.length > 350) seen.shift();
  if (recent.length > 100) recent.shift();
  return local(q, lang);
}
function deal(lang, seen, recent, players = []) {
  const pool = bank.filter((q) => q[lang]);
  const deck = [];
  const used = new Set();
  for (const kind of ["count", "year", "name", "name", "name", "name"]) {
    const options = pool.filter((q) => q.kind === kind && !used.has(q.cat));
    const q = choose(options, lang, seen, recent, players);
    used.add(options.find((x) => x.id === q.id).cat);
    deck.push(q);
  }
  return shuffle(deck);
}
function replace(r, recent, players) {
  const cat = bank.find((q) => q.id === r.q.id).cat;
  const options = bank.filter(
    (q) => q[r.lang] && q.cat === cat && q.id !== r.q.id,
  );
  return choose(options, r.lang, r.seen, recent, players);
}
module.exports = { deal, local, bank, replace, token };
