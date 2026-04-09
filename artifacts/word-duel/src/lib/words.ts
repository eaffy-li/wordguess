export const WORDS = ["apple", "grape", "stone", "chair", "plant", "light"];

export type CellState = "empty" | "correct" | "present" | "absent";

export interface Cell {
  letter: string;
  state: CellState;
}

export type Grid = Cell[][];

export function createGrid(): Grid {
  return Array(5)
    .fill(null)
    .map(() =>
      Array(5)
        .fill(null)
        .map(() => ({ letter: "", state: "empty" as CellState })),
    );
}

export function judgeGuess(guess: string, answer: string): CellState[] {
  return guess.split("").map((l, i) => {
    if (l === answer[i]) return "correct";
    if (answer.includes(l)) return "present";
    return "absent";
  });
}

export function randomWord(): string {
  return WORDS[Math.floor(Math.random() * WORDS.length)];
}
