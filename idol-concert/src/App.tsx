import { useState } from 'react';
import { wipe } from './game/fx.ts';
import Backstage from './components/Backstage.tsx';
import Lobby from './components/Lobby.tsx';
import { TUTORIAL_GUIDE } from './game/tutorial.ts';
import { CHARACTER_BY_ID } from './shared/characters.ts';
import type { Seat } from './shared/engine.ts';

export default function App() {
  const [seats, setSeats] = useState<Seat[] | null>(null);
  const [tutorial, setTutorial] = useState(false);
  const [gameKey, setGameKey] = useState(0);

  if (!seats) {
    return (
      <Lobby
        onStart={(s) =>
          wipe(() => {
            setTutorial(false);
            setSeats(s);
          })
        }
        onTutorial={(name) => {
          wipe(() => {
            setTutorial(true);
            setSeats([
              { name, charId: null },
              { name: CHARACTER_BY_ID[TUTORIAL_GUIDE].name, charId: TUTORIAL_GUIDE },
            ]);
          });
        }}
      />
    );
  }
  return (
    <Backstage
      key={gameKey}
      seats={seats}
      tutorial={tutorial}
      onRestart={() => wipe(() => setGameKey((k) => k + 1))}
      onExit={() =>
        wipe(() => {
          setSeats(null);
          setTutorial(false);
        })
      }
    />
  );
}
