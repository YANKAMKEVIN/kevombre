import type { Vec2 } from '../core/math';
import type { Game } from '../sim/game';
import { visibilityFan } from '../sim/geometry';
import { Tile } from '../world/tiles';
import { ctx2d, makeCanvas } from './canvas';
import { lampColor } from './palette';

export interface View {
  /** Pixels (appareil) par tuile. */
  scale: number;
  /** Coin haut-gauche visible, en tuiles. */
  ox: number;
  oy: number;
  w: number;
  h: number;
}

/**
 * Calque d'obscurité à demi-résolution : on « découpe » la nuit avec la lumière des
 * lampes, chacune limitée à son polygone de visibilité (ombres portées nettes).
 */
export class LightLayer {
  private canvas = makeCanvas(1, 1);
  private g = ctx2d(this.canvas);
  private polys: Array<Float32Array | null> = [];
  /** Polygones des lampes en coordonnées monde, construits une seule fois par changement d'éclairage. */
  private worldPaths: Path2D[] = [];
  private version = -1;
  private readonly res = 0.5;

  /** Masque des cases opaques (une case = un pixel) : murs et mobilier restent lisibles dans le noir. */
  private solidMask = makeCanvas(1, 1);

  private rebuild(game: Game): void {
    this.polys = game.lamps.map((l) => visibilityFan(game.grid, l.pos, 0, Math.PI * 2, l.radius, 160));
    this.worldPaths = this.polys.map((poly) => {
      const p = new Path2D();
      for (let i = 0; poly && i < poly.length; i += 2) {
        if (i === 0) p.moveTo(poly[i]!, poly[i + 1]!);
        else p.lineTo(poly[i]!, poly[i + 1]!);
      }
      p.closePath();
      return p;
    });
    this.version = game.lightVersion * 1000 + game.gridVersion;
    const { grid } = game;
    this.solidMask.width = grid.width;
    this.solidMask.height = grid.height;
    const m = ctx2d(this.solidMask);
    m.clearRect(0, 0, grid.width, grid.height);
    for (let y = 0; y < grid.height; y++) {
      for (let x = 0; x < grid.width; x++) {
        if (!grid.opaque(x, y)) continue;
        let lit = 0;
        for (const [dx, dy] of [
          [0, 1],
          [0, -1],
          [1, 0],
          [-1, 0],
        ] as const) {
          if (!grid.opaque(x + dx, y + dy)) lit = Math.max(lit, game.light.at({ x: x + dx + 0.5, y: y + dy + 0.5 }));
        }
        const wall = grid.get(x, y) === Tile.Wall;
        const a = wall ? 0.42 + lit * 0.5 : 0.35 + lit * 0.65;
        m.fillStyle = `rgba(0,0,0,${Math.min(0.95, a)})`;
        m.fillRect(x, y, 1, 1);
      }
    }
  }

  private path(poly: Float32Array, v: View, k: number): Path2D {
    const p = new Path2D();
    for (let i = 0; i < poly.length; i += 2) {
      const x = (poly[i]! - v.ox) * v.scale * k;
      const y = (poly[i + 1]! - v.oy) * v.scale * k;
      if (i === 0) p.moveTo(x, y);
      else p.lineTo(x, y);
    }
    p.closePath();
    return p;
  }

  /** Applique un découpage défini en coordonnées monde (le clip est figé à l'appel). */
  private static clipWorld(g: CanvasRenderingContext2D, path: Path2D, v: View, k: number): void {
    const s = v.scale * k;
    g.setTransform(s, 0, 0, s, -v.ox * s, -v.oy * s);
    g.clip(path);
    g.setTransform(1, 0, 0, 1, 0, 0);
  }

