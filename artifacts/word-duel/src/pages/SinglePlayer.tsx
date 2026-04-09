import { useState, useEffect, useRef, useCallback } from "react";
import { WORDS, createGrid, judgeGuess, randomWord } from "../lib/words";
import type { Grid, CellState } from "../lib/words";
import GameGrid from "../components/GameGrid";
import Keyboard from "../components/Keyboard";

interface Props {
  onBack: () => void;
}

export default function SinglePlayer({ onBack }: Props) {
  const [grid, setGrid] = useState<Grid>(createGrid());
  const [row, setRow] = useState(0);
  const [col, setCol] = useState(0);
  const [answer, setAnswer] = useState(() => randomWord());
  const [timer, setTimer] = useState(60);
  const [score, setScore] = useState(0);
  const [kbState, setKbState] = useState<Record<string, CellState>>({});
  const [message, setMessage] = useState("");
  const [blocked, setBlocked] = useState(false);

  const rowRef = useRef(0);
  const colRef = useRef(0);
  const answerRef = useRef(answer);
  const gridRef = useRef(grid);
  const blockedRef = useRef(false);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const startNewGame = useCallback((keepScore?: number) => {
    const newAnswer = randomWord();
    const newGrid = createGrid();
    setGrid(newGrid);
    gridRef.current = newGrid;
    setRow(0);
    rowRef.current = 0;
    setCol(0);
    colRef.current = 0;
    setAnswer(newAnswer);
    answerRef.current = newAnswer;
    setKbState({});
    setTimer(60);
    setMessage("");
    setBlocked(false);
    blockedRef.current = false;
    if (keepScore !== undefined) setScore(keepScore);
  }, []);

  useEffect(() => {
    timerRef.current = setInterval(() => {
      setTimer((t) => {
        if (t <= 1) {
          const nextRow = rowRef.current + 1;
          rowRef.current = nextRow;
          colRef.current = 0;
          setRow(nextRow);
          setCol(0);
          if (nextRow >= 5) {
            setMessage(`时间到！答案是 ${answerRef.current}`);
            setTimeout(() => startNewGame(undefined), 2000);
            return 60;
          }
          return 60;
        }
        return t - 1;
      });
    }, 1000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [startNewGame]);

  const inputLetter = useCallback((l: string) => {
    if (blockedRef.current) return;
    if (colRef.current >= 5) return;
    const newGrid = gridRef.current.map((r, ri) =>
      r.map((c, ci) => {
        if (ri === rowRef.current && ci === colRef.current) {
          return { ...c, letter: l.toLowerCase() };
        }
        return c;
      }),
    );
    gridRef.current = newGrid;
    setGrid([...newGrid]);
    colRef.current++;
    setCol(colRef.current);
  }, []);

  const deleteLetter = useCallback(() => {
    if (blockedRef.current) return;
    if (colRef.current <= 0) return;
    colRef.current--;
    setCol(colRef.current);
    const newGrid = gridRef.current.map((r, ri) =>
      r.map((c, ci) => {
        if (ri === rowRef.current && ci === colRef.current) {
          return { ...c, letter: "" };
        }
        return c;
      }),
    );
    gridRef.current = newGrid;
    setGrid([...newGrid]);
  }, []);

  const submitGuess = useCallback(() => {
    if (blockedRef.current) return;
    if (colRef.current !== 5) return;
    const guess = gridRef.current[rowRef.current].map((c) => c.letter).join("");
    if (!WORDS.includes(guess)) {
      setMessage("不是有效的单词");
      setTimeout(() => setMessage(""), 1200);
      return;
    }
    const states = judgeGuess(guess, answerRef.current);
    const newGrid = gridRef.current.map((r, ri) =>
      r.map((c, ci) => {
        if (ri === rowRef.current) return { ...c, state: states[ci] };
        return c;
      }),
    );
    gridRef.current = newGrid;
    setGrid([...newGrid]);

    setKbState((prev) => {
      const next = { ...prev };
      guess.split("").forEach((l, i) => {
        const key = l.toUpperCase();
        const s = states[i];
        if (!next[key] || (next[key] === "absent" && s !== "absent") || (next[key] === "present" && s === "correct")) {
          next[key] = s;
        }
      });
      return next;
    });

    if (guess === answerRef.current) {
      setScore((s) => {
        const ns = s + 1;
        setMessage(`猜对啦！答案是 ${answerRef.current}`);
        setTimeout(() => startNewGame(ns), 1800);
        return ns;
      });
      blockedRef.current = true;
      setBlocked(true);
      return;
    }

    rowRef.current++;
    colRef.current = 0;
    setRow(rowRef.current);
    setCol(0);

    if (rowRef.current >= 5) {
      setMessage(`游戏结束！答案是 ${answerRef.current}`);
      setTimeout(() => startNewGame(), 2000);
      blockedRef.current = true;
      setBlocked(true);
    }
  }, [startNewGame]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Enter") submitGuess();
      else if (e.key === "Backspace") deleteLetter();
      else if (/^[a-zA-Z]$/.test(e.key)) inputLetter(e.key.toUpperCase());
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [inputLetter, deleteLetter, submitGuess]);

  return (
    <div className="game-screen">
      <div className="top">
        <button className="back-btn" onClick={onBack}>← 返回</button>
        <div className="timer">⏱ {timer}</div>
        <div className="score">得分: {score}</div>
      </div>
      {message && <div className="message-banner">{message}</div>}
      <GameGrid grid={grid} />
      <Keyboard kbState={kbState} onLetter={inputLetter} onEnter={submitGuess} onDelete={deleteLetter} />
    </div>
  );
}
