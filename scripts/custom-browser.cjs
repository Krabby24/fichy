// End-to-end test of the actual socket/UI flow with controlled latency, no API key.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { createGame } = require("../index");
const { createCustom } = require("../custom");
const { languages } = require("../answers");

const langs = (fn) => Object.fromEntries(languages.map((l) => [l, fn(l)]));
let ready,
  jobs = 0;
const generate = async ({ stage, level, title }) => {
  assert.equal(title, "Motori");
  assert.equal(level, "expert");
  stage("checking");
  const n = ++jobs;
  if (n === 1) await new Promise((r) => (ready = r));
  else throw Object.assign(Error(), { reason: "customQuality" });
  return {
    titles: langs((l) => (l === "it" ? "Motori" : "Cars")),
    questions: Array.from({ length: 8 }, (_, i) => {
      const numeric = i < 4;
      const variants = langs((l) => ({
        question: l + " Test " + i + "?",
        hint: "Hint",
        answer: numeric ? String(100 + i) : "Brand" + i,
        fakes: numeric ? ["110", "120", "130"] : ["ONE", "TWO", "THREE"],
      }));
      return {
        id: "test" + i,
        angle: String(i),
        numeric,
        variants,
        kind: numeric ? "count" : "name",
        cat: "custom",
        source: "https://example.org/" + i,
        aliases: [],
        ...variants.en,
      };
    }),
  };
};

(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ["--no-sandbox"],
  });
  const game = createGame({
    log: () => {},
    custom: createCustom({ generate, folder: null }),
  });
  try {
    await new Promise((resolve) => game.server.listen(0, "127.0.0.1", resolve));
    const url = "http://127.0.0.1:" + game.server.address().port;
    const errors = [];
    const h = await b.newPage({ viewport: { width: 390, height: 810 } });
    const g = await b.newPage({
      viewport: { width: 320, height: 680 },
      reducedMotion: "reduce",
    });
    for (const p of [h, g]) {
      p.setDefaultTimeout(10500);
      p.on("pageerror", (e) => errors.push(e.message));
    }
    await h.goto(url);
    await h.locator(".home-actions button").first().click();
    await h.fill("#host-name", "Marco");
    await h.locator(".mode-choice label").last().click();
    await h.locator(".suggestions button").first().click();
    await h.locator(".level-choice label").last().click();
    await h.waitForTimeout(360);
    await h.screenshot({ path: "mode.png", fullPage: true });
    await h.locator("form button[type=submit]").click();
    const code = await h.innerText(".room-code");
    await g.goto(url + "/?room=" + code);
    await g.selectOption("select", "en");
    await g.fill("#guest-name", "Alex");
    await g.locator("form button").click();
    await g.waitForSelector(".investigating");
    assert.equal(await h.locator(".lobby-actions button").isDisabled(), true);
    assert.equal(await g.locator(".preparation button").count(), 0);
    await h.screenshot({ path: "investigation.png", fullPage: true });
    await g.reload();
    await g.waitForSelector(".investigating");
    assert.equal(
      await g
        .locator(".investigating")
        .evaluate((el) => el.getAnimations({ subtree: true }).length),
      0,
    );
    ready();
    await g.waitForSelector(".steps .done:nth-child(4)");
    assert.ok((await g.innerText(".custom-status")).includes("Cars"));
    await h.locator(".lobby-actions button").click();
    await Promise.all([h, g].map((p) => p.locator(".vote").click()));
    await h.waitForSelector(".vote", { state: "detached" });
    let numbers = 0;
    for (let i = 1; i <= 6; i++) {
      await Promise.all([h, g].map((p) => p.waitForSelector("#bluff-answer")));
      const q = game.rooms.get(code).q;
      numbers += Number(q.numeric);
      assert.equal(await h.innerText(".question"), q.variants.it.question);
      assert.equal(await g.innerText(".question"), q.variants.en.question);
      await Promise.all(
        [h, g].map(async (p) => {
          await p.fill("#bluff-answer", "1999");
          await p.locator("form button").click();
          await p.locator(".answer-option").first().click();
          await p.locator(".chip-row button").first().click();
          await p.locator(".bet-tray .button-primary").click();
          await p.waitForSelector(".fact-source");
          assert.equal(
            await p.locator(".fact-source").getAttribute("href"),
            q.source,
          );
        }),
      );
      await h.locator(".results-actions .button-primary").click();
    }
    assert.equal(numbers, 3);
    assert.equal(game.rooms.get(code).played.size, 7);
    await h.waitForSelector(".share-theme");
    await h.locator(".results-actions .button-primary").click();
    await h.waitForSelector("#retry");
    assert.equal(jobs, 1);
    await h.locator(".preparation form button").click();
    await h.waitForFunction(() =>
      document
        .querySelector(".custom-status")
        .innerText.includes("Mancano carte"),
    );
    assert.equal(jobs, 2);
    await h.locator(".preparation .button-link").click();
    await h.waitForSelector(".preparation", { state: "detached" });
    assert.equal(await h.innerText(".room-code"), code);
    await h.locator(".lobby-actions button").click();
    await g.waitForSelector("#bluff-answer");
    assert.deepEqual(errors, []);
    console.log(
      "OK Custom, QR, resume, replacement, 3+3, playback, rematch failure and Classic fallback",
    );
  } finally {
    game.close();
    await b.close();
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
