import {
  Mode,
  Preparation,
  ShareTheme,
  challenge,
  initialMode,
} from "./Custom";
import { Avatar, AvatarButton, preferredAvatar, saveAvatar } from "./Avatars";
import HomeScene, { LobbyWalker } from "./HomeScene";
import {
  HomeAction,
  Mascot,
  Language,
  languages,
  translate,
  historyIds,
  remember,
  useMusic,
} from "./table";
import { Invite, Prizes, unlock, fx } from "./extras";
const invite =
  new URLSearchParams(location.search)
    .get("room")
    ?.toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 5) || "";
import React, { useState, useEffect, useRef } from "react";
import { io } from "socket.io-client";

const SERVER_URL = process.env.REACT_APP_SERVER_URL || location.origin;

const LANGUAGE_STORAGE_KEY = "fichy_language";

const TRANSLATIONS = {
  it: {
    homeHeadline: "Sai bluffare?",
    tableVerdict: "Il verdetto del tavolo",
    chipAccounts: "Saldi dei giocatori",
    skipAnimation: "Salta animazione",
    winnerLabel: "Vince Fichy",
    sharedVictory: "Vittoria a pari merito",
    pauseMotion: "Metti in pausa",
    resumeMotion: "Riprendi animazione",
    languageLabel: "Lingua",
    close: "Chiudi",
    offline: "Offline",
    timeRemaining: "Tempo rimasto",
    resetBets: "Azzera",
    removeBet: (answer) => `Rimuovi puntata su ${answer}`,
    chipCount: (count) => (count === 1 ? "1 fiche" : `${count} fiches`),
    homeTagline: "IL GIOCO DEL BLUFF",
    homeMotto: "BLUFFA · SCOMMETTI · VINCI",
    createRoom: "CREA STANZA",
    joinRoom: "ENTRA IN UNA STANZA",
    tutorialButton: "TUTORIAL",
    homeInfo: "2–8 giocatori · 6 round · Fiches da poker",

    back: "INDIETRO",
    createRoomTitle: "CREA STANZA",
    nameAtTable: "Il tuo nome al tavolo",
    connecting: "Connessione...",
    enterTable: "ENTRA AL TAVOLO",

    joinRoomTitle: "ENTRA AL TAVOLO",
    yourName: "Il tuo nome",
    roomCode: "CODICE STANZA",
    sitDown: "SIEDITI",

    shareCode: "Condividi questo codice con gli amici",
    playersAtTable: "GIOCATORI AL TAVOLO",
    generatingQuestion: "GENERAZIONE DOMANDA...",
    startGame: "INIZIA LA PARTITA",
    waitingPlayers: "In attesa di giocatori...",
    needTwoPlayers: "Servono almeno 2 giocatori",
    waitingHostStart: `In attesa che l'host avvii la partita...`,
    howToPlay: "COME SI GIOCA",
    howToPlayText:
      "Ogni round: rispondi alla domanda → scommetti sulle risposte → chi indovina vince fiches, chi inganna gli altri le guadagna!",

    code: "CODICE",
    round: "ROUND",
    question: "DOMANDA",
    yourAnswerPlaceholder: "La tua risposta...",
    lockAnswer: "BLOCCA LA RISPOSTA",
    answerTip: "Non la sai? Inventala. Fai in modo che gli altri ci credano.",
    answerSubmitted: "Risposta inviata ✓",
    waitingOthers: "In attesa degli altri...",

    betTitle: "PUNTA LE FICHES",
    available: "Disponibili",
    bets: "Puntate",
    betInstruction:
      "Seleziona una carta e distribuisci le fiches, anche sulla tua carta. Sulla verità guadagni quanto punti.",
    yourAnswer: "TUA RISPOSTA",
    addChips: "AGGIUNGI FICHES:",
    confirmBet: (count) => `CONFERMA PUNTATA (${count} fiches)`,
    pass: "PASSA (0 fiches)",
    betConfirmed: "Puntata confermata ✓",

    results: "RISULTATI",
    answerWas: "La risposta era:",
    you: "Tu:",
    youLower: "tu",
    revealedAnswers: "RISPOSTE SVELATE",
    correct: "CORRETTA",
    betsCount: (count) => `${count} puntate`,
    leaderboard: "CLASSIFICA",
    finalResults: "RISULTATI FINALI",
    nextRound: "PROSSIMO ROUND",
    waitingHost: `In attesa dell'host...`,
    roundHighlights: "MOMENTI DEL ROUND",
    highlightBluff: (player, victims) => `${player} ha ingannato ${victims}`,
    highlightStreak: (player, streak) =>
      `${player} inarrestabile: ${streak} risposte corrette di fila`,
    highlightRoundGain: (player, delta) =>
      `${player} domina il round: +${delta} fiches`,
    loadingNextRound: "PREPARAZIONE ROUND...",
    loadingFinalResults: "CALCOLO RISULTATI...",
    locale: "it-IT",

    gameFinished: "PARTITA TERMINATA",
    finalLeaderboard: "CLASSIFICA FINALE",
    tableSpoken: "Il tavolo ha parlato",
    rematch: "RIVINCITA",
    startingRematch: "PREPARAZIONE RIVINCITA...",
    waitingRematch: `In attesa dell'host per la rivincita...`,
    backHome: "TORNA ALLA HOME",

    tutorialTitle: "TUTORIAL",
    tutorialClose: "Chiudi tutorial",
    tutorialBack: "INDIETRO",
    tutorialNext: "AVANTI",

    tutorialIntroTitle: "IL GIOCO DEL BLUFF",
    tutorialIntroSubtitle: "Non devi sapere tutto. Devi essere credibile.",
    tutorialIntroLine1: "In Fichy puoi vincere conoscendo la risposta...",
    tutorialIntroLine2:
      "oppure convincendo gli altri che il tuo bluff sia quella giusta.",
    tutorialIntroMotto: "BLUFFA · SCOMMETTI · VINCI",

    tutorialAnswerTitle: "1 · RISPONDI",
    tutorialAnswerSubtitle: "Sai la risposta? Bene. Non la sai? Ancora meglio.",
    tutorialExampleQuestion:
      "Quale paese possiede il maggior numero di isole al mondo?",
    tutorialExampleBluff: "canada",
    tutorialAnswerText:
      "Se non conosci la risposta, inventane una che sembri vera. Il bluff migliore è quello che gli altri potrebbero davvero credere.",

    tutorialBetTitle: "2 · SCOMMETTI",
    tutorialBetSubtitle: "La risposta vera è nascosta in mezzo ai bluff.",
    tutorialBetAnswers: ["svezia", "canada", "norvegia"],
    tutorialBetText:
      "Puoi puntare tutto, anche su più carte. I bluff uguali si dividono le vincite. Il tavolo completa le opzioni fino a quattro.",

    tutorialBluffTitle: "3 · INGANNALI",
    tutorialBluffSubtitle: "Ci sono due modi per fare fiches.",
    tutorialGuess: "INDOVINA",
    tutorialGuessText: "Punta sulla risposta corretta.",
    tutorialBluff: "BLUFFA",
    tutorialBluffText: "Fai puntare gli altri sulla tua risposta falsa.",
    tutorialEnd:
      "Parti da 20. A zero rientri con 3 per il round successivo. Dopo 6 round vince chi ha più fiches.",
  },

  en: {
    homeHeadline: "Can you bluff?",
    tableVerdict: "The table verdict",
    chipAccounts: "Player balances",
    skipAnimation: "Skip animation",
    winnerLabel: "Fichy winner",
    sharedVictory: "Tied for first",
    pauseMotion: "Pause animation",
    resumeMotion: "Resume animation",
    languageLabel: "Language",
    close: "Close",
    offline: "Offline",
    timeRemaining: "Time remaining",
    resetBets: "Clear bets",
    removeBet: (answer) => `Remove bet on ${answer}`,
    chipCount: (count) => (count === 1 ? "1 chip" : `${count} chips`),
    homeTagline: "THE BLUFFING GAME",
    homeMotto: "BLUFF · BET · WIN",
    createRoom: "CREATE ROOM",
    joinRoom: "JOIN A ROOM",
    tutorialButton: "TUTORIAL",
    homeInfo: "2–8 players · 6 rounds · Poker chips",

    back: "BACK",
    createRoomTitle: "CREATE A ROOM",
    nameAtTable: "Your name at the table",
    connecting: "Connecting...",
    enterTable: "JOIN THE TABLE",

    joinRoomTitle: "JOIN A TABLE",
    yourName: "Your name",
    roomCode: "ROOM CODE",
    sitDown: "TAKE A SEAT",

    shareCode: "Share this code with your friends",
    playersAtTable: "PLAYERS AT THE TABLE",
    generatingQuestion: "GENERATING QUESTION...",
    startGame: "START GAME",
    waitingPlayers: "Waiting for players...",
    needTwoPlayers: "At least 2 players required",
    waitingHostStart: "Waiting for the host to start the game...",
    howToPlay: "HOW TO PLAY",
    howToPlayText:
      "Each round: answer the question → bet on the answers → guess correctly to win chips, fool others to earn them!",

    code: "CODE",
    round: "ROUND",
    question: "QUESTION",
    yourAnswerPlaceholder: "Your answer...",
    lockAnswer: "LOCK IN ANSWER",
    answerTip: "Don’t know it? Make it up. Make them believe it.",
    answerSubmitted: "Answer submitted ✓",
    waitingOthers: "Waiting for the others...",

    betTitle: "BET YOUR CHIPS",
    available: "Available",
    bets: "Bets",
    betInstruction:
      "Split your chips, including on your own card. Bet on truth to win your stake in profit.",
    yourAnswer: "YOUR ANSWER",
    addChips: "ADD CHIPS:",
    confirmBet: (count) => `CONFIRM BET (${count} chips)`,
    pass: "PASS (0 chips)",
    betConfirmed: "Bet confirmed ✓",

    results: "RESULTS",
    answerWas: "The answer was:",
    you: "You:",
    youLower: "you",
    revealedAnswers: "REVEALED ANSWERS",
    correct: "CORRECT",
    betsCount: (count) => `${count} bets`,
    leaderboard: "LEADERBOARD",
    finalResults: "FINAL RESULTS",
    nextRound: "NEXT ROUND",
    waitingHost: "Waiting for the host...",
    roundHighlights: "ROUND HIGHLIGHTS",
    highlightBluff: (player, victims) => `${player} fooled ${victims}`,
    highlightStreak: (player, streak) =>
      `${player} is unstoppable: ${streak} correct answers in a row`,
    highlightRoundGain: (player, delta) =>
      `${player} dominated the round: +${delta} chips`,
    loadingNextRound: "PREPARING ROUND...",
    loadingFinalResults: "CALCULATING RESULTS...",
    locale: "en-US",

    gameFinished: "GAME OVER",
    finalLeaderboard: "FINAL LEADERBOARD",
    tableSpoken: "The table has spoken",
    rematch: "REMATCH",
    startingRematch: "STARTING REMATCH...",
    waitingRematch: "Waiting for the host to start a rematch...",
    backHome: "BACK TO HOME",

    tutorialTitle: "TUTORIAL",
    tutorialClose: "Close tutorial",
    tutorialBack: "BACK",
    tutorialNext: "NEXT",

    tutorialIntroTitle: "THE BLUFFING GAME",
    tutorialIntroSubtitle: `You don't need to know everything. You need to be believable.`,
    tutorialIntroLine1: "In Fichy you can win by knowing the answer...",
    tutorialIntroLine2:
      "or by convincing the others that your bluff is the right one.",
    tutorialIntroMotto: "BLUFF · BET · WIN",

    tutorialAnswerTitle: "1 · ANSWER",
    tutorialAnswerSubtitle: `Know the answer? Great. Don't know it? Even better.`,
    tutorialExampleQuestion:
      "Which country has the largest number of islands in the world?",
    tutorialExampleBluff: "canada",
    tutorialAnswerText: `If you don't know the answer, invent one that sounds true. The best bluff is one the others could genuinely believe.`,

    tutorialBetTitle: "2 · BET",
    tutorialBetSubtitle: "The real answer is hidden among the bluffs.",
    tutorialBetAnswers: ["sweden", "canada", "norway"],
    tutorialBetText:
      "Split your chips across cards. Identical bluffs share winnings. The table fills empty spots up to four options.",

    tutorialBluffTitle: "3 · FOOL THEM",
    tutorialBluffSubtitle: "There are two ways to earn chips.",
    tutorialGuess: "GUESS",
    tutorialGuessText: "Bet on the correct answer.",
    tutorialBluff: "BLUFF",
    tutorialBluffText: "Make the others bet on your false answer.",
    tutorialEnd:
      "Start with 20. At zero, get 3 for the next round. Most chips after six rounds wins.",
  },
};

