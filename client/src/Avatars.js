import React, { useEffect, useRef, useState } from "react";

const key = "fichy.avatar";

export function preferredAvatar() {
  const saved = localStorage.getItem(key);
  return saved && /^[0-7]$/.test(saved) ? Number(saved) : null;
}

export function saveAvatar(id) {
  if (id === null) localStorage.removeItem(key);
  else localStorage.setItem(key, String(id));
}

export function Avatar({ id, className = "" }) {
  return (
    <img
      className={"avatar " + className}
      alt=""
      src={"/avatar-" + id + ".webp"}
    />
  );
}

function Picker({ current, players, t, choose, close }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      className="tutorial avatar-picker"
      ref={ref}
      aria-labelledby="avatar-title"
      onCancel={close}
    >
      <div className="tutorial-bar">
        <h2 id="avatar-title">{t.chooseAvatar}</h2>
        <button
          className="icon-button"
          type="button"
          aria-label={t.close}
          onClick={close}
        >
          ×
        </button>
      </div>
      <div className="avatar-grid">
        {t.avatarNames.split("|").map((name, id) => (
          <button
            type="button"
            key={id}
            aria-pressed={current === id}
            disabled={current !== id && players?.some((p) => p.avatar === id)}
            onClick={() => choose(id)}
          >
            <Avatar id={id} />
            <span>{name}</span>
          </button>
        ))}
      </div>
      {!players && (
        <button
          className="button button-quiet random-avatar"
          type="button"
          aria-pressed={current === null}
          onClick={() => choose(null)}
        >
          <span aria-hidden="true">⚄</span> {t.randomAvatar}
        </button>
      )}
    </dialog>
  );
}

export function AvatarButton({ current, players, onChoose, t, onOpenChange }) {
  const [open, setOpen] = useState(false);
  function toggle(value) {
    setOpen(value);
    onOpenChange?.(value);
  }
  return (
    <>
      <button
        className="button avatar-button"
        type="button"
        aria-haspopup="dialog"
        onClick={() => toggle(true)}
      >
        {current === null ? (
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="10" />
            <path d="M8 14q4 5 8 0M9 9v1m6-1v1" />
          </svg>
        ) : (
          <Avatar id={current} />
        )}
        {current === null ? t.createAvatar : t.changeAvatar}
      </button>
      {open && (
        <Picker
          current={current}
          players={players}
          t={t}
          close={() => toggle(false)}
          choose={(id) => {
            onChoose(id);
            toggle(false);
          }}
        />
      )}
    </>
  );
}
