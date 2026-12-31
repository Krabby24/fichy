const fs = require("node:fs/promises");
const path = require("node:path");
const { norm, shuffle } = require("./game");
const { topic, hash, live, fail, leaks } = require("./custom-ai");
const { token } = require("./questions");
const { languages } = require("./answers");

const { starter } = require("./custom-seeds");
function settings(x) {
  const title = topic(x?.title);
  return title && ["fan", "expert"].includes(x.level)
    ? { title, level: x.level }
    : null;
}
function fresh(room, questions) {
  const used = new Set(
    Object.values(room.players).flatMap((p) => [...p.history]),
  );
  return questions.filter(
    (q) => !room.seen.includes(q.id) && !used.has(token(q.id)),
  );
}
function compatible(x, y) {
  if (x.id === y.id) return false;
  return languages.every((l) => {
    const a = x.variants[l],
      b = y.variants[l];
    return (
      norm(a.question) !== norm(b.question) &&
      norm(a.answer) !== norm(b.answer) &&
      (x.numeric || !leaks(b.question, a.answer)) &&
      (y.numeric || !leaks(a.question, b.answer))
    );
  });
}
// A complete game needs six cards. Choose replacements only after that succeeds.
function select(room, questions) {
  const options = shuffle(fresh(room, questions));
  const nums = options.filter((q) => q.numeric);
  const text = options.filter((q) => !q.numeric);
  if (nums.length < 3 || text.length < 3) return null;
  const graph = new Map();
  function pair(x, y) {
    const key = x.id + ":" + y.id;
    if (!graph.has(key)) graph.set(key, compatible(x, y));
    return graph.get(key);
  }
  for (const diverse of [true, false]) {
    let budget = 6000;
    function search(chosen, start) {
      if (chosen.length === 6) return chosen;
      const pool = chosen.length < 3 ? nums : text;
      for (let i = start; i <= pool.length - (3 - (chosen.length % 3)); i++) {
        if (--budget < 0) return null;
        const q = pool[i];
        if (
          diverse &&
          q.kind === "year" &&
          chosen.filter((x) => x.kind === "year").length >= 2
        )
          continue;
        if (
          !chosen.every(
            (other) => (!diverse || q.angle !== other.angle) && pair(q, other),
          )
        )
          continue;
        const found = search([...chosen, q], chosen.length === 2 ? 0 : i + 1);
        if (found) return found;
      }
    }
    const deck = search([], 0);
    if (deck) {
      const spares = [nums, text]
        .map((pool) => pool.find((q) => deck.every((other) => pair(q, other))))
        .filter(Boolean);
      return { deck: shuffle(deck), spares };
    }
  }
  return null;
}
function limit(name, fallback) {
  const value = Number(process.env[name]);
  return Number.isSafeInteger(value) && value >= 0 ? value : fallback;
}

