// 지뢰 확률 계산기. 열린 숫자만 근거로 삼아 닫힌 칸마다 지뢰일 확률을 정확히 센다.
// 같은 숫자들에만 걸친 칸은 한 묶음으로 세고(조합 수로 가중), 서로 무관한 구역은 따로 센 뒤 남은 지뢰 수로 합친다.

export const UNKNOWN = -1;
export const KNOWN_MINE = -2;

export interface View {
  w: number;
  h: number;
  mines: number;
  /** 칸마다 UNKNOWN, KNOWN_MINE, 또는 열린 숫자 0~8 */
  cells: Int8Array;
}

export interface Solution {
  /** 닫힌 칸의 지뢰 확률. 닫힌 칸이 아니면 NaN */
  prob: Float64Array;
  /** 확실히 안전한 칸이 없을 때 가장 덜 위험한 칸. 없으면 -1 */
  best: number;
  exact: boolean;
}

const EPS = 1e-9;
const NODE_LIMIT = 400_000;

const binomRows: Float64Array[] = [new Float64Array([1])];
function binom(n: number, k: number): number {
  if (k < 0 || k > n || n < 0) return 0;
  while (binomRows.length <= n) {
    const prev = binomRows[binomRows.length - 1];
    const row = new Float64Array(prev.length + 1);
    row[0] = 1;
    for (let i = 1; i < prev.length; i++) row[i] = prev[i - 1] + prev[i];
    row[prev.length] = 1;
    binomRows.push(row);
  }
  return binomRows[n][k];
}

export function neighbors(w: number, h: number, i: number): number[] {
  const x = i % w;
  const y = (i - x) / w;
  const out: number[] = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < w && ny < h) out.push(ny * w + nx);
    }
  }
  return out;
}

function convolve(a: number[], b: number[], cap: number): number[] {
  const out = new Array<number>(Math.min(a.length + b.length - 1, cap + 1)).fill(0);
  for (let i = 0; i < a.length; i++) {
    if (!a[i]) continue;
    for (let j = 0; j < b.length && i + j < out.length; j++) out[i + j] += a[i] * b[j];
  }
  return out;
}

interface Group {
  cells: number[];
  cons: number[];
}

interface Component {
  /** total[k]: 이 구역에 지뢰 k개를 놓는 방법 수 */
  total: number[];
  groups: Group[];
  /** perGroup[g][k]: 지뢰 k개 배치 중 묶음 g의 한 칸이 지뢰인 경우의 수 */
  perGroup: number[][];
}

export function solve(view: View): Solution {
  const { w, h, cells } = view;
  const size = w * h;
  const prob = new Float64Array(size).fill(NaN);
  let unknownCount = 0;
  let known = 0;
  for (let i = 0; i < size; i++) {
    if (cells[i] === UNKNOWN) unknownCount++;
    else if (cells[i] === KNOWN_MINE) known++;
  }
  const minesLeft = view.mines - known;

  const consNeed: number[] = [];
  const cellCons = new Map<number, number[]>();
  for (let i = 0; i < size; i++) {
    if (cells[i] < 0) continue;
    let need = cells[i];
    const around: number[] = [];
    for (const n of neighbors(w, h, i)) {
      if (cells[n] === KNOWN_MINE) need--;
      else if (cells[n] === UNKNOWN) around.push(n);
    }
    if (!around.length) continue;
    const id = consNeed.length;
    consNeed.push(need);
    for (const n of around) {
      const list = cellCons.get(n);
      if (list) list.push(id);
      else cellCons.set(n, [id]);
    }
  }

  const groupBySig = new Map<string, Group>();
  for (const [cell, cons] of cellCons) {
    const sig = cons.join(",");
    const group = groupBySig.get(sig);
    if (group) group.cells.push(cell);
    else groupBySig.set(sig, { cells: [cell], cons });
  }
  const groups = [...groupBySig.values()];

  const parent = consNeed.map((_, i) => i);
  const find = (a: number): number => (parent[a] === a ? a : (parent[a] = find(parent[a])));
  for (const g of groups) for (const c of g.cons) parent[find(c)] = find(g.cons[0]);
  const byRoot = new Map<number, Group[]>();
  for (const g of groups) {
    const root = find(g.cons[0]);
    const list = byRoot.get(root);
    if (list) list.push(g);
    else byRoot.set(root, [g]);
  }

  let exact = true;
  const comps: Component[] = [];
  for (const list of byRoot.values()) {
    const comp = enumerate(list, consNeed, minesLeft);
    if (!comp) {
      exact = false;
      break;
    }
    comps.push(comp);
  }
  if (!exact) return fallback(view, prob, minesLeft, unknownCount);

  const frontier = cellCons.size;
  const rest = unknownCount - frontier;
  const prefix: number[][] = [[1]];
  for (const c of comps) prefix.push(convolve(prefix[prefix.length - 1], c.total, minesLeft));
  const suffix: number[][] = new Array(comps.length + 1);
  suffix[comps.length] = [1];
  for (let i = comps.length - 1; i >= 0; i--) suffix[i] = convolve(suffix[i + 1], comps[i].total, minesLeft);
  const all = prefix[comps.length];

  let total = 0;
  for (let k = 0; k < all.length; k++) total += all[k] * binom(rest, minesLeft - k);
  if (!(total > 0)) return fallback(view, prob, minesLeft, unknownCount);

  comps.forEach((comp, ci) => {
    const others = convolve(prefix[ci], suffix[ci + 1], minesLeft);
    const tail = comp.total.map((_, k) => {
      let sum = 0;
      for (let j = 0; j < others.length; j++) sum += others[j] * binom(rest, minesLeft - k - j);
      return sum;
    });
    comp.groups.forEach((g, gi) => {
      let sum = 0;
      for (let k = 0; k < tail.length; k++) sum += comp.perGroup[gi][k] * tail[k];
      const p = clamp(sum / total);
      for (const cell of g.cells) prob[cell] = p;
    });
  });

  if (rest > 0) {
    let sum = 0;
    for (let k = 0; k < all.length; k++) sum += all[k] * binom(rest - 1, minesLeft - k - 1);
    const p = clamp(sum / total);
    for (let i = 0; i < size; i++) if (cells[i] === UNKNOWN && !cellCons.has(i)) prob[i] = p;
  }
  return { prob, best: pickBest(view, prob), exact: true };
}

