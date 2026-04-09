import { useState, useEffect, useRef, useCallback } from "react";
import { WORDS, createGrid, judgeGuess } from "../lib/words";
import type { Grid, CellState } from "../lib/words";
import GameGrid from "../components/GameGrid";
import Keyboard from "../components/Keyboard";

interface Props {
  onBack: () => void;
}

type WsPhase = "roomInput" | "connecting" | "waiting" | "playing" | "ended";

export default function MultiPlayer({ onBack }: Props) {
  const [phase, setPhase] = useState<WsPhase>("roomInput");
  const [roomCode, setRoomCode] = useState("");
  const [playerIndex, setPlayerIndex] = useState(0);
  const [grids, setGrids] = useState<[Grid, Grid]>([createGrid(), createGrid()]);
  const [rows, setRows] = useState<[number, number]>([0, 0]);
  const [cols, setCols] = useState<[number, number]>([0, 0]);
  const [kbStates, setKbStates] = useState<[Record<string, CellState>, Record<string, CellState>]>([{}, {}]);
  const [answer, setAnswer] = useState("");
  const [endMsg, setEndMsg] = useState("");
  const [blocked, setBlocked] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");

  const wsRef = useRef<WebSocket | null>(null);
  const playerIdxRef = useRef(0);
  const gridsRef = useRef<[Grid, Grid]>([createGrid(), createGrid()]);
  const rowsRef = useRef<[number, number]>([0, 0]);
  const colsRef = useRef<[number, number]>([0, 0]);
  const answerRef = useRef("");
  const kbStatesRef = useRef<[Record<string, CellState>, Record<string, CellState>]>([{}, {}]);
  const blockedRef = useRef(false);

  useEffect(() => {
    return () => {
      wsRef.current?.close();
    };
  }, []);

  const connectAndJoin = useCallback((code: string) => {
    const protocol = window.location.protocol === "https:" ? "wss" : "ws";
    const ws = new WebSocket(`${protocol}://${window.location.host}/api/ws`);
    wsRef.current = ws;
    setPhase("connecting");

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: "join", room: code }));
    };

    ws.onmessage = (evt) => {
      const data = JSON.parse(evt.data);

      if (data.type === "waiting") {
        setPhase("waiting");
      }

      if (data.type === "init") {
        playerIdxRef.current = data.player;
        setPlayerIndex(data.player);
        answerRef.current = data.answer;
        setAnswer(data.answer);
        const freshGrids: [Grid, Grid] = [createGrid(), createGrid()];
        gridsRef.current = freshGrids;
        rowsRef.current = [0, 0];
        colsRef.current = [0, 0];
        kbStatesRef.current = [{}, {}];
        blockedRef.current = false;
        setGrids([...freshGrids]);
        setRows([0, 0]);
        setCols([0, 0]);
        setKbStates([{}, {}]);
        setBlocked(false);
        setPhase("playing");
      }

      if (data.type === "input") {
        const p = data.player as number;
        const col = colsRef.current[p];
        if (col < 5) {
          const newGrids = gridsRef.current.map((g, gi) =>
            gi === p
              ? g.map((r, ri) =>
                  r.map((c, ci) =>
                    ri === rowsRef.current[p] && ci === col ? { ...c, letter: data.letter.toLowerCase() } : c,
                  ),
                )
              : g,
          ) as [Grid, Grid];
          gridsRef.current = newGrids;
          const newCols: [number, number] = [...colsRef.current] as [number, number];
          newCols[p] = col + 1;
          colsRef.current = newCols;
          setGrids([...newGrids]);
          setCols([...newCols]);
        }
      }

      if (data.type === "delete") {
        const p = data.player as number;
        const col = colsRef.current[p];
        if (col > 0) {
          const newCols: [number, number] = [...colsRef.current] as [number, number];
          newCols[p] = col - 1;
          colsRef.current = newCols;
          const newGrids = gridsRef.current.map((g, gi) =>
            gi === p
              ? g.map((r, ri) =>
                  r.map((c, ci) =>
                    ri === rowsRef.current[p] && ci === newCols[p] ? { ...c, letter: "" } : c,
                  ),
                )
              : g,
          ) as [Grid, Grid];
          gridsRef.current = newGrids;
          setGrids([...newGrids]);
          setCols([...newCols]);
        }
      }

      if (data.type === "submit") {
        const p = data.player as number;
        const guess = data.guess as string;
        const states = judgeGuess(guess, answerRef.current);
        const currentRow = rowsRef.current[p];

        const newGrids = gridsRef.current.map((g, gi) =>
          gi === p
            ? g.map((r, ri) =>
                ri === currentRow ? r.map((c, ci) => ({ ...c, state: states[ci] })) : r,
              )
            : g,
        ) as [Grid, Grid];
        gridsRef.current = newGrids;

        const newKb = [...kbStatesRef.current] as [Record<string, CellState>, Record<string, CellState>];
        const kbCopy = { ...newKb[p] };
        guess.split("").forEach((l, i) => {
          const key = l.toUpperCase();
          const s = states[i];
          if (!kbCopy[key] || (kbCopy[key] === "absent" && s !== "absent") || (kbCopy[key] === "present" && s === "correct")) {
            kbCopy[key] = s;
          }
        });
        newKb[p] = kbCopy;
        kbStatesRef.current = newKb;

        if (data.win) {
          setGrids([...newGrids]);
          setKbStates([...newKb]);
          const winner = p === playerIdxRef.current ? "你" : "对手";
          setEndMsg(`${winner}猜对了！答案是 ${data.answer}`);
          blockedRef.current = true;
          setBlocked(true);
          setPhase("ended");
          return;
        }

        const newRows: [number, number] = [...rowsRef.current] as [number, number];
        newRows[p] = currentRow + 1;
        rowsRef.current = newRows;

        const newCols: [number, number] = [...colsRef.current] as [number, number];
        newCols[p] = 0;
        colsRef.current = newCols;

        setGrids([...newGrids]);
        setRows([...newRows]);
        setCols([...newCols]);
        setKbStates([...newKb]);

        if (newRows[p] >= 5 && p === playerIdxRef.current) {
          setStatusMsg("你用完了猜测次数");
        }
      }

      if (data.type === "newRound") {
        answerRef.current = data.answer;
        setAnswer(data.answer);
        const freshGrids: [Grid, Grid] = [createGrid(), createGrid()];
        gridsRef.current = freshGrids;
        rowsRef.current = [0, 0];
        colsRef.current = [0, 0];
        kbStatesRef.current = [{}, {}];
        blockedRef.current = false;
        setGrids([...freshGrids]);
        setRows([0, 0]);
        setCols([0, 0]);
        setKbStates([{}, {}]);
        setBlocked(false);
        setStatusMsg("");
        setPhase("playing");
      }

      if (data.type === "opponentLeft") {
        setStatusMsg("对手已离开");
        blockedRef.current = true;
        setBlocked(true);
      }

      if (data.type === "roomFull") {
        setPhase("roomInput");
        setStatusMsg("房间已满，请换一个号码");
      }
    };

    ws.onclose = () => {
      if (phase !== "ended" && phase !== "roomInput") {
        setStatusMsg("连接已断开");
      }
    };
  }, []);

  const myIdx = playerIndex;

  const inputLetter = useCallback(
    (l: string) => {
      if (blockedRef.current) return;
      const p = playerIdxRef.current;
      if (colsRef.current[p] >= 5) return;
      const col = colsRef.current[p];
      const newGrids = gridsRef.current.map((g, gi) =>
        gi === p
          ? g.map((r, ri) =>
              r.map((c, ci) =>
                ri === rowsRef.current[p] && ci === col ? { ...c, letter: l.toLowerCase() } : c,
              ),
            )
          : g,
      ) as [Grid, Grid];
      gridsRef.current = newGrids;
      const newCols: [number, number] = [...colsRef.current] as [number, number];
      newCols[p] = col + 1;
      colsRef.current = newCols;
      setGrids([...newGrids]);
      setCols([...newCols]);
      wsRef.current?.send(JSON.stringify({ type: "input", room: roomCode, player: p, letter: l }));
    },
    [roomCode],
  );

  const deleteLetter = useCallback(() => {
    if (blockedRef.current) return;
    const p = playerIdxRef.current;
    if (colsRef.current[p] <= 0) return;
    const newCols: [number, number] = [...colsRef.current] as [number, number];
    newCols[p] = colsRef.current[p] - 1;
    colsRef.current = newCols;
    const newGrids = gridsRef.current.map((g, gi) =>
      gi === p
        ? g.map((r, ri) =>
            r.map((c, ci) =>
              ri === rowsRef.current[p] && ci === newCols[p] ? { ...c, letter: "" } : c,
            ),
          )
        : g,
    ) as [Grid, Grid];
    gridsRef.current = newGrids;
    setGrids([...newGrids]);
    setCols([...newCols]);
    wsRef.current?.send(JSON.stringify({ type: "delete", room: roomCode, player: p }));
  }, [roomCode]);

  const submitGuess = useCallback(() => {
    if (blockedRef.current) return;
    const p = playerIdxRef.current;
    if (colsRef.current[p] !== 5) return;
    const guess = gridsRef.current[p][rowsRef.current[p]].map((c) => c.letter).join("");
    if (!WORDS.includes(guess)) {
      setStatusMsg("不是有效的单词");
      setTimeout(() => setStatusMsg(""), 1200);
      return;
    }
    wsRef.current?.send(JSON.stringify({ type: "submit", room: roomCode, player: p, guess }));
  }, [roomCode]);

  const requestNewRound = useCallback(() => {
    wsRef.current?.send(JSON.stringify({ type: "newRound", room: roomCode }));
    setStatusMsg("等待对手确认新一轮...");
  }, [roomCode]);

  useEffect(() => {
    if (phase !== "playing") return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Enter") submitGuess();
      else if (e.key === "Backspace") deleteLetter();
      else if (/^[a-zA-Z]$/.test(e.key)) inputLetter(e.key.toUpperCase());
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [phase, inputLetter, deleteLetter, submitGuess]);

  if (phase === "roomInput") {
    return (
      <div className="mode-select">
        <button className="back-btn" onClick={onBack}>← 返回</button>
        <h2>输入 5 位房间号</h2>
        <p style={{ color: "#888", fontSize: 14 }}>两人输入相同的数字即可匹配</p>
        {statusMsg && <p style={{ color: "red" }}>{statusMsg}</p>}
        <input
          className="room-input"
          maxLength={5}
          value={roomCode}
          onChange={(e) => setRoomCode(e.target.value.replace(/\D/g, ""))}
          placeholder="如：12345"
          onKeyDown={(e) => e.key === "Enter" && roomCode.length === 5 && connectAndJoin(roomCode)}
          autoFocus
        />
        <button
          className="mode-btn"
          disabled={roomCode.length !== 5}
          onClick={() => connectAndJoin(roomCode)}
        >
          进入房间
        </button>
      </div>
    );
  }

  if (phase === "connecting" || phase === "waiting") {
    return (
      <div className="mode-select">
        <button className="back-btn" onClick={onBack}>← 返回</button>
        <div className="waiting-box">
          <div className="spinner" />
          <h2>房间号：{roomCode}</h2>
          <p>{phase === "connecting" ? "连接中..." : "等待对手加入..."}</p>
          <p style={{ color: "#aaa", fontSize: 13 }}>请让对方输入同样的数字</p>
        </div>
      </div>
    );
  }

  return (
    <div className="game-screen">
      <div className="top">
        <button className="back-btn" onClick={onBack}>← 返回</button>
        <div className="timer">房间：{roomCode}</div>
      </div>
      {statusMsg && <div className="message-banner">{statusMsg}</div>}

      {phase === "ended" && (
        <div className="modal-overlay">
          <div className="modal-box">
            <h3>{endMsg}</h3>
            <button className="mode-btn" onClick={requestNewRound}>
              下一轮
            </button>
            <button className="mode-btn secondary" onClick={onBack}>
              离开
            </button>
          </div>
        </div>
      )}

      <div className="dual-container">
        {([0, 1] as const).map((p) => (
          <div key={p} className={`player-panel ${p === myIdx ? "my-panel" : "opponent-panel"}`}>
            <div className="player-label">{p === myIdx ? "你" : "对手"}</div>
            <GameGrid grid={grids[p]} />
            {p === myIdx && (
              <Keyboard
                kbState={kbStates[p]}
                onLetter={inputLetter}
                onEnter={submitGuess}
                onDelete={deleteLetter}
              />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