translate(TRANSLATIONS);
function formatDelta(d) {
  if (d > 0) return `+${d}`;
  if (d < 0) return `${d}`;
  return "0";
}

function formatNameList(names, locale) {
  const validNames = (names || []).filter(Boolean);
  if (validNames.length === 0) return "";
  if (validNames.length === 1) return validNames[0];

  try {
    return new Intl.ListFormat(locale, {
      style: "long",
      type: "conjunction",
    }).format(validNames);
  } catch (e) {
    return validNames.join(", ");
  }
}

const CHIP_VALUES = [1, 2, 5, 10, 25, 50];

function Brand() {
  return (
    <button
      type="button"
      className="brand"
      onClick={React.useContext(HomeAction)}
      aria-label="Fichy · Home"
    >
      <img width="28" height="28" src="/fiche.svg" alt="" /> Fichy<span>.</span>
    </button>
  );
}

function Chip({ value, onClick, disabled }) {
  const face = <span className="chip-face">{value}</span>;
  return onClick ? (
    <button
      type="button"
      data-value={value}
      className="chip"
      onClick={onClick}
      disabled={disabled}
      aria-label={`+ ${value}`}
    >
      {face}
    </button>
  ) : (
    <span data-value={value} className="chip" aria-hidden="true">
      {face}
    </span>
  );
}

function TimerBar({ timeLeft, total, t }) {
  return (
    <progress
      className="timer-bar"
      max={total}
      value={timeLeft}
      aria-label={t.timeRemaining}
    />
  );
}

const Tools = React.createContext(null);
function Table({ children, label, roomCode, t, tools, className = "" }) {
  return (
    <main className={`table-shell ${className}`}>
      <header className="table-header">
        <Brand />
        {label && <span className="table-label">{label}</span>}
        {roomCode && (
          <span className="room-badge">
            <span>{t.code}</span> <strong>{roomCode}</strong>
          </span>
        )}
        {tools}
        {React.useContext(Tools)}
      </header>
      <div className="table-body">{children}</div>
    </main>
  );
}

