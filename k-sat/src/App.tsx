import { useState } from 'react';
import GameScreen from './components/GameScreen.tsx';
import Lobby from './components/Lobby.tsx';
import { CHARACTER_BY_ID, TUTORIAL_GUIDE } from './shared/characters.ts';
import type { Seat } from './shared/engine.ts';

export default function App() {
  const [seats, setSeats] = useState<Seat[] | null>(null);
  const [tutorial, setTutorial] = useState(false);
  const [gameKey, setGameKey] = useState(0);

  if (!seats) {
    return (
      <Lobby
        onStart={(s) => {
          setTutorial(false);
          setSeats(s);
        }}
        onTutorial={(name) => {
          setTutorial(true);
          setSeats([
            { name, charId: null },
            { name: CHARACTER_BY_ID[TUTORIAL_GUIDE].name, charId: TUTORIAL_GUIDE },
          ]);
        }}
      />
    );
  }
  return (
    <GameScreen
      key={gameKey}
      seats={seats}
      tutorial={tutorial}
      onRestart={() => setGameKey((k) => k + 1)}
      onExit={() => {
        setSeats(null);
        setTutorial(false);
      }}
    />
  );
}
