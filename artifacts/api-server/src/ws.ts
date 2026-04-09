import { WebSocketServer, WebSocket } from "ws";
import type { Server } from "http";
import { logger } from "./lib/logger";

const WORDS = ["apple", "grape", "stone", "chair", "plant", "light"];

type CellState = "correct" | "present" | "absent";

interface Room {
  players: (WebSocket | null)[];
  playerCount: number;
  answer: string;
  currentRow: number;
  submissions: (string | null)[];
  timerInterval: ReturnType<typeof setInterval> | null;
  timerSeconds: number;
  scores: [number, number];
  gameActive: boolean;
  newRoundVotes: Set<number>;
}

const rooms = new Map<string, Room>();

function randomWord(): string {
  return WORDS[Math.floor(Math.random() * WORDS.length)];
}

function send(ws: WebSocket, data: object) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(data));
  }
}

function broadcast(room: Room, data: object) {
  room.players.forEach((p) => {
    if (p) send(p, data);
  });
}

function judgeGuess(guess: string, answer: string): CellState[] {
  return guess.split("").map((l, i) => {
    if (l === answer[i]) return "correct";
    if (answer.includes(l)) return "present";
    return "absent";
  });
}

function startRow(room: Room) {
  room.submissions = [null, null];
  room.timerSeconds = 60;

  if (room.timerInterval) {
    clearInterval(room.timerInterval);
    room.timerInterval = null;
  }

  broadcast(room, { type: "rowStart", row: room.currentRow, timerSeconds: 60 });

  room.timerInterval = setInterval(() => {
    room.timerSeconds--;
    broadcast(room, { type: "timer", seconds: room.timerSeconds });

    if (room.timerSeconds <= 0) {
      closeRow(room);
    }
  }, 1000);
}

function closeRow(room: Room) {
  if (room.timerInterval) {
    clearInterval(room.timerInterval);
    room.timerInterval = null;
  }

  const guesses = [...room.submissions];
  const results: (CellState[] | null)[] = guesses.map((g) =>
    g ? judgeGuess(g, room.answer) : null,
  );

  const p0Correct = guesses[0] === room.answer;
  const p1Correct = guesses[1] === room.answer;
  const isLastRow = room.currentRow >= 4;

  let winner = -1;
  let endAnswer: string | undefined;

  if (p0Correct || p1Correct) {
    if (p0Correct && p1Correct) {
      winner = 2;
      room.scores[0]++;
      room.scores[1]++;
    } else if (p0Correct) {
      winner = 0;
      room.scores[0]++;
    } else {
      winner = 1;
      room.scores[1]++;
    }
    room.gameActive = false;
    endAnswer = room.answer;
  } else if (isLastRow) {
    winner = 3;
    room.gameActive = false;
    endAnswer = room.answer;
  }

  broadcast(room, {
    type: "rowReveal",
    row: room.currentRow,
    guesses,
    results,
    winner,
    scores: [...room.scores],
    answer: endAnswer,
  });

  if (!room.gameActive) return;

  room.currentRow++;
  setTimeout(() => startRow(room), 2500);
}

export function setupWebSocket(server: Server) {
  const wss = new WebSocketServer({ server, path: "/api/ws" });

  wss.on("connection", (ws: WebSocket) => {
    let currentRoom: string | null = null;
    let playerIdx = -1;

    ws.on("message", (raw) => {
      try {
        const data = JSON.parse(raw.toString());

        if (data.type === "join") {
          const roomId = String(data.room);
          currentRoom = roomId;

          if (!rooms.has(roomId)) {
            rooms.set(roomId, {
              players: [ws, null],
              playerCount: 1,
              answer: randomWord(),
              currentRow: 0,
              submissions: [null, null],
              timerInterval: null,
              timerSeconds: 60,
              scores: [0, 0],
              gameActive: false,
              newRoundVotes: new Set(),
            });
            playerIdx = 0;
            send(ws, { type: "waiting" });
          } else {
            const room = rooms.get(roomId)!;
            if (room.playerCount >= 2) {
              send(ws, { type: "roomFull" });
              return;
            }
            room.players[1] = ws;
            room.playerCount = 2;
            playerIdx = 1;
            room.gameActive = true;

            room.players.forEach((p, i) => {
              if (p) send(p, { type: "init", player: i, scores: [0, 0] });
            });

            setTimeout(() => startRow(room), 1200);
          }
          return;
        }

        if (!currentRoom || playerIdx < 0) return;
        const room = rooms.get(currentRoom);
        if (!room) return;

        if (data.type === "submit") {
          if (!room.gameActive) return;
          if (room.submissions[playerIdx] !== null) return;

          const guess = String(data.guess).toLowerCase().trim();
          if (guess.length !== 5 || !WORDS.includes(guess)) {
            send(ws, { type: "invalidWord" });
            return;
          }

          room.submissions[playerIdx] = guess;
          send(ws, { type: "submitted" });

          if (room.submissions[0] !== null && room.submissions[1] !== null) {
            if (room.timerInterval) {
              clearInterval(room.timerInterval);
              room.timerInterval = null;
            }
            setTimeout(() => closeRow(room), 600);
          }
        }

        if (data.type === "newRound") {
          room.newRoundVotes.add(playerIdx);
          if (room.newRoundVotes.size >= 2) {
            room.newRoundVotes.clear();
            room.answer = randomWord();
            room.currentRow = 0;
            room.gameActive = true;
            room.submissions = [null, null];
            if (room.timerInterval) clearInterval(room.timerInterval);
            room.timerInterval = null;

            broadcast(room, { type: "newRound", scores: [...room.scores] });
            setTimeout(() => startRow(room), 1200);
          } else {
            send(ws, { type: "newRoundVoted" });
          }
        }
      } catch (e) {
        logger.error({ e }, "WS message error");
      }
    });

    ws.on("close", () => {
      if (currentRoom && playerIdx >= 0) {
        const room = rooms.get(currentRoom);
        if (room) {
          room.players[playerIdx] = null;
          room.playerCount--;
          if (room.timerInterval) clearInterval(room.timerInterval);
          room.timerInterval = null;
          const other = room.players[1 - playerIdx];
          if (other) send(other, { type: "opponentLeft" });
          if (room.playerCount === 0) rooms.delete(currentRoom);
        }
      }
    });
  });

  logger.info("WebSocket server ready");
}