  private cut(x: number, y: number, r: number, a: number, v: View, k: number, clip?: Path2D, worldClip = false): void {
    const g = this.g;
    const sx = (x - v.ox) * v.scale * k;
    const sy = (y - v.oy) * v.scale * k;
    const sr = r * v.scale * k;
    if (clip) {
      g.save();
      if (worldClip) LightLayer.clipWorld(g, clip, v, k);
      else g.clip(clip);
    }
    const grad = g.createRadialGradient(sx, sy, 0, sx, sy, sr);
    grad.addColorStop(0, `rgba(0,0,0,${a})`);
    grad.addColorStop(0.55, `rgba(0,0,0,${a * 0.75})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
    if (clip) g.restore();
  }

  /** Dessine l'obscurité puis les halos colorés sur `out`. */
  draw(out: CanvasRenderingContext2D, game: Game, v: View, playerPoly: Float32Array, hue: number, t: number): void {
    if (this.version !== game.lightVersion * 1000 + game.gridVersion || this.polys.length !== game.lamps.length)
      this.rebuild(game);
    const k = this.res;
    const W = Math.ceil(v.w * k);
    const H = Math.ceil(v.h * k);
    if (this.canvas.width !== W || this.canvas.height !== H) {
      this.canvas.width = W;
      this.canvas.height = H;
    }
    const g = this.g;
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = 'rgba(4,5,16,0.86)';
    g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'destination-out';
    const visible = (p: Vec2, r: number): boolean =>
      p.x + r > v.ox && p.y + r > v.oy && p.x - r < v.ox + v.w / v.scale && p.y - r < v.oy + v.h / v.scale;
    const lamps = game.lamps;
    for (let i = 0; i < lamps.length; i++) {
      const l = lamps[i]!;
      const clip = this.worldPaths[i];
      if (!l.on || !clip || !visible(l.pos, l.radius)) continue;
      const flicker = 1 - Math.max(0, Math.sin(t * 13 + i * 7) * Math.sin(t * 3.1 + i)) * 0.04;
      this.cut(l.pos.x, l.pos.y, l.radius * 1.05, 0.97 * flicker, v, k, clip, true);
    }
    g.imageSmoothingEnabled = false;
    g.drawImage(
      this.solidMask,
      -v.ox * v.scale * k,
      -v.oy * v.scale * k,
      this.solidMask.width * v.scale * k,
      this.solidMask.height * v.scale * k,
    );
    g.imageSmoothingEnabled = true;
    // Vision rapprochée du joueur.
    this.cut(game.player.pos.x, game.player.pos.y, 2.6, 0.62, v, k, this.path(playerPoly, v, k));
    for (const gd of game.guards) {
      if (gd.mode !== 'stunned' && visible(gd.pos, 2)) this.cut(gd.pos.x, gd.pos.y, 1.5, 0.5, v, k);
    }
    for (const l of game.loot) if (!l.taken && visible(l.pos, 1)) this.cut(l.pos.x, l.pos.y, 0.8, 0.45, v, k);
    for (const e of game.level.exits) this.cut(e[0] + 0.5, e[1] + 0.5, 1.2, game.hasTarget ? 0.7 : 0.3, v, k);
    g.globalCompositeOperation = 'source-over';

    out.save();
    out.setTransform(1, 0, 0, 1, 0, 0);
    out.imageSmoothingEnabled = true;
    out.drawImage(this.canvas, 0, 0, W, H, 0, 0, v.w, v.h);
    // Halos colorés additifs (bloom bon marché).
    out.globalCompositeOperation = 'lighter';
    const [r, gr, b] = lampColor(hue);
    for (let i = 0; i < lamps.length; i++) {
      const l = lamps[i]!;
      const clip = this.worldPaths[i];
      if (!l.on || !clip || !visible(l.pos, l.radius)) continue;
      const sx = (l.pos.x - v.ox) * v.scale;
      const sy = (l.pos.y - v.oy) * v.scale;
      const sr = l.radius * v.scale;
      const grad = out.createRadialGradient(sx, sy, 0, sx, sy, sr);
      grad.addColorStop(0, `rgba(${r},${gr},${b},0.34)`);
      grad.addColorStop(0.45, `rgba(${r},${gr},${b},0.12)`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      out.save();
      LightLayer.clipWorld(out, clip, v, 1);
      out.fillStyle = grad;
      out.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
      out.restore();
    }
    out.restore();
  }
}
