import type { Game } from './game';
import type { SimInput } from './types';

/**
 * Rejeu déterministe : la simulation ne dépend que de la graine et de la suite
 * des entrées. On enregistre donc les entrées (compressées par plages identiques)
 * et on vérifie par une empreinte de l'état que le rejeu retombe exactement au
 * même endroit.
 */
export interface ReplayRun {
  /** Entrée répétée `n` pas de suite. */
  n: number;
  input: SimInput;
}

export interface Replay {
  v: 1;
  level: string;
  seed: number;
  dt: number;
  runs: ReplayRun[];
  /** Empreinte de l'état final (facultative) : permet de vérifier qu'un rejeu importé est fidèle. */
  hash?: string;
  /** Issue de la partie enregistrée (facultative, informative). */
  outcome?: 'escaped' | 'caught';
}

const sameInput = (a: SimInput, b: SimInput): boolean =>
  a.move.x === b.move.x &&
  a.move.y === b.move.y &&
  a.run === b.run &&
  a.sneak === b.sneak &&
  a.interact === b.interact &&
  a.smoke === b.smoke &&
  (a.throwAt === b.throwAt ||
    (a.throwAt !== null && b.throwAt !== null && a.throwAt.x === b.throwAt.x && a.throwAt.y === b.throwAt.y));

const copyInput = (i: SimInput): SimInput => ({
  move: { x: i.move.x, y: i.move.y },
  run: i.run,
  sneak: i.sneak,
  interact: i.interact,
  throwAt: i.throwAt ? { x: i.throwAt.x, y: i.throwAt.y } : null,
  smoke: i.smoke,
});

export class ReplayRecorder {
  readonly replay: Replay;
  constructor(level: string, seed: number, dt: number) {
    this.replay = { v: 1, level, seed, dt, runs: [] };
  }
  push(input: SimInput): void {
    const last = this.replay.runs[this.replay.runs.length - 1];
    if (last && sameInput(last.input, input)) last.n++;
    else this.replay.runs.push({ n: 1, input: copyInput(input) });
  }
  get steps(): number {
    let s = 0;
    for (const r of this.replay.runs) s += r.n;
    return s;
  }
}

/** Lecture pas à pas d'un rejeu (pour le regarder en direct dans le jeu). */
export class ReplayPlayer {
  private run = 0;
  private k = 0;
  constructor(readonly replay: Replay) {}

  /** Entrée du pas suivant, ou `null` quand le rejeu est épuisé. */
  next(): SimInput | null {
    const runs = this.replay.runs;
    while (this.run < runs.length && this.k >= runs[this.run]!.n) {
      this.run++;
      this.k = 0;
    }
    if (this.run >= runs.length) return null;
    this.k++;
    return runs[this.run]!.input;
  }

  get done(): boolean {
    const runs = this.replay.runs;
    return this.run >= runs.length || (this.run === runs.length - 1 && this.k >= runs[this.run]!.n);
  }
}

/** Texte du fichier exporté : le rejeu, plus l'empreinte et l'issue de la partie. */
export function serializeReplay(replay: Replay, game: Game): string {
  const outcome = game.status === 'escaped' || game.status === 'caught' ? game.status : undefined;
  return JSON.stringify({ ...replay, hash: stateHash(game), ...(outcome ? { outcome } : {}) });
}

/** Taille maximale d'un fichier de rejeu accepté (une partie d'une heure tient en bien moins). */
export const MAX_REPLAY_BYTES = 2_000_000;
/** Durée maximale rejouée (en pas) : un fichier fabriqué ne doit pas bloquer le jeu. */
export const MAX_REPLAY_STEPS = 60 * 60 * 60;

/** Rejoue les entrées sur une partie neuve (même niveau, même graine). */
export function playReplay(game: Game, replay: Replay): void {
  for (const r of replay.runs) {
    for (let k = 0; k < r.n; k++) {
      if (game.status !== 'playing') return;
      game.step(r.input, replay.dt);
    }
  }
}

/** Valide la forme d'un rejeu chargé depuis du JSON (rejette tout ce qui est douteux). */
export function parseReplay(text: string): Replay | null {
  if (text.length > MAX_REPLAY_BYTES) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (r.v !== 1 || typeof r.level !== 'string' || !Number.isInteger(r.seed) || typeof r.dt !== 'number' || !(r.dt > 0))
    return null;
  if (!Array.isArray(r.runs) || r.runs.length === 0) return null;
  if (r.hash !== undefined && (typeof r.hash !== 'string' || !/^[0-9a-f]{8}$/.test(r.hash))) return null;
  if (r.outcome !== undefined && r.outcome !== 'escaped' && r.outcome !== 'caught') return null;
  let steps = 0;
  const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
  for (const run of r.runs as unknown[]) {
    if (!run || typeof run !== 'object') return null;
    const { n, input } = run as { n: unknown; input: unknown };
    if (!Number.isInteger(n) || (n as number) < 1 || !input || typeof input !== 'object') return null;
    steps += n as number;
    if (steps > MAX_REPLAY_STEPS) return null;
    const i = input as Record<string, unknown>;
    const mv = i.move as Record<string, unknown> | undefined;
    if (!mv || !num(mv.x) || !num(mv.y)) return null;
    for (const k of ['run', 'sneak', 'interact', 'smoke']) if (typeof i[k] !== 'boolean') return null;
    const t = i.throwAt as Record<string, unknown> | null;
    if (t !== null && (!t || !num(t.x) || !num(t.y))) return null;
  }
  return raw as Replay;
}

/** Empreinte FNV-1a de l'état observable de la simulation (positions, modes, jauges, butin…). */
export function stateHash(game: Game): string {
  let h = 0x811c9dc5;
  const mix = (n: number): void => {
    // Arrondi à 1e-6 : insensible au bruit d'affichage, sensible à toute divergence réelle.
    const v = Math.round(n * 1e6);
    h ^= v & 0xffff;
    h = Math.imul(h, 0x01000193);
    h ^= (v / 65536) & 0xffff;
    h = Math.imul(h, 0x01000193);
  };
  const p = game.player;
  mix(p.pos.x);
  mix(p.pos.y);
  mix(p.facing);
  for (const g of game.guards) {
    mix(g.pos.x);
    mix(g.pos.y);
    mix(g.facing);
    mix(g.suspicion);
    mix(g.mode.length * 31 + g.mode.charCodeAt(0));
  }
  for (const c of game.cameras) {
    mix(c.facing);
    mix(c.suspicion);
  }
  for (const l of game.loot) mix(l.taken ? 1 : 0);
  for (const l of game.lamps) mix(l.on ? 1 : 0);
  mix(game.stats.time);
  mix(game.stats.alarms);
  mix(game.gadgets.pebbles);
  mix(game.gadgets.smoke);
  mix(game.gridVersion);
  return (h >>> 0).toString(16).padStart(8, '0');
}
