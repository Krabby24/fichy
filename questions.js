const bank = [...require("./bank"), ...require("./approved.json")];
const { shuffle } = require("./game");
const { catalog } = require("./answers");
catalog(bank, require("./approved.json"));
const byId = new Map(bank.map((q) => [q.id, q]));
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
    cat: item.cat,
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
const token = (id) =>
  tokens.get(id) ?? createHash("sha256").update(id).digest("hex").slice(0, 12);
// Select in order of exposure, not by a fixed quota from a small category.
// A year can replace an exhausted count bucket. Keep two numeric slots.
function plan(seen, recent, players, reserved = new Set()) {
  const ages = new Map(seen.map((id, i) => [id, i + 1]));
  const histories = players.map(
    (p) => new Map([...p.history].map((id, i) => [id, i + 1])),
  );
  const previous = new Set([
    ...seen.slice(-6),
    ...players.flatMap((p) =>
      [...p.history].slice(-6).map((t) => fromToken.get(t)),
    ),
  ]);
  const lastCategories = new Set([...previous].map((id) => byId.get(id)?.cat));
  const lastAnswers = new Set(
    [...previous].map((id) => byId.get(id)?.en.answer),
  );
  const used = new Set([...reserved].map((id) => byId.get(id)?.cat)),
    answers = new Set([...reserved].map((id) => byId.get(id)?.en.answer));
  const ready = shuffle(bank).map((q) => {
    const exposures = histories
      .map((h) => h.get(token(q.id)) || 0)
      .filter(Boolean);
    return {
      q,
      shown: exposures.length,
      age: Math.max(0, ...exposures),
      room: ages.get(q.id) || 0,
      global: recent.lastIndexOf(q.id) + 1,
    };
  });
  const fresh = ready.filter(
    (x) => !x.room && !x.shown && !reserved.has(x.q.id),
  );
  const remaining = new Map();
  for (const { q } of fresh)
    remaining.set(q.cat, (remaining.get(q.cat) || 0) + 1);
  const games = Math.max(1, Math.floor(fresh.length / 6));
  // Distribute extra numeric rounds through the cycle instead of ending with six dates.
  const numeric = fresh.filter((x) => x.q.kind !== "name").length;
  const third =
    numeric > 2 * games && (numeric >= 3 * games || games % 4 === 1);
  const pick = (kind, requiredNumeric = false, preferKind = false) => {
    const eligible = ready.filter(
      ({ q }) => !reserved.has(q.id) && (!requiredNumeric || q.kind !== "name"),
    );
    const rank = ({ q, shown, age, room, global }) => [
      Number(!!room || !!shown),
      Number(!!room),
      shown,
      Math.max(room, age),
      Number(preferKind && q.kind !== kind),
      Number(used.has(q.cat)),
      Number((q.kind === "name") !== (kind === "name")),
      -Math.floor((remaining.get(q.cat) || 0) / games),
      Number(q.kind !== kind),
      Number(answers.has(q.en.answer)),
      Number(lastAnswers.has(q.en.answer)),
      Number(lastCategories.has(q.cat)),
      global,
    ];
    let best, score;
    for (const candidate of eligible) {
      const next = rank(candidate);
      const diff = score ? next.findIndex((x, i) => x !== score[i]) : -1;
      if (!score || (diff !== -1 && next[diff] < score[diff])) {
        best = candidate.q;
        score = next;
      }
    }
    used.add(best.cat);
    answers.add(best.en.answer);
    reserved.add(best.id);
    return best;
  };
  return { pick, third };
}
const fromToken = new Map([...tokens].map(([id, t]) => [t, id]));
function record(q, seen, recent, lang = "en") {
  seen.push(q.id);
  recent.push(q.id);
  if (seen.length > 350) seen.shift();
  if (recent.length > 100) recent.shift();
  return local(q, lang);
}
function deal(lang, seen, recent, players = []) {
  const { pick, third } = plan(seen, recent, players);
  const deck = shuffle([
    pick("count", true),
    pick("year", true),
    pick(third ? "year" : "name"),
    ...Array.from({ length: 3 }, () => pick("name")),
  ]);
  return deck.map((q) => record(q, seen, recent, lang));
}
function replace(r, recent, players) {
  const excluded = new Set([r.q.id, ...r.deck.map((q) => q.id), ...r.played]);
  const { pick } = plan(r.seen, recent, players, excluded);
  const q = pick(r.q.kind, r.q.numeric, true);
  return record(q, r.seen, recent);
}
function display(q, lang) {
  return q.variants?.[lang] ?? byId.get(q.id)[lang];
}
module.exports = { deal, local, bank, replace, token, display };
