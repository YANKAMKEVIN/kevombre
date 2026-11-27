import { angleOf, len, turnTowards, type Vec2 } from '../core/math';
import type { Grid } from '../world/tiles';
import { surfaceNoise } from '../world/tiles';
import { moveCircle } from './geometry';
import type { MoveMode, PlayerState, SimInput } from './types';

export const PLAYER_RADIUS = 0.3;
export const PLAYER_SPEED: Record<MoveMode, number> = { sneak: 1.75, walk: 3.0, run: 4.7 };
/** Rayon de bruit d'un pas (tuiles), avant modulation par la surface. */
export const STEP_NOISE: Record<MoveMode, number> = { sneak: 0, walk: 1.6, run: 5.2 };
const STRIDE: Record<MoveMode, number> = { sneak: 0.55, walk: 0.7, run: 0.95 };

export function createPlayer(pos: Vec2): PlayerState {
  return {
    pos: { ...pos },
    facing: -Math.PI / 2,
    mode: 'walk',
    moving: false,
    speed: 0,
    actionProgress: 0,
    actionLabel: null,
    stepAcc: 0,
  };
}

/** Choisit l'allure selon l'entrée : joystick léger = discrétion. */
export function pickMode(input: SimInput): MoveMode {
  const m = Math.min(1, len(input.move));
  if (input.sneak || (m > 0 && m < 0.5)) return 'sneak';
  if (input.run && m >= 0.5) return 'run';
  return 'walk';
}

export interface StepResult {
  /** Rayon du bruit émis ce pas-ci (0 = aucun). */
  noise: number;
  stepped: boolean;
}

/** Déplace le joueur. Les actions (crochetage…) l'immobilisent. */
export function movePlayer(p: PlayerState, grid: Grid, input: SimInput, dt: number, frozen: boolean): StepResult {
  const m = Math.min(1, len(input.move));
  p.mode = pickMode(input);
  if (frozen || m < 0.05) {
    p.moving = false;
    p.speed = 0;
    return { noise: 0, stepped: false };
  }
  const dir = { x: input.move.x / Math.max(m, 1e-6), y: input.move.y / Math.max(m, 1e-6) };
  const speed = PLAYER_SPEED[p.mode];
  const before = p.pos;
  p.pos = moveCircle(grid, p.pos, dir.x * speed * dt, dir.y * speed * dt, PLAYER_RADIUS);
  const moved = Math.hypot(p.pos.x - before.x, p.pos.y - before.y);
  p.moving = moved > 1e-4;
  p.speed = moved / dt;
  p.facing = turnTowards(p.facing, angleOf(dir), 14 * dt);
  p.stepAcc += moved;
  if (p.stepAcc >= STRIDE[p.mode]) {
    p.stepAcc -= STRIDE[p.mode];
    const surf = surfaceNoise(grid.get(Math.floor(p.pos.x), Math.floor(p.pos.y)));
    const base = STEP_NOISE[p.mode];
    const noise = p.mode === 'sneak' ? (surf > 1.5 ? 1.3 : 0) : base * surf;
    return { noise, stepped: true };
  }
  return { noise: 0, stepped: false };
}
