import { clamp, lerp, type Vec2 } from '../core/math';
import { cameraCone } from '../sim/camera';
import type { Game } from '../sim/game';
import { visibilityFan } from '../sim/geometry';
import { guardCone } from '../sim/guard';
import { BAKE, bakeLevel } from './bake';
import { ctx2d, makeCanvas } from './canvas';
import { Fx } from './fx';
import { LightLayer, type View } from './lightLayer';
import { PAL, rgba } from './palette';
import { drawCamera, drawExit, drawGuard, drawLoot, drawPlayer, drawSuspicion, drawSwitch, guardColor } from './sprites';

export interface RenderOptions {
  /** Point visé (mode visée tactile ou souris) pour afficher la trajectoire du caillou. */
  aim: Vec2 | null;
  /** Mode vitrine (écran titre) : caméra qui dérive, pas de joueur. */
  attract: boolean;
  reducedMotion: boolean;
}

/** Rendu Canvas2D : décor cuit, entités, cônes de vision, obscurité, effets, vignette. */
export class Renderer {
  readonly g: CanvasRenderingContext2D;
  readonly fx = new Fx();
  private bake: HTMLCanvasElement | null = null;
  private bakeKey = '';
  private light = new LightLayer();
  private vignette: HTMLCanvasElement | null = null;
  private cam: Vec2 = { x: 0, y: 0 };
  private scarf: Vec2[] = [];
  private time = 0;
  view: View = { scale: 48, ox: 0, oy: 0, w: 1, h: 1 };
  dpr = 1;
  /** Tampons réutilisés pour les polygones de visibilité (zéro allocation par image). */
  private readonly playerFan = new Float32Array((56 + 1) * 2);
  private readonly coneFan = new Float32Array((36 + 1) * 2);

  constructor(readonly canvas: HTMLCanvasElement) {
    this.g = ctx2d(canvas);
    this.resize();
  }

  resize(): void {
    const small = Math.min(window.innerWidth, window.innerHeight) < 600;
    this.dpr = Math.min(window.devicePixelRatio || 1, small ? 2 : 1.75);
    const w = Math.floor(window.innerWidth * this.dpr);
    const h = Math.floor(window.innerHeight * this.dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.vignette = null;
    }
  }

  /** Pixels par tuile selon la taille d'écran (on voit ~11 à 18 tuiles en largeur). */
  private tileScale(): number {
    const cw = this.canvas.width / this.dpr;
    const ch = this.canvas.height / this.dpr;
    const s = Math.min(cw / 17, ch / 10.5);
    return clamp(s, 36, 72) * this.dpr;
  }

  resetCamera(game: Game): void {
    this.cam = { ...game.player.pos };
    this.scarf = [];
  }

  screenToWorld(px: number, py: number): Vec2 {
    const v = this.view;
    return { x: v.ox + (px * this.dpr) / v.scale, y: v.oy + (py * this.dpr) / v.scale };
  }

  private updateCamera(game: Game, dt: number, attract: boolean): void {
    const S = this.view.scale;
    const vw = this.canvas.width / S;
    const vh = this.canvas.height / S;
    let target: Vec2;
    if (attract) {
      const t = this.time * 0.05;
      target = {
        x: game.grid.width / 2 + Math.sin(t) * (game.grid.width / 2 - vw / 2),
        y: game.grid.height / 2 + Math.cos(t * 1.3) * Math.max(0, game.grid.height / 2 - vh / 2),
      };
    } else {
      const p = game.player;
      const look = p.moving ? 1.2 : 0;
      target = { x: p.pos.x + Math.cos(p.facing) * look, y: p.pos.y + Math.sin(p.facing) * look };
    }
    const k = 1 - Math.exp(-dt * (attract ? 1 : 6));
    this.cam.x = lerp(this.cam.x, target.x, k);
    this.cam.y = lerp(this.cam.y, target.y, k);
    const clampAxis = (c: number, view: number, size: number): number =>
      view >= size ? size / 2 : clamp(c, view / 2 - 0.5, size - view / 2 + 0.5);
    this.cam.x = clampAxis(this.cam.x, vw, game.grid.width);
    this.cam.y = clampAxis(this.cam.y, vh, game.grid.height + 0.4);
    let ox = this.cam.x - vw / 2;
    let oy = this.cam.y - vh / 2;
    if (this.fx.shake > 0) {
      ox += (Math.random() - 0.5) * this.fx.shake * 0.4;
      oy += (Math.random() - 0.5) * this.fx.shake * 0.4;
    }
    this.view = { scale: S, ox, oy, w: this.canvas.width, h: this.canvas.height };
  }

