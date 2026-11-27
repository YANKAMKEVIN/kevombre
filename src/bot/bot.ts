import { dist, type Vec2 } from '../core/math';
import type { Game } from '../sim/game';
import { findPath } from '../sim/pathfinding';
import { idleInput, type SimInput } from '../sim/types';
import { surfaceNoise, Tile } from '../world/tiles';
import { STEP_NOISE } from '../sim/player';
import { BUCKET, dangerMap, windowMask } from './danger';
import { LOCKPICK_TIME } from '../sim/interact';

const BOT_SPEED = 1.75;

/**
 * Bot d'infiltration : il planifie un chemin A* qui évite les cases vues (ou bientôt
 * vues), attend dans l'ombre quand tout est bloqué, crochète les grilles et fuit si
 * un regard se pose sur lui. Il sert au test « partie complète » de bout en bout.
 */
export class InfiltrationBot {
  private replan = 0;
  private path: Array<[number, number]> = [];
  private danger: Uint16Array = new Uint16Array(0);
  private waiting = 0;
  private stuck = 0;
  private fleeing = false;
  private pathGoal = '';
  private readonly switchesDone = new Set<number>();
  private lastPos: Vec2;
  goalLabel = '';

  constructor(private readonly game: Game) {
    this.lastPos = { ...game.player.pos };
  }

  private goal(): [number, number] | null {
    const g = this.game;
    // D'abord éteindre les lumières commandées par un interrupteur.
    for (const sw of g.switches) {
      const on = g.lamps.some((l) => l.group === sw.group && l.on);
      if (on && !this.switchesDone.has(sw.group)) {
        this.goalLabel = 'interrupteur';
        return [sw.cell[0], sw.cell[1]];
      }
    }
    const remaining = g.loot.filter((l) => !l.taken);
    const p = g.player.pos;
    if (remaining.length > 0) {
      const loot = remaining.filter((l) => !l.isTarget);
      const pool = loot.length > 0 ? loot : remaining;
      pool.sort((a, b) => dist(a.pos, p) - dist(b.pos, p));
      const best = pool[0];
      if (best) {
        this.goalLabel = best.isTarget ? 'cible' : 'butin';
        return [best.cell[0], best.cell[1]];
      }
    }
    this.goalLabel = 'sortie';
    const exit = g.level.exits[0];
    return exit ? [exit[0], exit[1]] : null;
  }

  private passable = (x: number, y: number): boolean => {
    const t = this.game.grid.get(x, y);
    return t !== Tile.Locked && this.game.grid.solid(x, y);
  };

  private plan(): void {
    const g = this.game;
    const W = g.grid.width;
    this.danger = dangerMap(g);
    const p = g.player.pos;
    const px = Math.floor(p.x);
    const py = Math.floor(p.y);
    const hereMask = this.danger[py * W + px] as number;
    const here = (hereMask & 0b11) !== 0;
    const goal = this.goal();
    if (!goal) return;
    const cost = (x: number, y: number, gAcc: number): number => {
      const mask = this.danger[y * W + x] as number;
      const b = Math.floor(gAcc / BOT_SPEED / BUCKET) + 1;
      if (mask & windowMask(b) && !(here && Math.abs(x - px) + Math.abs(y - py) <= 1)) return Infinity;
      const t = g.grid.get(x, y);
      let c = g.light.at({ x: x + 0.5, y: y + 0.5 }) * 1.2 + (mask ? 0.6 : 0);
      if (t === Tile.Gravel) c += 0.8;
      if (t === Tile.Locked) c += LOCKPICK_TIME * BOT_SPEED;
      return c;
    };
    this.fleeing = false;
    if (this.hunted() || here) {
      const esc = this.escapePath(px, py);
      if (esc && esc.length > 0) {
        this.fleeing = true;
        this.path = esc;
        this.pathGoal = 'flee';
        return;
      }
    }
    // Hystérésis : on garde l'itinéraire courant tant qu'il reste sûr et mène au même but.
    if (this.path.length > 0 && this.pathGoal === `${goal[0]},${goal[1]}` && this.pathStillSafe(cost, px, py)) return;
    let path = findPath(g.grid, px, py, goal[0], goal[1], cost, 8000, this.passable);
    this.pathGoal = `${goal[0]},${goal[1]}`;
    if (!path && hereMask !== 0) {
      // Bloqué et bientôt exposé : se mettre à l'abri.
      path = this.escapePath(px, py);
    }
    this.path = path ?? [];
  }

