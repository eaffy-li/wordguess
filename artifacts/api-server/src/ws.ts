import { WebSocketServer, WebSocket } from "ws";
import type { Server } from "http";
import { logger } from "./lib/logger";

const WORDS = ["apple", "grape", "stone", "chair", "plant", "light"];

interface Room {
  players: (WebSocket | null)[];
  answer: string;
  playerCount: number;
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

export function setupWebSocket(server: Server) {
  const wss = new WebSocketServer({ server, path: "/api/ws" });

  wss.on("connection", (ws: WebSocket) => {
    logger.info("WS client connected");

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
              answer: randomWord(),
              playerCount: 1,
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

            room.players.forEach((p, i) => {
              if (p) {
                send(p, {
                  type: "init",
                  player: i,
                  answer: room.answer,
                });
              }
            });
          }
          return;
        }

        if (!currentRoom) return;
        const room = rooms.get(currentRoom);
        if (!room) return;

        if (data.type === "input") {
          const other = room.players[1 - playerIdx];
          if (other) send(other, { type: "input", player: playerIdx, letter: data.letter });
        }

        if (data.type === "delete") {
          const other = room.players[1 - playerIdx];
          if (other) send(other, { type: "delete", player: playerIdx });
        }

        if (data.type === "submit") {
          const guess = String(data.guess).toLowerCase();
          const answer = room.answer;
          const win = guess === answer;
          broadcast(room, {
            type: "submit",
            player: playerIdx,
            guess,
            win,
            answer: win ? answer : undefined,
          });
        }

        if (data.type === "newRound") {
          room.newRoundVotes.add(playerIdx);
          if (room.newRoundVotes.size >= 2 || room.playerCount === 1) {
            room.answer = randomWord();
            room.newRoundVotes.clear();
            broadcast(room, { type: "newRound", answer: room.answer });
          }
        }
      } catch (e) {
        logger.error({ e }, "WS message error");
      }
    });

    ws.on("close", () => {
      logger.info("WS client disconnected");
      if (currentRoom && playerIdx >= 0) {
        const room = rooms.get(currentRoom);
        if (room) {
          room.players[playerIdx] = null;
          room.playerCount--;
          const other = room.players[1 - playerIdx];
          if (other) send(other, { type: "opponentLeft" });
          if (room.playerCount === 0) rooms.delete(currentRoom);
        }
      }
    });
  });

  logger.info("WebSocket server ready");
}
