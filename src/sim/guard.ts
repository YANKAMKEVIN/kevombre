import { angleOf, clamp, dist, sub, turnTowards, type Vec2 } from '../core/math';
import type { Rng } from '../core/rng';
import type { Grid } from '../world/tiles';
import type { GuardDef } from '../world/types';
import { findPath } from './pathfinding';
import { GUARD_ALERT_VIEW, GUARD_VIEW, type ViewCone } from './perception';
import type { GameEvent, GuardMode, GuardState } from './types';

export const GUARD_SPEED: Record<GuardMode, number> = {
  patrol: 1.45,
  return: 1.6,
  suspicious: 0,
  investigate: 2.1,
  search: 1.8,
  alert: 3.35,
  stunned: 0,
};

export const STUN_TIME = 28;
const TURN_SPEED = 4.2;
const SEARCH_TIME = 9;
/** Temps de réaction d'un garde qui vient de donner l'alerte. */
export const REACTION = 0.5;

export interface GuardContext {
  grid: Grid;
  rng: Rng;
  dt: number;
  playerPos: Vec2;
  /** Multiplicateur appliqué pendant une alarme. */
  alarm: boolean;
  emit: (e: GameEvent) => void;
}

const center = (c: readonly [number, number]): Vec2 => ({ x: c[0] + 0.5, y: c[1] + 0.5 });

export function createGuard(id: number, def: GuardDef): GuardState {
  const patrol = def.patrol.map(center);
  const first = patrol[0] ?? { x: 1.5, y: 1.5 };
  const second = patrol[1] ?? first;
  return {
    id,
    pos: { ...first },
    facing: angleOf(sub(second, first)),
    mode: 'patrol',
    suspicion: 0,
    seesPlayer: false,
    patrol,
    patrolIndex: patrol.length > 1 ? 1 : 0,
    wait: def.wait ?? 0.8,
    waitLeft: 0,
    lookAround: def.lookAround ?? false,
    path: [],
    target: null,
    lastKnown: null,
    timer: 0,
    stepAcc: 0,
    alertTime: 0,
  };
}

export function guardCone(g: GuardState): ViewCone {
  const v = g.mode === 'alert' || g.mode === 'search' ? GUARD_ALERT_VIEW : GUARD_VIEW;
  return { pos: g.pos, facing: g.facing, halfAngle: v.halfAngle, range: v.range };
}

export function setGuardTarget(g: GuardState, grid: Grid, target: Vec2): boolean {
  const p = findPath(grid, Math.floor(g.pos.x), Math.floor(g.pos.y), Math.floor(target.x), Math.floor(target.y));
  if (!p) {
    g.path = [];
    g.target = null;
    return false;
  }
  g.path = p.map(([x, y]) => ({ x: x + 0.5, y: y + 0.5 }));
  if (g.path.length > 0) g.path[g.path.length - 1] = { x: target.x, y: target.y };
  g.target = { x: target.x, y: target.y };
  return true;
}

/** Avance le long du chemin. Renvoie vrai quand la destination est atteinte. */
function followPath(g: GuardState, speed: number, dt: number): boolean {
  let budget = speed * dt;
  while (budget > 0 && g.path.length > 0) {
    const next = g.path[0] as Vec2;
    const d = dist(g.pos, next);
    if (d > 1e-4) g.facing = turnTowards(g.facing, angleOf(sub(next, g.pos)), TURN_SPEED * dt * 1.6);
    if (d <= budget) {
      g.pos = { x: next.x, y: next.y };
      g.path.shift();
      budget -= d;
    } else {
      g.pos = { x: g.pos.x + ((next.x - g.pos.x) / d) * budget, y: g.pos.y + ((next.y - g.pos.y) / d) * budget };
      g.stepAcc += budget;
      budget = 0;
    }
  }
  return g.path.length === 0;
}

function enter(g: GuardState, mode: GuardMode, ctx: GuardContext): void {
  g.mode = mode;
  g.timer = 0;
  g.path = [];
  g.target = null;
  if (mode === 'search') {
    g.timer = SEARCH_TIME;
    g.suspicion = Math.min(g.suspicion, 0.7);
  }
  if (mode === 'return') {
    const home = g.patrol[g.patrolIndex] ?? g.pos;
    setGuardTarget(g, ctx.grid, home);
  }
}

/** Le garde perçoit un bruit à `pos`. */
export function guardHearNoise(g: GuardState, pos: Vec2, fromPlayer: boolean, ctx: GuardContext): void {
  if (g.mode === 'stunned') return;
  if (g.mode === 'alert') {
    if (fromPlayer) {
      g.lastKnown = { ...pos };
      setGuardTarget(g, ctx.grid, pos);
    }
    return;
  }
  const wasCalm = g.mode === 'patrol' || g.mode === 'return';
  enter(g, 'investigate', ctx);
  g.suspicion = Math.max(g.suspicion, 0.42);
  g.lastKnown = { ...pos };
  setGuardTarget(g, ctx.grid, pos);
  if (wasCalm) ctx.emit({ type: 'suspicious', pos: { ...g.pos } });
}

/** Alerte déclenchée par une caméra ou un collègue. */
export function guardCallToAlert(g: GuardState, pos: Vec2, ctx: GuardContext): void {
  if (g.mode === 'stunned') return;
  enter(g, 'alert', ctx);
  g.suspicion = 1;
  g.lastKnown = { ...pos };
  setGuardTarget(g, ctx.grid, pos);
}

export function stunGuard(g: GuardState): void {
  g.mode = 'stunned';
  g.timer = STUN_TIME;
  g.suspicion = 0;
  g.path = [];
  g.target = null;
  g.seesPlayer = false;
}

