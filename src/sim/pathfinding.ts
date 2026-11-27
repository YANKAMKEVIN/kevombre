import type { Grid } from '../world/tiles';

/** Surcoût d'entrée dans une case ; `g` = coût cumulé jusqu'à la case précédente. */
export type CostFn = (x: number, y: number, g: number) => number;

/** Tas binaire minimal pour A*. */
class MinHeap {
  private keys: number[] = [];
  private prio: number[] = [];
  get size(): number {
    return this.keys.length;
  }
  push(k: number, p: number): void {
    this.keys.push(k);
    this.prio.push(p);
    let i = this.keys.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if ((this.prio[parent] as number) <= p) break;
      this.swap(i, parent);
      i = parent;
    }
  }
  pop(): number {
    const top = this.keys[0] as number;
    const lastK = this.keys.pop() as number;
    const lastP = this.prio.pop() as number;
    if (this.keys.length > 0) {
      this.keys[0] = lastK;
      this.prio[0] = lastP;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < this.keys.length && (this.prio[l] as number) < (this.prio[m] as number)) m = l;
        if (r < this.keys.length && (this.prio[r] as number) < (this.prio[m] as number)) m = r;
        if (m === i) break;
        this.swap(i, m);
        i = m;
      }
    }
    return top;
  }
  private swap(a: number, b: number): void {
    [this.keys[a], this.keys[b]] = [this.keys[b] as number, this.keys[a] as number];
    [this.prio[a], this.prio[b]] = [this.prio[b] as number, this.prio[a] as number];
  }
}

const DIRS: ReadonlyArray<readonly [number, number, number]> = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
];

/**
 * A* sur la grille, 8 directions sans couper les coins.
 * `cost` renvoie un surcoût par case (Infinity = interdit). Renvoie la liste des
 * cases du départ (exclu) à l'arrivée (inclue), ou null.
 */
export function findPath(
  grid: Grid,
  sx: number,
  sy: number,
  gx: number,
  gy: number,
  cost?: CostFn,
  maxNodes = 6000,
  solidFn?: (x: number, y: number) => boolean,
): Array<[number, number]> | null {
  const isSolid = solidFn ?? ((x: number, y: number): boolean => grid.solid(x, y));
  if (isSolid(gx, gy) || !grid.inBounds(sx, sy)) return null;
  const w = grid.width;
  const start = sy * w + sx;
  const goal = gy * w + gx;
  if (start === goal) return [];
  const g = new Map<number, number>([[start, 0]]);
  const came = new Map<number, number>();
  const open = new MinHeap();
  const h = (x: number, y: number): number => {
    const dx = Math.abs(x - gx);
    const dy = Math.abs(y - gy);
    return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
  };
  open.push(start, h(sx, sy));
  const closed = new Set<number>();
  let expanded = 0;
  while (open.size > 0) {
    const cur = open.pop();
    if (cur === goal) break;
    if (closed.has(cur)) continue;
    closed.add(cur);
    if (++expanded > maxNodes) return null;
    const cx = cur % w;
    const cy = (cur - cx) / w;
    const gc = g.get(cur) as number;
    for (const [dx, dy, base] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (isSolid(nx, ny)) continue;
      if (dx !== 0 && dy !== 0 && (isSolid(cx + dx, cy) || isSolid(cx, cy + dy))) continue;
      const extra = cost ? cost(nx, ny, gc) : 0;
      if (!Number.isFinite(extra)) continue;
      const ni = ny * w + nx;
      const ng = gc + base + extra;
      if (ng < (g.get(ni) ?? Infinity)) {
        g.set(ni, ng);
        came.set(ni, cur);
        open.push(ni, ng + h(nx, ny));
      }
    }
  }
  if (!came.has(goal)) return null;
  const path: Array<[number, number]> = [];
  let c = goal;
  while (c !== start) {
    path.push([c % w, Math.floor(c / w)]);
    c = came.get(c) as number;
  }
  return path.reverse();
}

/** Distances en nombre de pas (4-voisins) depuis une case : utile pour valider un niveau. */
export function floodDistances(
  grid: Grid,
  sx: number,
  sy: number,
  solidFn: (x: number, y: number) => boolean = (x, y) => grid.solid(x, y),
): Int32Array {
  const d = new Int32Array(grid.width * grid.height).fill(-1);
  const q: number[] = [sy * grid.width + sx];
  d[q[0] as number] = 0;
  for (let i = 0; i < q.length; i++) {
    const c = q[i] as number;
    const x = c % grid.width;
    const y = (c - x) / grid.width;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (solidFn(nx, ny)) continue;
      const ni = ny * grid.width + nx;
      if (d[ni] !== -1) continue;
      d[ni] = (d[c] as number) + 1;
      q.push(ni);
    }
  }
  return d;
}
