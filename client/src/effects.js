// An independent effects bus: muting or hiding the game also cuts pending tails.
let context, bus, felt, loading;
const last = new Map();

// Offsets and lengths in seconds in the mono table recording.
const samples = {
  clay: [0, 0.12],
  slide: [0.12, 0.54],
  snap: [0.66, 0.16],
  brush: [0.82, 0.5],
};

export function unlock() {
  if (localStorage.fichyQuiet === "yes" || document.hidden) return;
  try {
    context ??= new AudioContext();
    if (context.state === "suspended" || context.state === "interrupted")
      context.resume().catch(() => {});
    if (!bus) {
      bus = context.createGain();
      bus.connect(context.destination);
    }
    if (!loading) {
      loading = fetch("/table-fx.wav")
        .then((response) => response.arrayBuffer())
        .then((bytes) => context.decodeAudioData(bytes))
        .then((buffer) => {
          felt = buffer;
        })
        .catch(() => {}); // Synthesized impacts still work without the recording.
    }
  } catch {} // Gameplay also works in browsers without Web Audio.
}

export function onVisibilityChange() {
  if (document.hidden) silence();
  else if (context) unlock();
}

export function silence() {
  if (!bus) return;
  bus.disconnect();
  bus = null;
  last.clear();
}

function play(source, when, volume, duration, attack, offset) {
  const gain = context.createGain();
  const level = gain.gain;
  if (attack !== undefined) {
    level.setValueAtTime(0, when);
    level.linearRampToValueAtTime(volume, when + attack);
    level.exponentialRampToValueAtTime(0.0001, when + duration);
  } else {
    level.setValueAtTime(volume, when);
    level.linearRampToValueAtTime(volume, when + duration - 0.01);
    level.linearRampToValueAtTime(0, when + duration);
  }
  source.connect(gain).connect(bus);
  if (offset === undefined) source.start(when);
  else source.start(when, offset);
  source.stop(when + duration);
}

export function fx(type) {
  if (
    !bus ||
    document.hidden ||
    localStorage.fichyQuiet === "yes" ||
    context.state !== "running"
  )
    return;
  const now = context.currentTime;
  // Merge near-simultaneous chip arrivals on large tables.
  if (now - (last.get(type) ?? -1) < (type === "land" ? 0.075 : 0.04)) return;
  last.set(type, now);

  function tone(at, hz, end, len, volume, attack = 0.004) {
    const source = context.createOscillator();
    source.frequency.setValueAtTime(hz, now + at);
    source.frequency.exponentialRampToValueAtTime(end, now + at + len);
    play(source, now + at, volume, len, attack);
  }
  function tap(at, name, volume, speed = 1) {
    if (!felt) {
      tone(at, name === "clay" ? 1380 : 520, 260, 0.09, volume * 0.36);
      return;
    }
    const [offset, length] = samples[name];
    const source = context.createBufferSource();
    source.buffer = felt;
    const rate = speed * (0.965 + Math.random() * 0.07);
    source.playbackRate.value = rate;
    play(source, now + at, volume, length / rate, undefined, offset);
  }
  function chip(at, volume, speed) {
    tap(at, "clay", volume, speed);
    tone(at + 0.012, 1830 * speed, 1780 * speed, 0.085, volume * 0.16);
    tone(at + 0.012, 320, 175, 0.096, volume * 0.21);
  }
  function glint(at, hz, volume, tail) {
    tone(at, hz, hz, tail, volume, 0.009);
    tone(at + 0.008, hz * 2.013, hz * 2, tail * 0.61, volume * 0.33);
    tone(at + 0.042, hz * 0.998, hz, tail, volume * 0.28, 0.016);
  }
  switch (type) {
    case "deal":
      tap(0, "slide", 0.3);
      tone(0.44, 175, 96, 0.145, 0.088);
      break;
    case "spread":
      tap(0, "brush", 0.22, 1.15);
      tap(0.074, "snap", 0.16, 0.94);
      tap(0.166, "slide", 0.23, 1.25);
      break;
    case "turn":
      tap(0, "brush", 0.19, 1.52);
      tap(0.232, "snap", 0.17, 1.07);
      break;
    case "chip":
      chip(0, 0.29, 1);
      tap(0.064, "clay", 0.08, 1.25);
      break;
    case "undo":
      tap(0, "slide", 0.16, 1.42);
      chip(0.1, 0.14, 0.8);
      break;
    case "allIn":
      tap(0, "brush", 0.2);
      [0, 0.054, 0.096, 0.126, 0.19].forEach((at, i) =>
        chip(at, 0.23 - i * 0.02, 1.08 - i * 0.06),
      );
      tone(0.19, 180, 76, 0.32, 0.115);
      break;
    case "seal":
      tap(0, "snap", 0.18, 1.32);
      tone(0.052, 330, 200, 0.14, 0.084);
      break;
    case "join":
    case "avatar":
      tone(0, 320, 720, 0.17, 0.096);
      glint(0.086, type === "join" ? 880 : 1100, 0.046, 0.33);
      break;
    case "tick":
      tone(0, 815, 660, 0.078, 0.054);
      tap(0, "clay", 0.078, 1.4);
      break;
    case "hold":
      tone(0, 119, 82, 0.35, 0.095);
      tone(0.188, 135, 80, 0.34, 0.074);
      tone(0.21, 130, 320, 0.49, 0.038, 0.34);
      break;
    case "bluff":
      tone(0, 390, 740, 0.145, 0.074);
      tone(0.103, 580, 310, 0.27, 0.078);
      break;
    case "win":
      tone(0, 214, 105, 0.33, 0.13);
      glint(0.015, 784, 0.088, 0.63);
      glint(0.118, 1176, 0.073, 0.82);
      break;
    case "payout":
      tap(0, "slide", 0.21, 0.95);
      break;
    case "land":
      chip(0, 0.19, 1.14);
      break;
    case "rank":
      tap(0, "snap", 0.138, 0.88);
      tone(0.054, 240, 148, 0.166, 0.078);
      break;
    case "champion":
      tone(0, 196, 72, 0.61, 0.154);
      tap(0, "brush", 0.25, 0.84);
      glint(0.036, 392, 0.109, 1.38);
      glint(0.125, 588, 0.078, 1.25);
      glint(0.26, 784, 0.076, 1.42);
      glint(0.387, 1176, 0.048, 1.31);
      break;
  }
}
