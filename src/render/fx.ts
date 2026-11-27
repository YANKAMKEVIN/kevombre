import type { GameEvent } from '../sim/types';

export interface Ripple {
  x: number;
  y: number;
  radius: number;
  t: number;
  dur: number;
  color: string;
}

export interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  dur: number;
  color: string;
}

/** Effets éphémères : ondes sonores, étincelles, secousse. */
export class Fx {
  ripples: Ripple[] = [];
  sparks: Spark[] = [];
  shake = 0;
  flash = 0;

  onEvent(e: GameEvent): void {
    switch (e.type) {
      case 'step':
        if ((e.value ?? 0) > 0) this.ripple(e.pos.x, e.pos.y, e.value ?? 1, 0.55, 'rgba(220,225,255,0.5)');
        break;
      case 'pebble-land':
        this.ripple(e.pos.x, e.pos.y, 6.5, 0.9, 'rgba(255,230,170,0.6)');
        this.burst(e.pos.x, e.pos.y, 6, '#cfc6b0');
        break;
      case 'loot':
        this.burst(e.pos.x, e.pos.y, 16, '#7fd6ff');
        break;
      case 'target':
        this.burst(e.pos.x, e.pos.y, 34, '#c9b6ff');
        this.flash = 0.35;
        break;
      case 'alert':
        this.shake = 0.35;
        break;
      case 'unlock':
        this.burst(e.pos.x, e.pos.y, 10, '#d9a441');
        break;
      case 'takedown':
        this.burst(e.pos.x, e.pos.y, 12, '#3fe0c5');
        break;
      case 'caught':
        this.shake = 0.6;
        break;
      default:
        break;
    }
  }

  ripple(x: number, y: number, radius: number, dur: number, color: string): void {
    this.ripples.push({ x, y, radius, t: 0, dur, color });
  }

  burst(x: number, y: number, n: number, color: string): void {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
      const s = 1 + Math.random() * 2.2;
      this.sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 0.6, t: 0, dur: 0.5 + Math.random() * 0.5, color });
    }
  }

  update(dt: number): void {
    for (const r of this.ripples) r.t += dt;
    this.ripples = this.ripples.filter((r) => r.t < r.dur);
    for (const s of this.sparks) {
      s.t += dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 0.92;
      s.vy = s.vy * 0.92 + 1.6 * dt;
    }
    this.sparks = this.sparks.filter((s) => s.t < s.dur);
    this.shake = Math.max(0, this.shake - dt);
    this.flash = Math.max(0, this.flash - dt);
  }

  draw(g: CanvasRenderingContext2D): void {
    for (const r of this.ripples) {
      const k = r.t / r.dur;
      g.strokeStyle = r.color;
      g.globalAlpha = (1 - k) * 0.8;
      g.lineWidth = 0.05;
      g.beginPath();
      g.arc(r.x, r.y, r.radius * (0.25 + 0.75 * Math.sqrt(k)), 0, Math.PI * 2);
      g.stroke();
    }
    for (const s of this.sparks) {
      g.globalAlpha = 1 - s.t / s.dur;
      g.fillStyle = s.color;
      g.fillRect(s.x - 0.03, s.y - 0.03, 0.06, 0.06);
    }
    g.globalAlpha = 1;
  }
}
