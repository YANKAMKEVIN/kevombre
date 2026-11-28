import { dist, type Vec2 } from '../core/math';
import { Rng } from '../core/rng';
import type { ParsedLevel } from '../world/level';
import { Tile, type Grid } from '../world/tiles';
import { cameraCone, createCamera, updateCamera } from './camera';
import { raycast } from './geometry';
import {
  createGuard,
  guardCallToAlert,
  guardCone,
  guardHearNoise,
  REACTION,
  stunGuard,
  updateGuard,
  type GuardContext,
} from './guard';
import { LightMap } from './light';
import { canSee, detectionRate, hears } from './perception';
import { createPlayer, movePlayer } from './player';
import type {
  CameraState,
  GameEvent,
  GameStatus,
  GuardState,
  LampState,
  Loot,
  Noise,
  Pebble,
  PlayerState,
  SimInput,
  SmokeCloud,
  SwitchState,
} from './types';
import { findInteraction, type Interaction } from './interact';

export const PEBBLE_RANGE = 6;
export const PEBBLE_NOISE = 6.5;
export const SMOKE_RADIUS = 2.3;
export const SMOKE_TTL = 7;
export const CATCH_DIST = 0.62;
export const ALARM_TIME = 22;

export interface GameStats {
  time: number;
  alarms: number;
  takedowns: number;
  pebbles: number;
  smokes: number;
}

const center = (c: readonly [number, number]): Vec2 => ({ x: c[0] + 0.5, y: c[1] + 0.5 });

export class Game {
  readonly grid: Grid;
  readonly rng: Rng;
  readonly player: PlayerState;
  readonly guards: GuardState[];
  readonly cameras: CameraState[];
  readonly lamps: LampState[];
  readonly switches: SwitchState[];
  readonly loot: Loot[];
  readonly light: LightMap;
  pebbles: Pebble[] = [];
  smokes: SmokeCloud[] = [];
  noises: Noise[] = [];
  events: GameEvent[] = [];
  gadgets: { pebbles: number; smoke: number };
  status: GameStatus = 'playing';
  alarmTimer = 0;
  stats: GameStats = { time: 0, alarms: 0, takedowns: 0, pebbles: 0, smokes: 0 };
  /** Incrémenté quand l'éclairage ou la grille change (le rendu re-cuit ses calques). */
  lightVersion = 0;
  gridVersion = 0;
  interaction: Interaction | null = null;
  actionTarget: string | null = null;

  constructor(
    readonly level: ParsedLevel,
    seed = 1,
  ) {
    this.grid = level.grid.clone();
    this.rng = new Rng(seed);
    this.player = createPlayer(center(level.start));
    this.guards = level.def.guards.map((g, i) => createGuard(i, g));
    // Légère désynchronisation des rondes selon la graine : chaque partie diffère un peu.
    for (const g of this.guards) g.waitLeft = this.rng.range(0, 1.2);
    this.cameras = (level.def.cameras ?? []).map((c, i) => createCamera(i, c));
    this.lamps = level.lamps.map((l) => ({ cell: l.cell, pos: center(l.cell), group: l.group, radius: l.radius, on: true }));
    this.switches = (level.def.switches ?? []).map((s) => ({ cell: s.at, pos: center(s.at), group: s.group }));
    this.loot = level.loot.map((c) => ({ cell: c, pos: center(c), taken: false, isTarget: false }));
    if (level.target) this.loot.push({ cell: level.target, pos: center(level.target), taken: false, isTarget: true });
    this.gadgets = { ...level.def.gadgets };
    this.light = new LightMap(this.grid);
    this.light.rebuild(this.lamps);
  }

  get alarm(): boolean {
    return this.alarmTimer > 0;
  }
  get lootTaken(): number {
    return this.loot.filter((l) => !l.isTarget && l.taken).length;
  }
  get lootTotal(): number {
    return this.loot.filter((l) => !l.isTarget).length;
  }
  get hasTarget(): boolean {
    return this.loot.every((l) => !l.isTarget || l.taken);
  }
  /** Niveau de danger global 0..1 (pour la musique et le HUD). */
  get danger(): number {
    let d = 0;
    for (const g of this.guards) d = Math.max(d, g.mode === 'alert' ? 1 : g.suspicion);
    for (const c of this.cameras) d = Math.max(d, c.suspicion);
    return d;
  }

