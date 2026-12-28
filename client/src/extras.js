import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
let ctx;
export function unlock() {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
  } catch {}
}
// Short, synthesized impact sounds, no audio downloads.
export function fx(type) {
  if (!ctx || localStorage.fichyQuiet === "yes" || document.hidden) return;
  const spec = {
    chip: [1900, 0.055, 2],
    deal: [640, 0.12, 3],
    turn: [980, 0.07, 1],
    payout: [2400, 0.085, 4],
    tick: [730, 0.045, 1],
    win: [3100, 0.18, 7],
    join: [1150, 0.1, 2],
  }[type];
  const [hz, len, count] = spec;
  for (let i = 0; i < count; i++) {
    const when = ctx.currentTime + i * (type === "win" ? 0.09 : 0.055),
      g = ctx.createGain(),
      o = ctx.createOscillator();
    o.frequency.setValueAtTime(hz * (0.9 + Math.random() * 0.2), when);
    o.frequency.exponentialRampToValueAtTime(hz * 0.38, when + len);
    g.gain.setValueAtTime(0.043, when);
    g.gain.exponentialRampToValueAtTime(0.0001, when + len);
    o.connect(g).connect(ctx.destination);
    o.start(when);
    o.stop(when + len);
  }
}
export function Invite({ code, it }) {
  const url = location.origin + location.pathname + "?room=" + code;
  const [qr, setQR] = useState(""),
    [msg, set] = useState("");
  useEffect(() => {
    QRCode.toDataURL(url, { width: 264, margin: 3, color: { dark: "#102e25" } })
      .then(setQR)
      .catch(() => {});
  }, [url]);
  async function send(share) {
    try {
      if (share && navigator.share) {
        await navigator.share({ title: "Fichy", url });
        return;
      }
      await navigator.clipboard.writeText(share ? url : code);
      set(it ? "Copiato!" : "Copied!");
    } catch (e) {
      if (e.name !== "AbortError") set(share ? url : code);
    }
  }
  return (
    <div className="invite">
      {qr && <img src={qr} alt="QR" width="132" height="132" />}
      <div>
        <button className="button button-quiet" onClick={() => send(false)}>
          {it ? "Copia codice" : "Copy code"}
        </button>
        <button className="button button-primary" onClick={() => send(true)}>
          {it ? "Condividi link" : "Share link"}
        </button>
        <p role="status">{msg}</p>
      </div>
    </div>
  );
}
export function Prizes({ list, it, top }) {
  const labels = it
    ? {
        bluff: "Maestro del bluff",
        correct: "Il professore",
        gain: "Colpo grosso",
        accuracy: "Detective",
        lost: "Troppa fiducia",
      }
    : {
        bluff: "Bluff master",
        correct: "The professor",
        gain: "Biggest swing",
        accuracy: "Detective",
        lost: "Too trusting",
      };
  const lines = list.map((a) =>
    a.field === "rival"
      ? it
        ? a.name + " ha ingannato " + a.other + " " + a.times + " volte"
        : a.name + " fooled " + a.other + " " + a.times + " times"
      : labels[a.field] +
        " · " +
        a.name +
        " · " +
        a.value +
        (a.field === "accuracy" ? "%" : ""),
  );
  async function share() {
    const c = document.createElement("canvas");
    c.width = 1080;
    c.height = 1920;
    const g = c.getContext("2d");
    g.fillStyle = "#10352b";
    g.fillRect(0, 0, c.width, c.height);
    function line(text, y, size, color = "#fff4df") {
      g.textAlign = "center";
      g.fillStyle = color;
      g.font = "bold " + size + "px system-ui";
      g.fillText(text, 540, y, 960);
    }
    line("Fichy.", 210, 100, "#e5bd75");
    line(it ? "IL TAVOLO HA PARLATO" : "THE TABLE HAS SPOKEN", 445, 38);
    line(top, 600, 108, "#e5bd75");
    lines.forEach((s, i) => line(s, 840 + i * 125, 49));
    line(location.host, 1750, 45, "#e5bd75");
    c.toBlob(async (blob) => {
      if (!blob) return;
      const file = new File([blob], "Fichy.png", { type: "image/png" });
      try {
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({ files: [file] });
          return;
        }
      } catch (e) {
        if (e.name === "AbortError") return;
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    });
  }
  return (
    <section className="prizes">
      {lines.map((s, i) => (
        <p key={i}>{s}</p>
      ))}
      <button className="button button-quiet" onClick={share}>
        {it ? "Condividi il risultato" : "Share results"}
      </button>
    </section>
  );
}
