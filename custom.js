const fs = require("node:fs/promises");
const path = require("node:path");
const { norm, shuffle } = require("./game");
const { topic, hash, live, fail, leaks } = require("./custom-ai");
const { token } = require("./questions");
const { languages } = require("./answers");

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
  if (x.id === y.id || x.angle === y.angle) return false;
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
// Choose four of each type (one spare per type). Backtrack instead of
// letting the first pick accidentally exhaust a scarce subtopic.
function select(room, questions) {
  const options = shuffle(fresh(room, questions));
  const nums = options.filter((q) => q.numeric),
    text = options.filter((q) => !q.numeric);
  if (nums.length < 4 || text.length < 4) return null;
  let budget = 6000;
  const graph = new Map();
  function pair(x, y) {
    const key = x.id + ":" + y.id;
    if (!graph.has(key)) graph.set(key, compatible(x, y));
    return graph.get(key);
  }
  function search(chosen, start, years) {
    if (chosen.length === 8) return chosen;
    const pool = chosen.length < 4 ? nums : text;
    for (let i = start; i <= pool.length - (4 - (chosen.length % 4)); i++) {
      if (--budget < 0) return null;
      const q = pool[i];
      if (q.kind === "year" && years >= 2) continue;
      if (!chosen.every((other) => pair(q, other))) continue;
      const found = search(
        [...chosen, q],
        chosen.length === 3 ? 0 : i + 1,
        years + Number(q.kind === "year"),
      );
      if (found) return found;
    }
    return null;
  }
  const picked = search([], 0, 0);
  if (!picked) return null;
  return {
    deck: shuffle([...picked.slice(0, 3), ...picked.slice(4, 7)]),
    spares: [picked[3], picked[7]],
  };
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
        return { value: entry && entry.expires > Date.now() ? entry : null };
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
    usage = new Map();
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
      const cached = await store.read(key);
      if (!current()) return;
      let batch = cached;
      if (!batch || !select(room, batch.questions)) {
        if (!generate) fail("customOffline");
        if (job.attempts >= 3) fail("customLimit");
        admit(ip);
        charged = true;
        active++;
        job.attempts++;
        await store.reserve();
        ctrl.signal.throwIfAborted();
        const avoid = (cached?.questions || []).map((q) => q.question);
        const deadline = new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error("timeout")), timeout);
        });
        const next = await Promise.race([
          generate({ title, level, avoid, signal: ctrl.signal, stage }),
          deadline,
        ]);
        if (!current()) return;
        if (!select(room, [...(cached?.questions || []), ...next.questions]))
          fail();
        batch = await store.save(key, next);
      }
      if (!current()) return;
      if (!select(room, batch.questions)) fail();
      job.titles = batch.titles;
      job.questions = batch.questions;
      stage("ready");
    } catch (err) {
      if (!current()) return;
      job.failedStage = job.stage;
      job.error = [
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
      if (charged) active--;
      if (current()) job.controller = null;
      ctrl.abort();
    }
  }
  return { prepare, flag: (id) => store.flag(id).catch(() => {}) };
}
module.exports = { settings, select, createCustom };
