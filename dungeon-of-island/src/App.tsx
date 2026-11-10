import { useState } from 'react';
import GameScreen from './components/GameScreen.tsx';
import Lobby from './components/Lobby.tsx';
import { TUTORIAL_GUIDE } from './game/tutorial.ts';
import { CHARACTER_BY_ID } from './shared/characters.ts';
import type { Seat } from './shared/engine.ts';

export default function App() {
  const [seats, setSeats] = useState<Seat[] | null>(null);
  const [tutorial, setTutorial] = useState(false);
  const [gameKey, setGameKey] = useState(0);

  const exit = () => {
    setSeats(null);
    setTutorial(false);
  };

  if (!seats) {
    return (
      <Lobby
        onStart={setSeats}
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
      onExit={exit}
    />
  );
}
