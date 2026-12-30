// All six displays share one answer key. Interpret a place only in a place question.
const { norm } = require("./game");
const languages = ["it", "en", "es", "fr", "de", "pt-BR"];
const indexes = { city: new Map(), country: new Map(), artist: new Map() };
const categories = {
  geography: "city",
  olympics: "city",
  places: "city",
  football: "country",
  brands: "country",
  music: "artist",
};
const language = (x) => (languages.includes(x) ? x : "it");
const clean = (x) =>
  x
    .normalize("NFKC")
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, "")
    .trim()
    .replace(/\s+/gu, " ");
function add(kind, labels, aliases = []) {
  const index = indexes[kind];
  const row = Object.fromEntries(languages.map((lang, i) => [lang, labels[i]]));
  for (const name of [...labels, ...aliases])
    if (name) index.set(norm(name), row);
}
// Localized time-zone cities (Unicode CLDR), plus common exonyms beyond that set.
for (const names of require("./cityNames.json")) add("city", names);
for (const names of [
  ["Napoli", "Naples", "Nápoles", "Naples", "Neapel", "Nápoles"],
  ["Genova", "Genoa", "Génova", "Gênes", "Genua", "Gênova"],
  ["Bologna", "Bologna", "Bolonia", "Bologne", "Bologna", "Bolonha"],
  ["Padova", "Padua", "Padua", "Padoue", "Padua", "Pádua"],
  ["Siviglia", "Seville", "Sevilla", "Séville", "Sevilla", "Sevilha"],
  ["Valencia", "Valencia", "Valencia", "Valence", "Valencia", "Valência"],
  ["Marsiglia", "Marseille", "Marsella", "Marseille", "Marseille", "Marselha"],
  ["Lione", "Lyon", "Lyon", "Lyon", "Lyon", "Lyon"],
  ["Nizza", "Nice", "Niza", "Nice", "Nizza", "Nice"],
  ["Colonia", "Cologne", "Colonia", "Cologne", "Köln", "Colônia"],
  ["Amburgo", "Hamburg", "Hamburgo", "Hambourg", "Hamburg", "Hamburgo"],
  [
    "Francoforte",
    "Frankfurt",
    "Fráncfort",
    "Francfort",
    "Frankfurt",
    "Frankfurt",
  ],
  [
    "Norimberga",
    "Nuremberg",
    "Núremberg",
    "Nuremberg",
    "Nürnberg",
    "Nurembergue",
  ],
  ["Cracovia", "Kraków", "Cracovia", "Cracovie", "Krakau", "Cracóvia"],
  [
    "Edimburgo",
    "Edinburgh",
    "Edimburgo",
    "Édimbourg",
    "Edinburgh",
    "Edimburgo",
  ],
  [
    "Città del Capo",
    "Cape Town",
    "Ciudad del Cabo",
    "Le Cap",
    "Kapstadt",
    "Cidade do Cabo",
  ],
  ["L'Aia", "The Hague", "La Haya", "La Haye", "Den Haag", "Haia"],
  [
    "Barcellona",
    "Barcelona",
    "Barcelona",
    "Barcelone",
    "Barcelona",
    "Barcelona",
  ],
  ["Losanna", "Lausanne", "Lausana", "Lausanne", "Lausanne", "Lausana"],
  ["Basilea", "Basel", "Basilea", "Bâle", "Basel", "Basileia"],
  ["Bombay", "Mumbai", "Bombay", "Bombay", "Mumbai", "Mumbai"],
  ["Monaco di Baviera", "Munich", "Múnich", "Munich", "München", "Munique"],
])
  add("city", names);
const regions = languages.map(
  (lang) => new Intl.DisplayNames(lang, { type: "region", fallback: "none" }),
);
for (let i = 0; i < 676; i++) {
  const code = String.fromCharCode(65 + Math.floor(i / 26), 65 + (i % 26));
  const labels = regions.map((r) => r.of(code));
  if (labels.every(Boolean)) add("country", labels);
}
function catalog(bank, approved = []) {
  // Only reviewed expansions have aligned filler arrays. The built-in bank
  // derives its fillers from the other answers, which are registered below.
  for (const q of approved) {
    const kind = categories[q.cat];
    if (!kind || q.kind !== "name") continue;
    q.en.fakes.forEach((text, i) => {
      const labels = languages.map((l) => q[l].fakes[i]);
      if (labels.every(Boolean))
        add(kind, kind === "artist" ? labels.fill(text) : labels);
    });
  }
  for (const q of bank) {
    const kind = categories[q.cat];
    if (q.kind !== "name" || !kind) continue;
    const labels = languages.map((l) => q[l].answer);
    // A group name is never translated as a common noun.
    if (kind === "artist") labels.fill(q.en.answer);
    add(kind, labels, [
      ...languages.flatMap((l) => q[l].aliases),
      q.en.answer.replace(/^The /, ""),
    ]);
  }
  for (const [kind, name, ...other] of [
    ["city", "New York", "NYC", "New York City"],
    ["city", "Rio de Janeiro", "Rio"],
    ["city", "Washington DC", "Washington", "Washington D.C."],
    ["city", "Havana", "Avana"],
    ["city", "Cairo", "El Cairo"],
    ["city", "Kraków", "Krakow", "Cracow"],
    ["city", "Beijing", "Pekin", "Peking"],
    [
      "country",
      "United States",
      "USA",
      "US",
      "EEUU",
      "EE UU",
      "EUA",
      "États-Unis d’Amérique",
      "Stati Uniti d'America",
      "United States of America",
    ],
    ["country", "United Kingdom", "UK", "GB", "Royaume Uni"],
    ["country", "Netherlands", "Holland", "Olanda", "Holanda", "Hollande"],
    ["country", "Germany", "Germania", "Deutschland"],
    ["country", "West Germany", "RFT", "BRD", "FRG", "Alemania Federal", "RFA"],
    ["country", "Turkey", "Türkiye"],
    [
      "country",
      "Czechia",
      "Repubblica Ceca",
      "Czech Republic",
      "République tchèque",
      "República Checa",
    ],
    ["artist", "AC/DC", "ACDC", "AC DC"],
  ]) {
    const idx = indexes[kind],
      row = idx.get(norm(name));
    if (row) for (const alt of other) idx.set(norm(alt), row);
  }
}
function label(q, text, lang) {
  if (q.numeric) return text;
  if (q.variants) {
    const value = norm(text);
    for (const row of Object.values(q.variants)) {
      if (norm(row.answer) === value) return q.variants[lang].answer;
      const i = row.fakes.findIndex((x) => norm(x) === value);
      if (i >= 0) return q.variants[lang].fakes[i];
    }
  }
  const kind = categories[q.cat];
  return (
    indexes[kind]?.get(norm(text))?.[lang] ??
    text.replace(/^\p{Ll}/u, (c) => c.toUpperCase())
  );
}
module.exports = { catalog, language, languages, label, clean };
