import type { Vec2 } from '../core/math';
import type { Grid } from '../world/tiles';
import { lineOfSight } from './geometry';
import type { LampState } from './types';

export const AMBIENT = 0.1;

/**
 * Carte de lumière par case (échantillonnée sur une sous-grille 2×2), recalculée
 * seulement quand une lampe change d'état. Valeurs 0..1.
 */
export class LightMap {
  private readonly sub = 2;
  readonly values: Float32Array;
  constructor(private readonly grid: Grid) {
    this.values = new Float32Array(grid.width * this.sub * grid.height * this.sub);
  }

  rebuild(lamps: readonly LampState[]): void {
    const s = this.sub;
    const W = this.grid.width * s;
    const H = this.grid.height * s;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const p = { x: (x + 0.5) / s, y: (y + 0.5) / s };
        this.values[y * W + x] = this.grid.solidAt(p.x, p.y) ? 0 : computeLight(this.grid, lamps, p);
      }
    }
  }

  at(p: Vec2): number {
    const s = this.sub;
    const x = Math.floor(p.x * s);
    const y = Math.floor(p.y * s);
    const W = this.grid.width * s;
    if (x < 0 || y < 0 || x >= W || y >= this.grid.height * s) return AMBIENT;
    return this.values[y * W + x] ?? AMBIENT;
  }
}

/** Lumière exacte en un point : ambiante + lampes allumées visibles. */
export function computeLight(grid: Grid, lamps: readonly LampState[], p: Vec2): number {
  let l = AMBIENT;
  for (const lamp of lamps) {
    if (!lamp.on) continue;
    const d = Math.hypot(p.x - lamp.pos.x, p.y - lamp.pos.y);
    if (d >= lamp.radius) continue;
    if (!lineOfSight(grid, lamp.pos, p)) continue;
    const k = 1 - d / lamp.radius;
    l += k * k * 1.05;
  }
  return Math.min(1, l);
}
