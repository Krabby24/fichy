import React, { useEffect, useRef } from "react";

// Coordinates belong to the two original illustrations, independent of screen size.
const clips = {
  front:
    "M403 22 Q409 2 434 8 L627 50 Q655 55 645 83 L566 264 Q452 254 454 324 L311 295 Q286 289 290 262Z",
  corner: "M450 316 Q448 245 570 258 L546 316 Q542 331 519 329Z",
  red: "M127 338 C133 275 300 257 310 329 L310 351 Q305 360 295 370 L292 378 C255 418 127 402 127 353Z",
  amber:
    "M456 314 C457 251 634 246 638 316 Q595 326 593 371 C539 386 455 368 456 331Z",
  goldRim: "M590 368 Q583 318 639 313 L639 331 Q638 357 590 369",
  redRim: "M286 384 Q284 355 311 338 L310 354 Q308 371 286 384",
  jade: "M292 379 C292 304 479 303 480 380 L480 398 C479 469 292 475 292 399Z",
  edge: "M594 364 C590 320 635 303 664 326 C712 360 740 478 689 503 C646 531 592 435 594 364Z",
};
const stacks = [
  ["red", 5, 22.7, 0],
  ["amber", 6, 22.5, 1],
  ["jade", 4, 27.5, 2],
];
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
function Pile({ color, count, spacing, order }) {
  return Array.from({ length: count }, (_, i) => {
    const top = i === count - 1;
    const shift = (count - i - 1) * spacing;
    return (
      <g
        key={i}
        transform={
          "translate(" + (top ? 0 : ((i % 3) - 1) * 2) + " " + shift + ")"
        }
      >
        <g
          data-drop={i === 0 ? undefined : (i - 1) * 3 + order}
          className={"slice " + color}
        >
          <use href={"#full-" + color} />
          {!top && <use href={"#lip-" + color} fill="#160f08" opacity=".28" />}
        </g>
      </g>
    );
  });
}

// One shared timeline, including takeoff in reverse order. No React renders per frame.
function animate(scene) {
  const animations = [];
  const run = (node, frames) =>
    animations.push(
      node.animate(frames, { duration: 12000, iterations: Infinity }),
    );
  const pose = (offset, transform, opacity = 1, easing = "ease-in-out") => ({
    offset,
    transform,
    opacity,
    easing,
  });
  const rest = (offset) => pose(offset, "none");
  for (const node of scene.querySelectorAll("[data-drop]")) {
    const index = Number(node.dataset.drop),
      t = 0.015 + index * 0.014,
      out = 0.94 - index * 0.008;
    const angle = index % 2 ? 10 : -12;
    const up = "translate(" + angle + "px,-175px) rotate(" + angle + "deg)";
    run(node, [
      pose(0, up, 0),
      pose(t, up, 0, "ease-in"),
      pose(
        t + 0.008,
        "translateY(-153px) rotate(" + angle + "deg)",
        1,
        "ease-in",
      ),
      rest(t + 0.032),
      pose(t + 0.041, "translateY(-13px) rotate(2deg)"),
      rest(t + 0.05),
      rest(out),
      pose(out + 0.026, up, 0),
      pose(1, up, 0),
    ]);
  }
  for (const [name, tilt, move] of [
    ["left", 14, 54],
    ["center", -5, 10],
    ["front", -13, -52],
  ]) {
    const closed = "translate(" + move + "px,18px) rotate(" + tilt + "deg)";
    run(scene.querySelector("." + name), [
      pose(0, closed),
      rest(0.072),
      rest(0.68),
      pose(0.728, "translateY(-8px) rotate(" + tilt * -0.25 + "deg)"),
      rest(0.787),
      rest(0.94),
      pose(1, closed),
    ]);
  }
  const edge = scene.querySelector(".edge");
  const lean = "translateX(60px) rotate(40deg)";
  run(edge, [
    pose(0, lean, 0),
    pose(0.175, lean, 0),
    pose(0.222, "translateX(-8px) rotate(-6deg)"),
    rest(0.248),
    rest(0.79),
    pose(0.84, lean, 0),
    pose(1, lean, 0),
  ]);
  // Pause the stride when the character stops beside the deck.
  for (const [selector, foot] of [
    [".step-a", 1],
    [".step-b", -1],
    [".body-step", 0],
  ]) {
    const frames = [rest(0)];
    for (const [start, end, dir] of [
      [0.295, 0.423, 1],
      [0.536, 0.65, -1],
    ]) {
      for (let i = 0; i <= 24; i++) {
        const t = i / 24,
          angle = t * 6 * Math.PI;
        const swing = Math.sin(angle);
        const lift = Math.max(0, foot * swing);
        const dx =
          dir * foot * Math.cos(angle) * Math.min(1, t * 12, (1 - t) * 12) * 30;
        const transform = foot
          ? "translate(" +
            dx +
            "px," +
            -lift * 25 +
            "px) rotate(" +
            -dx * 0.39 +
            "deg)"
          : "translateY(" +
            -Math.abs(swing) * 13 +
            "px) rotate(" +
            swing * 4 +
            "deg)";
        frames.push(pose(start + t * (end - start), transform, 1, "linear"));
      }
    }
    frames.push(rest(1));
    run(scene.querySelector(selector), frames);
  }
  // Settle into the exact approved still, including the highlights on the chip rims.
  const frame = scene.querySelector(".original");
  run(frame, [
    pose(0, "none", 0),
    pose(0.25, "none", 0),
    rest(0.27),
    rest(0.673),
    pose(0.68, "none", 0),
    pose(1, "none", 0),
  ]);
  run(scene.querySelector(".walk-in"), [
    pose(0, "translateX(-263px)"),
    pose(0.295, "translateX(-263px)", 1, "linear"),
    pose(0.423, "translateX(0px)"),
    pose(0.49, "translateX(0) rotate(7deg)"),
    pose(0.536, "none", 1, "linear"),
    pose(0.65, "translateX(-263px)"),
    pose(1, "translateX(-263px)"),
  ]);
  return animations;
}

