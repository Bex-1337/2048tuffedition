export class RNG {
  private seed: number;
  constructor(seed?: number) {
    this.seed = (seed ?? Math.floor(Math.random() * 2 ** 31)) >>> 0;
  }
  next(): number {
    // xorshift32
    let x = this.seed || 123456789;
    x ^= x << 13; x >>>= 0;
    x ^= x >>> 17; x >>>= 0;
    x ^= x << 5; x >>>= 0;
    this.seed = x >>> 0;
    return this.seed / 0xffffffff;
  }
  int(min: number, max: number): number { // inclusive
    return Math.floor(this.next() * (max - min + 1)) + min;
  }
  pick<T>(arr: T[]): T {
    return arr[Math.floor(this.next() * arr.length)];
  }
  chance(p: number): boolean { return this.next() < p; }
  shuffle<T>(arr: T[]): T[] {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
}
