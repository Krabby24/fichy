const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const OpenAI = require('openai');

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] }
});

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// In-memory game state
const rooms = {};

// Global sliding windows of used questions (max 100 per language)
// Persist across all rooms and sessions — prevent repeats server-wide
const QUESTION_BUFFER_SIZE = 100;
const globalUsedQuestions = {
  it: [],
  en: []
};

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 5 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}

function shuffleArray(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function normalizeLanguage(language) {
  return language === 'en' ? 'en' : 'it';
}

const SERVER_MESSAGES = {
  it: {
    roomNotFound: 'Stanza non trovata!',
    gameStarted: 'Partita già iniziata! Se eri in gioco, usa lo stesso nome per rientrare.',
    roomFull: 'Stanza piena!',
    needTwoPlayers: 'Servono almeno 2 giocatori!',
    playerDisconnected: 'Un giocatore ha lasciato il tavolo'
  },
  en: {
    roomNotFound: 'Room not found!',
    gameStarted: 'The game has already started! If you were playing, use the same name to rejoin.',
    roomFull: 'Room is full!',
    needTwoPlayers: 'At least 2 players are required!',
    playerDisconnected: 'A player has left the table'
  }
};

function getServerMessage(language, key) {
  const normalizedLanguage = normalizeLanguage(language);
  return SERVER_MESSAGES[normalizedLanguage][key];
}

const MIN_NUMERIC_QUESTIONS = 2;

function needsNumericQuestion(round, totalRounds, history) {
  const numericCount = history.filter(item => item.answerType === 'number').length;
  const numericNeeded = MIN_NUMERIC_QUESTIONS - numericCount;
  return numericNeeded > 0 && totalRounds - round + 1 <= numericNeeded;
}

function normalizeQuestionText(text) {
  return text.toLowerCase().normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

const FALLBACK_QUESTIONS = [
  {
    category: 'science', answerType: 'number', answer: '206',
    it: ['Quante ossa ha in genere lo scheletro umano adulto?', 'Nei neonati le ossa sono più numerose perché alcune si fondono durante la crescita.'],
    en: ['How many bones are typically in the adult human skeleton?', 'Babies have more bones because some fuse together as they grow.']
  },
  {
    category: 'music', answerType: 'number', answer: '88',
    it: ['Quanti tasti ha un pianoforte moderno standard?', 'Un pianoforte standard ha 52 tasti bianchi e 36 neri.'],
    en: ['How many keys does a standard modern piano have?', 'A standard piano has 52 white keys and 36 black keys.']
  },
  {
    category: 'geography', answerType: 'name', answer: 'Wellington',
    it: ['Qual è la capitale della Nuova Zelanda?', 'La capitale si trova all’estremità meridionale dell’Isola del Nord.'],
    en: ['What is the capital of New Zealand?', 'The capital is at the southern end of the North Island.']
  },
  {
    category: 'sport', answerType: 'name', answer: 'Tennis',
    it: ['In quale sport si usa il termine “love” per indicare un punteggio di zero?', 'Nel tennis la parola “love” indica zero punti.'],
    en: ['In which sport does “love” mean a score of zero?', 'In tennis, “love” means zero points.']
  },
  {
    category: 'brands', answerType: 'name', answer: 'Leone',
    it: ['Quale animale compare sul logo della Peugeot?', 'Il leone è l’emblema della casa automobilistica.'],
    en: ['Which animal appears on the Peugeot logo?', 'The lion is the carmaker’s emblem.', 'Lion']
  },
  {
    category: 'culture', answerType: 'name', answer: 'Bruxelles',
    it: ['Quale città ospita il quartier generale della NATO?', 'La sede dell’Alleanza Atlantica si trova in Belgio.'],
    en: ['Which city hosts NATO headquarters?', 'The alliance’s headquarters are in Belgium.', 'Brussels']
  }
];

function getFallbackQuestion(language, round, totalRounds, history) {
  const lang = normalizeLanguage(language);
  const requireNumeric = needsNumericQuestion(round, totalRounds, history);
  const previous = new Set(history.map(item => normalizeQuestionText(item.question)));
  const categories = new Set(history.map(item => item.category));
  const recent = new Set(globalUsedQuestions[lang].map(normalizeQuestionText));

  const eligible = FALLBACK_QUESTIONS
    .filter(item => !requireNumeric || item.answerType === 'number')
    .map(item => {
      const [question, hint, answer = item.answer] = item[lang];
      return { question, hint, answer, category: item.category, answerType: item.answerType };
    });
  const unused = eligible.filter(item => !previous.has(normalizeQuestionText(item.question)));
  const unusedNames = unused.filter(item => item.answerType === 'name');
  const preferred = unusedNames.length > 0 ? unusedNames : unused;

  return preferred.find(item => !recent.has(normalizeQuestionText(item.question)) && !categories.has(item.category))
    || preferred.find(item => !recent.has(normalizeQuestionText(item.question)))
    || preferred.find(item => !categories.has(item.category))
    || preferred[0]
    || eligible[0];
}

function rememberQuestion(room, question) {
  room.questionHistory.push({
    question: question.question,
    category: question.category,
    answerType: question.answerType
  });

  const questionBuffer = globalUsedQuestions[normalizeLanguage(room.language)];
  questionBuffer.push(question.question);
  if (questionBuffer.length > QUESTION_BUFFER_SIZE) {
    questionBuffer.shift();
  }
}

async function generateQuestion(language = 'it', gameContext = {}) {
  const normalizedLanguage = normalizeLanguage(language);
  const languageName = normalizedLanguage === 'en' ? 'inglese' : 'italiano';
  const usedQuestions = globalUsedQuestions[normalizedLanguage];

  const {
    round = 1,
    totalRounds = ROUNDS_PER_GAME,
    history = []
  } = gameContext;

  const usedStr = usedQuestions.length > 0
    ? `NON ripetere queste domande già usate, nemmeno riformulandole: ${usedQuestions.join('; ')}. `
    : '';

  const usedCategories = history.map(item => item.category);
  const numericCount = history.filter(item => item.answerType === 'number').length;
  const requireNumeric = needsNumericQuestion(round, totalRounds, history);

  const numericRule = requireNumeric
    ? 'La risposta DEVE essere un numero intero: un anno o una quantità.'
    : numericCount >= MIN_NUMERIC_QUESTIONS
      ? 'Preferisci una risposta non numerica: la partita ha già raggiunto la quota di numeriche.'
      : 'La risposta può essere un nome o un numero intero. La partita deve includere almeno due risposte numeriche.';

  const gameHistory = history.length > 0
    ? `
CONTESTO DELLA PARTITA:
Round attuale: ${round}/${totalRounds}.
Categorie già usate: ${usedCategories.join(', ')}.
Domande già usate in questa partita:
${history.map((item, index) => `${index + 1}. ${item.question}`).join('\n')}

La nuova domanda DEVE appartenere a una categoria diversa da tutte quelle già usate.
Varia anche la struttura della frase: non iniziare e non formulare la domanda nello stesso modo dei round precedenti.
`
    : `
CONTESTO DELLA PARTITA:
Round attuale: ${round}/${totalRounds}.
È la prima domanda: scegli liberamente la categoria.
`;

  const prompt = `${usedStr}Genera UNA sola domanda trivia in ${languageName} per Fichy, un gioco tra amici basato sul bluff.

Domanda, risposta e hint devono essere interamente in ${languageName}.

OBIETTIVO PRINCIPALE:
Anche chi NON conosce la risposta deve riuscire a inventare subito diverse risposte false credibili su cui gli altri sarebbero disposti a puntare fiches.

REGOLA FONDAMENTALE:
Se un giocatore medio che non conosce la risposta non riuscirebbe a pensare rapidamente ad almeno 3 risposte false credibili, scegli un'altra domanda.

La domanda deve essere breve, semplice e immediatamente comprensibile.

PREFERISCI:
- argomenti familiari: paesi, città, aziende, marchi, sport, cinema, musica, cibo, animali, oggetti comuni, personaggi famosi, spazio e cultura generale;
- fatti non ovvi dentro argomenti conosciuti da tutti;
- domande in cui molte risposte diverse sembrano plausibili;
- risposte che sorprendono senza richiedere conoscenze specialistiche.

EVITA:
- risposte banalissime o di dominio comune;
- argomenti specialistici, oscuri o troppo specifici;
- curiosità arbitrarie che chi non conosce può solo indovinare a caso;
- dettagli, retroscena e spiegazioni narrative nella domanda;
- la risposta o una sua variante nella domanda, anche se compare in una traduzione, un soprannome o un nome composto;
- indizi o associazioni che fanno emergere una sola risposta anche per chi ignora il fatto;
- formulazioni lunghe;
- fatti controversi, ambigui o con più risposte corrette.

Non raccontare la curiosità nella domanda.
La domanda deve contenere SOLO ciò che serve per capire cosa viene chiesto.
I dettagli interessanti appartengono all'hint. Conserva però il riferimento che rende la risposta unica: la scena precisa, la versione o l'evento (per esempio brevetto o primo utilizzo). La risposta deve soddisfare esattamente il legame chiesto.

Prima di scegliere la domanda chiediti:
1. Chi non sa la risposta può bluffare facilmente?
2. La risposta non è ovvia?
3. La domanda è breve?
4. Anche senza conoscere il fatto, chi vota potrebbe credere a più di un bluff?
5. La domanda identifica una sola risposta corretta?
Se una risposta è NO, scegli un'altra domanda. Scarta anche riformulazioni dello stesso fatto già chiesto.

${gameHistory}

VARIETÀ NUMERICA:
${numericRule}
Per anni e quantità, scegli fatti familiari che diano un riferimento per inventare numeri credibili. Varia tra anni e quantità quando possibile.

ESEMPI GIUSTI:
Prendi questi esempi come modelli di struttura e non riutilizzare i relativi fatti:
"Quale azienda automobilistica diede a un suo modello il nome di una tempesta atlantica?"
"In quale anno fu inviato il primo SMS?"
"Quanti tasti ha un pianoforte moderno standard?"

ESEMPI DA EVITARE:
"Quale paese ha inventato la pizza moderna?"
→ troppo ovvia.

"Quale animale dà il nome ai Chicago Bulls?"
→ basta tradurre il nome, anche senza sapere nulla di basket.

"Quale oggetto da cucina fu inventato dopo che Percy Spencer notò gli effetti delle microonde?"
→ la domanda anticipa il nome dell'oggetto; sposta il retroscena nell'hint.

RISPOSTA:
Deve essere un nome breve oppure un numero puro.
Se numerica, NON includere unità di misura.

HINT:
Una sola frase breve che spiega la risposta o aggiunge il dettaglio curioso escluso dalla domanda.

CATEGORIA:
Scegli UNA sola categoria tra:
geography, history, sport, cinema, music, technology, brands, food, science, nature, space, everyday, culture.

answerType deve essere:
"name" oppure "number".

Rispondi esclusivamente con JSON valido:
{"question":"...","answer":"...","hint":"...","category":"...","answerType":"..."}`;

  const response = await openai.responses.create({
    model: 'gpt-5.6-luna',
    reasoning: { effort: 'none' },
    max_output_tokens: 350,
    input: prompt,
    text: {
      format: {
        type: 'json_schema',
        name: 'trivia_question',
        strict: true,
        schema: {
          type: 'object',
          properties: {
            question: { type: 'string' },
            answer: { type: 'string' },
            hint: { type: 'string' },
            category: {
              type: 'string',
              enum: [
                'geography',
                'history',
                'sport',
                'cinema',
                'music',
                'technology',
                'brands',
                'food',
                'science',
                'nature',
                'space',
                'everyday',
                'culture'
              ]
            },
            answerType: {
              type: 'string',
              enum: requireNumeric ? ['number'] : ['name', 'number']
            }
          },
          required: [
            'question',
            'answer',
            'hint',
            'category',
            'answerType'
          ],
          additionalProperties: false
        }
      }
    }
  });

  if (response.status !== 'completed' || !response.output_text) {
    throw new Error(`OpenAI question generation failed: ${response.status}`);
  }

  const question = JSON.parse(response.output_text);
  const isIntegerAnswer = /^\d+$/.test(question.answer.trim());

  if ((question.answerType === 'number') !== isIntegerAnswer ||
      (requireNumeric && !isIntegerAnswer)) {
    throw new Error('Question answer does not match the required answer type');
  }

  const questionKey = normalizeQuestionText(question.question);
  if (!questionKey || usedQuestions.some(item => normalizeQuestionText(item) === questionKey) ||
      history.some(item => normalizeQuestionText(item.question) === questionKey)) {
    throw new Error('Question is empty or already used');
  }

  return question;
}

const STARTING_FICHES = 20;
const ROUNDS_PER_GAME = 6;
const ANSWER_TIME = 60; // seconds
const BET_TIME = 45; // seconds

io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);

  // Create room
  socket.on('createRoom', ({ playerName, language }) => {
    const code = generateRoomCode();
    const roomLanguage = normalizeLanguage(language);

    rooms[code] = {
      code,
      language: roomLanguage,
      host: socket.id,
      players: {
        [socket.id]: {
          id: socket.id,
          name: playerName,
          fiches: STARTING_FICHES,
          connected: true,
          correctStreak: 0
        }
      },
      state: 'lobby', // lobby | answering | betting | results | gameover
      round: 0,
      currentQuestion: null,
      answers: {}, // playerId -> answer text
      bets: {},    // playerId -> { answerId: amount }
      usedQuestions: [],
      questionHistory: [],
      timer: null
    };
    socket.join(code);
    socket.emit('roomCreated', {
      code,
      player: rooms[code].players[socket.id],
      language: roomLanguage
    });
    io.to(code).emit('roomUpdate', getRoomPublicState(code));
  });

  // Join room
  socket.on('joinRoom', ({ code, playerName, language }) => {
    const requestLanguage = normalizeLanguage(language);
    const room = rooms[code];

    if (!room) {
      return socket.emit('error', {
        message: getServerMessage(requestLanguage, 'roomNotFound')
      });
    }

    // Check if this is a REJOIN (same name, was in the room before)
    const existingEntry = Object.values(room.players).find(
      p => p.name.toLowerCase() === playerName.trim().toLowerCase() && !p.connected
    );

    if (existingEntry) {
      // Rejoin: migrate old player data to new socket id
      const oldId = existingEntry.id;
      const playerData = { ...existingEntry, id: socket.id, connected: true };
      delete room.players[oldId];
      room.players[socket.id] = playerData;

      // Update host if needed
      if (room.host === oldId) room.host = socket.id;

      // Update answers/bets keys if they referenced old socket id
      if (room.answers[oldId] !== undefined) {
        room.answers[socket.id] = room.answers[oldId];
        delete room.answers[oldId];
      }
      if (room.bets[oldId] !== undefined) {
        room.bets[socket.id] = room.bets[oldId];
        delete room.bets[oldId];
      }
      // Update answerPool authorId if present
      if (room.answerPool) {
        room.answerPool = room.answerPool.map(a =>
          a.authorId === oldId ? { ...a, id: socket.id, authorId: socket.id } : a
        );
      }

      socket.join(code);
      socket.emit('roomJoined', {
        code,
        player: room.players[socket.id],
        language: room.language,
        rejoin: true,
        gameState: room.state
      });
      io.to(code).emit('roomUpdate', getRoomPublicState(code));
      io.to(code).emit('playerRejoined', { playerName: playerData.name });

      // Send current game state so the rejoining player can catch up
      if (room.state === 'answering') {
        socket.emit('questionReady', {
          round: room.round,
          total: ROUNDS_PER_GAME,
          question: room.currentQuestion.question,
          timeLimit: ANSWER_TIME
        });
      } else if (room.state === 'betting') {
        const publicPool = room.answerPool.map(a => ({ id: a.id, text: a.text }));
        socket.emit('bettingPhase', {
          answers: publicPool,
          players: getPlayersPublic(room),
          timeLimit: BET_TIME
        });
      } else if (room.state === 'results') {
        // They missed the results, just show room update — next round will catch them
      }
      return;
    }

    // Normal join — only allowed in lobby
    if (room.state !== 'lobby') {
      return socket.emit('error', {
        message: getServerMessage(room.language, 'gameStarted')
      });
    }

    if (Object.keys(room.players).length >= 8) {
      return socket.emit('error', {
        message: getServerMessage(room.language, 'roomFull')
      });
    }

    room.players[socket.id] = {
      id: socket.id,
      name: playerName.trim(),
      fiches: STARTING_FICHES,
      connected: true,
      correctStreak: 0
    };
    socket.join(code);
    socket.emit('roomJoined', {
      code,
      player: room.players[socket.id],
      language: room.language
    });
    io.to(code).emit('roomUpdate', getRoomPublicState(code));
  });

  // Start game
  socket.on('startGame', ({ code }) => {
    const room = rooms[code];

    if (!room || room.host !== socket.id) return;
    if (room.state !== 'lobby') return;

    if (Object.keys(room.players).length < 2) {
      return socket.emit('error', {
        message: getServerMessage(room.language, 'needTwoPlayers')
      });
    }

    startRound(code);
  });

  // Submit answer
  socket.on('submitAnswer', ({ code, answer }) => {
    const room = rooms[code];
    if (!room || room.state !== 'answering') return;
    if (room.answers[socket.id] !== undefined) return; // already answered
    room.answers[socket.id] = answer.trim() || '???';
    io.to(code).emit('answerReceived', { playerId: socket.id, count: Object.keys(room.answers).length });

    // All answered?
    if (Object.keys(room.answers).length === Object.keys(room.players).length) {
      clearTimeout(room.timer);
      startBetting(code);
    }
  });

  // Submit bets
  socket.on('submitBets', ({ code, bets }) => {
    const room = rooms[code];
    if (!room || room.state !== 'betting') return;
    if (room.bets[socket.id] !== undefined) return;
    room.bets[socket.id] = bets; // { answerId: amount }
    io.to(code).emit('betReceived', { playerId: socket.id, count: Object.keys(room.bets).length });

    if (Object.keys(room.bets).length === Object.keys(room.players).length) {
      clearTimeout(room.timer);
      resolveRound(code);
    }
  });

  // Leave room explicitly (used when a player returns to the home screen)
  socket.on('leaveRoom', ({ code }) => {
    const room = rooms[code];

    if (!room || !room.players[socket.id]) {
      socket.leave(code);
      return;
    }

    const wasHost = room.host === socket.id;

    // Remove all references to this player from the current room state.
    delete room.players[socket.id];
    delete room.answers[socket.id];
    delete room.bets[socket.id];

    if (room.answerPool) {
      room.answerPool = room.answerPool.filter(answer => answer.authorId !== socket.id);
    }

    socket.leave(code);

    const remainingIds = Object.keys(room.players);

    // No players left: clean up the in-memory room completely.
    if (remainingIds.length === 0) {
      clearTimeout(room.timer);
      delete rooms[code];
      return;
    }

    // If the host explicitly leaves, transfer host ownership.
    if (wasHost) {
      const connectedIds = remainingIds.filter(id => room.players[id].connected);
      room.host = connectedIds[0] || remainingIds[0];
      io.to(code).emit('newHost', { hostId: room.host });
    }

    io.to(code).emit('roomUpdate', getRoomPublicState(code));
  });

  // Disconnect
  socket.on('disconnect', () => {
    for (const code in rooms) {
      const room = rooms[code];
      if (room.players[socket.id]) {
        room.players[socket.id].connected = false;
        io.to(code).emit('playerDisconnected', {
          playerId: socket.id,
          message: getServerMessage(room.language, 'playerDisconnected')
        });
        // If host disconnects, assign new host
        if (room.host === socket.id) {
          const others = Object.keys(room.players).filter(id => id !== socket.id && room.players[id].connected);
          if (others.length > 0) {
            room.host = others[0];
            io.to(code).emit('newHost', { hostId: room.host });
          }
        }
      }
    }
  });

  // Rematch (host only)
  socket.on('rematchGame', ({ code }) => {
    const room = rooms[code];

    if (!room || room.host !== socket.id) return;
    if (room.state !== 'gameover') return;

    const connectedPlayerIds = Object.keys(room.players).filter(
      id => room.players[id].connected
    );

    if (connectedPlayerIds.length < 2) {
      return socket.emit('error', {
        message: getServerMessage(room.language, 'needTwoPlayers')
      });
    }

    clearTimeout(room.timer);

    // A rematch contains only players who are still actively connected.
    // This prevents disconnected "ghost" players from blocking answer/bet phases.
    Object.keys(room.players).forEach(pid => {
      if (!room.players[pid].connected) {
        delete room.players[pid];
      }
    });

    // Reset player-specific match statistics while preserving identity and connection.
    Object.values(room.players).forEach(player => {
      player.fiches = STARTING_FICHES;
      player.correctStreak = 0;
    });

    // Reset all match-specific room state.
    // Room code, language, host and connected players are intentionally preserved.
    room.round = 0;
    room.currentQuestion = null;
    room.answers = {};
    room.bets = {};
    room.usedQuestions = [];
    room.questionHistory = [];
    room.answerPool = null;
    room.fichesAtRoundStart = {};
    room.timer = null;
    room.state = 'lobby';

    // Reuse the normal round-start flow so the rematch behaves exactly like a new game.
    startRound(code);

    // Refresh public room state after pruning/resetting players and fiches.
    io.to(code).emit('roomUpdate', getRoomPublicState(code));
  });

  // Next round (host only)
  socket.on('nextRound', ({ code }) => {
    const room = rooms[code];
    if (!room || room.host !== socket.id) return;
    if (room.state !== 'results') return;

    if (room.round >= ROUNDS_PER_GAME) {
      endGame(code);
    } else {
      startRound(code);
    }
  });
});

