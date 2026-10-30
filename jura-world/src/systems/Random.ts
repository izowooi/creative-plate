// Gameplay owns this stream; audio/particles must never consume it.
export class RunRandom {
  seed: number | null = null;
  private state = 0;
  constructor(seed: number | null = null) { if (seed !== null) this.setSeed(seed); }
  setSeed(seed: number): void { this.seed = Math.trunc(seed) >>> 0; this.state = this.seed; }
  next = (): number => {
    if (this.seed === null) return Math.random();
    let n = this.state = (this.state + 0x6d2b79f5) >>> 0;
    n = Math.imul(n ^ n >>> 15, n | 1);
    n ^= n + Math.imul(n ^ n >>> 7, n | 61);
    return ((n ^ n >>> 14) >>> 0) / 4294967296;
  };
}
export function querySeed(): number | null {
  const value = new URLSearchParams(location.search).get('seed');
  return value !== null && value.trim() !== '' && Number.isFinite(Number(value)) ? Number(value) : null;
}
