const groups = require("./facts.json");
const bank = [];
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
    bank.push({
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