  private emit = (e: GameEvent): void => {
    this.events.push(e);
  };

  drainEvents(): GameEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  step(input: SimInput, dt: number): void {
    if (this.status !== 'playing') return;
    this.stats.time += dt;
    this.noises.length = 0;
    if (this.alarmTimer > 0) this.alarmTimer = Math.max(0, this.alarmTimer - dt);

    this.updateInteraction(input, dt);
    const frozen = this.player.actionProgress > 0 && this.actionTarget !== null && this.actionTarget.startsWith('lock');
    const res = movePlayer(this.player, this.grid, input, dt, frozen);
    if (res.stepped) this.emit({ type: 'step', pos: { ...this.player.pos }, value: res.noise });
    if (res.noise > 0) this.noises.push({ pos: { ...this.player.pos }, radius: res.noise, fromPlayer: true });

    this.handleGadgets(input, dt);
    this.collectLoot();
    this.updateGuards(dt);
    this.updateCameras(dt);
    this.checkEnd();
  }

  private updateInteraction(input: SimInput, dt: number): void {
    this.interaction = findInteraction(this);
    const it = this.interaction;
    if (!it || !input.interact) {
      this.player.actionProgress = 0;
      this.player.actionLabel = it ? it.label : null;
      this.actionTarget = null;
      return;
    }
    if (this.actionTarget !== it.key) {
      this.actionTarget = it.key;
      this.player.actionProgress = 0;
    }
    this.player.actionLabel = it.label;
    this.player.actionProgress += dt / it.duration;
    if (this.player.actionProgress >= 1) {
      this.player.actionProgress = 0;
      this.actionTarget = null;
      this.perform(it);
    }
  }

  private perform(it: Interaction): void {
    if (it.kind === 'lock') {
      this.grid.set(it.cell[0], it.cell[1], Tile.Door);
      this.gridVersion++;
      this.light.rebuild(this.lamps);
      this.lightVersion++;
      this.emit({ type: 'unlock', pos: center(it.cell) });
      this.noises.push({ pos: center(it.cell), radius: 1.2, fromPlayer: true });
    } else if (it.kind === 'switch') {
      const group = it.group;
      const nowOn = !this.lamps.find((l) => l.group === group)?.on;
      for (const l of this.lamps) if (l.group === group) l.on = nowOn;
      this.light.rebuild(this.lamps);
      this.lightVersion++;
      this.emit({ type: 'switch', pos: center(it.cell), value: nowOn ? 1 : 0 });
    } else if (it.kind === 'takedown') {
      const g = this.guards[it.guard];
      if (g) {
        stunGuard(g);
        this.stats.takedowns++;
        this.emit({ type: 'takedown', pos: { ...g.pos } });
      }
    }
  }

