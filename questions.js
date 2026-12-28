const bank = [...require("./bank"), ...require("./approved.json")];
const { shuffle, norm } = require("./game");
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
  const also = aliases.find((a) => a.includes(answer)) || [];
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
    source: item.source,
    numeric: item.kind !== "name",
    fakes,
    aliases: [...data.aliases, ...also, answer.replace(/^The /, "")],
  };
}
function deal(lang, seen, recent) {
  const categories = [...new Set(bank.map((q) => q.cat))];
  const pick = (kind) =>
    shuffle(
      categories.filter((c) =>
        bank.some((q) => q.cat === c && q.kind === kind),
      ),
    );
  const plan = shuffle([
    pick("year")[0],
    pick("count")[0],
    ...pick("name").slice(0, 4),
  ]);
  return plan.map((cat) => {
    const options = shuffle(bank.filter((q) => q.cat === cat));
    const score = (q) =>
      1000 * Number(seen.includes(q.id)) + (recent.lastIndexOf(q.id) + 1);
    const q = options.sort((a, b) => score(a) - score(b))[0];
    seen.push(q.id);
    recent.push(q.id);
    if (seen.length > 100) seen.shift();
    if (recent.length > 100) recent.shift();
    return local(q, lang);
  });
}
module.exports = { deal, local, bank };