export default function HomeScene({ paused, reduced }) {
  const ref = useRef(null),
    jobs = useRef([]);
  useEffect(() => {
    if (reduced || !ref.current || !Element.prototype.animate) return;
    const scene = ref.current;
    jobs.current = animate(scene);
    scene.classList.add("running");
    return () => {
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
    <svg
      className="hero-render"
      viewBox="0 0 800 539"
      ref={ref}
      aria-hidden="true"
    >
      <defs>
        <image id="artwork" href="/hero.webp" width="800" height="539" />
        <path
          id="lip-red"
          d="M127 341C127 412 309 396 309 332L309 352C306 415 127 424 127 353Z"
        />
        <path
          id="lip-amber"
          d="M456 311C456 372 638 382 638 316V333C638 396 456 385 456 331Z"
        />
        <path
          id="lip-jade"
          d="M292 377C292 454 480 454 480 377V398C480 475 292 475 292 398Z"
        />
        {Object.entries(clips).map(([name, d]) => (
          <React.Fragment key={name}>
            <clipPath id={"outline-" + name}>
              <path d={d} />
            </clipPath>
            <g id={"piece-" + name} clipPath={"url(#outline-" + name + ")"}>
              <use href="#artwork" />
            </g>
          </React.Fragment>
        ))}
        <g id="card">
          <path
            fill="#947b5a"
            d="M404 23Q409 1 437 10L627 52Q657 56 645 86L545 315Q540 343 514 337L312 297Q280 292 293 258Z"
          />
          <g clipPath="url(#outline-corner)">
            <use href="#artwork" transform="matrix(-1 0 .042 -1 942 333)" />
          </g>
          <use href="#piece-front" />
        </g>
        <g id="full-red">
          <use href="#lip-red" fill="#82241c" />
          <use href="#piece-red" />
          <g clipPath="url(#outline-redRim)">
            <use href="#artwork" transform="translate(437 -4) scale(-1 1)" />
          </g>
        </g>
        <g id="full-amber">
          <use href="#lip-amber" fill="#ad670d" />
          <use href="#piece-amber" />
          <g clipPath="url(#outline-goldRim)">
            <use href="#artwork" transform="translate(1095 2) scale(-1 1)" />
          </g>
        </g>
        <g id="full-jade">
          <use href="#lip-jade" fill="#0c4e32" />
          <use href="#piece-jade" />
        </g>
      </defs>
      <g className="parts">
        <g className="walk-in">
          <g transform="translate(612 104) scale(.41)">
            <Walker id="home-part" />
          </g>
        </g>
        <g className="fan left">
          <use
            href="#card"
            transform="matrix(.824 -.395 .719 .821 -192 224.66)"
          />
        </g>
        <g className="fan center">
          <use
            href="#card"
            transform="matrix(1.016 -.208 .388 .942 -141.35 99.69)"
          />
        </g>
        <g className="fan front">
          <use href="#card" />
        </g>
        {stacks.map(([color, count, spacing, order]) => (
          <Pile key={color} {...{ color, count, spacing, order }} />
        ))}
        <g className="slice edge">
          <use href="#piece-edge" />
        </g>
      </g>
      <use className="original" href="#artwork" />
    </svg>
  );
}
