import { useCallback, useMemo, useRef, useState } from 'react';
import GameScreen from './components/GameScreen.tsx';
import Lobby from './components/Lobby.tsx';
import { ParticleLayer, ScreenDoors, reducedMotion } from './components/Bits.tsx';
import type { Demo } from './game/controller.ts';
import { play } from './game/sound.ts';
import { CHARACTER_BY_ID, TUTORIAL_GUIDE } from './shared/characters.ts';
import type { Seat } from './shared/engine.ts';

interface Table {
  seats: Seat[];
  tutorial: boolean;
  demo: Demo | null;
  demoAt: number;
}

const DEMOS: Demo[] = ['prep', 'card', 'run', 'boss', 'taxi', 'win', 'fail', 'over'];

function tutorialTable(name: string): Table {
  return {
    seats: [
      { name, charId: null },
      { name: CHARACTER_BY_ID[TUTORIAL_GUIDE].name, charId: TUTORIAL_GUIDE },
    ],
    tutorial: true,
    demo: null,
    demoAt: 0,
  };
}

/** 개발용: ?demo=prep|card|run|boss|taxi|win|fail|over|tutorial (&at=공개할 사건 수 또는 live, &seats=2~4) */
function demoTable(): Table | null {
  if (typeof location === 'undefined') return null;
  const q = new URLSearchParams(location.search);
  const demo = q.get('demo');
  if (demo === 'tutorial') return tutorialTable('나');
  if (!demo || !DEMOS.includes(demo as Demo)) return null;
  const ids = ['kwon', 'eunjae', 'boram'].slice(0, Math.max(1, Math.min(3, Number(q.get('seats') ?? 4) - 1)));
  return {
    seats: [{ name: '나', charId: null }, ...ids.map((id) => ({ name: CHARACTER_BY_ID[id].name, charId: id }))],
    tutorial: false,
    demo: demo as Demo,
    demoAt: q.get('at') === 'live' ? -1 : Number(q.get('at') ?? 0),
  };
}

export default function App() {
  const initial = useMemo(demoTable, []);
  const [table, setTable] = useState<Table | null>(initial);
  const [gameKey, setGameKey] = useState(0);
  const [doors, setDoors] = useState<{ closed: boolean; label?: string }>({ closed: false });
  const busy = useRef(false);

  /** 장면을 자르지 않고 스크린도어로 덮었다가 연다 */
  const through = useCallback((label: string, swap: () => void) => {
    if (busy.current) return;
    busy.current = true;
    const quick = reducedMotion();
    setDoors({ closed: true, label });
    play('doorChime');
    play('doorsMove');
    setTimeout(
      () => {
        swap();
        setTimeout(
          () => {
            setDoors({ closed: false, label });
            play('doorsMove');
            busy.current = false;
          },
          quick ? 60 : 380,
        );
      },
      quick ? 60 : 720,
    );
  }, []);

  return (
    <>
      {table ? (
        <GameScreen
          key={gameKey}
          seats={table.seats}
          tutorial={table.tutorial}
          demo={table.demo}
          demoAt={table.demoAt}
          onRestart={() => through('다시 전날 밤으로', () => setGameKey((k) => k + 1))}
          onExit={() => through('이번 역은 로비입니다', () => setTable(null))}
        />
      ) : (
        <Lobby
          onStart={(seats) => through('출입문이 닫힙니다', () => setTable({ seats, tutorial: false, demo: null, demoAt: 0 }))}
          onTutorial={(name) => through('연습 열차가 들어옵니다', () => setTable(tutorialTable(name)))}
        />
      )}
      <ScreenDoors closed={doors.closed} label={doors.label} />
      <ParticleLayer />
    </>
  );
}