  private pathStillSafe(cost: (x: number, y: number, g: number) => number, px: number, py: number): boolean {
    let acc = 0;
    let lx = px;
    let ly = py;
    for (const [x, y] of this.path) {
      if (Math.abs(x - lx) > 1 || Math.abs(y - ly) > 1) return false;
      const c = cost(x, y, acc);
      if (!Number.isFinite(c)) return false;
      acc += Math.hypot(x - lx, y - ly) + c;
      lx = x;
      ly = y;
    }
    return true;
  }

  /** Un garde soupçonneux se dirige-t-il vers nous ? */
  private hunted(): boolean {
    const p = this.game.player.pos;
    return this.game.guards.some(
      (g) =>
        (g.mode === 'investigate' || g.mode === 'alert' || g.mode === 'suspicious' || g.mode === 'search') &&
        ((g.target && dist(g.target, p) < 3.5) || (g.lastKnown && dist(g.lastKnown, p) < 3.5) || dist(g.pos, p) < 3),
    );
  }

  /**
   * Fuite : Dijkstra local, on choisit la case non exposée qui maximise la distance
   * aux gardes menaçants pour un trajet court.
   */
  private escapePath(px: number, py: number): Array<[number, number]> | null {
    const danger = this.danger;
    const g = this.game;
    const W = g.grid.width;
    const threats = g.guards.filter((gu) => gu.mode !== 'stunned');
    let best: { x: number; y: number; score: number } | null = null;
    const R = 9;
    for (let y = py - R; y <= py + R; y++) {
      for (let x = px - R; x <= px + R; x++) {
        if (!g.grid.inBounds(x, y) || g.grid.solid(x, y) || (danger[y * W + x] as number) !== 0) continue;
        const c = { x: x + 0.5, y: y + 0.5 };
        let minG = 99;
        for (const t of threats) {
          minG = Math.min(minG, dist(c, t.pos));
          if (t.target) minG = Math.min(minG, dist(c, t.target) + 1);
        }
        const score = Math.min(minG, 7) * 1.4 - Math.hypot(x - px, y - py) * 0.5 - g.light.at(c) * 3;
        if (!best || score > best.score) best = { x, y, score };
      }
    }
    if (!best) return null;
    const cost = (x: number, y: number): number => {
      const c = { x: x + 0.5, y: y + 0.5 };
      if (threats.some((t) => dist(t.pos, c) < 1.3)) return Infinity;
      const m = danger[y * W + x] as number;
      return m & 0b111 ? 8 : m ? 1.5 : 0;
    };
    return findPath(g.grid, px, py, best.x, best.y, cost, 3000);
  }

  /** Fumigène quand un garde en alerte approche, caillou pour débloquer une attente. */
  private useGadgets(input: SimInput): void {
    const g = this.game;
    const p = g.player.pos;
    const chaser = g.guards.find((gu) => gu.mode === 'alert' && dist(gu.pos, p) < 4.5);
    if (chaser && g.gadgets.smoke > 0 && g.smokes.length === 0) {
      input.smoke = true;
      return;
    }
    if (this.waiting > 5 && g.gadgets.pebbles > 0 && g.pebbles.length === 0) {
      const lure = this.pickLure();
      if (lure) input.throwAt = lure;
      this.waiting = 0;
    }
  }

