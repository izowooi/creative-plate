import { useMemo, useState } from 'react';
import GameScreen from './components/GameScreen.tsx';
import Lobby from './components/Lobby.tsx';
import Particles from './components/Particles.tsx';
import { DEMO_SEATS, demoKind, freezeAnimationsForDemo } from './game/demo.ts';
import { disableAudio } from './game/sound.ts';
import { CHARACTER_BY_ID, TUTORIAL_GUIDE } from './shared/characters.ts';
import type { Seat } from './shared/engine.ts';

export default function App() {
  const demo = useMemo(() => {
    const kind = demoKind();
    if (kind) {
      disableAudio();
      freezeAnimationsForDemo();
    }
    return kind;
  }, []);
  const [seats, setSeats] = useState<Seat[] | null>(demo && demo !== 'lobby' ? DEMO_SEATS : null);
  const [tutorial, setTutorial] = useState(false);
  const [gameKey, setGameKey] = useState(0);

  return (
    <>
      {seats ? (
        <GameScreen
          key={gameKey}
          seats={seats}
          tutorial={tutorial}
          demo={gameKey === 0 ? demo : null}
          onRestart={() => setGameKey((k) => k + 1)}
          onExit={() => {
            setSeats(null);
            setTutorial(false);
            setGameKey((k) => k + 1);
          }}
        />
      ) : (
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
      )}
      <Particles />
    </>
  );
}
