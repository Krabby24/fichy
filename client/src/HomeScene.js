import React, { useEffect, useRef } from "react";

// Coordinates belong to the two original illustrations, independent of screen size.
const legLeft = "M95 426V326L187 343 192 425Z";
const legRight = "M222 424L229 342 289 332 335 427Z";
const torso = "M0 0H420V330L299 338Q219 383 113 330H0Z";
function Walker({ id }) {
  return (
    <g className="walker">
      <ellipse
        cx="216"
        cy="413"
        rx="157"
        ry="15"
        fill="#00170c"
        opacity=".45"
      />
      <g className="figure">
        {[legLeft, legRight, torso].map((d, i) => (
          <g key={i}>
            <clipPath id={id + i}>
              <path d={d} />
            </clipPath>
            <g
              className={["step-a", "step-b", "body-step"][i]}
              clipPath={"url(#" + id + i + ")"}
            >
              <image href="/mascot.webp" width="420" height="422" />
            </g>
          </g>
        ))}
      </g>
    </g>
  );
}
export function LobbyWalker() {
  return (
    <svg
      className="waiting mascot"
      viewBox="-90 -30 590 480"
      aria-hidden="true"
    >
      <g className="lobby-walk">
        <Walker id="lobby-part" />
      </g>
    </svg>
  );
}

// The deck is a single, permanent layer. Only Fichy moves: behind the cards,
// then in a separate lane below the copy (over the artwork on small screens).
function animate(scene, compact) {
  const jobs = [];
  const run = (selector, frames) =>
    jobs.push(
      scene.querySelector(selector).animate(frames, {
        duration: 16000,
        iterations: Infinity,
      }),
    );
  const pose = (offset, transform, opacity = 1, easing = "ease-in-out") => ({
    offset,
    transform,
    opacity,
    easing,
  });
  const peek = (x, tilt) => "translateX(" + x + "px) rotate(" + tilt + "deg)";
  run(".peek", [
    pose(0, peek(0, 0)),
    pose(0.04, peek(-298, -14)),
    pose(0.074, peek(-276, -6)),
    pose(0.097, peek(-292, -18)),
    pose(0.132, peek(0, 0)),
    pose(0.15, peek(0, 0)),
    pose(0.186, peek(287, 16)),
    pose(0.225, peek(269, 7)),
    pose(0.244, peek(292, 18)),
    pose(0.273, peek(0, 0)),
    pose(1, peek(0, 0)),
  ]);

  const right = "translateX(100%)",
    left = "translateX(0%)";
  run(".walk-path", [
    pose(0, right, 0),
    pose(0.28, right, 0),
    pose(0.31, right, 1, "linear"),
    pose(0.56, left),
    pose(0.65, left, 1, "linear"),
    pose(0.9, right),
    pose(0.953, right),
    pose(0.989, right, 0),
    pose(1, right, 0),
  ]);
  const rest = (offset) => pose(offset, "none");
  const squash = "scale(1.09,.86)",
    jump = "translateY(-122px) scale(.96,1.04) rotate(-8deg)";
  run(".walk-path .figure", [
    pose(0, "scale(.45)"),
    pose(0.28, "scale(.45)"),
    pose(0.305, "scale(1.07)"),
    rest(0.318),
    rest(0.564),
    pose(0.579, "rotate(-9deg)"),
    pose(0.59, squash, 1, "ease-out"),
    pose(0.608, jump, 1, "ease-in"),
    pose(0.626, squash),
    rest(0.641),
    rest(0.904),
    pose(0.943, "rotate(11deg)"),
    rest(0.954),
    pose(0.99, "scale(.45)"),
    pose(1, "scale(.45)"),
  ]);
  run(".walk-path ellipse", [
    rest(0),
    rest(0.59),
    pose(0.608, "scale(.64)", 0.2),
    rest(0.626),
    rest(1),
  ]);

  // Feet alternate only during travel. A narrower lane needs fewer strides.
  const steps = compact ? 7 : 10;
  for (const [part, foot] of [
    ["step-a", 1],
    ["step-b", -1],
    ["body-step", 0],
  ]) {
    const frames = [rest(0)];
    for (const [start, dir] of [
      [0.31, -1],
      [0.65, 1],
    ]) {
      for (let i = 0; i <= steps * 8; i++) {
        const t = i / (steps * 8),
          angle = t * steps * 2 * Math.PI;
        const swing = Math.sin(angle),
          lift = Math.max(0, foot * swing);
        const dx =
          dir * foot * Math.cos(angle) * Math.min(1, t * 24, (1 - t) * 24) * 38;
        const transform = foot
          ? "translate(" +
            dx +
            "px," +
            -lift * 29 +
            "px) rotate(" +
            -dx * 0.39 +
            "deg)"
          : "translateY(" +
            -Math.abs(swing) * 13 +
            "px) rotate(" +
            swing * 4 +
            "deg)";
        frames.push(pose(start + t * 0.25, transform, 1, "linear"));
      }
    }
    frames.push(rest(1));
    run(".walk-path ." + part, frames);
  }
  return jobs;
}

export default function HomeScene({ paused, reduced }) {
  const ref = useRef(null);
  const jobs = useRef([]);
  useEffect(() => {
    if (reduced || !Element.prototype.animate) return;
    const scene = ref.current;
    const media = window.matchMedia("(max-width: 680px)");
    function build() {
      const time = jobs.current[0]?.currentTime || 0;
      const frozen = jobs.current[0]?.playState === "paused";
      jobs.current.forEach((a) => a.cancel());
      jobs.current = animate(scene, media.matches);
      for (const a of jobs.current) {
        a.currentTime = time;
        if (frozen) a.pause();
      }
      scene.classList.add("running");
    }
    build();
    media.addEventListener("change", build);
    return () => {
      media.removeEventListener("change", build);
      jobs.current.forEach((a) => a.cancel());
      jobs.current = [];
      scene.classList.remove("running");
    };
  }, [reduced]);
  useEffect(() => {
    function sync() {
      for (const a of jobs.current)
        paused || document.hidden ? a.pause() : a.play();
    }
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, [paused, reduced]);
  return (
    <span className="hero-render" ref={ref} aria-hidden="true">
      <svg className="deck" viewBox="0 0 800 539">
        <g className="peek">
          <image href="/mascot.webp" x="314" y="106" width="172" height="173" />
        </g>
        <image href="/hero.webp" width="800" height="539" />
      </svg>
      <span className="walk-lane">
        <span className="walk-path">
          <svg viewBox="-16 -28 452 470">
            <Walker id="home-part" />
          </svg>
        </span>
      </span>
    </span>
  );
}
