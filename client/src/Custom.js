import React, { useState } from "react";
import { Avatar } from "./Avatars";

const query = new URLSearchParams(location.search);
export const challenge = query.get("theme")?.trim().slice(0, 80);
export const initialMode = () => ({
  custom: !!challenge,
  title: challenge || "",
  level: query.get("level") === "expert" ? "expert" : "fan",
});

function Detective({ busy = false }) {
  return (
    <span
      aria-hidden="true"
      className={"sleuth" + (busy ? " investigating" : "")}
    >
      <span className="inspect">
        <Avatar id={1} />
        <span className="lens-light" />
      </span>
    </span>
  );
}

export function Mode({ mode, set, t }) {
  const { custom, title, level } = mode;
  function change(values) {
    set({ ...mode, ...values });
  }
  return (
    <div className="custom-fields">
      <fieldset className="mode-choice">
        <legend>{t.mode}</legend>
        {[false, true].map((value) => (
          <label key={String(value)}>
            <input
              type="radio"
              name="mode"
              value={value ? "custom" : "classic"}
              checked={value === custom}
              onChange={() => change({ custom: value })}
            />
            <span>
              {value ? <Detective /> : <img src="/mascot.webp" alt="" />}
              <b>{value ? "Custom" : "Classic"}</b>
              <small>{value ? t.pickTheme : t.mixed}</small>
            </span>
          </label>
        ))}
      </fieldset>
      {custom && (
        <>
          <label htmlFor="theme">{t.topic}</label>
          <input
            id="theme"
            required
            autoComplete="off"
            maxLength={80}
            minLength={2}
            value={title}
            onChange={(e) => change({ title: e.target.value })}
            placeholder={t.example}
          />
          <div className="suggestions">
            {t.suggestions.split("|").map((item) => (
              <button
                type="button"
                key={item}
                aria-pressed={title === item}
                onClick={() => change({ title: item })}
              >
                {item}
              </button>
            ))}
          </div>
          <fieldset className="level-choice">
            <legend>{t.level}</legend>
            {["fan", "expert"].map((value) => (
              <label key={value}>
                <input
                  type="radio"
                  value={value}
                  name="difficulty"
                  checked={level === value}
                  onChange={() => change({ level: value })}
                />
                <span>{t[value]}</span>
              </label>
            ))}
          </fieldset>
          <small className="mode-help">{t[level + "Note"]}</small>
          <small className="mode-meta">{t.mix}</small>
        </>
      )}
    </div>
  );
}

export function Preparation({ info, host, t, send }) {
  const { stage, error, edit, level, title } = info;
  const [next, set] = useState(edit || "");
  const ready = stage === "ready";
  const progress = [
    "filtering",
    "writing",
    "checking",
    "translating",
    "ready",
  ].indexOf(stage);
  return (
    <div className="preparation">
      <div className="custom-status" role="status">
        <Detective busy={!ready && !error} />
        <div>
          <small>Custom · {t[level]}</small>
          <strong>{ready ? title : t[error || stage]}</strong>
          {!error && (
            <div className="steps" aria-hidden="true">
              {[0, 1, 2, 3].map((i) => (
                <i
                  key={i}
                  className={
                    progress > i ? "done" : progress === i ? "active" : ""
                  }
                />
              ))}
            </div>
          )}
          {ready && <span>{t.ready}</span>}
        </div>
      </div>
      {host && (
        <>
          {error && !["customLimit", "customOffline"].includes(error) && (
            <form
              className="form"
              onSubmit={(e) => {
                e.preventDefault();
                send("retry", { custom: { title: next.trim(), level } });
              }}
            >
              <label htmlFor="retry">{t.topic}</label>
              <input
                id="retry"
                required
                minLength={2}
                maxLength={80}
                value={next}
                onChange={(e) => set(e.target.value)}
              />
              <button
                type="submit"
                className="button button-quiet"
                disabled={next.trim().length < 2}
              >
                {t.retry}
              </button>
            </form>
          )}
          {!ready && (
            <button
              type="button"
              className="button button-link"
              onClick={() => send("classic")}
            >
              {t.switchClassic}
            </button>
          )}
        </>
      )}
    </div>
  );
}

export function ShareTheme({ info, t }) {
  const [notice, set] = useState("");
  async function share() {
    const link = new URL(location.pathname, location.origin);
    link.searchParams.set("theme", info.title);
    link.searchParams.set("level", info.level);
    try {
      if (navigator.share)
        return await navigator.share({
          title: "Fichy · " + info.title,
          url: link.href,
        });
      await navigator.clipboard.writeText(link.href);
      set(t.copied);
    } catch (e) {
      if (e.name !== "AbortError") set(link.href);
    }
  }
  return (
    <div className="share-theme">
      <button className="button button-quiet" onClick={share}>
        {t.shareTheme} · {info.title}
      </button>
      <p role="status">{notice}</p>
    </div>
  );
}
