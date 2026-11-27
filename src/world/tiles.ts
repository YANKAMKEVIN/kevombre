/** Types de tuiles. Les valeurs sont stockées dans un Uint8Array. */
export const enum Tile {
  Void = 0,
  Wall = 1,
  Floor = 2,
  Carpet = 3,
  Gravel = 4,
  Door = 5,
  Locked = 6,
  Vitrine = 7,
  Pillar = 8,
  Exit = 9,
}

const SOLID = new Set<Tile>([Tile.Void, Tile.Wall, Tile.Locked, Tile.Vitrine, Tile.Pillar]);

export const isSolidTile = (t: Tile): boolean => SOLID.has(t);
/** Opaque = bloque la vue et la lumière. Pour l'instant identique au solide. */
export const isOpaqueTile = (t: Tile): boolean => SOLID.has(t);

/** Bruit relatif d'un pas sur cette surface. */
export function surfaceNoise(t: Tile): number {
  switch (t) {
    case Tile.Carpet:
      return 0.55;
    case Tile.Gravel:
      return 1.9;
    default:
      return 1;
  }
}

export class Grid {
  readonly tiles: Uint8Array;
  constructor(
    readonly width: number,
    readonly height: number,
    tiles?: Uint8Array,
  ) {
    this.tiles = tiles ?? new Uint8Array(width * height);
  }
  inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }
  get(x: number, y: number): Tile {
    if (!this.inBounds(x, y)) return Tile.Void;
    return this.tiles[y * this.width + x] as Tile;
  }
  set(x: number, y: number, t: Tile): void {
    if (this.inBounds(x, y)) this.tiles[y * this.width + x] = t;
  }
  solid(x: number, y: number): boolean {
    return isSolidTile(this.get(x, y));
  }
  opaque(x: number, y: number): boolean {
    return isOpaqueTile(this.get(x, y));
  }
  /** Solide aux coordonnées monde (flottantes). */
  solidAt(wx: number, wy: number): boolean {
    return this.solid(Math.floor(wx), Math.floor(wy));
  }
  clone(): Grid {
    return new Grid(this.width, this.height, this.tiles.slice());
  }
}
