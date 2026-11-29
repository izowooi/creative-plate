import { describe, expect, it } from "vitest";
import { BOOM, FLAG, OPEN, chord, createGame, generateMines, mulberry32, reveal, solvableWithoutGuess, sweepIfAllFlagged, toView, toggleFlag } from "./board";
import { KNOWN_MINE, UNKNOWN, solve } from "./solver";
import { STAGES } from "./stages";

/** 모든 배치를 직접 세어 확률을 구한다(작은 판 전용). */
function bruteForce(w: number, h: number, mines: number, cells: Int8Array): number[] {
  const unknown: number[] = [];
  let known = 0;
  cells.forEach((c, i) => (c === UNKNOWN ? unknown.push(i) : c === KNOWN_MINE ? known++ : 0));
  const counts = new Array(w * h).fill(0);
  let total = 0;
  for (let mask = 0; mask < 1 << unknown.length; mask++) {
    let bits = 0;
    for (let b = mask; b; b &= b - 1) bits++;
    if (bits !== mines - known) continue;
    const mine = new Uint8Array(w * h);
    cells.forEach((c, i) => c === KNOWN_MINE && (mine[i] = 1));
    unknown.forEach((cell, k) => (mask >> k) & 1 && (mine[cell] = 1));
    let ok = true;
    for (let i = 0; i < cells.length && ok; i++) {
      if (cells[i] < 0) continue;
      let n = 0;
      const x = i % w;
      const y = Math.floor(i / w);
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if ((dx || dy) && nx >= 0 && ny >= 0 && nx < w && ny < h) n += mine[ny * w + nx];
        }
      ok = n === cells[i];
    }
    if (!ok) continue;
    total++;
    unknown.forEach((cell, k) => (mask >> k) & 1 && counts[cell]++);
  }
  return counts.map((c, i) => (cells[i] === UNKNOWN ? c / total : NaN));
}

describe("solver", () => {
  it("1-2-1 무늬에서 확실한 칸을 찾는다", () => {
    const U = UNKNOWN;
    // 윗줄만 닫혀 있고 아랫줄은 1 2 1
    const cells = Int8Array.from([U, U, U, 1, 2, 1, 0, 0, 0]);
    const { prob } = solve({ w: 3, h: 3, mines: 2, cells });
    expect([prob[0], prob[1], prob[2]]).toEqual([1, 0, 1]);
  });

  it("무작위 진행 상황에서 전수 조사와 확률이 같다", () => {
    const rng = mulberry32(7);
    let compared = 0;
    for (let round = 0; round < 120; round++) {
      const w = 4 + Math.floor(rng() * 2);
      const h = 4;
      const mines = 3 + Math.floor(rng() * 4);
      const game = createGame({ w, h, mines, hearts: 9 });
      reveal(game, Math.floor(rng() * w * h), rng);
      for (let step = 0; step < 3 && game.status === "playing"; step++) {
        const view = toView(w, h, mines, game.state, game.nums);
        const expected = bruteForce(w, h, mines, view.cells);
        const { prob, exact } = solve(view);
        expect(exact).toBe(true);
        prob.forEach((p, i) => (Number.isNaN(p) ? expect(expected[i]).toBeNaN() : expect(p).toBeCloseTo(expected[i], 9)));
        compared++;
        reveal(game, Math.floor(rng() * w * h), rng);
      }
    }
    expect(compared).toBeGreaterThan(150);
  });
});

describe("board", () => {
  it("첫 칸과 그 둘레에는 지뢰가 없다", () => {
    const game = createGame({ w: 8, h: 12, mines: 16, hearts: 3 });
    const result = reveal(game, 44, mulberry32(1));
    expect(result.booms).toEqual([]);
    expect(game.nums[44]).toBe(0);
    expect(result.opened.length).toBeGreaterThan(8);
  });

  it("모든 스테이지에서 찍지 않고 풀리는 판이 만들어진다", () => {
    for (const stage of STAGES) {
      const first = Math.floor(stage.h / 2) * stage.w + Math.floor(stage.w / 2);
      const mine = generateMines(stage, first, mulberry32(42), 4000);
      expect(mine.reduce((a, b) => a + b, 0)).toBe(stage.mines);
      expect(solvableWithoutGuess(stage.w, stage.h, mine, first), stage.id).toBe(true);
    }
  });

  it("지뢰를 밟으면 목숨이 줄고, 다 잃으면 진다", () => {
    const game = createGame({ w: 5, h: 5, mines: 5, hearts: 2 });
    const rng = mulberry32(3);
    reveal(game, 12, rng);
    const mines = [...game.mine!].flatMap((m, i) => (m ? [i] : []));
    expect(reveal(game, mines[0], rng).heartsLeft).toBe(1);
    expect(game.state[mines[0]]).toBe(BOOM);
    expect(reveal(game, mines[1], rng).status).toBe("lost");
  });

  it("안전한 칸을 다 열면 이기고, 깃발 수가 맞으면 한꺼번에 열린다", () => {
    const game = createGame({ w: 6, h: 6, mines: 5, hearts: 3 });
    const rng = mulberry32(11);
    reveal(game, 14, rng);
    game.mine!.forEach((m, i) => m && toggleFlag(game, i));
    for (let pass = 0; pass < 20 && game.status === "playing"; pass++) {
      for (let i = 0; i < 36; i++) if (game.state[i] === OPEN) chord(game, i);
    }
    expect(game.status).toBe("won");
    expect(game.heartsLeft).toBe(3);
    expect([...game.state].filter((s) => s === FLAG).length).toBe(5);
  });

  it("먹물 자리에만 깃발을 모두 꽂으면 남은 칸이 열리며 판이 끝난다", () => {
    const game = createGame({ w: 6, h: 9, mines: 5, hearts: 3 });
    reveal(game, 0, mulberry32(7));
    expect(game.status).toBe("playing");
    const mines = [...game.mine!].flatMap((m, i) => (m ? [i] : []));
    const safe = game.state.findIndex((s, i) => s !== OPEN && !game.mine![i]);
    // 틀린 자리에 깃발이 하나라도 있으면 끝나지 않는다
    toggleFlag(game, safe);
    for (const i of mines) {
      toggleFlag(game, i);
      expect(sweepIfAllFlagged(game, i).status).toBe("playing");
    }
    toggleFlag(game, safe);
    toggleFlag(game, mines[0]);
    toggleFlag(game, mines[0]);
    const result = sweepIfAllFlagged(game, mines[0]);
    expect(result.status).toBe("won");
    expect(result.opened.length).toBeGreaterThan(0);
    expect(game.safeLeft).toBe(0);
    expect(mines.every((i) => game.state[i] === FLAG)).toBe(true);
  });
});