  /** Point d'impact d'un caillou lancé vers `to` (portée et murs pris en compte). */
  pebbleLanding(to: Vec2): Vec2 {
    const p = this.player.pos;
    const dx = to.x - p.x;
    const dy = to.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.01) return { ...p };
    const want = Math.min(d, PEBBLE_RANGE);
    const hit = raycast(this.grid, p.x, p.y, dx / d, dy / d, want);
    const l = Math.max(0, hit < want ? hit - 0.35 : want);
    return { x: p.x + (dx / d) * l, y: p.y + (dy / d) * l };
  }

  private handleGadgets(input: SimInput, dt: number): void {
    if (input.throwAt && this.gadgets.pebbles > 0) {
      const to = this.pebbleLanding(input.throwAt);
      const d = dist(this.player.pos, to);
      this.pebbles.push({ from: { ...this.player.pos }, to, t: 0, duration: Math.max(0.18, d / 9) });
      this.gadgets.pebbles--;
      this.stats.pebbles++;
      this.emit({ type: 'pebble-throw', pos: { ...this.player.pos } });
    }
    if (input.smoke && this.gadgets.smoke > 0) {
      this.smokes.push({ pos: { ...this.player.pos }, radius: SMOKE_RADIUS, ttl: SMOKE_TTL, maxTtl: SMOKE_TTL });
      this.gadgets.smoke--;
      this.stats.smokes++;
      this.emit({ type: 'smoke', pos: { ...this.player.pos } });
    }
    for (const pb of this.pebbles) {
      pb.t += dt;
      if (pb.t >= pb.duration) {
        this.noises.push({ pos: { ...pb.to }, radius: PEBBLE_NOISE, fromPlayer: false });
        this.emit({ type: 'pebble-land', pos: { ...pb.to } });
      }
    }
    this.pebbles = this.pebbles.filter((pb) => pb.t < pb.duration);
    for (const s of this.smokes) s.ttl -= dt;
    this.smokes = this.smokes.filter((s) => s.ttl > 0);
  }

  private collectLoot(): void {
    for (const l of this.loot) {
      if (l.taken || dist(l.pos, this.player.pos) > 0.6) continue;
      l.taken = true;
      this.emit({ type: l.isTarget ? 'target' : 'loot', pos: { ...l.pos } });
    }
  }

  private raiseAlarm(at: Vec2): void {
    if (this.alarmTimer <= 0) {
      this.stats.alarms++;
      this.emit({ type: 'alarm', pos: { ...at } });
    }
    this.alarmTimer = ALARM_TIME;
  }

  /** Contexte d'IA réutilisé à chaque pas (pas d'allocation dans la boucle chaude). */
  private readonly ctx: GuardContext = {
    grid: null as unknown as Grid,
    rng: null as unknown as Rng,
    dt: 0,
    playerPos: { x: 0, y: 0 },
    alarm: false,
    emit: this.emit,
  };

  private guardContext(dt: number): GuardContext {
    const c = this.ctx;
    c.grid = this.grid;
    c.rng = this.rng;
    c.dt = dt;
    c.playerPos = this.player.pos;
    c.alarm = this.alarm;
    return c;
  }

  private updateGuards(dt: number): void {
    const ctx = this.guardContext(dt);
    const p = this.player;
    for (const g of this.guards) {
      if (g.mode === 'stunned') {
        updateGuard(g, false, 0, ctx);
        continue;
      }
      for (const n of this.noises) {
        if (hears(this.grid, n.pos, n.radius, g.pos)) guardHearNoise(g, n.pos, n.fromPlayer, ctx);
      }
      const cone = guardCone(g);
      // Un voleur discret peut s'approcher dans le dos d'un garde sans être senti.
      const sees = canSee(this.grid, this.smokes, cone, p.pos, p.mode !== 'sneak');
      const rate = sees ? detectionRate(this.light.at(p.pos), dist(g.pos, p.pos), cone.range, p.mode, p.moving) : 0;
      const before = g.mode;
      updateGuard(g, sees, rate, ctx);
      if (g.mode === 'alert' && before !== 'alert') {
        this.raiseAlarm(g.pos);
        // Le garde appelle ses collègues proches.
        for (const o of this.guards) {
          if (o !== g && o.mode !== 'alert' && dist(o.pos, g.pos) < 7) guardHearNoise(o, p.pos, true, ctx);
        }
      }
    }
  }

  private updateCameras(dt: number): void {
    const p = this.player;
    const ctx = this.guardContext(dt);
    for (const c of this.cameras) {
      const cone = cameraCone(c);
      const sees = c.cooldown <= 0 && canSee(this.grid, this.smokes, cone, p.pos, false);
      const rate = sees ? detectionRate(this.light.at(p.pos), dist(c.pos, p.pos), c.range, p.mode, p.moving) : 0;
      if (updateCamera(c, sees, rate, dt)) {
        this.raiseAlarm(c.pos);
        this.emit({ type: 'alert', pos: { ...c.pos } });
        const near = [...this.guards]
          .filter((g) => g.mode !== 'stunned')
          .sort((a, b) => dist(a.pos, p.pos) - dist(b.pos, p.pos))
          .slice(0, 2);
        for (const g of near) guardCallToAlert(g, p.pos, ctx);
      }
    }
  }

  private checkEnd(): void {
    const p = this.player;
    for (const g of this.guards) {
      if (g.mode === 'alert' && g.alertTime >= REACTION && dist(g.pos, p.pos) < CATCH_DIST) {
        this.status = 'caught';
        this.emit({ type: 'caught', pos: { ...p.pos } });
        return;
      }
    }
    const t = this.grid.get(Math.floor(p.pos.x), Math.floor(p.pos.y));
    if (t === Tile.Exit && this.hasTarget) {
      this.status = 'escaped';
      this.emit({ type: 'escaped', pos: { ...p.pos } });
    }
  }
}
