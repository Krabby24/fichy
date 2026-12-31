const { reset, settle } = require("../game");
let seed = 12345;
const rand = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296;
// Synthetic players: one in four knows the fact, others select truth 35% of the time.
// Each bets half or all of available budget. No inference about human behavior.
for (const n of [2, 4, 8]) {
  let early = 0,
    zeros = 0,
    changes = 0;
  const trials = 1500;
  for (let j = 0; j < trials; j++) {
    const ps = Array.from({ length: n }, (_, i) => {
      const p = { id: "p" + i, name: "p" + i };
      reset(p);
      return p;
    });
    const players = Object.fromEntries(ps.map((p) => [p.id, p]));
    let leader;
    for (let round = 1; round <= 6; round++) {
      const known = ps.filter(() => rand() < 0.25);
      const pool = [
        { id: "truth", isCorrect: true, authors: known.map((p) => p.id) },
        ...ps
          .filter((p) => !known.includes(p))
          .map((p) => ({ id: p.id, authors: [p.id] })),
      ];
      while (pool.length < 4)
        pool.push({ id: "extra" + pool.length, authors: [] });
      const bets = {};
      for (const p of ps) {
        const wrong = pool.filter(
          (x) => !x.isCorrect && !x.authors.includes(p.id),
        );
        const card =
          known.includes(p) || rand() < 0.35
            ? pool[0]
            : wrong[Math.floor(rand() * wrong.length)];
        bets[p.id] = {
          [card.id]: rand() < 0.5 ? Math.ceil(p.fiches / 2) : p.fiches,
        };
      }
      const res = settle({ round, pool, players, bets, q: {} });
      zeros += res.refills.length;
      const sorted = [...ps].sort((a, b) => b.fiches - a.fiches);
      if (round === 3 && sorted[0].fiches > sorted[1].fiches) {
        leader = sorted[0];
        early++;
      }
      if (round === 6 && leader && leader.fiches < sorted[0].fiches) changes++;
    }
  }
  console.log({ n, trials, refills: zeros, early, changes });
}
