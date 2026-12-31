const express = require("express"),
  http = require("node:http"),
  path = require("node:path");
const { Server } = require("socket.io");
const { randomInt, randomUUID } = require("node:crypto");
const {
  rules,
  norm,
  cards,
  validBets,
  reset,
  settle,
  awards,
  publicPlayers,
} = require("./game");
const { deal, replace, display, token: factToken } = require("./questions");
const { language, label, clean } = require("./answers");
const { createCustom, settings, select } = require("./custom");
const avatarIds = Array.from({ length: 8 }, (_, id) => id);

function freeAvatars(room) {
  const taken = new Set(Object.values(room.players).map((p) => p.avatar));
  return avatarIds.filter((id) => !taken.has(id));
}

function createGame({
  log = (x) => console.log(JSON.stringify(x)),
  seconds = rules,
  grace = 7000,
  custom = createCustom(),
  ttl = 30 * 60 * 1000,
} = {}) {
  const app = express(),
    server = http.createServer(app);
  const origins = (process.env.CLIENT_ORIGIN || "").split(",").filter(Boolean);
  const io = new Server(server, {
    maxHttpBufferSize: 8192,
    cors: { origin: origins },
    allowRequest(req, cb) {
      const from = req.headers.origin;
      cb(
        null,
        !from ||
          origins.includes(from) ||
          ["https://", "http://"].some((s) => s + req.headers.host === from),
      );
    },
  });
  const rooms = new Map(),
    recent = [];
  app.get("/health", (_, res) =>
    res.json({ status: "Fichy server running", version: 2, rooms: rooms.size }),
  );
  app.use(express.static(path.join(__dirname, "dist"), { maxAge: 0 }));
  const connected = (r) => Object.values(r.players).filter((p) => p.connected);
  const voting = (r) =>
    r.phase === "answering" &&
    !r.swapped &&
    (!r.custom || r.spares.some((q) => q.numeric === r.q.numeric)) &&
    Date.now() - r.started < 10000 &&
    !Object.keys(r.answers).length;
  function emit(r, only) {
    const players = publicPlayers(r);
    for (const p of only ? [only] : connected(r)) {
      const localized = r.q && display(r.q, p.lang);
      const text = (c) =>
        c.isCorrect ? localized.answer : label(r.q, c.text, p.lang);
      const view = {
        me: p.id,
        custom: r.custom
          ? {
              title: r.custom.titles?.[p.lang] || "",
              level: r.custom.settings.level,
              stage: r.custom.stage,
              error: r.custom.error,
              // A rejected or unmoderated title is never broadcast.
              edit:
                p.id === r.host &&
                p.id === r.custom.author &&
                r.phase === "lobby"
                  ? r.custom.settings.title
                  : undefined,
            }
          : undefined,
        code: r.code,
        hostId: r.host,
        language: p.lang,
        alternateAvatar: r.phase === "lobby" && p.alternateAvatar,
        players,
        phase: r.phase,
        round: r.round,
        game: r.game,
        total: rules.rounds,
        revision: r.revision || 0,
        vote: voting(r)
          ? {
              voted: r.votes.has(p.id),
              count: connected(r).filter((x) => r.votes.has(x.id)).length,
              need: Math.floor(connected(r).length / 2) + 1,
            }
          : null,
        fact: r.q ? factToken(r.q.id) : undefined,
        numeric: r.q?.numeric,
        remaining: Math.max(0, r.deadline - Date.now()),
        duration: r.duration,
        question: localized?.question,
        answered: Object.keys(r.answers).length,
        submitted: Object.hasOwn(r.answers, p.id),
        placed: Object.hasOwn(r.bets, p.id),
        flagged: r.flags.has(p.id),
      };
      if (r.phase === "betting")
        view.cards = r.pool.map((c) => ({
          id: c.id,
          text: text(c),
          mine: c.authors.includes(p.id),
        }));
      if (r.phase === "results")
        Object.assign(view, {
          revealElapsed: Math.max(0, Date.now() - r.revealedAt),
          results: {
            ...r.results,
            correctAnswer: localized.answer,
            hint: localized.hint,
            pool: r.results.pool.map((c) => ({ ...c, text: text(c) })),
          },
          before: r.before,
        });
      if (r.phase === "gameover")
        Object.assign(view, {
          ranking: [...players].sort((a, b) => b.fiches - a.fiches),
          awards: awards(r),
        });
      p.socket.emit("view", view);
    }
  }
  function cancel(r) {
    const job = r.custom;
    if (job) {
      job.controller?.abort();
      job.controller = null;
      r.custom = null;
    }
  }
  function prepare(r, s, config, cacheOnly = false, refill = false) {
    const attempts = r.custom?.attempts || 0;
    cancel(r);
    r.custom = {
      settings: config,
      attempts,
      author: r.host,
      cacheOnly,
      refill,
    };
    const job = r.custom,
      start = Date.now();
    custom.prepare(r, s.handshake.address, emit).then(() => {
      if (job === r.custom)
        log({
          event: "custom",
          level: config.level,
          status: job.error || job.stage,
          failedStage: job.failedStage,
          ...job.stats,
          ms: Date.now() - start,
        });
    });
  }
  function remove(r) {
    cancel(r);
    clearTimeout(r.timer);
    rooms.delete(r.code);
    for (const p of connected(r)) {
      p.socket.data = {};
      p.socket.emit("expired");
    }
  }
  function clock(r, sec) {
    clearTimeout(r.timer);
    r.duration = sec;
    r.deadline = Date.now() + sec * 1000;
    r.timer = setTimeout(() => advance(r), sec * 1000);
  }
  function remember(p, q) {
    const t = factToken(q.id);
    p.history.delete(t);
    p.history.add(t);
    if (p.history.size > 350) p.history.delete(p.history.values().next().value);
  }
  function round(r) {
    r.round++;
    r.votes = new Set();

    r.revision = 0;
    r.answers = {};
    r.bets = {};
    r.flags = new Set();
    r.results = null;
    r.pool = [];
    r.q = r.deck.shift();
    if (r.custom) r.seen.push(r.q.id);
    r.played.add(r.q.id);
    for (const p of connected(r)) remember(p, r.q);
    r.phase = "answering";
    r.started = Date.now();
    r.before = publicPlayers(r);
    clock(r, seconds.answer);
    emit(r);
  }
  function advance(r) {
    if (!rooms.has(r.code)) return;
    if (r.phase === "answering") {
      r.pool = cards(r.q, r.answers);
      r.phase = "betting";
      r.elapsed = Date.now() - r.started;
      clock(r, seconds.bet);
    } else if (r.phase === "betting") {
      clearTimeout(r.timer);
      r.phase = "results";
      r.deadline = 0;
      r.revealedAt = Date.now();
      r.results = settle(r);

      const human = r.results.pool.filter(
        (c) => !c.isCorrect && c.authors.length,
      );
      log({
        event: "round",
        languages: [...new Set(connected(r).map((x) => x.lang))],
        fact: r.q.id,
        players: r.before.length,
        answered: Object.keys(r.answers).length,
        known: r.pool.find((c) => c.isCorrect).authors.length,
        bluffs: human.length,
        fooled: human.reduce(
          (n, c) => n + Object.values(c.payouts).reduce((a, b) => a + b, 0),
          0,
        ),
        ms: r.elapsed,
      });
      if (r.round === rules.rounds)
        log({ event: "complete", ms: Date.now() - r.gameStart });
    } else return;
    emit(r);
  }
  function check(r) {
    const actions =
      r.phase === "answering"
        ? r.answers
        : r.phase === "betting"
          ? r.bets
          : null;
    if (
      actions &&
      connected(r).length &&
      Object.values(r.players).every(
        (p) =>
          Object.hasOwn(actions, p.id) ||
          (!p.connected && Date.now() - p.offline >= grace),
      )
    )
      advance(r);
    else emit(r);
  }
  function leave(s, explicit) {
    const { room: r, player: p } = s.data;
    s.data = {};
    if (!r || p.socket !== s) return;
    p.socket = null;
    p.connected = false;
    p.offline = Date.now();
    if (explicit) {
      p.token = null;
      if (r.phase === "lobby") delete r.players[p.id];
    }
    if (explicit && !Object.values(r.players).some((x) => x.token))
      return remove(r);
    if (r.host === p.id) r.host = connected(r)[0]?.id;
    check(r);
    const at = p.offline;
    setTimeout(() => {
      if (!rooms.has(r.code) || p.connected || p.offline !== at) return;
      if (r.phase === "lobby") {
        delete r.players[p.id];
        if (!Object.keys(r.players).length) return remove(r);
      }
      check(r);
    }, grace + 5).unref();
  }
  const sweep = setInterval(
    () => {
      for (const r of rooms.values())
        if (Date.now() - r.active > ttl) remove(r);
    },
    Math.min(ttl, 30000),
  ).unref();
  io.on("connection", (s) => {
    let stamp = 0,
      count = 0;
    s.on("action", (msg, ack) => {
      if (typeof ack !== "function") return;
      if (Date.now() - stamp > 1000) {
        count = 0;
        stamp = Date.now();
      }
      if (++count > 25 || !msg || typeof msg !== "object")
        return ack("invalid");
      const { type, code, token } = msg;
      let { room: r, player: p } = s.data;
      if (type === "leave") {
        leave(s, true);
        return ack(null);
      }
      if (["create", "join", "resume"].includes(type)) {
        if (r) return ack("invalid");
        r = rooms.get(code);
        if (type === "resume") {
          p =
            r &&
            Object.values(r.players).find((x) => x.token && x.token === token);
          if (!p) return ack("expired");
          if (p.socket) {
            p.socket.data = {};
            p.socket.emit("expired");
          }
        } else {
          const name = typeof msg.name === "string" ? msg.name.trim() : "";
          if (!name || name.length > 16) return ack("invalid");
          if (type === "create") {
            if (msg.custom != null && !settings(msg.custom))
              return ack("customTopic");
            if (rooms.size >= 500) return ack("full");
            let key;
            do {
              key = Array.from(
                { length: 5 },
                () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[randomInt(32)],
              ).join("");
            } while (rooms.has(key));
            r = {
              code: key,
              players: {},
              phase: "lobby",
              round: 0,
              game: 0,
              answers: {},
              bets: {},
              flags: new Set(),
              seen: [],
              deadline: 0,
            };
            rooms.set(key, r);
            log({ event: "room" });
          }
          if (!r) return ack("missing");
          if (r.phase !== "lobby") return ack("started");
          const free = freeAvatars(r);
          if (!free.length) return ack("full");
          if (Object.values(r.players).some((x) => norm(x.name) === norm(name)))
            return ack("name");
          const avatar = free.includes(msg.avatar)
            ? msg.avatar
            : free[randomInt(free.length)];
          p = { name, avatar, id: randomUUID(), token: randomUUID() };
          p.alternateAvatar =
            avatarIds.includes(msg.avatar) && msg.avatar !== avatar;
          p.history = new Set(
            Array.isArray(msg.history)
              ? msg.history
                  .slice(-350)
                  .filter(
                    (x) => typeof x === "string" && /^[a-f0-9]{12}$/.test(x),
                  )
              : [],
          );
          reset(p);
          r.players[p.id] = p;
        }
        p.lang = language(msg.language ?? p.lang);
        if (r.q) remember(p, r.q);
        p.connected = true;
        p.socket = s;
        r.host ??= p.id;
        r.active = Date.now();
        s.data = { room: r, player: p };
        ack(null, { token: p.token, code: r.code });
        if (type === "create" && msg.custom != null)
          return prepare(r, s, settings(msg.custom));
        return emit(r);
      }
      if (type === "language" && r && p.socket === s) {
        p.lang = language(msg.language);
        ack(null);
        return emit(r, p);
      }
      if (
        !r ||
        p.socket !== s ||
        msg.round !== r.round ||
        msg.game !== r.game ||
        (msg.revision ?? 0) !== (r.revision || 0) ||
        msg.phase !== r.phase
      )
        return ack("stale");
      if (r.deadline && Date.now() >= r.deadline) {
        advance(r);
        return ack("stale");
      }
      if (r.phase === "lobby" && p.id === r.host && r.custom) {
        if (type === "classic") {
          cancel(r);
          ack(null);
          return emit(r);
        }
        if (type === "retry" && r.custom.stage === "error") {
          const config = settings(msg.custom);
          if (!config) return ack("customTopic");
          r.active = Date.now();
          ack(null);
          return prepare(r, s, config, false, true);
        }
      }
      if (type === "avatar" && r.phase === "lobby") {
        if (p.avatar !== msg.avatar && !freeAvatars(r).includes(msg.avatar))
          return ack("avatarTaken");
        p.avatar = msg.avatar;
        p.alternateAvatar = false;
      } else if (type === "seen") {
        if (!voting(r) || r.votes.has(p.id)) return ack("stale");
        r.votes.add(p.id);
        const ps = connected(r);
        if (ps.filter((x) => r.votes.has(x.id)).length > ps.length / 2) {
          log({ event: "swap", fact: r.q.id });

          r.swapped = true;
          r.revision++;
          if (r.custom) {
            r.q = r.spares.find((q) => q.numeric === r.q.numeric);
            r.seen.push(r.q.id);
          } else r.q = replace(r, recent, ps);
          r.played.add(r.q.id);
          for (const x of ps) remember(x, r.q);
          r.started = Date.now();
          clock(r, seconds.answer);
        }
      } else if (
        type === "answer" &&
        r.phase === "answering" &&
        !Object.hasOwn(r.answers, p.id)
      ) {
        const a = typeof msg.answer === "string" ? clean(msg.answer) : "";
        if (!norm(a) || a.length > 40) return ack("invalid");
        if (r.q.numeric && !/^\d{1,8}$/.test(a)) return ack("invalid");
        r.answers[p.id] = r.q.numeric ? String(Number(a)) : label(r.q, a, "en");
      } else if (
        type === "bet" &&
        r.phase === "betting" &&
        !Object.hasOwn(r.bets, p.id)
      ) {
        if (!validBets(msg.bets, r.pool, p.fiches)) return ack("invalid");
        r.bets[p.id] = msg.bets;
      } else if (
        type === "flag" &&
        r.phase === "results" &&
        !r.flags.has(p.id)
      ) {
        if (r.custom && !r.flags.size) custom.flag(r.q.id);
        r.flags.add(p.id);
        log({ event: "flag", fact: r.q.id, lang: p.lang });
      } else if (
        p.id === r.host &&
        type === "start" &&
        ["lobby", "gameover"].includes(r.phase)
      ) {
        if (connected(r).length < 2) return ack("need");
        let customDeck;
        if (r.custom) {
          if (r.custom.stage !== "ready") return ack("customPending");
          if (r.phase === "gameover") {
            r.phase = "lobby";
            r.q = null;
            r.results = null;
            r.active = Date.now();
            ack(null);
            return prepare(r, s, r.custom.settings, true);
          }
          // Guests can join after the first draft. Recheck every history at start.
          customDeck = select(r, r.custom.questions);
          if (!customDeck) {
            ack(null);
            return prepare(r, s, r.custom.settings, true);
          }
        }
        for (const x of Object.values(r.players)) {
          if (x.connected) reset(x);
          else delete r.players[x.id];
        }
        r.swapped = false;
        r.played = new Set();
        if (customDeck) {
          r.deck = customDeck.deck;
          r.spares = customDeck.spares;
          r.custom.questions = [];
          r.custom.attempts = 0;
        } else r.deck = deal("en", r.seen, recent, connected(r));
        r.game++;
        r.round = 0;
        r.gameStart = Date.now();
        r.active = Date.now();
        log({
          event: r.game > 1 ? "rematch" : "start",
          players: connected(r).length,
          languages: [...new Set(connected(r).map((x) => x.lang))],
        });
        ack(null);
        return round(r);
      } else if (p.id === r.host && type === "next" && r.phase === "results") {
        r.active = Date.now();
        ack(null);
        if (r.round < rules.rounds) return round(r);
        r.phase = "gameover";
        return emit(r);
      } else return ack("invalid");
      r.active = Date.now();
      ack(null);
      check(r);
    });
    s.on("disconnect", () => leave(s, false));
  });
  return {
    server,
    rooms,
    close() {
      clearInterval(sweep);
      io.close();
      for (const r of rooms.values()) remove(r);
    },
  };
}
if (require.main === module) {
  require("./build");
  createGame().server.listen(process.env.PORT || 3001, () =>
    console.log("Fichy beta: http://localhost:" + (process.env.PORT || 3001)),
  );
}
module.exports = { createGame };
