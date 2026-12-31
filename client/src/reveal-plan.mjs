// The server owns every amount. This plan only decides when it becomes visible.
function pieces(amount, limit) {
  const values = [];
  // Make even a small win visible. Large pots travel in higher denominations.
  for (const value of [50, 25, 10, 5, 2, 1]) {
    if (value > 1 && amount <= Math.min(limit, 3) && !values.length) continue;
    while (amount >= value && values.length < limit - 1) {
      values.push(value);
      amount -= value;
    }
  }
  if (amount) values.push(amount);
  return values;
}

export function planReveal({ pool }) {
  const bluffs = pool.filter((c) => !c.isCorrect);
  const truth = pool.find((c) => c.isCorrect);
  const paid = (c) => Object.keys(c.payouts).length > 0;
  // UUID order is random but shared by every viewer. Save the successful
  // bluffs for later, without changing the letter on any card.
  bluffs.sort(
    (a, b) => Number(paid(a)) - Number(paid(b)) || (a.id < b.id ? -1 : 1),
  );
  const order = [...bluffs, truth];
  const frames = [{ at: 0, phase: "deal", shown: 0 }];
  let at = 480;
  const crowded = pool.length > 6;
  for (const [index, c] of order.entries()) {
    if (c.isCorrect) {
      frames.push({ at, phase: "hold", shown: index, sound: "hold" });
      at += 730;
    }
    frames.push({
      at,
      phase: "turn",
      shown: index + 1,
      card: c.id,
      sound: "turn",
    });
    frames.push({
      at: at + 315,
      phase: c.isCorrect ? "truth" : "face",
      shown: index + 1,
      card: c.id,
      sound: c.isCorrect ? "win" : paid(c) ? "bluff" : null,
    });
    at += c.isCorrect
      ? 1660
      : paid(c)
        ? crowded
          ? 1300
          : 1650
        : crowded
          ? 770
          : 940;
  }
  const flights = [];
  const routes = order.flatMap((c) =>
    Object.entries(c.payouts).map(([id, amount]) => ({
      card: c.id,
      id,
      amount,
    })),
  );
  for (const [route, { card, id, amount }] of routes.entries()) {
    const start = route * Math.min(290, 1450 / Math.max(1, routes.length - 1));
    pieces(amount, routes.length > 6 ? 1 : routes.length > 3 ? 2 : 5).forEach(
      (value, i) => {
        const delay = Math.round(start + i * 100);
        flights.push({ card, id, value, delay, duration: 650, index: i });
      },
    );
  }
  const payAt = at;
  if (flights.length) {
    frames.push({ at, phase: "pay", shown: pool.length, sound: "payout" });
    at += Math.max(...flights.map((f) => f.delay + f.duration)) + 420;
  }
  frames.push({ at, phase: "done", shown: pool.length });
  return { order: order.map((c) => c.id), frames, flights, payAt };
}
