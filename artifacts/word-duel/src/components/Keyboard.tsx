import type { CellState } from "../lib/words";

const ROWS = ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];

interface KeyboardProps {
  kbState: Record<string, CellState>;
  onLetter: (l: string) => void;
  onEnter: () => void;
  onDelete: () => void;
}

export default function Keyboard({ kbState, onLetter, onEnter, onDelete }: KeyboardProps) {
  const keyClass = (l: string) => {
    const s = kbState[l];
    return s ? `key ${s}` : "key";
  };

  return (
    <div className="keyboard">
      {ROWS.map((row) => (
        <div key={row} className="kb-row">
          {row.split("").map((l) => (
            <div key={l} className={keyClass(l)} onClick={() => onLetter(l)}>
              {l}
            </div>
          ))}
        </div>
      ))}
      <div className="kb-row">
        <div className="key key-wide" onClick={onEnter}>
          ENTER
        </div>
        <div className="key key-wide" onClick={onDelete}>
          DEL
        </div>
      </div>
    </div>
  );
}
