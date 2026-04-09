import type { Grid } from "../lib/words";

interface GameGridProps {
  grid: Grid;
}

const stateClass: Record<string, string> = {
  empty: "cell",
  correct: "cell correct",
  present: "cell present",
  absent: "cell absent",
};

export default function GameGrid({ grid }: GameGridProps) {
  return (
    <div className="grid-board">
      {grid.map((row, r) => (
        <div key={r} className="grid-row">
          {row.map((cell, c) => (
            <div key={c} className={stateClass[cell.state]}>
              {cell.letter.toUpperCase()}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
