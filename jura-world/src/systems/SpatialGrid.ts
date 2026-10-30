export interface SpatialEntity { id: number; active: boolean; x: number; y: number; radius: number }
// Cells hold centers. Queries expand by the maximum stored radius, then test exact circles.
export class SpatialGrid<T extends SpatialEntity> {
  private columns = new Map<number, Map<number, T[]>>();
  private used: T[][] = [];
  private maxRadius = 0;
  constructor(readonly cellSize = 64) {}
  rebuild(items: readonly T[]): void {
    for (const bucket of this.used) bucket.length = 0;
    this.used.length = 0; this.maxRadius = 0;
    for (const item of items) {
      if (!item.active) continue;
      const x = Math.floor(item.x / this.cellSize), y = Math.floor(item.y / this.cellSize);
      let column = this.columns.get(x);
      if (!column) { column = new Map(); this.columns.set(x, column); }
      let bucket = column.get(y);
      if (!bucket) { bucket = []; column.set(y, bucket); }
      if (!bucket.length) this.used.push(bucket);
      bucket.push(item); this.maxRadius = Math.max(this.maxRadius, item.radius);
    }
    // Prune empty cells so an unbounded world does not retain its entire travel history.
    for (const [x, column] of this.columns) {
      for (const [y, bucket] of column) if (!bucket.length) column.delete(y);
      if (!column.size) this.columns.delete(x);
    }
  }
  query(x: number, y: number, radius: number, visit: (item: T) => void): void {
    const reach = radius + this.maxRadius, s = this.cellSize;
    for (let cx = Math.floor((x - reach) / s); cx <= Math.floor((x + reach) / s); cx++) {
      const column = this.columns.get(cx); if (!column) continue;
      for (let cy = Math.floor((y - reach) / s); cy <= Math.floor((y + reach) / s); cy++) {
        const bucket = column.get(cy); if (!bucket) continue;
        for (const item of bucket) if (item.active && (item.x - x) ** 2 + (item.y - y) ** 2 <= (radius + item.radius) ** 2) visit(item);
      }
    }
  }
  nearest(x: number, y: number, range: number, excluded?: Set<number>): T | undefined {
    let nearest: T | undefined, best = range * range;
    this.query(x, y, range, item => { const d = (item.x - x) ** 2 + (item.y - y) ** 2; if (d <= best && !excluded?.has(item.id)) { best = d; nearest = item; } });
    return nearest;
  }
}