function Balance({ amount, t }) {
  return (
    <span className="balance">
      <span className="balance-mark" aria-hidden="true" />
      {t.chipCount(amount)}
    </span>
  );
}

function PlayerList({
  players,
  myId,
  hostId,
  t,
  deltas,
  ranked = false,
  accountNodes,
  visibleCount,
}) {
  return (
    <ol className="players">
      {players.map((p, i) => (
        <li
          key={p.id}
          data-rank-visible={
            visibleCount === undefined
              ? undefined
              : i >= players.length - visibleCount
          }
          aria-hidden={
            visibleCount !== undefined && i < players.length - visibleCount
              ? true
              : undefined
          }
          className={`player${p.id === myId ? " is-me" : ""}${ranked && i === 0 ? " is-first" : ""}`}
        >
          {ranked && (
            <span className="player-rank">
              {String(
                players.findIndex((x) => x.fiches === p.fiches) + 1,
              ).padStart(2, "0")}
            </span>
          )}
          <Avatar className="player-avatar" id={p.avatar} />
          <span className="player-name">
            {p.name}
            {p.id === myId && <small> ({t.youLower})</small>}
            {p.id === hostId && <small className="host-tag">{t.host}</small>}
            {p.connected === false && (
              <small className="offline-tag">{t.offline}</small>
            )}
          </span>
          {deltas?.[p.id] ? (
            <span
              className={
                deltas[p.id] > 0 ? "delta delta-pos" : "delta delta-neg"
              }
            >
              {formatDelta(deltas[p.id])}
            </span>
          ) : null}
          <span
            className="player-account"
            ref={
              accountNodes
                ? (node) => {
                    if (node) accountNodes.current.set(p.id, node);
                    else accountNodes.current.delete(p.id);
                  }
                : undefined
            }
          >
            <Balance amount={p.fiches} t={t} />
          </span>
        </li>
      ))}
    </ol>
  );
}

function TutorialModal({ onClose, t }) {
  const [step, setStep] = useState(0);
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  const slides = [
    {
      title: t.tutorialIntroTitle,
      subtitle: t.tutorialIntroSubtitle,
      content: (
        <>
          <Mascot mood="teacher" />
          <p>
            {t.tutorialIntroLine1} {t.tutorialIntroLine2}
          </p>
          <p className="eyebrow">{t.tutorialIntroMotto}</p>
        </>
      ),
    },
    {
      title: t.tutorialAnswerTitle,
      subtitle: t.tutorialAnswerSubtitle,
      content: (
        <>
          <div className="lesson-card">
            <strong>{t.tutorialExampleQuestion}</strong>
            <span>{t.tutorialExampleBluff}</span>
          </div>
          <p>{t.tutorialAnswerText}</p>
        </>
      ),
    },
    {
      title: t.tutorialBetTitle,
      subtitle: t.tutorialBetSubtitle,
      content: (
        <>
          <div className="lesson-options">
            {t.tutorialBetAnswers.map((answer, i) => (
              <div key={answer} className="lesson-card">
                <strong>{answer}</strong>
                {i === 1 && <Balance amount={5} t={t} />}
              </div>
            ))}
          </div>
          <p>{t.tutorialBetText}</p>
        </>
      ),
    },
    {
      title: t.tutorialBluffTitle,
      subtitle: t.tutorialBluffSubtitle,
      content: (
        <>
          <div className="lesson-options">
            <div className="lesson-card">
              <strong>{t.tutorialGuess}</strong>
              <span>{t.tutorialGuessText}</span>
            </div>
            <div className="lesson-card">
              <strong>{t.tutorialBluff}</strong>
              <span>{t.tutorialBluffText}</span>
            </div>
          </div>
          <p>{t.tutorialEnd}</p>
        </>
      ),
    },
  ];
  const slide = slides[step];
  return (
    <dialog
      ref={dialogRef}
      className="tutorial"
      aria-labelledby="tutorial-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="tutorial-inner">
        <div className="tutorial-bar">
          <span className="eyebrow">
            {t.tutorialTitle} · {step + 1}/{slides.length}
          </span>
          <button
            type="button"
            className="icon-button"
            aria-label={t.tutorialClose}
            onClick={onClose}
          >
            ×
          </button>
        </div>
        <h2 id="tutorial-title">{slide.title}</h2>
        <p className="muted">{slide.subtitle}</p>
        <div className="tutorial-content">{slide.content}</div>
        <div className="actions">
          <button
            type="button"
            className="button button-quiet"
            onClick={() => setStep(step - 1)}
            disabled={step === 0}
          >
            {t.tutorialBack}
          </button>
          <button
            type="button"
            className="button button-primary"
            onClick={() =>
              step === slides.length - 1 ? onClose() : setStep(step + 1)
            }
          >
            {step === slides.length - 1 ? t.close : t.tutorialNext}
          </button>
        </div>
      </div>
    </dialog>
  );
}

function HomeTableArt({ paused, t, onToggle }) {
  const reduced = useReducedMotion();
  return (
    <div className="home-art" data-paused={paused}>
      <button
        className="still-life"
        type="button"
        onClick={onToggle}
        title={paused ? t.resumeMotion : t.pauseMotion}
        aria-label={paused ? t.resumeMotion : t.pauseMotion}
      >
        <HomeScene paused={paused} reduced={reduced} />
      </button>
    </div>
  );
}

function HomeScreen({
  avatar,
  onChoose,
  onHost,
  onJoin,
  language,
  onLanguageChange,
  t,
}) {
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [motionPaused, setMotionPaused] = useState(false);
  const languagePicker = (
    <Language
      value={language}
      onChange={onLanguageChange}
      label={t.languageLabel}
    />
  );
  return (
    <Table t={t} tools={languagePicker} className="table-home">
      <section className="home">
        <div className="home-copy">
          <p className="eyebrow">{t.homeTagline}</p>
          <h1>{t.homeHeadline}</h1>
          <p className="muted">{t.tutorialIntroSubtitle}</p>
        </div>
        <HomeTableArt
          paused={motionPaused || tutorialOpen || choosing}
          t={t}
          onToggle={() => setMotionPaused((value) => !value)}
        />
        <div className="home-controls">
          <div className="actions home-actions">
            <button
              type="button"
              className="button button-primary"
              onClick={onHost}
            >
              {t.createRoom}
            </button>
            <button
              type="button"
              className="button button-quiet"
              onClick={onJoin}
            >
              {t.joinRoom}
            </button>
          </div>
          <div className="home-extras">
            <AvatarButton
              current={avatar}
              onChoose={onChoose}
              t={t}
              onOpenChange={setChoosing}
            />
            <button
              type="button"
              className="button button-link"
              onClick={() => setTutorialOpen(true)}
            >
              {t.tutorialButton}
            </button>
          </div>
          <p className="home-info">{t.homeInfo}</p>
        </div>
      </section>
      {tutorialOpen && (
        <TutorialModal onClose={() => setTutorialOpen(false)} t={t} />
      )}
    </Table>
  );
}

