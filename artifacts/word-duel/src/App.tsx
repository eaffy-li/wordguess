import { useState } from "react";
import SinglePlayer from "./pages/SinglePlayer";
import MultiPlayer from "./pages/MultiPlayer";

type Mode = "select" | "single" | "multi";

export default function App() {
  const [mode, setMode] = useState<Mode>("select");

  if (mode === "single") {
    return <SinglePlayer onBack={() => setMode("select")} />;
  }

  if (mode === "multi") {
    return <MultiPlayer onBack={() => setMode("select")} />;
  }

  return (
    <div className="mode-select">
      <h1 className="game-title">Word Duel</h1>
      <p className="game-subtitle">猜词对决</p>
      <button className="mode-btn" onClick={() => setMode("single")}>
        单人模式
      </button>
      <button className="mode-btn" onClick={() => setMode("multi")}>
        双人联机
      </button>
    </div>
  );
}