async function startRound(code) {
  const room = rooms[code];
  room.state = 'answering';
  room.answers = {};
  room.bets = {};
  room.round += 1;

  io.to(code).emit('roundStarting', { round: room.round, total: ROUNDS_PER_GAME });

  const history = room.questionHistory;
  let question;

  try {
    question = await generateQuestion(room.language, {
      round: room.round,
      totalRounds: ROUNDS_PER_GAME,
      history
    });
  } catch (e) {
    console.error('Question generation failed:', e);
    question = getFallbackQuestion(room.language, room.round, ROUNDS_PER_GAME, history);
  }

  // The room can be deleted while generation is in progress.
  if (rooms[code] !== room) return;

  room.currentQuestion = question;
  rememberQuestion(room, question);

  io.to(code).emit('questionReady', {
    round: room.round,
    total: ROUNDS_PER_GAME,
    question: question.question,
    timeLimit: ANSWER_TIME
  });

  room.timer = setTimeout(() => {
    Object.keys(room.players).forEach(pid => {
      if (!room.answers[pid]) room.answers[pid] = '???';
    });
    startBetting(code);
  }, ANSWER_TIME * 1000);
}

function startBetting(code) {
  const room = rooms[code];
  room.state = 'betting';

  // Save fiches snapshot at start of betting round (for reference)
  room.fichesAtRoundStart = {};
  Object.keys(room.players).forEach(pid => {
    room.fichesAtRoundStart[pid] = room.players[pid].fiches;
  });

  // Build answer pool: all player answers + correct answer
  const correctAnswer = room.currentQuestion.answer;
  const playerAnswers = Object.entries(room.answers).map(([pid, ans]) => ({
    id: pid,
    text: ans,
    isCorrect: ans.toLowerCase().trim() === correctAnswer.toLowerCase().trim(),
    authorId: pid
  }));

  // Add correct answer if no one got it right
  const hasCorrect = playerAnswers.some(a => a.isCorrect);
  const allAnswers = [...playerAnswers];
  if (!hasCorrect) {
    allAnswers.push({
      id: 'correct_' + Date.now(),
      text: correctAnswer,
      isCorrect: true,
      authorId: null
    });
  }

  // Shuffle
  room.answerPool = shuffleArray(allAnswers);

  // Send to clients (without isCorrect flag, but with FRESH fiches)
  const publicPool = room.answerPool.map(a => ({ id: a.id, text: a.text }));

  io.to(code).emit('bettingPhase', {
    answers: publicPool,
    players: getPlayersPublic(room), // always fresh from room.players
    timeLimit: BET_TIME
  });

  room.timer = setTimeout(() => {
    // Auto-bet nothing for those who didn't bet
    Object.keys(room.players).forEach(pid => {
      if (!room.bets[pid]) room.bets[pid] = {};
    });
    resolveRound(code);
  }, BET_TIME * 1000);
}