function CreateRoomScreen({ onBack, onCreated, t }) {
  const [mode, setMode] = useState(initialMode);
  const valid = !mode.custom || mode.title.trim().length >= 2;
  const [name, setName] = useState("");

  const handleCreate = (event) => {
    event.preventDefault();
    if (!name.trim()) return;

    if (valid)
      onCreated(
        name.trim(),
        mode.custom
          ? { title: mode.title.trim(), level: mode.level }
          : undefined,
      );
  };
  return (
    <Table t={t} className="table-entry">
      <button
        type="button"
        className="button button-quiet back-button"
        onClick={onBack}
      >
        ← {t.back}
      </button>
      <h1>{t.createRoomTitle}</h1>
      <form className="form" onSubmit={handleCreate}>
        <label htmlFor="host-name">{t.nameAtTable}</label>
        <input
          id="host-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={16}
          autoFocus
        />
        <Mode mode={mode} set={setMode} t={t} />
        <button
          type="submit"
          className="button button-primary"
          disabled={!name.trim() || !valid}
        >
          {t.enterTable}
        </button>
      </form>
    </Table>
  );
}

function JoinRoomScreen({ onBack, onJoined, t, lang, change }) {
  const [name, setName] = useState("");
  const [code, setCode] = useState(invite);
  const handleJoin = (event) => {
    event.preventDefault();
    if (!name.trim() || code.length !== 5) return;
    onJoined(name.trim(), code.toUpperCase());
  };
  return (
    <Table
      t={t}
      className="table-entry"
      tools={
        <Language label={t.languageLabel} value={lang} onChange={change} />
      }
    >
      <button
        type="button"
        className="button button-quiet back-button"
        onClick={onBack}
      >
        ← {t.back}
      </button>
      <h1>{t.joinRoomTitle}</h1>
      <form className="form" onSubmit={handleJoin}>
        <label htmlFor="guest-name">{t.yourName}</label>
        <input
          id="guest-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={16}
          autoFocus
        />
        <label htmlFor="join-code">{t.roomCode}</label>
        <input
          id="join-code"
          className="code-input"
          value={code}
          onChange={(e) =>
            setCode(
              e.target.value
                .toUpperCase()
                .replace(/[^A-Z0-9]/g, "")
                .slice(0, 5),
            )
          }
          maxLength={5}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
        />
        <button
          className="button button-primary"
          disabled={!name.trim() || code.length !== 5}
        >
          {t.sitDown}
        </button>
      </form>
    </Table>
  );
}

function LobbyScreen({ room, myId, onStart, onChoose, send, t }) {
  const avatar = room.players.find((p) => p.id === myId).avatar;
  const isHost = room.hostId === myId;
  const players = room.players || [];
  const busy = room.custom && room.custom.stage !== "ready";
  const canStart = !busy && players.filter((p) => p.connected).length >= 2;
  const handleStart = () => {
    if (!canStart) return;

    onStart();
  };
  return (
    <Table t={t} label={t.playersAtTable}>
      <div className="lobby-grid">
        <section>
          {!room.custom && <LobbyWalker />}
          <span className="eyebrow">{t.roomCode}</span>
          <h1 className="room-code">{room.code}</h1>
          <p className="muted">{t.shareCode}</p>
          <Invite code={room.code} t={t} />
          {room.custom ? (
            <Preparation
              key={String(isHost)}
              info={room.custom}
              host={isHost}
              t={t}
              send={send}
            />
          ) : (
            <div className="rule-note">
              <strong>{t.howToPlay}</strong>
              <p>{t.howToPlayText}</p>
            </div>
          )}
        </section>
        <section>
          <h2 className="section-title">
            {t.playersAtTable} <span>{players.length}/8</span>
          </h2>
          <PlayerList
            players={players}
            myId={myId}
            hostId={room.hostId}
            t={t}
          />
          {room.alternateAvatar && (
            <p className="muted avatar-note">{t.avatarAlternate}</p>
          )}
          <AvatarButton
            current={avatar}
            players={players}
            onChoose={onChoose}
            t={t}
          />
          {!room.custom?.error && (
            <div className="actions lobby-actions">
              {isHost ? (
                <button
                  type="button"
                  className="button button-primary"
                  onClick={handleStart}
                  disabled={!canStart}
                >
                  {busy
                    ? t.customPending
                    : canStart
                      ? t.startGame
                      : t.needTwoPlayers}
                </button>
              ) : (
                <p className="muted">{t.waitingHostStart}</p>
              )}
            </div>
          )}
        </section>
      </div>
    </Table>
  );
}

function PhaseHeading({ label, timeLeft, timeTotal, t }) {
  return (
    <>
      <div className="phase-heading">
        <span className="eyebrow">{label}</span>
        <strong className="time-pill">{timeLeft}s</strong>
      </div>
      <TimerBar timeLeft={timeLeft} total={timeTotal} t={t} />
    </>
  );
}

function AnswerScreen({
  numeric,
  vote,
  onVote,
  question,
  round,
  total,
  timeLeft,
  timeTotal,
  onSubmit,
  submitted,
  answeredCount,
  totalPlayers,
  roomCode,
  t,
}) {
  const [answer, setAnswer] = useState("");

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!answer.trim() || submitted) return;

    onSubmit(answer.trim());
  };
  return (
    <Table t={t} roomCode={roomCode} label={`${t.round} ${round}/${total}`}>
      <PhaseHeading
        label={t.question}
        timeLeft={timeLeft}
        timeTotal={timeTotal}
        t={t}
      />
      <h1 className="question">{question}</h1>
      {submitted ? (
        <div className="rule-note" role="status">
          <strong>{t.answerSubmitted}</strong>
          <p>
            {t.waitingOthers} ({answeredCount}/{totalPlayers})
          </p>
        </div>
      ) : (
        <form className="form" onSubmit={handleSubmit}>
          <label htmlFor="bluff-answer">{t.yourAnswerPlaceholder}</label>
          <input
            id="bluff-answer"
            value={answer}
            onChange={(e) =>
              setAnswer(
                numeric
                  ? e.target.value.normalize("NFKC").replace(/[^0-9]/g, "")
                  : e.target.value,
              )
            }
            inputMode={numeric ? "numeric" : "text"}
            pattern={numeric ? "[0-9]{1,8}" : undefined}
            placeholder={numeric ? t.digits : undefined}
            maxLength={numeric ? 8 : 40}
            autoFocus
          />
          <button className="button button-primary" disabled={!answer.trim()}>
            {t.lockAnswer}
          </button>
          <p className="muted">{t.answerTip}</p>
          {vote && timeLeft > timeTotal - 10 && (
            <button
              type="button"
              className="button button-quiet vote"
              disabled={vote.voted}
              onClick={onVote}
            >
              {vote.voted ? "✓ " : ""}
              {t.seen} · {vote.count}/{vote.need}
            </button>
          )}
        </form>
      )}
    </Table>
  );
}

