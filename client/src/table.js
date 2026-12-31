import React, { useEffect } from "react";
import strings from "./locales.json";
export const languages = {
  it: "Italiano",
  en: "English",
  es: "Español",
  fr: "Français",
  de: "Deutsch",
  "pt-BR": "Português (BR)",
};
export function translate(dict) {
  for (const [lang, data] of Object.entries(strings)) {
    const t = (dict[lang] ??= { locale: lang });
    for (const [key, value] of Object.entries(data)) {
      t[key] = value.includes("%")
        ? (...args) => value.replace(/%/g, () => args.shift())
        : value;
    }
    if (typeof t.tutorialBetAnswers === "string") {
      t.tutorialBetAnswers = t.tutorialBetAnswers.split(",");
      t.tutorialExampleBluff = t.tutorialBetAnswers[1];
      t.tutorialTitle = t.tutorialButton;
      t.tutorialClose = t.close;
      t.tutorialBack = t.back;
      t.tutorialIntroTitle = t.homeTagline;
      t.createRoomTitle = t.createRoom;
    }
  }
}
export function Language({ value, onChange, label, compact = false }) {
  const selector = (
    <select
      value={value}
      aria-label={label}
      onChange={(e) => onChange(e.target.value)}
    >
      {Object.entries(languages).map(([id, name]) => (
        <option key={id} lang={id} value={id}>
          {name}
        </option>
      ))}
    </select>
  );
  return compact ? (
    <label className="personal-language">
      <span aria-hidden="true">{value.slice(0, 2).toUpperCase()}⌄</span>
      {selector}
    </label>
  ) : (
    selector
  );
}
export function Mascot({ mood = "" }) {
  return <img alt="" className={"mascot " + mood} src="/mascot.webp" />;
}
export const HomeAction = React.createContext(null);
export function historyIds() {
  try {
    const a = JSON.parse(localStorage.fichySeen || "[]");
    return Array.isArray(a)
      ? a
          .filter((x) => typeof x === "string" && /^[a-f0-9]{12}$/.test(x))
          .slice(-350)
      : [];
  } catch {
    return [];
  }
}
export function remember(id) {
  try {
    localStorage.fichySeen = JSON.stringify(
      [...historyIds().filter((x) => x !== id), id].slice(-350),
    );
  } catch {}
}
// The host supplies the room soundtrack. One decoded loop, with phase-specific mix.
let context, gain, source, decoding;
function start() {
  try {
    if (!context) {
      context = new AudioContext();
      gain = context.createGain();
      gain.gain.value = 0;
      gain.connect(context.destination);
    }
    if (context.state === "suspended") context.resume().catch(() => {});
  } catch {}
}
export function useMusic(enabled, phase) {
  useEffect(() => {
    function play() {
      if (!enabled || document.hidden) {
        if (context) context.suspend().catch(() => {});
        return;
      }
      start();
      if (!context) return;
      if (!decoding)
        decoding = fetch("/groove.mp3")
          .then((r) => r.arrayBuffer())
          .then((b) => context.decodeAudioData(b))
          .then((buffer) => {
            source = context.createBufferSource();
            source.buffer = buffer;
            source.loop = true;
            source.connect(gain);
            source.start();
          })
          .catch(() => {
            decoding = null;
          });
      const now = context.currentTime;
      const volume =
        { answering: 0.09, betting: 0.19, results: 0.14, gameover: 0.24 }[
          phase
        ] ?? 0.15;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(phase === "results" ? 0 : volume, now, 0.095);
      if (phase === "results")
        gain.gain.setTargetAtTime(volume, now + 1.35, 0.35);
    }
    play();
    const resume = () => {
      if (enabled && context?.state !== "running") play();
    };
    window.addEventListener("pointerdown", resume);
    window.addEventListener("keydown", resume);
    document.addEventListener("visibilitychange", play);
    return () => {
      window.removeEventListener("pointerdown", resume);
      window.removeEventListener("keydown", resume);
      document.removeEventListener("visibilitychange", play);
    };
  }, [enabled, phase]);
}
