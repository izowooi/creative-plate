export interface Poolable { active: boolean }
export class Pool<T extends Poolable> {
  readonly items: T[] = [];
  private free: T[] = [];
  private live = 0;
  constructor(readonly capacity: number, private factory: () => T, private onRelease: (item: T) => void = () => {}) {}
  acquire(): T | undefined {
    let item = this.free.pop();
    if (!item && this.items.length < this.capacity) { item = this.factory(); this.items.push(item); }
    if (!item) return;
    item.active = true; this.live++; return item;
  }
  release(item: T): void { if (!item.active) return; item.active = false; this.onRelease(item); this.free.push(item); this.live--; }
  get count(): number { return this.live; }
  clear(): void { for (const item of this.items) this.release(item); }
}
