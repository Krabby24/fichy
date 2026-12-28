const { chromium } = require("playwright");
(async () => {
  let b = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ["--no-sandbox"],
  });
  try {
    const game = require("../index").createGame({ log: () => {} });
    await new Promise((resolve) => game.server.listen(0, "127.0.0.1", resolve));
    let url = "http://127.0.0.1:" + game.server.address().port,
      pages = [],
      errors = [];
    for (let i = 0; i < 4; i++) {
      let p = await b.newPage({
        viewport:
          i === 1
            ? { width: 1280, height: 820 }
            : { width: i === 2 ? 320 : 390, height: 780 },
        reducedMotion: i === 2 ? "reduce" : "no-preference",
      });
      p.setDefaultTimeout(12000);
      p.on("pageerror", (e) => {
        errors.push(e.message);
        console.error(e.message);
      });
      pages.push(p);
    }
    let [h, g, k, m] = pages;
    await h.goto(url);
    await h.locator(".home").waitFor();
    await h.screenshot({ path: "home.png" });
    await h.locator(".home-actions button").first().click();
    await h.fill("input", "Marco");
    await h.locator("form button").click();
    let code = await h.innerText(".room-code");
    await Promise.all(
      pages.slice(1).map(async (p, i) => {
        await p.goto(url + "/?room=" + code);
        await p.fill("#guest-name", "Guest " + i);
        await p.locator("form button").click();
        await p.locator(".lobby-grid").waitFor();
      }),
    );
    await h.locator(".invite img").waitFor();
    await h.screenshot({ path: "lobby.png" });
    await h.locator(".lobby-actions button").click();
    for (let round = 1; round <= 6; round++) {
      await Promise.all(
        pages.map(async (p, i) => {
          await p.fill("#bluff-answer", i < 2 ? "1990" : "1991");
          await p.locator("form button").click();
        }),
      );
      await h.waitForSelector(".bet-tray");
      if (round === 1) {
        await g.reload();
        await g.waitForSelector(".bet-tray");
        await h.screenshot({ path: "bet.png" });
      }
      await Promise.all(
        pages.map(async (p) => {
          await p.locator(".answer-option").first().click();
          await p.locator(".chip-row button").first().click();
          await p.locator(".bet-tray .button-primary").click();
        }),
      );
      await h.waitForSelector(".round-show");
      if (round === 1) {
        await k.reload();
        await k.waitForSelector(".round-show");
      }
      await h.locator(".results-actions button.button-primary").click();
      console.log("Round", round);
    }
    await h.locator(".winner-crown").waitFor();
    await h.screenshot({ path: "final.png", fullPage: true });
    const download = h.waitForEvent("download");
    await h.locator(".prizes button").click();
    console.log((await download).suggestedFilename());
    for (const p of pages)
      console.log(
        await p.evaluate(() => [innerWidth, document.body.scrollWidth]),
      );
    await h.locator(".results-actions .button-primary").click();
    await h.waitForSelector("#bluff-answer");
    if (errors.length) throw Error(errors.join());
    game.close();
    console.log("OK rematch");
  } finally {
    await b.close();
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