/**
 * Un pas d'IA. `rate` = vitesse de remplissage de la jauge si le joueur est vu
 * (calculée par le jeu, 0 sinon).
 */
export function updateGuard(g: GuardState, sees: boolean, rate: number, ctx: GuardContext): void {
  const dt = ctx.dt;
  if (g.mode === 'stunned') {
    g.timer -= dt;
    if (g.timer <= 0) {
      g.lastKnown = { ...g.pos };
      g.suspicion = 0.5;
      enter(g, 'search', ctx);
    }
    return;
  }
  g.seesPlayer = sees;
  if (sees) {
    g.suspicion = clamp(g.suspicion + rate * dt * (ctx.alarm ? 1.4 : 1), 0, 1);
    g.lastKnown = { ...ctx.playerPos };
  } else if (g.mode !== 'alert') {
    const decay = g.mode === 'patrol' || g.mode === 'return' ? 0.22 : 0.09;
    g.suspicion = clamp(g.suspicion - decay * dt, 0, 1);
  }

  if (g.suspicion >= 1 && g.mode !== 'alert') {
    enter(g, 'alert', ctx);
    ctx.emit({ type: 'alert', pos: { ...g.pos } });
  } else if (sees && (g.mode === 'patrol' || g.mode === 'return') && g.suspicion >= 0.22) {
    enter(g, 'suspicious', ctx);
    ctx.emit({ type: 'suspicious', pos: { ...g.pos } });
  }

  g.alertTime = g.mode === 'alert' ? g.alertTime + dt : 0;
  const speed = GUARD_SPEED[g.mode] * (ctx.alarm ? 1.12 : 1) * (g.mode === 'alert' && g.alertTime < REACTION ? 0.2 : 1);
  switch (g.mode) {
    case 'patrol':
      patrolStep(g, speed, ctx);
      break;
    case 'suspicious': {
      if (g.lastKnown) g.facing = turnTowards(g.facing, angleOf(sub(g.lastKnown, g.pos)), TURN_SPEED * dt);
      g.timer += dt;
      if (g.suspicion >= 0.5 && g.lastKnown) {
        enter(g, 'investigate', ctx);
        setGuardTarget(g, ctx.grid, g.lastKnown);
      } else if (g.suspicion <= 0.02 && g.timer > 1) enter(g, 'return', ctx);
      break;
    }
    case 'investigate': {
      if (sees && g.lastKnown && (!g.target || dist(g.target, g.lastKnown) > 1.2)) setGuardTarget(g, ctx.grid, g.lastKnown);
      const arrived = followPath(g, speed, dt);
      if (arrived) {
        g.timer += dt;
        g.facing += dt * 1.6 * Math.sin(g.timer * 1.3);
        if (g.timer > 3.2) enter(g, g.suspicion > 0.3 ? 'search' : 'return', ctx);
      }
      break;
    }
    case 'alert': {
      if (sees) {
        g.timer += dt;
        if (!g.target || dist(g.target, ctx.playerPos) > 0.8 || g.timer > 0.35) {
          g.timer = 0;
          if (!setGuardTarget(g, ctx.grid, ctx.playerPos)) g.path = [{ ...ctx.playerPos }];
        }
      } else if (!g.target && g.lastKnown) setGuardTarget(g, ctx.grid, g.lastKnown);
      const arrived = followPath(g, speed, dt);
      if (arrived && !sees) {
        g.suspicion = 0.75;
        enter(g, 'search', ctx);
      }
      break;
    }
    case 'search':
      searchStep(g, speed, ctx);
      break;
    case 'return': {
      if (!g.target) enter(g, 'return', ctx);
      if (followPath(g, speed, dt)) {
        g.mode = 'patrol';
        g.waitLeft = g.wait;
      }
      break;
    }
  }
}

function patrolStep(g: GuardState, speed: number, ctx: GuardContext): void {
  const dt = ctx.dt;
  if (g.patrol.length <= 1) {
    // Sentinelle : regarde alentour.
    g.timer += dt;
    if (g.lookAround) g.facing += Math.sin(g.timer * 0.7) * dt * 0.9;
    return;
  }
  if (g.waitLeft > 0) {
    g.waitLeft -= dt;
    if (g.lookAround) g.facing += Math.sin(g.waitLeft * 2.4) * dt * 1.8;
    return;
  }
  const goal = g.patrol[g.patrolIndex] as Vec2;
  if (!g.target || dist(g.target, goal) > 0.01) setGuardTarget(g, ctx.grid, goal);
  if (followPath(g, speed, dt)) {
    g.waitLeft = g.wait;
    g.patrolIndex = (g.patrolIndex + 1) % g.patrol.length;
    g.target = null;
  }
}

function searchStep(g: GuardState, speed: number, ctx: GuardContext): void {
  const dt = ctx.dt;
  g.timer -= dt;
  if (g.timer <= 0) {
    g.suspicion = Math.min(g.suspicion, 0.25);
    enter(g, 'return', ctx);
    return;
  }
  if (g.waitLeft > 0) {
    g.waitLeft -= dt;
    g.facing += dt * 2.2;
    return;
  }
  if (g.path.length === 0) {
    const origin = g.lastKnown ?? g.pos;
    for (let tries = 0; tries < 8; tries++) {
      const tx = Math.floor(origin.x + ctx.rng.range(-3.5, 3.5));
      const ty = Math.floor(origin.y + ctx.rng.range(-3.5, 3.5));
      if (!ctx.grid.solid(tx, ty) && setGuardTarget(g, ctx.grid, { x: tx + 0.5, y: ty + 0.5 })) break;
    }
    g.waitLeft = 0.9;
    return;
  }
  followPath(g, speed, dt);
}