  private updateScarf(game: Game, dt: number): void {
    const p = game.player;
    const back = { x: p.pos.x - Math.cos(p.facing) * 0.18, y: p.pos.y - Math.sin(p.facing) * 0.18 };
    this.scarf.unshift(back);
    const wave = Math.sin(this.time * 9) * 0.02;
    for (let i = 1; i < this.scarf.length; i++) {
      const a = this.scarf[i - 1]!;
      const b = this.scarf[i]!;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 1;
      const seg = 0.075;
      this.scarf[i] = { x: a.x + (dx / d) * seg + wave * (dy / d), y: a.y + (dy / d) * seg - wave * (dx / d) + dt * 0.3 };
    }
    if (this.scarf.length > 9) this.scarf.length = 9;
  }

  render(game: Game, dt: number, opts: RenderOptions): void {
    this.time += dt;
    this.resize();
    this.view.scale = this.tileScale();
    const key = `${game.level.def.id}:${game.gridVersion}`;
    if (key !== this.bakeKey) {
      this.bake = bakeLevel(game.grid, game.level.def.id.length * 977);
      this.bakeKey = key;
    }
    this.fx.update(dt);
    this.updateCamera(game, dt, opts.attract);
    if (!opts.attract) this.updateScarf(game, dt);

    const g = this.g;
    const v = this.view;
    const t = opts.reducedMotion ? 0 : this.time;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = PAL.night;
    g.fillRect(0, 0, v.w, v.h);
    g.imageSmoothingEnabled = true;
    // Décor cuit : on n'en copie que la portion visible.
    if (this.bake) {
      const sx = v.ox * BAKE;
      const sy = v.oy * BAKE;
      const sw = (v.w / v.scale) * BAKE;
      const sh = (v.h / v.scale) * BAKE;
      g.drawImage(this.bake, sx, sy, sw, sh, 0, 0, v.w, v.h);
    }
    g.setTransform(v.scale, 0, 0, v.scale, -v.ox * v.scale, -v.oy * v.scale);
    this.drawWorld(game, t, opts);

    const playerPoly = visibilityFan(game.grid, game.player.pos, 0, Math.PI * 2, 2.6, 56, this.playerFan);
    this.light.draw(g, game, v, playerPoly, game.level.def.hue, t);

    g.setTransform(v.scale, 0, 0, v.scale, -v.ox * v.scale, -v.oy * v.scale);
    this.drawCones(game);
    for (const gd of game.guards) drawSuspicion(g, gd.pos.x, gd.pos.y, gd.suspicion, gd.mode === 'alert', t);
    for (const c of game.cameras) drawSuspicion(g, c.pos.x, c.pos.y, c.suspicion, false, t);
    this.fx.draw(g);
    if (opts.aim && !opts.attract) this.drawAim(game, opts.aim);
    this.drawScreenFx(game, t);
  }