function clamp(p: number): number {
  if (p < EPS) return 0;
  if (p > 1 - EPS) return 1;
  return p;
}

function enumerate(groups: Group[], consNeed: number[], minesLeft: number): Component | null {
  // 이웃한 제약끼리 붙어 있도록 순서를 잡아야 가지치기가 일찍 걸린다.
  const order: Group[] = [];
  const seen = new Set<Group>();
  const byCon = new Map<number, Group[]>();
  for (const g of groups) for (const c of g.cons) (byCon.get(c) ?? byCon.set(c, []).get(c)!).push(g);
  const queue = [groups[0]];
  seen.add(groups[0]);
  while (queue.length) {
    const g = queue.shift()!;
    order.push(g);
    for (const c of g.cons) for (const n of byCon.get(c)!) if (!seen.has(n)) (seen.add(n), queue.push(n));
  }

  const rem = new Map<number, number>();
  const cap = new Map<number, number>();
  for (const g of order) {
    for (const c of g.cons) {
      rem.set(c, consNeed[c]);
      cap.set(c, (cap.get(c) ?? 0) + g.cells.length);
    }
  }
  for (const [c, need] of rem) if (need < 0 || need > cap.get(c)!) return { total: [0], groups: order, perGroup: order.map(() => [0]) };

  const maxK = Math.min(minesLeft, order.reduce((s, g) => s + g.cells.length, 0));
  const total = new Array<number>(maxK + 1).fill(0);
  const perGroup = order.map(() => new Array<number>(maxK + 1).fill(0));
  const chosen = new Array<number>(order.length).fill(0);
  let nodes = 0;
  let aborted = false;

  const walk = (gi: number, used: number, weight: number): void => {
    if (aborted) return;
    if (++nodes > NODE_LIMIT) {
      aborted = true;
      return;
    }
    if (gi === order.length) {
      total[used] += weight;
      for (let i = 0; i < order.length; i++) if (chosen[i]) perGroup[i][used] += (weight * chosen[i]) / order[i].cells.length;
      return;
    }
    const g = order[gi];
    const n = g.cells.length;
    for (const c of g.cons) cap.set(c, cap.get(c)! - n);
    for (let v = 0; v <= n && used + v <= maxK; v++) {
      let ok = true;
      for (const c of g.cons) {
        const left = rem.get(c)! - v;
        if (left < 0 || left > cap.get(c)!) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      for (const c of g.cons) rem.set(c, rem.get(c)! - v);
      chosen[gi] = v;
      walk(gi + 1, used + v, weight * binom(n, v));
      for (const c of g.cons) rem.set(c, rem.get(c)! + v);
    }
    chosen[gi] = 0;
    for (const c of g.cons) cap.set(c, cap.get(c)! + n);
  };
  walk(0, 0, 1);
  return aborted ? null : { total, groups: order, perGroup };
}

/** 경우의 수가 너무 많을 때만 쓰는 근사: 각 숫자 주변 밀도의 최댓값. 확실한 칸(0, 1)은 그대로 잡힌다. */
function fallback(view: View, prob: Float64Array, minesLeft: number, unknownCount: number): Solution {
  const { w, h, cells } = view;
  const base = unknownCount ? Math.min(1, Math.max(0, minesLeft / unknownCount)) : 0;
  for (let i = 0; i < cells.length; i++) if (cells[i] === UNKNOWN) prob[i] = base;
  const touched = new Uint8Array(cells.length);
  for (let i = 0; i < cells.length; i++) {
    if (cells[i] < 0) continue;
    let need = cells[i];
    const around: number[] = [];
    for (const n of neighbors(w, h, i)) {
      if (cells[n] === KNOWN_MINE) need--;
      else if (cells[n] === UNKNOWN) around.push(n);
    }
    for (const n of around) {
      const p = need / around.length;
      if (p === 0 || prob[n] === 0) prob[n] = 0;
      else if (!touched[n] || p > prob[n]) prob[n] = p;
      touched[n] = 1;
    }
  }
  return { prob, best: pickBest(view, prob), exact: false };
}

function pickBest(view: View, prob: Float64Array): number {
  let best = -1;
  let bestScore = Infinity;
  for (let i = 0; i < prob.length; i++) {
    const p = prob[i];
    if (Number.isNaN(p)) continue;
    if (p === 0) return -1;
    if (p === 1) continue;
    // 확률이 같으면 열린 칸 옆(정보를 더 얻는 쪽)을 먼저 고른다.
    let openAround = 0;
    for (const n of neighbors(view.w, view.h, i)) if (view.cells[n] >= 0) openAround++;
    const score = p - openAround * 1e-6;
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  }
  return best;
}
