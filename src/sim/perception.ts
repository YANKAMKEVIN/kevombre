import { angleOf, clamp, lerp, smoothstep, sub, wrapAngle, type Vec2 } from '../core/math';
import type { Grid } from '../world/tiles';
import { lineOfSight, pointSegmentDistance, wallsBetween } from './geometry';
import type { MoveMode, SmokeCloud } from './types';

export interface ViewCone {
  pos: Vec2;
  facing: number;
  halfAngle: number;
  range: number;
}

export const GUARD_VIEW = { halfAngle: (42 * Math.PI) / 180, range: 7 };
export const GUARD_ALERT_VIEW = { halfAngle: (58 * Math.PI) / 180, range: 9 };
/** Distance sous laquelle un garde sent une présence même hors du cône. */
export const PROXIMITY_SENSE = 1.25;

export function smokeBlocks(clouds: readonly SmokeCloud[], a: Vec2, b: Vec2): boolean {
  for (const c of clouds) {
    if (c.ttl <= 0) continue;
    const r = c.radius * Math.min(1, c.ttl / 1.2);
    if (pointSegmentDistance(c.pos, a, b) < r * 0.85) return true;
  }
  return false;
}

/** Le point p est-il dans le cône (sans tester les murs) ? */
export function inCone(cone: ViewCone, p: Vec2): boolean {
  const d = sub(p, cone.pos);
  const dl = Math.hypot(d.x, d.y);
  if (dl > cone.range) return false;
  if (dl < 1e-6) return true;
  return Math.abs(wrapAngle(angleOf(d) - cone.facing)) <= cone.halfAngle;
}

export function canSee(grid: Grid, clouds: readonly SmokeCloud[], cone: ViewCone, p: Vec2, sense = true): boolean {
  const d = Math.hypot(p.x - cone.pos.x, p.y - cone.pos.y);
  const near = sense && d <= PROXIMITY_SENSE;
  if (!near && !inCone(cone, p)) return false;
  if (!lineOfSight(grid, cone.pos, p)) return false;
  if (!near && smokeBlocks(clouds, cone.pos, p)) return false;
  return true;
}

/**
 * Vitesse de remplissage de la jauge (par seconde) quand la cible est vue.
 * Dépend de la lumière sur la cible, de la distance et de l'allure.
 */
export function detectionRate(light: number, distance: number, range: number, mode: MoveMode, moving: boolean): number {
  const lightK = lerp(0.1, 1, smoothstep(0.12, 0.75, light));
  const distK = lerp(1.9, 0.35, clamp(distance / range, 0, 1));
  const modeK = !moving ? 0.7 : mode === 'sneak' ? 0.8 : mode === 'walk' ? 1.1 : 1.5;
  const close = distance < PROXIMITY_SENSE ? 2.6 : 1;
  return 0.8 * lightK * distK * modeK * close;
}

/** Rayon effectif d'un bruit après traversée des murs. */
export function heardRadius(grid: Grid, from: Vec2, to: Vec2, radius: number): number {
  const walls = wallsBetween(grid, from, to);
  return radius * Math.pow(0.45, walls);
}

export function hears(grid: Grid, noisePos: Vec2, radius: number, listener: Vec2): boolean {
  const d = Math.hypot(noisePos.x - listener.x, noisePos.y - listener.y);
  if (d > radius) return false;
  return d <= heardRadius(grid, noisePos, listener, radius);
}
