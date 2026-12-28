const groups = require("./facts.json");
const bank = [];
const translations = require("./translations.json");
for (const [cat, { kind, source, rows }] of Object.entries(groups)) {
  for (const [id, it, en, a, b, hi, he] of rows) {
    function variant(question, answer, hint, col) {
      const fakes =
        kind === "name"
          ? [
              ...new Set(
                rows
                  .map((row) => row[col])
                  .filter(
                    (v) =>
                      v !== answer &&
                      !(/German/.test(v) && /German/.test(answer)),
                  ),
              ),
            ]
          : [];
      return { question, answer, hint, fakes, aliases: [...new Set([a, b])] };
    }
    const extra = {};
    for (const [lang, [question, answer, hint]] of Object.entries(
      translations[id],
    )) {
      const v = variant(question, answer, hint, 4);
      if (kind === "name")
        v.fakes = [
          ...new Set(
            rows
              .filter(
                (r) => r[4] !== b && !(/German/.test(r[4]) && /German/.test(b)),
              )
              .map((r) => translations[r[0]][lang][1]),
          ),
        ];
      extra[lang] = v;
    }
    bank.push({
      ...extra,
      id,
      cat,
      kind,
      source,
      it: variant(it, a, hi, 3),
      en: variant(en, b, he, 4),
    });
  }
}
module.exports = bank;
