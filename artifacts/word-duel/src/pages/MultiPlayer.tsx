import { useState, useEffect, useRef, useCallback } from "react";
import { WORDS, createGrid } from "../lib/words";
import type { Grid, CellState } from "../lib/words";
import GameGrid from "../components/GameGrid";
import Keyboard from "../components/Keyboard";

interface Props {
  onBack: () => void;
}

type Phase =
  | "roomInput"
  | "connecting"
  | "waiting"
  | "rowActive"
  | "rowWaiting"
  | "rowReveal"
  | "gameOver"
  | "newRoundWaiting";

export default function MultiPlayer({ onBack }: Props) {
  const [phase, setPhase] = useState<Phase>("roomInput");
  const [roomCode, setRoomCode] = useState("");
  const [myIdx, setMyIdx] = useState(0);
  const [timer, setTimer] = useState(60);
  const [scores, setScores] = useState<[number, number]>([0, 0]);
  const [currentRow, setCurrentRow] = useState(0);
  const [myGrid, setMyGrid] = useState<Grid>(createGrid());
  const [oppGrid, setOppGrid] = useState<Grid>(createGrid());
  const [myKb, setMyKb] = useState<Record<string, CellState>>({});
  const [endMessage, setEndMessage] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [roomError, setRoomError] = useState("");

  const wsRef = useRef<WebSocket | null>(null);
  const myIdxRef = useRef(0);
  const currentRowRef = useRef(0);
  const currentColRef = useRef(0);
  const myGridRef = useRef<Grid>(createGrid());
  const oppGridRef = useRef<Grid>(createGrid());
  const myKbRef = useRef<Record<string, CellState>>({});
  const phaseRef = useRef<Phase>("roomInput");
  const timerIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const roomCodeRef = useRef("");

  const stopLocalTimer = () => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      wsRef.current?.close();
      stopLocalTimer();
    };
  }, []);

  const resetGame = () => {
    const g1 = createGrid();
    const g2 = createGrid();
    myGridRef.current = g1;
    oppGridRef.current = g2;
    currentRowRef.current = 0;
    currentColRef.current = 0;
    myKbRef.current = {};
    setMyGrid([...g1]);
    setOppGrid([...g2]);
    setCurrentRow(0);
    setMyKb({});
    setStatusMsg("");
    setEndMessage("");
  };

  const connect = useCallback((code: string) => {
    roomCodeRef.current = code;
    const protocol = window.location.protocol === "https:" ? "wss" : "ws";
    const ws = new WebSocket(`${protocol}://${window.location.host}/api/ws`);
    wsRef.current = ws;
    phaseRef.current = "connecting";
    setPhase("connecting");
    setRoomError("");

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: "join", room: code }));
    };

    ws.onmessage = (evt) => {
      const data = JSON.parse(evt.data);

      switch (data.type) {
        case "waiting":
          phaseRef.current = "waiting";
          setPhase("waiting");
          break;

        case "init":
          myIdxRef.current = data.player;
          setMyIdx(data.player);
          setScores(data.scores ?? [0, 0]);
          resetGame();
          break;

        case "rowStart": {
          stopLocalTimer();
          currentRowRef.current = data.row;
          currentColRef.current = 0;
          setCurrentRow(data.row);
          setTimer(data.timerSeconds ?? 60);
          phaseRef.current = "rowActive";
          setPhase("rowActive");
          setStatusMsg("");

          timerIntervalRef.current = setInterval(() => {
            setTimer((t) => Math.max(0, t - 1));
          }, 1000);
          break;
        }

        case "timer":
          setTimer(data.seconds);
          break;

        case "submitted":
          stopLocalTimer();
          phaseRef.current = "rowWaiting";
          setPhase("rowWaiting");
          setStatusMsg("已提交，等待对手...");
          break;

        case "invalidWord":
          setStatusMsg("不是有效的单词");
          setTimeout(() => setStatusMsg((s) => (s === "不是有效的单词" ? "" : s)), 1200);
          break;

        case "rowReveal": {
          stopLocalTimer();
          const row = data.row as number;
          const guesses = data.guesses as (string | null)[];
          const results = data.results as (CellState[] | null)[];
          const myI = myIdxRef.current;
          const oppI = 1 - myI;

          const newMyGrid = myGridRef.current.map((r, ri) => {
            if (ri !== row) return r;
            if (guesses[myI] && results[myI]) {
              return r.map((_c, ci) => ({
                letter: guesses[myI]![ci],
                state: results[myI]![ci],
              }));
            }
            return r.map(() => ({ letter: "–", state: "absent" as CellState }));
          });
          myGridRef.current = newMyGrid;
          setMyGrid([...newMyGrid]);

          if (guesses[myI] && results[myI]) {
            const newKb = { ...myKbRef.current };
            guesses[myI]!.split("").forEach((l, i) => {
              const key = l.toUpperCase();
              const s = results[myI]![i];
              if (
                !newKb[key] ||
                (newKb[key] === "absent" && s !== "absent") ||
                (newKb[key] === "present" && s === "correct")
              ) {
                newKb[key] = s;
              }
            });
            myKbRef.current = newKb;
            setMyKb({ ...newKb });
          }

          const newOppGrid = oppGridRef.current.map((r, ri) => {
            if (ri !== row) return r;
            if (guesses[oppI] && results[oppI]) {
              return r.map((_c, ci) => ({
                letter: guesses[oppI]![ci],
                state: results[oppI]![ci],
              }));
            }
            return r.map(() => ({ letter: "–", state: "absent" as CellState }));
          });
          oppGridRef.current = newOppGrid;
          setOppGrid([...newOppGrid]);

          setScores(data.scores);
          phaseRef.current = "rowReveal";
          setPhase("rowReveal");
          setStatusMsg("");

          const winner = data.winner as number;
          if (winner !== -1) {
            const myI2 = myIdxRef.current;
            let msg = "";
            if (winner === myI2) msg = "你赢了！";
            else if (winner === 1 - myI2) msg = "对手赢了！";
            else if (winner === 2) msg = "平局！";
            else msg = "5轮结束，无人猜出！";
            if (data.answer) msg += `  答案是 ${String(data.answer).toUpperCase()}`;
            setEndMessage(msg);
            phaseRef.current = "gameOver";
            setPhase("gameOver");
          }
          break;
        }

        case "newRoundVoted":
          phaseRef.current = "newRoundWaiting";
          setPhase("newRoundWaiting");
          setStatusMsg("已申请下一轮，等待对手确认...");
          break;

        case "newRound":
          setScores(data.scores);
          resetGame();
          phaseRef.current = "waiting";
          setPhase("waiting");
          setStatusMsg("新一轮即将开始...");
          break;

        case "opponentLeft":
          stopLocalTimer();
          setStatusMsg("对手已离开");
          phaseRef.current = "gameOver";
          setPhase("gameOver");
          setEndMessage("对手已离开游戏");
          break;

        case "roomFull":
          setRoomError("房间已满，请换一个号码");
          phaseRef.current = "roomInput";
          setPhase("roomInput");
          break;
      }
    };

    ws.onclose = () => {
      stopLocalTimer();
      if (
        phaseRef.current !== "roomInput" &&
        phaseRef.current !== "gameOver"
      ) {
        setStatusMsg("连接已断开");
        phaseRef.current = "gameOver";
        setPhase("gameOver");
        setEndMessage("连接已断开");
      }
    };

    ws.onerror = () => {
      setRoomError("连接失败，请重试");
      phaseRef.current = "roomInput";
      setPhase("roomInput");
    };
  }, []);

  const inputLetter = useCallback((l: string) => {
    if (phaseRef.current !== "rowActive") return;
    if (currentColRef.current >= 5) return;
    const col = currentColRef.current;
    const row = currentRowRef.current;
    const newGrid = myGridRef.current.map((r, ri) =>
      r.map((c, ci) =>
        ri === row && ci === col ? { ...c, letter: l.toLowerCase() } : c,
      ),
    );
    myGridRef.current = newGrid;
    setMyGrid([...newGrid]);
    currentColRef.current = col + 1;
  }, []);

  const deleteLetter = useCallback(() => {
    if (phaseRef.current !== "rowActive") return;
    if (currentColRef.current <= 0) return;
    currentColRef.current--;
    const col = currentColRef.current;
    const row = currentRowRef.current;
    const newGrid = myGridRef.current.map((r, ri) =>
      r.map((c, ci) =>
        ri === row && ci === col ? { ...c, letter: "" } : c,
      ),
    );
    myGridRef.current = newGrid;
    setMyGrid([...newGrid]);
  }, []);

  const submitGuess = useCallback(() => {
    if (phaseRef.current !== "rowActive") return;
    if (currentColRef.current !== 5) return;

    const guess = myGridRef.current[currentRowRef.current]
      .map((c) => c.letter)
      .join("");

    if (!WORDS.includes(guess)) {
      setStatusMsg("不是有效的单词");
      setTimeout(() => setStatusMsg((s) => (s === "不是有效的单词" ? "" : s)), 1200);
      return;
    }

    wsRef.current?.send(
      JSON.stringify({ type: "submit", room: roomCodeRef.current, guess }),
    );
  }, []);

  const requestNewRound = useCallback(() => {
    wsRef.current?.send(
      JSON.stringify({ type: "newRound", room: roomCodeRef.current }),
    );
  }, []);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (phaseRef.current !== "rowActive") return;
      if (e.key === "Enter") submitGuess();
      else if (e.key === "Backspace") deleteLetter();
      else if (/^[a-zA-Z]$/.test(e.key)) inputLetter(e.key.toUpperCase());
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [inputLetter, deleteLetter, submitGuess]);

  const oppIdx = 1 - myIdx;

  const oppDisplayGrid: Grid = oppGrid.map((r, ri) => {
    if (ri < currentRow) return r;
    return r.map(() => ({ letter: "", state: "empty" as CellState }));
  });

  if (phase === "roomInput") {
    return (
      <div className="mode-select">
        <button className="back-btn" onClick={onBack}>← 返回</button>
        <h2>输入 5 位房间号</h2>
        <p style={{ color: "#888", fontSize: 14, textAlign: "center" }}>
          两人输入相同的数字即可匹配
        </p>
        {roomError && <p style={{ color: "red", textAlign: "center" }}>{roomError}</p>}
        <input
          className="room-input"
          maxLength={5}
          value={roomCode}
          onChange={(e) => setRoomCode(e.target.value.replace(/\D/g, ""))}
          placeholder="如：12345"
          onKeyDown={(e) =>
            e.key === "Enter" && roomCode.length === 5 && connect(roomCode)
          }
          autoFocus
        />
        <button
          className="mode-btn"
          disabled={roomCode.length !== 5}
          onClick={() => connect(roomCode)}
        >
          进入房间
        </button>
      </div>
    );
  }

  if (phase === "connecting" || (phase === "waiting" && !endMessage)) {
    return (
      <div className="mode-select">
        <button className="back-btn" onClick={onBack}>← 返回</button>
        <div className="waiting-box">
          <div className="spinner" />
          <h2>房间号：{roomCode}</h2>
          <p>{phase === "connecting" ? "连接中..." : statusMsg || "等待对手加入..."}</p>
          {phase === "waiting" && (
            <p style={{ color: "#aaa", fontSize: 13 }}>
              请让对方输入同样的数字
            </p>
          )}
        </div>
      </div>
    );
  }

  const isActive = phase === "rowActive";
  const isWaiting = phase === "rowWaiting";

  const timerColor =
    timer <= 10 ? "#e53e3e" : timer <= 20 ? "#d97706" : "#333";

  return (
    <div className="game-screen">
      <div className="top">
        <button className="back-btn" onClick={onBack}>← 返回</button>
        <div className="timer" style={{ color: timerColor }}>
          ⏱{" "}
          {phase === "rowActive" || phase === "rowWaiting"
            ? timer
            : "–"}
        </div>
        <div className="score">
          我 {scores[myIdx]} : {scores[oppIdx]} 对手
        </div>
      </div>

      {statusMsg && <div className="message-banner">{statusMsg}</div>}

      {phase === "rowWaiting" && (
        <div className="status-pill waiting-pill">已提交，等待对手...</div>
      )}
      {phase === "rowReveal" && (
        <div className="status-pill reveal-pill">揭晓结果中...</div>
      )}

      {(phase === "gameOver" || phase === "newRoundWaiting") && (
        <div className="modal-overlay">
          <div className="modal-box">
            {endMessage && <h3 className="modal-title">{endMessage}</h3>}
            <div className="modal-scores">
              <div className="score-block">
                <span className="score-num">{scores[myIdx]}</span>
                <span className="score-label">我</span>
              </div>
              <div className="score-divider">:</div>
              <div className="score-block">
                <span className="score-num">{scores[oppIdx]}</span>
                <span className="score-label">对手</span>
              </div>
            </div>
            {phase === "newRoundWaiting" ? (
              <p style={{ color: "#888", fontSize: 14 }}>等待对手确认...</p>
            ) : (
              <button className="mode-btn" onClick={requestNewRound}>
                申请下一轮
              </button>
            )}
            <button className="mode-btn secondary" onClick={onBack}>
              离开
            </button>
          </div>
        </div>
      )}

      <div className="dual-container">
        <div className="player-panel my-panel">
          <div className="player-label">
            我 {isWaiting && <span className="ready-badge">✓ 已提交</span>}
          </div>
          <GameGrid grid={myGrid} />
          <Keyboard
            kbState={myKb}
            onLetter={inputLetter}
            onEnter={submitGuess}
            onDelete={deleteLetter}
          />
        </div>

        <div className="player-panel opponent-panel">
          <div className="player-label">
            对手 {isActive && <span className="thinking-badge">...</span>}
          </div>
          <GameGrid grid={oppDisplayGrid} />
        </div>
      </div>
    </div>
  );
}
