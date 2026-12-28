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
    await h.waitForSelector(".hero-render");
    await h.evaluate(() =>
      Promise.all(Array.from(document.images).map((i) => i.decode())),
    );
    await h.waitForSelector(".hero-render.running");
    await h.locator(".still-life").click();
    const paused = await h.locator(".hero-render").evaluate((el) =>
      el
        .getAnimations({ subtree: true })
        .filter((x) => x.effect.target.matches("[data-drop]"))
        .every((a) => a.playState === "paused"),
    );
    if (!paused) throw Error("Stack animation did not pause");
    await h.locator(".still-life").click();
    await h.waitForTimeout(500);
    await h.screenshot({ path: "home.png" });
    await g.goto(url);
    await g.locator(".home").waitFor();
    await g.waitForTimeout(460);
    await g.screenshot({ path: "desktop.png" });
    for (const lang of ["es", "fr", "de", "pt-BR", "en", "it"]) {
      await g.selectOption("select", lang);
      await g.locator(".home-controls>.button-link").click();
      await g.locator("dialog").waitFor();
      await g.keyboard.press("Escape");
      await g.locator(".home-actions button").first().click();
      await g.locator(".brand").click();
    }
    await h.locator(".home-actions button").first().click();
    if (await h.locator("form select").count())
      throw Error("Shared language picker");
    await h.fill("input", "Marco");
    await h.locator("form button").click();
    let code = await h.innerText(".room-code");
    await Promise.all(
      pages.slice(1).map(async (p, i) => {
        await p.goto(url + "/?room=" + code);
        await p.selectOption("select", ["en", "es", "fr"][i]);
        await p.fill("#guest-name", "Guest " + i);
        await p.locator("form button").click();
        await p.locator(".lobby-grid").waitFor();
      }),
    );
    await h.locator(".invite img").waitFor();
    await h.screenshot({ path: "lobby.png" });
    await h.locator(".lobby-actions button").click();
    await Promise.all([h, g, k].map((p) => p.locator(".vote").click()));
    await h.waitForSelector(".vote", { state: "detached" });
    await h.waitForSelector("#bluff-answer");
    await h.screenshot({ path: "answer.png" });
    for (const [i, p] of pages.entries()) {
      const lang = ["it", "en", "es", "fr"][i];
      const q = game.rooms.get(code).q;
      const expected = require("../questions").display(q, lang).question;
      if ((await p.innerText(".question")) !== expected)
        throw Error("Wrong question language " + lang);
    }
    h.once("dialog", (d) => d.dismiss());
    await h.locator(".brand").click();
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
        await k.screenshot({ path: "tinyBet.png" });
        if ((await g.locator("select").inputValue()) !== "en")
          throw Error("Guest locale lost on resume");
      }
      await Promise.all(
        pages.map(async (p) => {
          await p.locator(".answer-option").first().click();
          await p.locator(".chip-row button").first().click();
          if (round === 1 && p === g) {
            await g.selectOption("select", "de");
            await g.waitForSelector("html[lang=de]");
            if (!(await g.locator(".has-bet").count()))
              throw Error("Language switch cleared slip");
          }
          if (round === 1) {
            await p.locator(".answer-option").nth(1).click();
            await p.locator(".all-in").click();
          }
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
      if (await p.evaluate(() => document.body.scrollWidth > innerWidth))
        throw Error("Horizontal overflow");
    await h.locator(".results-actions .button-primary").click();
    await h.waitForSelector("#bluff-answer");
    h.once("dialog", (d) => d.accept());
    await h.locator(".brand").click();
    await h.waitForSelector(".home");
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
