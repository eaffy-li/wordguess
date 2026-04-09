import { useState, useEffect, useRef, useCallback } from "react";
import { WORDS, createGrid, judgeGuess, randomWord } from "../lib/words";
import type { Grid, CellState } from "../lib/words";
import GameGrid from "../components/GameGrid";
import Keyboard from "../components/Keyboard";

interface Props {
  onBack: () => void;
}

type GamePhase = "playing" | "won" | "lost";

export default function SinglePlayer({ onBack }: Props) {
  const [grid, setGrid] = useState<Grid>(createGrid());
  const [row, setRow] = useState(0);
  const [timer, setTimer] = useState(60);
  const [score, setScore] = useState(0);
  const [kbState, setKbState] = useState<Record<string, CellState>>({});
  const [phase, setPhase] = useState<GamePhase>("playing");
  const [roundAnswer, setRoundAnswer] = useState("");
  const [message, setMessage] = useState("");

  const rowRef = useRef(0);
  const colRef = useRef(0);
  const answerRef = useRef(() => randomWord());
  const gridRef = useRef(grid);
  const phaseRef = useRef<GamePhase>("playing");

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const endGame = useCallback((result: "won" | "lost", ans: string) => {
    stopTimer();
    phaseRef.current = result;
    setPhase(result);
    setRoundAnswer(ans);
  }, [stopTimer]);

  const startNewGame = useCallback(() => {
    const newAnswer = randomWord();
    const newGrid = createGrid();
    gridRef.current = newGrid;
    rowRef.current = 0;
    colRef.current = 0;
    answerRef.current = () => newAnswer;
    phaseRef.current = "playing";

    setGrid(newGrid);
    setRow(0);
    setKbState({});
    setTimer(60);
    setPhase("playing");
    setRoundAnswer("");
    setMessage("");
  }, []);

  useEffect(() => {
    const initialAnswer = randomWord();
    answerRef.current = () => initialAnswer;
  }, []);

  useEffect(() => {
    if (phase !== "playing") return;

    timerRef.current = setInterval(() => {
      setTimer((t) => {
        if (phaseRef.current !== "playing") return t;
        if (t <= 1) {
          const nextRow = rowRef.current + 1;
          rowRef.current = nextRow;
          colRef.current = 0;
          setRow(nextRow);
          if (nextRow >= 5) {
            const ans = answerRef.current();
            endGame("lost", ans);
            return 60;
          }
          return 60;
        }
        return t - 1;
      });
    }, 1000);

    return stopTimer;
  }, [phase, endGame, stopTimer]);

  const inputLetter = useCallback((l: string) => {
    if (phaseRef.current !== "playing") return;
    if (colRef.current >= 5) return;
    const newGrid = gridRef.current.map((r, ri) =>
      r.map((c, ci) =>
        ri === rowRef.current && ci === colRef.current
          ? { ...c, letter: l.toLowerCase() }
          : c,
      ),
    );
    gridRef.current = newGrid;
    setGrid([...newGrid]);
    colRef.current++;
  }, []);

  const deleteLetter = useCallback(() => {
    if (phaseRef.current !== "playing") return;
    if (colRef.current <= 0) return;
    colRef.current--;
    const newGrid = gridRef.current.map((r, ri) =>
      r.map((c, ci) =>
        ri === rowRef.current && ci === colRef.current
          ? { ...c, letter: "" }
          : c,
      ),
    );
    gridRef.current = newGrid;
    setGrid([...newGrid]);
  }, []);

  const submitGuess = useCallback(() => {
    if (phaseRef.current !== "playing") return;
    if (colRef.current !== 5) return;

    const guess = gridRef.current[rowRef.current].map((c) => c.letter).join("");
    if (!WORDS.has(guess)) {
      setMessage("不是有效的单词");
      setTimeout(() => setMessage(""), 1200);
      return;
    }

    const ans = answerRef.current();
    const states = judgeGuess(guess, ans);
    const newGrid = gridRef.current.map((r, ri) =>
      r.map((c, ci) =>
        ri === rowRef.current ? { ...c, state: states[ci] } : c,
      ),
    );
    gridRef.current = newGrid;
    setGrid([...newGrid]);

    setKbState((prev) => {
      const next = { ...prev };
      guess.split("").forEach((l, i) => {
        const key = l.toUpperCase();
        const s = states[i];
        if (
          !next[key] ||
          (next[key] === "absent" && s !== "absent") ||
          (next[key] === "present" && s === "correct")
        ) {
          next[key] = s;
        }
      });
      return next;
    });

    if (guess === ans) {
      setScore((s) => s + 1);
      endGame("won", ans);
      return;
    }

    rowRef.current++;
    colRef.current = 0;
    setRow(rowRef.current);

    if (rowRef.current >= 5) {
      endGame("lost", ans);
    } else {
      setTimer(60);
    }
  }, [endGame]);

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
        <div className="timer">⏱ {phase === "playing" ? timer : "–"}</div>
        <div className="score">得分: {score}</div>
      </div>

      {message && <div className="message-banner">{message}</div>}
      {row > 0 && phase === "playing" && (
        <div className="row-indicator">第 {row + 1} / 5 排</div>
      )}

      <GameGrid grid={grid} />
      <Keyboard
        kbState={kbState}
        onLetter={inputLetter}
        onEnter={submitGuess}
        onDelete={deleteLetter}
      />

      {phase !== "playing" && (
        <div className="modal-overlay">
          <div className="modal-box">
            {phase === "won" ? (
              <>
                <div className="modal-emoji">🎉</div>
                <h3 className="modal-title won">猜对啦！</h3>
              </>
            ) : (
              <>
                <div className="modal-emoji">😅</div>
                <h3 className="modal-title lost">很遗憾！</h3>
              </>
            )}
            <p className="modal-answer">
              答案是 <strong>{roundAnswer.toUpperCase()}</strong>
            </p>
            <p className="modal-score">当前得分：{score}</p>
            <button className="mode-btn" onClick={startNewGame}>
              开始下一轮
            </button>
            <button className="mode-btn secondary" onClick={onBack}>
              返回菜单
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
