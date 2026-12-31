import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Avatar } from "./Avatars";
import { fx } from "./effects";
import { planReveal } from "./reveal-plan.mjs";

function Bettors({ people, bets, card, t }) {
  const total = people.reduce((sum, p) => sum + bets[p.id][card.id], 0);
  if (!total) return null;
  return (
    <div className="stake-strip" data-many={people.length > 4}>
      <span className="bettors">
        {people.map((p, i) => {
          const label = p.name + " · " + t.chipCount(bets[p.id][card.id]);
          return (
            <span
              key={p.id}
              title={label}
              role="img"
              aria-label={label}
              style={{ "--seat": i }}
            >
              <Avatar id={p.avatar} />
            </span>
          );
        })}
      </span>
      <b aria-label={t.chipCount(total)}>
        <i className="mini-stack" />
        {total}
      </b>
    </div>
  );
}

export function AnswerDeck({ results, t, order, frame }) {
  const { pool, bets, players } = results;
  return (
    <ul className="revealed-list flip-deck" data-size={pool.length}>
      {pool.map((c, i) => {
        const label = String.fromCharCode(65 + i);
        const open = !frame || order.indexOf(c.id) < frame.shown;
        const active = frame?.card === c.id;
        const visible = open && !(active && frame.phase === "turn");
        const bettors = players.filter((p) => bets[p.id]?.[c.id] > 0);
        return (
          <li
            key={c.id}
            data-card={c.id}
            data-open={open}
            data-active={active}
            className={
              "flip-wrap" + (visible && c.isCorrect ? " result-correct" : "")
            }
          >
            <div className="result-flip">
              <div className="result-face result-back" aria-hidden="true">
                <small>{label}</small>
                <img alt="" src="/fiche.svg" />
              </div>
              <div className="result-face result-front" aria-hidden={!visible}>
                {visible && (
                  <>
                    <div className="face-line">
                      <span>{label}</span>
                      {visible && c.isCorrect ? (
                        <b>✓ {t.correct}</b>
                      ) : (
                        <b>{c.authors.length ? t.bluffCard : "Fichy"}</b>
                      )}
                    </div>
                    <strong className="answer-text" title={c.text}>
                      {c.text}
                    </strong>
                    {c.authorName && (
                      <small className="card-by" title={c.authorName}>
                        {c.authorName}
                      </small>
                    )}
                    {visible && (
                      <Bettors people={bettors} bets={bets} card={c} t={t} />
                    )}
                  </>
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function Spotlight({ frame, results, question, t }) {
  const { phase } = frame;
  const c = results.pool.find((c) => c.id === frame.card);
  const authors = results.players.filter((p) => c?.authors.includes(p.id));
  const fooled = c && !c.isCorrect && Object.keys(c.payouts).length > 0;
  const success = phase === "face" && fooled;
  const gold = phase === "truth" || phase === "pay";
  const hold = phase === "hold" || (phase === "turn" && c?.isCorrect);
  const title = gold
    ? results.correctAnswer
    : hold
      ? t.lastCard
      : success
        ? (authors.length > 1 ? t.gotGroup : t.gotYou)(c.authorName)
        : question;
  const won = success && Object.values(c.payouts).reduce((a, b) => a + b, 0);
  return (
    <div
      className="spotlight"
      data-gold={gold}
      role="status"
      aria-atomic="true"
    >
      <div
        className="spot-inside"
        key={success ? c.id : gold ? "gold" : hold ? "hold" : "question"}
      >
        {success && (
          <div className="laugh" aria-hidden="true">
            {authors.slice(0, 3).map((p) => (
              <Avatar key={p.id} id={p.avatar} />
            ))}
            <i>HA!</i>
          </div>
        )}
        {hold && (
          <span className="suspense-pips" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
        )}
        <div>
          <span className="eyebrow">
            {gold
              ? "✓ " + t.answerWas
              : success
                ? t.bluffCard + " · +" + t.chipCount(won)
                : t.tableVerdict}
          </span>
          <h1 className={title.length > 45 ? "long" : ""}>{title}</h1>
        </div>
      </div>
      {gold && (
        <div aria-hidden="true" className="glints">
          {Array.from({ length: 16 }, (_, i) => (
            <i
              key={i}
              style={{
                "--angle": i * 22.5 + "deg",
                "--lag": (i % 3) * 70 + "ms",
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// All flights use the same local coordinates. Re-measure only after layout
// changes, including screen rotation, not once per chip per frame.
function Transfers({ root, plan, start, results, initial, t, myId, paying }) {
  const tray = useRef(null);
  const [arrivals, setArrivals] = useState(0);
  useLayoutEffect(() => {
    if (!paying) return;
    const stage = root.current;
    const layer = stage.querySelector(".payout-layer");
    const cards = new Map(
      [...stage.querySelectorAll("[data-card]")].map((el) => [
        el.dataset.card,
        el,
      ]),
    );
    const accounts = new Map(
      [...tray.current.children].map((el) => [el.dataset.account, el]),
    );
    const pieces = [...layer.children];
    let raf,
      previous = 0;
    let paths;
    function measure() {
      const box = layer.getBoundingClientRect();
      const center = (el) => {
        const b = el.getBoundingClientRect();
        return {
          x: b.left + b.width / 2 - box.left,
          y: b.top + b.height / 2 - box.top,
        };
      };
      const from = new Map(
        [...cards].map(([key, el]) => [
          key,
          center(el.querySelector(".stake-strip b") || el),
        ]),
      );
      const to = new Map(
        [...accounts].map(([key, el]) => [key, center(el.querySelector("b"))]),
      );
      paths = plan.flights.map((f) => ({
        a: from.get(f.card),
        b: to.get(f.id),
      }));
    }
    function tick() {
      const ms = performance.now() - start - plan.payAt;
      let count = 0;
      let justLanded = false;
      for (const [j, f] of plan.flights.entries()) {
        const node = pieces[j];
        const u = (ms - f.delay) / f.duration;
        if (u >= 1) {
          count++;
          if (ms - f.delay - f.duration < 95) justLanded = true;
          node.style.opacity = 0;
          continue;
        }
        if (u < 0) continue;
        const { a, b } = paths[j];
        const arc = Math.sin(Math.PI * u);
        const dx = b.x - a.x,
          dy = b.y - a.y;
        const x =
          a.x + dx * u + arc * (((f.index % 3) - 1) * 15 + (dx > 0 ? 14 : -14));
        const y = a.y + dy * u - arc * Math.min(80, 40 + Math.abs(dx) * 0.12);
        node.style.opacity = Math.min(1, u * 7, (1 - u) * 7);
        node.style.transform =
          "translate3d(" +
          x +
          "px," +
          y +
          "px,0) translate(-50%,-50%) rotate(" +
          arc * 28 * (j % 2 ? 1 : -1) +
          "deg) scale(" +
          (0.65 + 0.45 * arc) +
          ")";
      }
      if (count !== previous) {
        if (justLanded) fx("land");
        previous = count;
        setArrivals(count);
      }
      if (count < pieces.length) raf = requestAnimationFrame(tick);
    }
    measure();
    const observer = window.ResizeObserver && new ResizeObserver(measure);
    observer?.observe(stage);
    observer?.observe(tray.current);
    tick();
    return () => {
      observer?.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [paying, root, plan, start]);

  const landed = plan.flights
    .slice()
    .sort((a, b) => a.delay - b.delay)
    .slice(0, arrivals);
  return (
    <>
      <div
        className="cash-tray"
        ref={tray}
        aria-label={t.chipAccounts}
        data-seats={initial.length}
      >
        {initial.map((p) => {
          const lost = results.pool.reduce(
            (n, c) => n + (c.isCorrect ? 0 : results.bets[p.id]?.[c.id] || 0),
            0,
          );
          const gain = landed.reduce(
            (n, f) => n + (f.id === p.id ? f.value : 0),
            0,
          );
          return (
            <div key={p.id} data-account={p.id} data-self={myId === p.id}>
              <Avatar id={p.avatar} />
              <span>{p.name}</span>
              <b key={gain} data-credit={gain > 0}>
                <i className="mini-stack" />
                {p.fiches - (paying ? lost : 0) + gain}
              </b>
            </div>
          );
        })}
      </div>
      <div className="payout-layer" aria-hidden="true">
        {paying &&
          plan.flights.map((f, i) => (
            <span key={i} className="chip flying-chip" data-value={f.value}>
              <span className="chip-face">{f.value}</span>
            </span>
          ))}
      </div>
    </>
  );
}
export function Reveal({
  results,
  startingPlayers,
  question,
  myId,
  t,
  onDone,
  elapsed,
}) {
  const root = useRef(null);
  // Views can be re-sent with localized labels; they must never restart the deal.
  const [plan] = useState(() => planReveal(results));
  const [start] = useState(() => performance.now() - elapsed);
  const [frame, setFrame] = useState(() =>
    plan.frames.filter((f) => f.at <= elapsed).at(-1),
  );
  useEffect(() => {
    let timer;
    let current = frame;
    function advance() {
      const age = performance.now() - start;
      const next = plan.frames.filter((f) => f.at <= age).at(-1);
      if (next.phase === "done") {
        onDone(true);
        return;
      }
      if (current !== next) {
        current = next;
        setFrame(next);
        if (next.sound && age - next.at < 160) fx(next.sound);
      }
      const future = plan.frames.find((f) => f.at > age);
      timer = setTimeout(advance, Math.max(1, future.at - age));
    }
    function resume() {
      if (!document.hidden) {
        clearTimeout(timer);
        advance();
      }
    }
    document.addEventListener("visibilitychange", resume);
    advance();
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [plan, start, onDone]);
  const paying = frame.phase === "pay";
  return (
    <section
      className="round-show showdown"
      ref={root}
      data-cinematic="true"
      data-stage={frame.phase}
      data-crowded={results.pool.length > 6}
    >
      <Spotlight {...{ results, frame, question, t }} />
      <div className="show-counter" aria-hidden="true">
        {results.pool.map((c, i) => (
          <i key={c.id} data-lit={i < frame.shown} />
        ))}
      </div>
      <AnswerDeck order={plan.order} {...{ frame, results, t }} />
      <Transfers
        {...{
          root,
          plan,
          start,
          results,
          initial: startingPlayers,
          myId,
          t,
          paying,
        }}
      />
      <button
        className="button button-link skip-show"
        onClick={() => onDone(true)}
      >
        {t.skipAnimation} <span aria-hidden="true">»</span>
      </button>
    </section>
  );
}