function BettingScreen({
  answers,
  myId,
  myFiches,
  timeLeft,
  timeTotal,
  onSubmitBets,
  submitted,
  roomCode,
  question,
  round,
  total,
  t,
}) {
  const [selectedAnswer, setSelectedAnswer] = useState(null);
  const [bets, setBets] = useState({});

  const totalBet = Object.values(bets).reduce((a, b) => a + b, 0);
  const remaining = myFiches - totalBet;

  const addBet = (answerId, amount) => {
    fx("chip");
    setBets((prev) => {
      if (
        myFiches - Object.values(prev).reduce((sum, bet) => sum + bet, 0) <
        amount
      )
        return prev;
      return { ...prev, [answerId]: (prev[answerId] || 0) + amount };
    });
  };
  const removeBet = (answerId) => {
    setBets((prev) => {
      const n = { ...prev };
      delete n[answerId];
      return n;
    });
  };
  const handleSubmit = () => {
    if (submitted) return;

    onSubmitBets(bets);
  };

  return (
    <Table
      t={t}
      roomCode={roomCode}
      label={round ? `${t.round} ${round}/${total}` : undefined}
    >
      <PhaseHeading
        label={t.betTitle}
        timeLeft={timeLeft}
        timeTotal={timeTotal}
        t={t}
      />
      <h1 className="question">{question || t.betTitle}</h1>
      {submitted ? (
        <div className="rule-note" role="status">
          <strong>{t.betConfirmed}</strong>
          <p>{t.waitingOthers}</p>
        </div>
      ) : (
        <>
          <p className="muted bet-instruction">{t.betInstruction}</p>
          <div className="answer-grid">
            {answers.map((ans, i) => {
              const bet = bets[ans.id] || 0;
              return (
                <div
                  key={ans.id}
                  className={bet ? "answer-tile has-bet" : "answer-tile"}
                >
                  <button
                    type="button"
                    className="answer-option"
                    aria-pressed={selectedAnswer === ans.id}
                    onClick={() =>
                      setSelectedAnswer(
                        selectedAnswer === ans.id ? null : ans.id,
                      )
                    }
                  >
                    <span className="answer-letter">
                      {String.fromCharCode(65 + i)}
                    </span>
                    <strong className="answer-text">{ans.text}</strong>
                    <span className="answer-side">
                      {ans.mine && (
                        <span className="own-tag">{t.yourAnswer}</span>
                      )}
                      {bet > 0 && (
                        <span className="answer-bet">
                          <i className="mini-stack" aria-hidden="true" />
                          {t.chipCount(bet)}
                        </span>
                      )}
                    </span>
                  </button>
                  {bet > 0 && (
                    <button
                      type="button"
                      className="remove-bet"
                      onClick={() => removeBet(ans.id)}
                      aria-label={t.removeBet(ans.text)}
                    >
                      ×
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          <div className="bet-tray">
            <div className="bet-selection">
              {answers.find((a) => a.id === selectedAnswer)?.text || t.betTitle}{" "}
              · {remaining}/{myFiches} · {timeLeft}s
            </div>
            <div className="chip-row" role="group" aria-label={t.addChips}>
              {CHIP_VALUES.filter((n) => n <= 10 || n <= myFiches).map(
                (value) => (
                  <Chip
                    key={value}
                    value={value}
                    onClick={() => addBet(selectedAnswer, value)}
                    disabled={selectedAnswer === null || remaining < value}
                  />
                ),
              )}
            </div>
            <div className="quick">
              <button
                className="button button-quiet"
                disabled={!selectedAnswer || remaining < 2}
                onClick={() =>
                  addBet(selectedAnswer, Math.floor(remaining / 2))
                }
              >
                {t.half}
              </button>
              <button
                className="button button-quiet all-in"
                disabled={!selectedAnswer || !remaining}
                onClick={() => addBet(selectedAnswer, remaining)}
              >
                ALL-IN
              </button>
            </div>
            <div className="actions">
              <button
                type="button"
                className="button button-quiet"
                onClick={() => setBets({})}
                disabled={!totalBet}
              >
                {t.resetBets}
              </button>
              <button
                type="button"
                className="button button-primary"
                onClick={handleSubmit}
              >
                {remaining === 0 ? "ALL-IN · " : ""}
                {totalBet ? t.confirmBet(totalBet) : t.pass}
              </button>
            </div>
          </div>
          <p className="bet-balance" aria-live="polite">
            {t.available}: <Balance amount={myFiches - totalBet} t={t} />
          </p>
        </>
      )}
    </Table>
  );
}

function useReducedMotion() {
  const query = "(prefers-reduced-motion: reduce)";
  const [reduced, setReduced] = useState(
    () => window.matchMedia?.(query)?.matches ?? false,
  );
  useEffect(() => {
    const media = window.matchMedia?.(query);
    if (!media) return undefined;
    const update = () => {
      if (media.matches) setReduced(true);
    };
    if (media.addEventListener) {
      media.addEventListener("change", update);
      return () => media.removeEventListener("change", update);
    }
    media.addListener?.(update);
    return () => media.removeListener?.(update);
  }, []);
  return reduced;
}

function getPayoutRoutes(pool) {
  return pool.flatMap((c) =>
    Object.entries(c.payouts).map(([recipient, amount]) => ({
      answerId: c.id,
      recipient,
      amount,
      correct: c.isCorrect,
    })),
  );
}

function playPayoutFlights(layer, cards, accounts, routes) {
  if (!layer || typeof layer.animate !== "function") return () => {};
  const origin = layer.getBoundingClientRect();
  const viewport = document.documentElement.clientHeight;
  const animations = [];
  const visible = (box) =>
    box.width > 0 && box.bottom > 4 && box.top < viewport - 4;
  routes.forEach((route, routeIndex) => {
    const from = cards.get(route.answerId)?.getBoundingClientRect();
    const target = accounts.get(route.recipient);
    const to = target?.getBoundingClientRect();
    if (!to || !visible(to)) return;
    const count = Math.min(
      route.amount > 3 ? 3 : route.amount,
      Math.max(1, Math.floor(24 / routes.length)),
    );
    const at = (box, axis) =>
      axis === "x"
        ? box.left + box.width / 2 - origin.left
        : box.top + box.height / 2 - origin.top;
    const local = !from || !visible(from);
    const x = local ? at(to, "x") - 20 : at(from, "x");
    const y = local ? at(to, "y") + 13 : at(from, "y");
    const dx = at(to, "x") - x,
      dy = at(to, "y") - y;
    const arc = Math.min(
      50,
      Math.max(21, (Math.abs(dx) + Math.abs(dy)) * 0.14),
    );
    for (let i = 0; i < count; i += 1) {
      const chip = document.createElement("span");
      chip.className = `payout-particle ${route.correct ? "payout-correct" : "payout-bluff"}`;
      chip.style.left = `${x}px`;
      chip.style.top = `${y}px`;
      layer.appendChild(chip);
      const move = (px, py, turn, size) =>
        `translate(calc(-50% + ${px}px), calc(-50% + ${py}px)) rotate(${turn}deg) scale(${size})`;
      const anim = chip.animate(
        [
          { opacity: 0, transform: move(0, 0, 0, 0.65) },
          {
            opacity: 1,
            transform: move(dx * 0.22 + (i - 1) * 9, dy * 0.22 - arc, 65, 1),
            offset: 0.28,
          },
          {
            opacity: 1,
            transform: move(dx * 0.76, dy * 0.76 - arc * 0.56, 180, 0.92),
            offset: 0.78,
          },
          { opacity: 0, transform: move(dx, dy, 280, 0.45) },
        ],
        {
          duration: 475,
          delay: Math.min(routeIndex * 28, 142) + i * 48,
          easing: "ease-out",
          fill: "both",
        },
      );
      anim.onfinish = () => chip.remove();
      animations.push([anim, chip]);
    }
  });
  return () =>
    animations.forEach(([animation, chip]) => {
      animation.cancel();
      chip.remove();
    });
}

function RoundLoadingScreen({ t, roomCode, round, total }) {
  return (
    <Table
      t={t}
      className="table-loading"
      roomCode={roomCode}
      label={round ? `${t.round} ${round}/${total}` : undefined}
    >
      <div className="loading round-interlude" role="status">
        <div className="deal-stack" aria-hidden="true">
          <span>♣</span>
          <span>♦</span>
          <span>♠</span>
        </div>
        {round ? (
          <p className="eyebrow">
            {t.round} {round} / {total}
          </p>
        ) : null}
        <h1>{t.generatingQuestion}</h1>
      </div>
    </Table>
  );
}

function ResultsScreen({
  custom,
  onFlag,
  flagged,
  results,
  startingPlayers,
  question,
  myId,
  isHost,
  onNext,
  roomCode,
  t,
}) {
  const {
    correctAnswer,
    hint,
    pool,
    bets,
    deltas,
    players,
    round,
    total,
    isLastRound,
    highlights = [],
  } = results;

  const [sequence, setSequence] = useState({ shown: 0, phase: "cards" });
  const [skipped, setSkipped] = useState(false);
  const reduced = useReducedMotion();
  const cards = useRef(new Map());
  const accounts = useRef(new Map());
  const layer = useRef(null);
  const revealOrder = React.useMemo(
    () => [
      ...pool.filter((answer) => !answer.isCorrect),
      ...pool.filter((answer) => answer.isCorrect),
    ],
    [pool],
  );
  // Card IDs and payout routes are fixed for the round, even if labels change.
  const [routes] = useState(() => getPayoutRoutes(pool, bets, players));
  const bypass = reduced || skipped;
  const allShown = bypass || sequence.shown >= pool.length;
  const settled = bypass || sequence.phase === "settled";
  const myDelta = deltas[myId] || 0;

  useEffect(() => {
    if (bypass) return undefined;
    const jobs = [];
    let clearFlights = () => {};
    const lastFlip = 180 + Math.max(0, pool.length - 1) * 125;
    for (let i = 0; i < pool.length; i += 1) {
      jobs.push(
        window.setTimeout(
          () => (fx("turn"), setSequence({ shown: i + 1, phase: "cards" })),
          180 + i * 125,
        ),
      );
    }
    const payAt = lastFlip + 420;
    if (routes.length) {
      jobs.push(
        window.setTimeout(() => {
          setSequence({ shown: pool.length, phase: "payout" });
          fx("payout");
          clearFlights = playPayoutFlights(
            layer.current,
            cards.current,
            accounts.current,
            routes,
          );
        }, payAt),
      );
    }
    jobs.push(
      window.setTimeout(
        () => setSequence({ shown: pool.length, phase: "settled" }),
        payAt + (routes.length ? 740 : 0),
      ),
    );
    return () => {
      jobs.forEach(window.clearTimeout);
      clearFlights();
    };
  }, [bypass, pool.length, routes]);

  const handleNext = () => {
    if (!settled) return;

    onNext();
  };
  const renderHighlightText = (highlight) => {
    if (highlight.type === "bluff_success")
      return (
        t.highlightBluff(
          highlight.playerName,
          formatNameList(highlight.victimNames, t.locale),
        ) +
        " · +" +
        highlight.chipsWon
      );
    if (highlight.type === "correct_streak")
      return t.highlightStreak(highlight.playerName, highlight.streak);
    if (highlight.type === "round_gain")
      return t.highlightRoundGain(highlight.playerName, highlight.delta);
    return "";
  };
  const board = [...players].sort((a, b) => b.fiches - a.fiches);
  const me = board.find((p) => p.id === myId);
  const position = board.findIndex((p) => p.fiches === me.fiches) + 1;
  const initialBalances = new Map(
    (startingPlayers || []).map((player) => [player.id, player.fiches]),
  );
  const shownPlayers = settled
    ? board
    : [...startingPlayers]
        .map((player) => ({
          ...player,
          fiches:
            initialBalances.get(player.id) ??
            Math.max(0, player.fiches - (deltas[player.id] || 0)),
        }))
        .sort((a, b) => b.fiches - a.fiches);

  return (
    <Table
      t={t}
      className="table-results"
      roomCode={roomCode}
      label={`${t.round} ${round}/${total}`}
    >
      <div
        className="round-show"
        data-cinematic={!bypass}
        data-stage={settled ? "settled" : sequence.phase}
      >
        <div className="reveal">
          <span className="eyebrow">
            {allShown ? t.answerWas : t.tableVerdict}
          </span>
          <h1>{allShown ? correctAnswer : question || t.revealedAnswers}</h1>
          {allShown && hint && <p>{hint}</p>}
          {custom && allShown && !results.source && <small>{t.aiFact}</small>}
          {custom && allShown && results.source && (
            <a
              className="fact-source"
              href={results.source}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t.source} · {new URL(results.source).hostname} ↗
            </a>
          )}
          <div className="reveal-delta" aria-live="polite">
            <Avatar
              id={me.avatar}
              className={
                settled
                  ? myDelta > 0
                    ? "cheer"
                    : myDelta < 0
                      ? "oops"
                      : ""
                  : ""
              }
            />
            <strong>{t.you}</strong>
            {settled && (
              <>
                <span
                  className={
                    "delta " +
                    (myDelta > 0 ? "delta-pos" : myDelta < 0 ? "delta-neg" : "")
                  }
                >
                  {formatDelta(myDelta)}
                </span>
                <span className="my-position">
                  {t.position}{" "}
                  <strong>
                    {position}
                    {t.locale.startsWith("it") ? "°" : ""} / {board.length}
                  </strong>
                </span>
              </>
            )}
          </div>
        </div>
        <div className="actions results-actions">
          {isHost ? (
            <button
              type="button"
              className="button button-primary"
              onClick={handleNext}
              disabled={!settled}
            >
              {isLastRound ? t.finalResults : t.nextRound}
            </button>
          ) : (
            <p className="muted">{t.waitingHost}</p>
          )}
          {!settled && (
            <button
              type="button"
              className="button button-link"
              onClick={() => setSkipped(true)}
            >
              {t.skipAnimation}
            </button>
          )}
        </div>
        <div className="result-grid cinematic-grid">
          <section className="result-section answer-reveal-section">
            <h2 className="section-title">{t.revealedAnswers}</h2>
            <ul className="revealed-list flip-deck">
              {pool.map((ans, i) => {
                const stake = Object.values(bets || {}).reduce(
                  (sum, slip) => sum + (parseInt(slip?.[ans.id], 10) || 0),
                  0,
                );
                const open =
                  bypass || revealOrder.indexOf(ans) < sequence.shown;
                return (
                  <li
                    key={ans.id}
                    className={
                      ans.isCorrect ? "flip-wrap result-correct" : "flip-wrap"
                    }
                    data-open={open}
                    ref={(node) => {
                      if (node) cards.current.set(ans.id, node);
                      else cards.current.delete(ans.id);
                    }}
                  >
                    <div className="result-flip">
                      <div
                        className="result-face result-back"
                        aria-hidden="true"
                      >
                        <span>♠</span>
                        <small>{String.fromCharCode(65 + i)}</small>
                      </div>
                      <div
                        className="result-face result-front"
                        aria-hidden={!open}
                      >
                        <strong className="answer-text">{ans.text}</strong>
                        {ans.authorName && <small>{ans.authorName}</small>}
                        {ans.isCorrect && (
                          <small className="answer-verdict">
                            ✓ {t.correct}
                          </small>
                        )}
                        {stake > 0 && <Balance amount={stake} t={t} />}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
          <section className="result-section payout-accounts">
            <h2 className="section-title">{t.chipAccounts}</h2>
            {settled && results.allIns.length > 0 && (
              <div className="all-in-show">
                ALL-IN · {formatNameList(results.allIns, t.locale)}
              </div>
            )}
            <PlayerList
              players={shownPlayers}
              myId={myId}
              t={t}
              ranked
              deltas={settled ? deltas : undefined}
              accountNodes={accounts}
            />
          </section>
        </div>
        <div className="payout-layer" aria-hidden="true" ref={layer} />
        {settled && highlights.length > 0 && (
          <section className="result-section">
            <h2 className="section-title">{t.roundHighlights}</h2>
            <ul className="highlights">
              {highlights.slice(0, 2).map((highlight, i) => (
                <li key={`${highlight.type}-${i}`}>
                  <span aria-hidden="true">✦</span>{" "}
                  {renderHighlightText(highlight)}
                </li>
              ))}
            </ul>
          </section>
        )}
        {settled && (
          <>
            {results.refills.length > 0 && (
              <p>
                {results.refills.join(", ")} · +3 {t.refill}
              </p>
            )}
            <button
              className="button button-link"
              disabled={flagged}
              onClick={onFlag}
            >
              {flagged ? "✓" : t.report}
            </button>
          </>
        )}
      </div>
    </Table>
  );
}

const CELEBRATION_RAYS = Array.from({ length: 12 }, (_, i) => i);

function GameOverScreen({
  custom,
  awards,
  canRematch,
  ranking,
  myId,
  isHost,
  onRematch,
  rematching,
  onLeave,
  t,
}) {
  const reduced = useReducedMotion();
  const [skipped, setSkipped] = useState(false);
  const [shown, setShown] = useState(0);
  const bypass = reduced || skipped;
  const visibleCount = bypass ? ranking.length : shown;
  const finished = visibleCount >= ranking.length;
  const spotlight =
    visibleCount > 0 && !finished
      ? ranking[ranking.length - visibleCount]
      : undefined;
  const top = ranking[0];
  const winners = top
    ? ranking.filter((player) => player.fiches === top.fiches)
    : [];
  const winnerNames = formatNameList(
    winners.map((player) => player.name),
    t.locale,
  );
  useEffect(() => {
    if (bypass) return undefined;
    const timers = ranking.map((_, index) =>
      window.setTimeout(() => setShown(index + 1), 240 + index * 380),
    );
    return () => timers.forEach(window.clearTimeout);
  }, [bypass, ranking]);
  return (
    <Table t={t} label={t.gameFinished} className="table-entry table-final">
      <div className="final-ceremony" data-cinematic={!bypass}>
        <p className="eyebrow">{t.tableSpoken}</p>
        <h1>{t.finalLeaderboard}</h1>
        <div
          className="winner-stage"
          data-celebrate={finished && !!top && !bypass}
        >
          {spotlight && (
            <div
              className="winner-banner rank-spotlight"
              key={spotlight.id}
              aria-hidden="true"
            >
              <span className="eyebrow">
                #{ranking.length - visibleCount + 1}
              </span>
              <strong>{spotlight.name}</strong>
              <Balance amount={spotlight.fiches} t={t} />
            </div>
          )}
          {finished && top && (
            <div className="winner-banner" role="status">
              <span className="winner-crown" aria-hidden="true">
                <Mascot mood="winner" />
              </span>
              <span className="eyebrow">
                {winners.length > 1 ? t.sharedVictory : t.winnerLabel}
              </span>
              <strong>{winnerNames}</strong>
              <Balance amount={top.fiches} t={t} />
            </div>
          )}
          {finished && top && !bypass && (
            <div className="winner-rays" aria-hidden="true">
              {CELEBRATION_RAYS.map((i) => (
                <span
                  key={i}
                  style={{
                    "--ray-angle": `${i * 30}deg`,
                    "--ray-delay": `${(i % 3) * 32}ms`,
                  }}
                />
              ))}
            </div>
          )}
        </div>
        <PlayerList
          players={ranking}
          myId={myId}
          t={t}
          ranked
          visibleCount={visibleCount}
        />
        {finished && custom && <ShareTheme info={custom} t={t} />}
        {finished && <Prizes top={winnerNames} t={t} list={awards} />}
        <div className="actions results-actions">
          {isHost ? (
            <button
              type="button"
              className="button button-primary"
              onClick={onRematch}
              disabled={!canRematch || rematching || !finished}
            >
              {!canRematch
                ? t.needTwoPlayers
                : rematching
                  ? t.startingRematch
                  : t.rematch}
            </button>
          ) : (
            <p className="muted">{t.waitingRematch}</p>
          )}
          <button
            type="button"
            className="button button-quiet"
            onClick={onLeave}
            disabled={rematching}
          >
            {t.backHome}
          </button>
          {!finished && (
            <button
              type="button"
              className="button button-link"
              onClick={() => setSkipped(true)}
            >
              {t.skipAnimation}
            </button>
          )}
        </div>
      </div>
    </Table>
  );
}

const sessionKey = () =>
  "fichy.v2" + (invite && location.search ? "." + invite : "");
export default function App() {
  const [lang, change] = useState(
    Object.hasOwn(languages, localStorage.getItem(LANGUAGE_STORAGE_KEY))
      ? localStorage.getItem(LANGUAGE_STORAGE_KEY)
      : "it",
  );
  const [avatar, setAvatar] = useState(preferredAvatar);
  const [screen, setScreen] = useState(
    invite ? "join" : challenge ? "create" : "home",
  );
  const [view, setView] = useState(null),
    [online, connect] = useState(false),
    [error, setError] = useState("");
  const [quiet, mute] = useState(localStorage.fichyQuiet === "yes");
  const [time, tick] = useState(0),
    [dealing, deal] = useState(false);
  const ref = useRef(null),
    last = useRef(null);
  const language = view?.language || lang,
    t = TRANSLATIONS[language];
  const pref = useRef(lang);
  function setLanguage(next) {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
    pref.current = next;
    change(next);
    if (view) ref.current?.sendGame("language", { language: next });
  }
  const [musicChoice, setMusic] = useState(() =>
    localStorage.fichyMusic === "off" ? false : null,
  );
  const music =
    musicChoice ?? (view ? view.me === view.hostId : screen === "create");
  useMusic(music, view?.phase);
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  useEffect(() => {
    let timer, arrival;
    const s = io(SERVER_URL, { autoConnect: false });
    ref.current = s;
    const clear = () => {
      sessionStorage.removeItem(sessionKey());
      last.current = null;
      setView(null);
      if (invite) window.history.replaceState(null, "", location.pathname);
      setScreen("home");
      clearInterval(timer);
      clearTimeout(arrival);
      deal(false);
    };
    function action(type, payload = {}) {
      const v = last.current;
      if (!s.connected) {
        setError("network");
        return;
      }
      s.timeout(5000).emit(
        "action",
        {
          type,
          revision: v?.revision,
          round: v?.round,
          phase: v?.phase,
          game: v?.game,
          ...payload,
        },
        (err, reason, session) => {
          if (ref.current !== s) return;
          if (err) {
            setError("network");
            s.disconnect().connect();
            return;
          }
          if (reason) {
            if (reason === "expired") clear();
            setError(reason);
            return;
          }
          if (session)
            sessionStorage.setItem(sessionKey(), JSON.stringify(session));
          if (type === "leave") clear();
          setError("");
        },
      );
    }
    s.sendGame = action;
    s.on("connect", () => {
      connect(true);
      setError("");
      const saved = sessionStorage.getItem(sessionKey());
      if (saved)
        action("resume", { ...JSON.parse(saved), language: pref.current });
    });
    s.on("disconnect", () => connect(false));
    s.on("connect_error", () => connect(false));
    s.on("expired", () => {
      clear();
      setError("expired");
    });
    s.on("view", (v) => {
      const prev = last.current;
      const changed =
        !prev ||
        prev.phase !== v.phase ||
        prev.round !== v.round ||
        prev.game !== v.game ||
        prev.revision !== v.revision;
      if (v.fact && prev?.fact !== v.fact) remember(v.fact);
      if (!changed && v.phase === "results" && v.language === prev.language) {
        v.results = prev.results;
        v.before = prev.before;
      }
      if (!changed && v.phase === "gameover") {
        v.ranking = prev.ranking;
        v.awards = prev.awards;
      }
      last.current = v;
      setView(v);
      if (changed) {
        window.scrollTo(0, 0);
        clearTimeout(arrival);
        deal(false);
        if (v.phase === "answering" && v.remaining > v.duration * 1000 - 1500) {
          fx("deal");
          deal(true);
          arrival = setTimeout(() => deal(false), 650);
        }
        if (v.phase === "betting") fx("deal");
        if (v.phase === "gameover") fx("win");
      }
      if (v.phase === "lobby" && prev && v.players.length > prev.players.length)
        fx("join");
      clearInterval(timer);
      const end = Date.now() + v.remaining;
      let seen = Math.ceil(v.remaining / 1000);
      tick(seen);
      if (v.remaining)
        timer = setInterval(() => {
          const now = Math.max(0, Math.ceil((end - Date.now()) / 1000));
          if (now !== seen) {
            seen = now;
            tick(now);
            if (now > 0 && now <= 5) fx("tick");
          }
          if (!now) clearInterval(timer);
        }, 160);
    });
    s.connect();
    window.addEventListener("pointerdown", unlock);
    return () => {
      ref.current = null;
      s.removeAllListeners();
      s.disconnect();
      clearInterval(timer);
      clearTimeout(arrival);
      window.removeEventListener("pointerdown", unlock);
    };
  }, []);
  useEffect(() => {
    if (error) {
      const id = setTimeout(() => setError(""), 3600);
      return () => clearTimeout(id);
    }
  }, [error]);
  const send = (...args) => ref.current?.sendGame(...args);
  const back = () => {
    if (invite) window.history.replaceState(null, "", location.pathname);
    setScreen("home");
  };
  const v = view;
  function render() {
    if (!v) {
      if (screen === "create")
        return (
          <CreateRoomScreen
            t={t}
            onBack={back}
            onCreated={(name, custom) =>
              send("create", {
                name,
                custom,
                language,
                avatar,
                history: historyIds(),
              })
            }
          />
        );
      if (screen === "join")
        return (
          <JoinRoomScreen
            lang={lang}
            change={setLanguage}
            t={t}
            onBack={back}
            onJoined={(name, code) =>
              send("join", {
                name,
                code,
                language,
                avatar,
                history: historyIds(),
              })
            }
          />
        );
      return (
        <HomeScreen
          avatar={avatar}
          onChoose={(id) => {
            setAvatar(id);
            saveAvatar(id);
          }}
          t={t}
          language={lang}
          onLanguageChange={setLanguage}
          onHost={() => setScreen("create")}
          onJoin={() => setScreen("join")}
        />
      );
    }
    const props = {
      custom: v.custom,
      t,
      roomCode: v.code,
      myId: v.me,
      isHost: v.hostId === v.me,
      question: v.question,
      round: v.round,
      total: v.total,
      timeLeft: time,
      timeTotal: v.duration,
    };
    if (v.phase === "lobby")
      return (
        <LobbyScreen
          send={send}
          {...props}
          room={v}
          onChoose={(id) => send("avatar", { avatar: id })}
          onStart={() => send("start")}
        />
      );
    if (dealing && v.phase === "answering")
      return <RoundLoadingScreen {...props} />;
    if (v.phase === "answering")
      return (
        <AnswerScreen
          numeric={v.numeric}
          key={v.revision}
          vote={v.vote}
          onVote={() => send("seen")}
          {...props}
          submitted={v.submitted}
          answeredCount={v.answered}
          totalPlayers={v.players.length}
          onSubmit={(answer) => send("answer", { answer })}
        />
      );
    if (v.phase === "betting")
      return (
        <BettingScreen
          {...props}
          submitted={v.placed}
          answers={v.cards}
          myFiches={v.players.find((p) => p.id === v.me).fiches}
          onSubmitBets={(bets) => send("bet", { bets })}
        />
      );
    if (v.phase === "results")
      return (
        <ResultsScreen
          {...props}
          results={v.results}
          flagged={v.flagged}
          onFlag={() => send("flag")}
          startingPlayers={v.before}
          onNext={() => send("next")}
        />
      );
    if (v.phase === "gameover")
      return (
        <GameOverScreen
          {...props}
          canRematch={v.players.filter((p) => p.connected).length >= 2}
          awards={v.awards}
          ranking={v.ranking}
          onRematch={() => send("start")}
          onLeave={() => send("leave")}
        />
      );
  }
  return (
    <>
      <Tools.Provider
        value={
          <div className="utility">
            {(v || screen === "create") && (
              <Language
                compact
                label={t.languageLabel}
                value={language}
                onChange={setLanguage}
              />
            )}
            <button
              className="button button-quiet"
              aria-label={t.music}
              aria-pressed={music}
              onClick={() => {
                if (music) localStorage.fichyMusic = "off";
                else localStorage.removeItem("fichyMusic");
                setMusic(!music);
              }}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M8 17V6L20 3V15M8 6L20 3" />
                <ellipse cx="5" cy="18" rx="3" ry="2.5" />
                <ellipse cx="17" cy="16" rx="3" ry="2.5" />
                {!music && <path d="M2 2L22 22" />}
              </svg>{" "}
              {t.music}
            </button>
            {v && v.phase === "lobby" && (
              <button
                className="button button-quiet"
                onClick={() => send("leave")}
              >
                {t.leave}
              </button>
            )}
            <button
              type="button"
              className="button button-quiet"
              aria-label={t.sound}
              aria-pressed={!quiet}
              onClick={() => {
                localStorage.fichyQuiet = quiet ? "no" : "yes";
                mute(!quiet);
                if (quiet) fx("chip");
              }}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M3 9H7L12 4V20L7 15H3Z" />
                <path
                  d={
                    quiet
                      ? "M16 9L22 15M22 9L16 15"
                      : "M16 8Q20 12 16 16M19 4Q26 12 19 20"
                  }
                />
              </svg>{" "}
              {t.sound}
            </button>
          </div>
        }
      >
        <HomeAction.Provider
          value={() => {
            if (!v) return back();
            if (
              ["lobby", "gameover"].includes(v.phase) ||
              window.confirm(t.leaveAsk)
            )
              send("leave");
          }}
        >
          {render()}
        </HomeAction.Provider>
      </Tools.Provider>
      {(!online || error) && (
        <div className="toast" role="status">
          {!online ? t.connecting : t[error] || t.invalid}
        </div>
      )}
    </>
  );
}
