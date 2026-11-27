import { len, type Vec2 } from '../core/math';
import { idleInput, type SimInput } from '../sim/types';

/** Seuils du joystick : léger = discrétion, poussé à fond = course. */
export const RUN_THRESHOLD = 0.92;

const MOVE_KEYS: Record<string, Vec2> = {
  KeyW: { x: 0, y: -1 },
  ArrowUp: { x: 0, y: -1 },
  KeyS: { x: 0, y: 1 },
  ArrowDown: { x: 0, y: 1 },
  KeyA: { x: -1, y: 0 },
  ArrowLeft: { x: -1, y: 0 },
  KeyD: { x: 1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
};

/** Combine clavier, souris et tactile en une `SimInput` (layout physique : ZQSD = WASD). */
export class InputState {
  readonly keys = new Set<string>();
  joystick: Vec2 = { x: 0, y: 0 };
  interactButton = false;
  sneakToggle = false;
  private throwQueued: Vec2 | null = null;
  private smokeQueued = false;
  /** Position monde du curseur (souris) si elle a bougé récemment. */
  cursor: Vec2 | null = null;
  cursorTime = 0;
  /** Mode visée tactile : le prochain tap désigne la cible du caillou. */
  aiming = false;
  lastDevice: 'keyboard' | 'touch' = 'keyboard';

  keyDown(code: string): void {
    this.keys.add(code);
    this.lastDevice = 'keyboard';
    if (code === 'KeyC' || code === 'ControlLeft') this.sneakToggle = !this.sneakToggle;
    if (code === 'KeyR') this.smokeQueued = true;
  }

  keyUp(code: string): void {
    this.keys.delete(code);
  }

  clear(): void {
    this.keys.clear();
    this.joystick = { x: 0, y: 0 };
    this.interactButton = false;
    this.throwQueued = null;
    this.smokeQueued = false;
    this.aiming = false;
  }

  queueThrow(at: Vec2): void {
    this.throwQueued = { ...at };
    this.aiming = false;
  }

  queueSmoke(): void {
    this.smokeQueued = true;
  }

  /** Direction vers laquelle lancer quand on n'a pas de cible explicite. */
  fallbackThrow(from: Vec2, facing: number, now: number): Vec2 {
    if (this.cursor && now - this.cursorTime < 4000) return this.cursor;
    return { x: from.x + Math.cos(facing) * 5, y: from.y + Math.sin(facing) * 5 };
  }

  /** Construit l'entrée d'un pas de simulation et consomme les actions ponctuelles. */
  sample(): SimInput {
    const input = idleInput();
    let mx = 0;
    let my = 0;
    for (const [code, d] of Object.entries(MOVE_KEYS)) {
      if (this.keys.has(code)) {
        mx += d.x;
        my += d.y;
      }
    }
    const kl = Math.hypot(mx, my);
    if (kl > 0) {
      input.move = { x: mx / kl, y: my / kl };
      input.run = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
      input.sneak = this.sneakToggle && !input.run;
    } else if (len(this.joystick) > 0.08) {
      const m = Math.min(1, len(this.joystick));
      input.move = { x: this.joystick.x, y: this.joystick.y };
      if (m > 1) input.move = { x: this.joystick.x / m, y: this.joystick.y / m };
      input.run = m >= RUN_THRESHOLD;
    }
    input.interact = this.interactButton || this.keys.has('KeyE') || this.keys.has('Space');
    input.throwAt = this.throwQueued;
    input.smoke = this.smokeQueued;
    this.throwQueued = null;
    this.smokeQueued = false;
    return input;
  }
}