  private drawWorld(game: Game, t: number, opts: RenderOptions): void {
    const g = this.g;
    for (const e of game.level.exits) drawExit(g, e[0] + 0.5, e[1] + 0.5, game.hasTarget, t);
    for (const s of game.switches)
      drawSwitch(
        g,
        s.pos.x,
        s.pos.y,
        game.lamps.some((l) => l.group === s.group && l.on),
      );
    for (const l of game.lamps) {
      g.fillStyle = l.on ? 'rgba(255,214,140,0.9)' : 'rgba(80,80,100,0.6)';
      g.beginPath();
      g.arc(l.pos.x, l.pos.y, 0.09, 0, Math.PI * 2);
      g.fill();
    }
    for (const l of game.loot) drawLoot(g, l, t, game.hasTarget);
    for (const c of game.cameras) drawCamera(g, c);
    for (const gd of game.guards) drawGuard(g, gd, t);
    if (!opts.attract) drawPlayer(g, game.player, this.scarf, t);
    for (const pb of game.pebbles) {
      const k = pb.t / pb.duration;
      const x = lerp(pb.from.x, pb.to.x, k);
      const y = lerp(pb.from.y, pb.to.y, k);
      const h = 4 * k * (1 - k) * 0.9;
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.beginPath();
      g.ellipse(x, y + 0.05, 0.07, 0.04, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#d8d0bc';
      g.beginPath();
      g.arc(x, y - h, 0.07, 0, Math.PI * 2);
      g.fill();
    }
    for (const s of game.smokes) {
      const life = s.ttl / s.maxTtl;
      for (let i = 0; i < 14; i++) {
        const a = i * 2.4 + t * 0.3 * (i % 2 ? 1 : -1);
        const r = s.radius * (0.25 + ((i * 37) % 10) / 14) * Math.min(1, (1 - life) * 6);
        const px = s.pos.x + Math.cos(a) * r * 0.7;
        const py = s.pos.y + Math.sin(a) * r * 0.6;
        const pr = s.radius * 0.55;
        const grad = g.createRadialGradient(px, py, 0, px, py, pr);
        grad.addColorStop(0, `rgba(170,176,205,${0.32 * Math.min(1, life * 3)})`);
        grad.addColorStop(1, 'rgba(170,176,205,0)');
        g.fillStyle = grad;
        g.fillRect(px - pr, py - pr, pr * 2, pr * 2);
      }
    }
  }

  private drawCones(game: Game): void {
    const g = this.g;
    const fan = (pos: Vec2, facing: number, half: number, range: number, col: readonly number[], alpha: number): void => {
      const poly = visibilityFan(game.grid, pos, facing - half, half * 2, range, 36, this.coneFan);
      g.beginPath();
      g.moveTo(pos.x, pos.y);
      for (let i = 0; i < poly.length; i += 2) g.lineTo(poly[i]!, poly[i + 1]!);
      g.closePath();
      const grad = g.createRadialGradient(pos.x, pos.y, 0.2, pos.x, pos.y, range);
      grad.addColorStop(0, rgba(col, alpha));
      grad.addColorStop(0.75, rgba(col, alpha * 0.55));
      grad.addColorStop(1, rgba(col, 0));
      g.fillStyle = grad;
      g.fill();
      g.strokeStyle = rgba(col, alpha * 0.9);
      g.lineWidth = 0.025;
      g.stroke();
    };
    for (const gd of game.guards) {
      if (gd.mode === 'stunned') continue;
      const c = guardCone(gd);
      const col = guardColor(gd);
      fan(c.pos, c.facing, c.halfAngle, c.range, col, gd.mode === 'alert' ? 0.3 : 0.17 + gd.suspicion * 0.12);
    }
    for (const cam of game.cameras) {
      const c = cameraCone(cam);
      const col = cam.suspicion > 0.05 || cam.cooldown > 0 ? PAL.alert : PAL.camCalm;
      fan(c.pos, c.facing, c.halfAngle, c.range, col, 0.14 + cam.suspicion * 0.2);
    }
  }

  private drawAim(game: Game, aim: Vec2): void {
    const g = this.g;
    const to = game.pebbleLanding(aim);
    const from = game.player.pos;
    g.strokeStyle = 'rgba(255,230,170,0.8)';
    g.setLineDash([0.12, 0.12]);
    g.lineWidth = 0.04;
    g.beginPath();
    const mx = (from.x + to.x) / 2;
    const my = (from.y + to.y) / 2 - 0.8;
    g.moveTo(from.x, from.y);
    g.quadraticCurveTo(mx, my, to.x, to.y);
    g.stroke();
    g.setLineDash([]);
    g.strokeStyle = 'rgba(255,230,170,0.35)';
    g.beginPath();
    g.arc(to.x, to.y, 6.5, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = 'rgba(255,230,170,0.9)';
    g.beginPath();
    g.arc(to.x, to.y, 0.12, 0, Math.PI * 2);
    g.fill();
  }

  private drawScreenFx(game: Game, t: number): void {
    const g = this.g;
    const v = this.view;
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (!this.vignette) {
      this.vignette = makeCanvas(v.w, v.h);
      const vg = ctx2d(this.vignette);
      const grad = vg.createRadialGradient(
        v.w / 2,
        v.h / 2,
        Math.min(v.w, v.h) * 0.35,
        v.w / 2,
        v.h / 2,
        Math.hypot(v.w, v.h) * 0.6,
      );
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, 'rgba(0,0,8,0.7)');
      vg.fillStyle = grad;
      vg.fillRect(0, 0, v.w, v.h);
    }
    g.drawImage(this.vignette, 0, 0);
    if (game.alarm) {
      const a = 0.18 + Math.sin(t * 6) * 0.1;
      const grad = g.createRadialGradient(
        v.w / 2,
        v.h / 2,
        Math.min(v.w, v.h) * 0.3,
        v.w / 2,
        v.h / 2,
        Math.hypot(v.w, v.h) * 0.6,
      );
      grad.addColorStop(0, 'rgba(255,40,60,0)');
      grad.addColorStop(1, `rgba(255,40,60,${a})`);
      g.fillStyle = grad;
      g.fillRect(0, 0, v.w, v.h);
    }
    if (this.fx.flash > 0) {
      g.fillStyle = `rgba(220,210,255,${this.fx.flash * 0.6})`;
      g.fillRect(0, 0, v.w, v.h);
    }
  }
}