  private pickLure(): Vec2 | null {
    const g = this.game;
    const p = g.player.pos;
    const goal = this.goal();
    if (!goal) return null;
    const goalPos = { x: goal[0] + 0.5, y: goal[1] + 0.5 };
    const calm = g.guards.filter((gu) => gu.mode === 'patrol' || gu.mode === 'return');
    if (calm.length === 0) return null;
    calm.sort((a, b) => dist(a.pos, p) - dist(b.pos, p));
    const guard = calm[0];
    if (!guard || dist(guard.pos, p) > 10) return null;
    let best: { v: Vec2; s: number } | null = null;
    for (let k = 0; k < 40; k++) {
      const a = (k / 40) * Math.PI * 2;
      for (const r of [3.5, 5, 6]) {
        const want = { x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r };
        const land = g.pebbleLanding(want);
        if (dist(land, guard.pos) > 5.5) continue;
        // Le caillou doit éloigner le garde du bot, pas l'attirer vers lui.
        if (dist(land, p) < dist(guard.pos, p) + 1.5) continue;
        const s = dist(land, goalPos) + dist(land, p) * 0.5 - dist(land, guard.pos) * 0.3;
        if (!best || s > best.s) best = { v: want, s };
      }
    }
    return best ? best.v : null;
  }

  next(dt: number): SimInput {
    const g = this.game;
    const input = idleInput();
    this.replan -= dt;
    if (this.replan <= 0) {
      this.plan();
      this.replan = 0.12;
    }
    // Crochetage / interaction en cours.
    const it = g.interaction;
    if (it?.kind === 'switch' && this.goalLabel === 'interrupteur' && !this.switchesDone.has(it.group)) {
      const on = g.lamps.some((l) => l.group === it.group && l.on);
      if (on) {
        input.interact = true;
        return input;
      }
      this.switchesDone.add(it.group);
      this.replan = 0;
    }
    const nextCell = this.path[0];
    if (it?.kind === 'lock' && nextCell && it.cell[0] === nextCell[0] && it.cell[1] === nextCell[1]) {
      input.interact = true;
      return input;
    }
    this.useGadgets(input);
    if (!nextCell) {
      this.waiting += dt;
      return input;
    }
    this.waiting = 0;
    const p = g.player.pos;
    let target = { x: nextCell[0] + 0.5, y: nextCell[1] + 0.5 };
    if (dist(p, target) < 0.18 && this.path.length > 1) {
      this.path.shift();
      const n = this.path[0] as [number, number];
      target = { x: n[0] + 0.5, y: n[1] + 0.5 };
    } else if (dist(p, target) < 0.12) {
      this.path.shift();
    }
    const dx = target.x - p.x;
    const dy = target.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    input.move = { x: dx / d, y: dy / d };
    // Marche normale si aucun garde n'est à portée d'oreille, discrétion sinon.
    const surf = surfaceNoise(g.grid.get(Math.floor(p.x), Math.floor(p.y)));
    const hearing = STEP_NOISE.walk * surf + 2.5;
    const nearGuard = g.guards.some((gu) => gu.mode !== 'stunned' && dist(gu.pos, p) < Math.max(4.5, hearing));
    const exposed = ((this.danger[Math.floor(p.y) * g.grid.width + Math.floor(p.x)] as number) & 1) !== 0;
    input.sneak = nearGuard && !exposed && !this.fleeing;
    input.run = this.fleeing && g.guards.some((gu) => gu.mode === 'alert');

    if (dist(p, this.lastPos) < 0.002) this.stuck += dt;
    else this.stuck = 0;
    this.lastPos = { ...p };
    if (this.stuck > 1) {
      this.path = [];
      this.replan = 0;
      this.stuck = 0;
    }
    return input;
  }
}

export interface BotRunResult {
  status: Game['status'];
  time: number;
  alarms: number;
  loot: number;
  lootTotal: number;
}

/** Joue un niveau jusqu'au bout (ou jusqu'à `maxTime` secondes de jeu). */
export function runBot(game: Game, maxTime = 600, dt = 1 / 60): BotRunResult {
  const bot = new InfiltrationBot(game);
  while (game.status === 'playing' && game.stats.time < maxTime) {
    game.step(bot.next(dt), dt);
  }
  return {
    status: game.status,
    time: game.stats.time,
    alarms: game.stats.alarms,
    loot: game.lootTaken,
    lootTotal: game.lootTotal,
  };
}