function resolveRound(code) {
  const room = rooms[code];
  room.state = 'results';

  const correctAnswer = room.currentQuestion.answer;
  const pool = room.answerPool;

  // Calculate winnings/losses
  const deltas = {};
  Object.keys(room.players).forEach(pid => { deltas[pid] = 0; });

  Object.entries(room.bets).forEach(([bettorId, bets]) => {
    Object.entries(bets).forEach(([answerId, amount]) => {
      const amt = parseInt(amount) || 0;
      if (amt <= 0) return;
      const answer = pool.find(a => a.id === answerId);
      if (!answer) return;

      if (answer.isCorrect) {
        // Bet on correct: win back bet + same profit (net +amt)
        deltas[bettorId] = (deltas[bettorId] || 0) + amt;
      } else {
        // Bet on wrong: lose bet, author gains it
        deltas[bettorId] = (deltas[bettorId] || 0) - amt;
        if (answer.authorId && answer.authorId !== bettorId) {
          deltas[answer.authorId] = (deltas[answer.authorId] || 0) + amt;
        }
      }
    });
  });

  // Update consecutive correct-answer streaks.
  // This tracks the player's submitted trivia answer, not their betting result.
  const normalizedCorrectAnswer = correctAnswer.toLowerCase().trim();
  Object.keys(room.players).forEach(pid => {
    const submittedAnswer = (room.answers[pid] || '').toLowerCase().trim();
    const answeredCorrectly = submittedAnswer === normalizedCorrectAnswer;
    const previousStreak = room.players[pid].correctStreak || 0;
    room.players[pid].correctStreak = answeredCorrectly ? previousStreak + 1 : 0;
  });

  // Build at most two structured highlights for the round.
  // The frontend turns these language-independent events into localized copy.
  const highlights = [];

  const bluffCandidates = pool
    .filter(answer => !answer.isCorrect && answer.authorId && room.players[answer.authorId])
    .map(answer => {
      const victimIds = [];
      let chipsWon = 0;

      Object.entries(room.bets).forEach(([bettorId, bettorBets]) => {
        if (bettorId === answer.authorId) return;

        const amount = parseInt(bettorBets[answer.id]) || 0;
        if (amount <= 0) return;

        victimIds.push(bettorId);
        chipsWon += amount;
      });

      return {
        answer,
        victimIds,
        chipsWon
      };
    })
    .filter(candidate => candidate.victimIds.length > 0)
    .sort((a, b) => {
      if (b.victimIds.length !== a.victimIds.length) {
        return b.victimIds.length - a.victimIds.length;
      }
      return b.chipsWon - a.chipsWon;
    });

  if (bluffCandidates.length > 0) {
    const bestBluff = bluffCandidates[0];
    const author = room.players[bestBluff.answer.authorId];
    const victimNames = bestBluff.victimIds
      .map(pid => room.players[pid] ? room.players[pid].name : null)
      .filter(Boolean);

    highlights.push({
      type: 'bluff_success',
      playerId: author.id,
      playerName: author.name,
      victimNames,
      victimCount: victimNames.length,
      chipsWon: bestBluff.chipsWon
    });
  }

  const streakCandidates = Object.values(room.players)
    .filter(player => (player.correctStreak || 0) >= 3)
    .sort((a, b) => b.correctStreak - a.correctStreak);

  if (streakCandidates.length > 0 && highlights.length < 2) {
    const streakPlayer = streakCandidates[0];
    highlights.push({
      type: 'correct_streak',
      playerId: streakPlayer.id,
      playerName: streakPlayer.name,
      streak: streakPlayer.correctStreak
    });
  }

  // If there is still room, show the strongest positive swing of the round.
  // Avoid duplicating a player already featured above.
  if (highlights.length < 2) {
    const highlightedPlayerIds = new Set(highlights.map(highlight => highlight.playerId));
    const gainCandidates = Object.entries(deltas)
      .filter(([pid, delta]) => delta > 0 && room.players[pid] && !highlightedPlayerIds.has(pid))
      .sort((a, b) => b[1] - a[1]);

    if (gainCandidates.length > 0) {
      const [playerId, delta] = gainCandidates[0];
      highlights.push({
        type: 'round_gain',
        playerId,
        playerName: room.players[playerId].name,
        delta
      });
    }
  }

  // Apply deltas to actual fiches — this is the single source of truth
  Object.entries(deltas).forEach(([pid, delta]) => {
    if (room.players[pid]) {
      room.players[pid].fiches = Math.max(0, room.players[pid].fiches + delta);
    }
  });

  // Reveal who wrote what
  const revealedPool = pool.map(a => ({
    ...a,
    authorName: a.authorId && room.players[a.authorId] ? room.players[a.authorId].name : null
  }));

  io.to(code).emit('roundResults', {
    correctAnswer,
    hint: room.currentQuestion.hint,
    pool: revealedPool,
    bets: room.bets,
    deltas,
    players: getPlayersPublic(room),
    highlights,
    round: room.round,
    total: ROUNDS_PER_GAME,
    isLastRound: room.round >= ROUNDS_PER_GAME
  });
}

function endGame(code) {
  const room = rooms[code];
  room.state = 'gameover';
  const ranking = Object.values(room.players)
    .sort((a, b) => b.fiches - a.fiches);
  io.to(code).emit('gameOver', { ranking });
}

function getRoomPublicState(code) {
  const room = rooms[code];
  return {
    code: room.code,
    language: room.language,
    state: room.state,
    round: room.round,
    total: ROUNDS_PER_GAME,
    players: getPlayersPublic(room),
    hostId: room.host
  };
}

function getPlayersPublic(room) {
  return Object.values(room.players).map(p => ({
    id: p.id,
    name: p.name,
    fiches: p.fiches,
    connected: p.connected
  }));
}

// Health check
app.get('/', (req, res) => res.json({ status: 'Fichy server running' }));

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => console.log(`Fichy server on port ${PORT}`));