// Single Railway replica. The generation counter is reserved before any paid
// request, including rejected inputs, timeouts and abandoned generations.
function archive(folder, daily) {
  let queue = Promise.resolve();
  let state;
  function transaction(fn) {
    const task = queue.then(async () => {
      const file = folder && path.join(folder, "custom-v1.json");
      if (!state) {
        if (file) {
          await fs.mkdir(folder, { recursive: true });
          try {
            state = JSON.parse(await fs.readFile(file, "utf8"));
          } catch (e) {
            if (e.code !== "ENOENT") throw e;
          }
        }
        state ??= { entries: {}, day: "", jobs: 0 };
      }
      const result = fn(state);
      if (file && result.write) {
        await fs.writeFile(file + ".tmp", JSON.stringify(state), {
          mode: 0o600,
        });
        await fs.rename(file + ".tmp", file);
      }
      return result.value;
    });
    queue = task.catch(() => {});
    return task;
  }
  return {
    read: (key) =>
      transaction((s) => {
        const entry = s.entries[key];
        return {
          value: {
            entry: entry && entry.expires > Date.now() ? entry : null,
            flags: new Set(s.flags || []),
          },
        };
      }),
    reserve: () =>
      transaction((s) => {
        const day = new Date().toISOString().slice(0, 10);
        if (day !== s.day) {
          s.day = day;
          s.jobs = 0;
        }
        if (s.jobs >= daily) fail("customLimit");
        s.jobs++;
        return { write: true };
      }),
    save: (key, batch) =>
      transaction((s) => {
        const now = Date.now();
        for (const [k, e] of Object.entries(s.entries))
          if (e.expires <= now) delete s.entries[k];
        const old = s.entries[key];
        const unique = new Map(
          [...(old?.questions || []), ...batch.questions].map((q) => [q.id, q]),
        );
        delete s.entries[key];
        s.entries[key] = {
          titles: batch.titles,
          questions: [...unique.values()].slice(-40),
          expires: old?.expires || now + 30 * 86400000,
        };
        const keys = Object.keys(s.entries);
        if (keys.length > 40) delete s.entries[keys[0]];
        return { write: true, value: s.entries[key] };
      }),
    flag: (id) =>
      transaction((s) => {
        s.flags = [...new Set([...(s.flags || []), id])].slice(-1600);
        for (const e of Object.values(s.entries))
          e.questions = e.questions.filter((q) => q.id !== id);
        return { write: true };
      }),
  };
}
function createCustom({
  generate = live(),
  folder = process.env.FICHY_DATA_DIR || ".fichy-data",
  daily = limit("FICHY_DAILY_JOBS", 20),
  hourly = limit("FICHY_HOURLY_JOBS", 5),
  timeout = 120000,
} = {}) {
  const store = archive(folder, daily),
    usage = new Map(),
    pending = new Set();
  let active = 0;
  function admit(ip) {
    const now = Date.now();
    for (const [k, v] of usage) if (now - v.since >= 3600000) usage.delete(k);
    const key = hash(ip),
      record = usage.get(key) || { since: now, n: 0 };
    if (active >= 2 || record.n >= hourly || usage.size >= 2000)
      fail("customLimit");
    record.n++;
    usage.set(key, record);
  }
  async function prepare(room, ip, notify) {
    const job = room.custom;
    job.controller?.abort();
    const ctrl = new AbortController();
    job.controller = ctrl;
    job.error = null;
    const stats = (job.stats = { requests: 0 });
    job.failedStage = undefined;
    job.questions = [];
    const current = () => room.custom === job && job.controller === ctrl;
    const stage = (phase) => {
      if (!current()) return;
      job.stage = phase;
      notify(room);
    };
    stage("filtering");
    const { title, level } = job.settings;
    const key = hash(level + ":" + title.toLowerCase());
    let timer,
      charged = false;
    try {
      const { entry: cached, flags } = await store.read(key);
      if (!current()) return;
      const local = starter(title, level);
      const combine = (entry) => {
        const ids = new Set(flags);
        const texts = new Set();
        return [
          ...(local?.questions || []),
          ...(entry?.questions || []),
        ].filter((q) => {
          if (ids.has(q.id) || texts.has(norm(q.question))) return false;
          ids.add(q.id);
          texts.add(norm(q.question));
          return true;
        });
      };
      let questions = combine(cached);
      let titles = local?.titles || cached?.titles;
      stats.origin = local ? "starter" : "cache";
      if (!select(room, questions)) {
        if (job.cacheOnly || (!job.refill && (local || cached)))
          fail("customFresh");
        if (!generate) fail("customOffline");
        if (job.attempts >= 3 || pending.has(key)) fail("customLimit");
        admit(ip);
        charged = true;
        pending.add(key);
        active++;
        job.attempts++;
        await store.reserve();
        ctrl.signal.throwIfAborted();
        const avoid = questions.map((q) => q.question);
        stats.origin = "generation";
        const deadline = new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error("timeout")), timeout);
        });
        const next = await Promise.race([
          generate({ title, level, avoid, signal: ctrl.signal, stage, stats }),
          deadline,
        ]);
        if (!current()) return;
        const accepted = next.questions.filter((q) => !flags.has(q.id));
        if (!accepted.length) fail();
        // Keep usable cards even after an incomplete batch. Never retry by itself.
        const saved = await store.save(key, { ...next, questions: accepted });
        if (!current()) return;
        questions = combine(saved);
        titles = saved.titles;
        if (!select(room, questions)) fail();
      }
      stats.pool = questions.length;
      job.titles = titles;
      job.questions = questions;
      stage("ready");
    } catch (err) {
      if (!current()) return;
      job.failedStage = job.stage;
      if (Number.isInteger(err?.status)) stats.http = err.status;
      job.error = [
        "customFresh",
        "customLimit",
        "customQuality",
        "customBlocked",
        "customOffline",
      ].includes(err?.reason)
        ? err.reason
        : err?.status === 429
          ? "customLimit"
          : "customUnavailable";
      stage("error");
    } finally {
      clearTimeout(timer);
      if (charged) {
        active--;
        pending.delete(key);
      }
      if (current()) job.controller = null;
      ctrl.abort();
    }
  }
  return { prepare, flag: (id) => store.flag(id).catch(() => {}) };
}
module.exports = { settings, select, createCustom };
