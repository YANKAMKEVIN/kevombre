import { angleOf, dist, sub, type Vec2 } from '../core/math';
import { cameraFacingAt, CAMERA_HALF_ANGLE } from '../sim/camera';
import type { Game } from '../sim/game';
import { GUARD_SPEED, guardCone } from '../sim/guard';
import { canSee, type ViewCone } from '../sim/perception';
import type { GuardState } from '../sim/types';

/** Pas temporel de la prédiction (s) et nombre de tranches. */
export const BUCKET = 0.25;
export const BUCKETS = 14;
export const HORIZON = BUCKET * BUCKETS;

interface Pose {
  bucket: number;
  pos: Vec2;
  facing: number;
  /** En pause : il peut regarder dans toutes les directions. */
  around: boolean;
}

/** Simule grossièrement la trajectoire d'un garde sur l'horizon de prédiction. */
export function guardPoses(g: GuardState): Pose[] {
  const poses: Pose[] = [];
  if (g.mode === 'stunned') {
    for (let b = 0; b < BUCKETS; b++)
      if (b * BUCKET >= g.timer - 0.5) poses.push({ bucket: b, pos: g.pos, facing: g.facing, around: true });
    return poses;
  }
  const route: Array<{ to: Vec2; wait: number }> = g.path.map((p) => ({ to: p, wait: 0 }));
  if (g.mode === 'patrol' && g.patrol.length > 1) {
    if (route.length > 0) (route[route.length - 1] as { wait: number }).wait = g.wait;
    for (let k = 0; k < 3; k++) {
      const idx = (g.patrolIndex + (route.length > 0 ? k + 1 : k)) % g.patrol.length;
      route.push({ to: g.patrol[idx] as Vec2, wait: g.wait });
    }
  }
  const speed = Math.max(GUARD_SPEED[g.mode], g.mode === 'suspicious' ? 0 : 1.4);
  let pos = { ...g.pos };
  let facing = g.facing;
  let wait = g.waitLeft;
  let leg = 0;
  const still = g.mode === 'suspicious' || (g.mode === 'patrol' && g.patrol.length <= 1);
  for (let b = 0; b < BUCKETS; b++) {
    let budget = b === 0 ? 0 : BUCKET;
    let around = wait > 0 || still;
    while (budget > 1e-6) {
      if (wait > 0) {
        const w = Math.min(wait, budget);
        wait -= w;
        budget -= w;
        around = true;
        continue;
      }
      const step = route[leg];
      if (!step || still) {
        around = true;
        break;
      }
      const d = dist(pos, step.to);
      if (d > 1e-4) facing = angleOf(sub(step.to, pos));
      const move = speed * budget;
      if (move >= d) {
        pos = { ...step.to };
        budget -= d / speed;
        wait = step.wait;
        leg++;
      } else {
        pos = { x: pos.x + ((step.to.x - pos.x) / d) * move, y: pos.y + ((step.to.y - pos.y) / d) * move };
        budget = 0;
      }
    }
    poses.push({ bucket: b, pos, facing, around });
  }
  return poses;
}

/**
 * Carte de danger spatio-temporelle : pour chaque case, un masque de bits dont le bit
 * b indique que la case sera probablement vue pendant la tranche b (bit 0 = maintenant).
 */
export function dangerMap(game: Game): Uint16Array {
  const { grid } = game;
  const W = grid.width;
  const out = new Uint16Array(W * grid.height);
  const mark = (cone: ViewCone, bit: number, proximity: number): void => {
    const r = cone.range + 1;
    const x0 = Math.max(0, Math.floor(cone.pos.x - r));
    const x1 = Math.min(W - 1, Math.floor(cone.pos.x + r));
    const y0 = Math.max(0, Math.floor(cone.pos.y - r));
    const y1 = Math.min(grid.height - 1, Math.floor(cone.pos.y + r));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (grid.solid(x, y)) continue;
        const i = y * W + x;
        if (out[i]! & bit) continue;
        const p = { x: x + 0.5, y: y + 0.5 };
        const d = dist(p, cone.pos);
        if (d <= proximity) {
          out[i] = out[i]! | bit;
          continue;
        }
        if (game.light.at(p) < 0.18 && d > 3.2) continue;
        if (canSee(grid, game.smokes, cone, p)) out[i] = out[i]! | bit;
      }
    }
  };
  for (const g of game.guards) {
    const base = guardCone(g);
    for (const pose of guardPoses(g)) {
      const bit = 1 << pose.bucket;
      const widen = pose.bucket === 0 ? 0.12 : 0.28;
      const cone: ViewCone = {
        ...base,
        pos: pose.pos,
        facing: pose.facing,
        halfAngle: base.halfAngle + widen,
        range: base.range + 0.6,
      };
      mark(cone, bit, 1.7);
      if (pose.around) mark({ ...cone, halfAngle: cone.halfAngle + 0.7 }, bit, 1.7);
    }
  }
  for (const c of game.cameras) {
    for (let b = 0; b < BUCKETS; b++) {
      const facing = c.cooldown > 0 ? c.facing : cameraFacingAt(c, c.phase + (b * BUCKET) / c.period);
      mark({ pos: c.pos, facing, halfAngle: CAMERA_HALF_ANGLE + 0.15, range: c.range + 0.5 }, 1 << b, 0);
    }
  }
  return out;
}

/** Masque des tranches à éviter si l'on arrive sur une case pendant la tranche `b`. */
export function windowMask(b: number): number {
  if (b >= BUCKETS) return 0;
  const lo = Math.max(0, b - 1);
  const hi = Math.min(BUCKETS - 1, b + 3);
  let m = 0;
  for (let k = lo; k <= hi; k++) m |= 1 << k;
  return m;
}
