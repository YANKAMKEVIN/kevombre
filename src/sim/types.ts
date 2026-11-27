import type { Vec2 } from '../core/math';
import type { Cell } from '../world/types';

export type MoveMode = 'sneak' | 'walk' | 'run';

/** Intentions du joueur pour un pas de simulation (clavier, tactile ou bot). */
export interface SimInput {
  /** Direction souhaitée, norme 0..1 (le joystick module la vitesse). */
  move: Vec2;
  run: boolean;
  sneak: boolean;
  /** Maintenu : crocheter, actionner, assommer. */
  interact: boolean;
  /** Cible du caillou (front montant), ou null. */
  throwAt: Vec2 | null;
  /** Fumigène (front montant). */
  smoke: boolean;
}

export const idleInput = (): SimInput => ({
  move: { x: 0, y: 0 },
  run: false,
  sneak: false,
  interact: false,
  throwAt: null,
  smoke: false,
});

export interface PlayerState {
  pos: Vec2;
  facing: number;
  mode: MoveMode;
  moving: boolean;
  speed: number;
  /** Progression (0..1) de l'action maintenue en cours. */
  actionProgress: number;
  actionLabel: string | null;
  stepAcc: number;
}

export type GuardMode = 'patrol' | 'suspicious' | 'investigate' | 'alert' | 'search' | 'return' | 'stunned';

export interface GuardState {
  id: number;
  pos: Vec2;
  facing: number;
  mode: GuardMode;
  /** Jauge de soupçon 0..1. */
  suspicion: number;
  seesPlayer: boolean;
  patrol: Vec2[];
  patrolIndex: number;
  wait: number;
  waitLeft: number;
  lookAround: boolean;
  path: Vec2[];
  target: Vec2 | null;
  lastKnown: Vec2 | null;
  timer: number;
  stepAcc: number;
  /** Temps passé en alerte (réaction avant de pouvoir attraper). */
  alertTime: number;
}

export interface CameraState {
  id: number;
  pos: Vec2;
  base: number;
  sweep: number;
  period: number;
  range: number;
  facing: number;
  phase: number;
  suspicion: number;
  seesPlayer: boolean;
  /** Temps restant de « gel » après une alerte. */
  cooldown: number;
}

export interface LampState {
  cell: Cell;
  pos: Vec2;
  group: number;
  radius: number;
  on: boolean;
}

export interface SwitchState {
  cell: Cell;
  pos: Vec2;
  group: number;
}

export interface Pebble {
  from: Vec2;
  to: Vec2;
  t: number;
  duration: number;
}

export interface SmokeCloud {
  pos: Vec2;
  radius: number;
  ttl: number;
  maxTtl: number;
}

export interface Loot {
  cell: Cell;
  pos: Vec2;
  taken: boolean;
  isTarget: boolean;
}

export type GameEventType =
  | 'step'
  | 'loot'
  | 'target'
  | 'suspicious'
  | 'alert'
  | 'alarm'
  | 'caught'
  | 'pebble-land'
  | 'pebble-throw'
  | 'smoke'
  | 'unlock'
  | 'switch'
  | 'takedown'
  | 'escaped'
  | 'lost';

export interface GameEvent {
  type: GameEventType;
  pos: Vec2;
  /** Intensité éventuelle (bruit d'un pas…). */
  value?: number;
}

export interface Noise {
  pos: Vec2;
  radius: number;
  fromPlayer: boolean;
}

export type GameStatus = 'playing' | 'caught' | 'escaped';
