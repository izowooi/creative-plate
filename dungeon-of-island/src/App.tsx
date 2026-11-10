import { useState } from 'react';
import GameScreen from './components/GameScreen.tsx';
import Lobby from './components/Lobby.tsx';
import type { Seat } from './shared/engine.ts';

export default function App() {
  const [seats, setSeats] = useState<Seat[] | null>(null);
  const [gameKey, setGameKey] = useState(0);

  if (!seats) return <Lobby onStart={setSeats} />;
  return (
    <GameScreen
      key={gameKey}
      seats={seats}
      onRestart={() => setGameKey((k) => k + 1)}
      onExit={() => setSeats(null)}
    />
  );
}
