import { Grid, Tile, isSolidTile } from './tiles';
import type { Cell, LevelDef } from './types';

export interface LampSpec {
  cell: Cell;
  /** 0 = toujours allumée, sinon groupe commandé par un interrupteur. */
  group: number;
  radius: number;
}

export interface ParsedLevel {
  def: LevelDef;
  grid: Grid;
  start: Cell;
  exits: Cell[];
  loot: Cell[];
  target: Cell | null;
  lamps: LampSpec[];
}

const DIRECT: Record<string, Tile> = {
  '#': Tile.Wall,
  ' ': Tile.Void,
  '.': Tile.Floor,
  ',': Tile.Carpet,
  ':': Tile.Gravel,
  D: Tile.Door,
  L: Tile.Locked,
  c: Tile.Vitrine,
  o: Tile.Pillar,
};

/** Caractères « posés sur le sol » : la tuile hérite du sol voisin. */
const MARKERS = new Set(['S', 'E', '$', '*', '0', '1', '2', '3', '4', '5']);

export class LevelError extends Error {}

function inheritFloor(map: readonly string[], x: number, y: number): Tile {
  const order: Cell[] = [
    [x - 1, y],
    [x + 1, y],
    [x, y - 1],
    [x, y + 1],
  ];
  for (const [nx, ny] of order) {
    const t = DIRECT[map[ny]?.[nx] ?? '#'];
    if (t !== undefined && (t === Tile.Floor || t === Tile.Carpet || t === Tile.Gravel)) return t;
  }
  return Tile.Floor;
}

export function parseLevel(def: LevelDef): ParsedLevel {
  const h = def.map.length;
  const w = Math.max(...def.map.map((r) => r.length));
  if (h < 3 || w < 3) throw new LevelError(`${def.id}: carte trop petite`);
  const grid = new Grid(w, h);
  let start: Cell | null = null;
  const exits: Cell[] = [];
  const loot: Cell[] = [];
  let target: Cell | null = null;
  const lamps: LampSpec[] = [];

  for (let y = 0; y < h; y++) {
    const row = def.map[y] ?? '';
    for (let x = 0; x < w; x++) {
      const ch = row[x] ?? ' ';
      const direct = DIRECT[ch];
      if (direct !== undefined) {
        grid.set(x, y, direct);
        continue;
      }
      if (!MARKERS.has(ch)) throw new LevelError(`${def.id}: caractère inconnu « ${ch} » en ${x},${y}`);
      grid.set(x, y, inheritFloor(def.map, x, y));
      if (ch === 'S') {
        if (start) throw new LevelError(`${def.id}: plusieurs départs`);
        start = [x, y];
      } else if (ch === 'E') {
        exits.push([x, y]);
        grid.set(x, y, Tile.Exit);
      } else if (ch === '$') loot.push([x, y]);
      else if (ch === '*') {
        if (target) throw new LevelError(`${def.id}: plusieurs cibles`);
        target = [x, y];
      } else {
        const group = Number(ch);
        lamps.push({ cell: [x, y], group, radius: group === 0 ? 4.6 : 5.2 });
      }
    }
  }
  if (!start) throw new LevelError(`${def.id}: pas de départ S`);
  if (exits.length === 0) throw new LevelError(`${def.id}: pas de sortie E`);

  // Le contour doit être fermé : aucune case praticable sur le bord.
  for (let x = 0; x < w; x++)
    for (const y of [0, h - 1])
      if (!isSolidTile(grid.get(x, y)) && grid.get(x, y) !== Tile.Exit)
        throw new LevelError(`${def.id}: bord ouvert en ${x},${y}`);
  for (let y = 0; y < h; y++)
    for (const x of [0, w - 1])
      if (!isSolidTile(grid.get(x, y)) && grid.get(x, y) !== Tile.Exit)
        throw new LevelError(`${def.id}: bord ouvert en ${x},${y}`);

  return { def, grid, start, exits, loot, target, lamps };
}
