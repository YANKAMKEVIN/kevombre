import type { Vec2 } from '../core/math';
import type { Grid } from '../world/tiles';

/**
 * Lance un rayon (DDA sur la grille) et renvoie la distance jusqu'à la première
 * case opaque, plafonnée à `maxDist`.
 */
export function raycast(grid: Grid, ox: number, oy: number, dx: number, dy: number, maxDist: number): number {
  let cx = Math.floor(ox);
  let cy = Math.floor(oy);
  if (grid.opaque(cx, cy)) return 0;
  const stepX = dx > 0 ? 1 : -1;
  const stepY = dy > 0 ? 1 : -1;
  const tDeltaX = dx === 0 ? Infinity : Math.abs(1 / dx);
  const tDeltaY = dy === 0 ? Infinity : Math.abs(1 / dy);
  let tMaxX = dx === 0 ? Infinity : (dx > 0 ? cx + 1 - ox : ox - cx) * tDeltaX;
  let tMaxY = dy === 0 ? Infinity : (dy > 0 ? cy + 1 - oy : oy - cy) * tDeltaY;
  for (let i = 0; i < 512; i++) {
    let t: number;
    if (tMaxX < tMaxY) {
      t = tMaxX;
      tMaxX += tDeltaX;
      cx += stepX;
    } else {
      t = tMaxY;
      tMaxY += tDeltaY;
      cy += stepY;
    }
    if (t >= maxDist) return maxDist;
    if (grid.opaque(cx, cy)) return t;
  }
  return maxDist;
}

/** Vrai si aucun mur opaque ne coupe le segment a→b. */
export function lineOfSight(grid: Grid, a: Vec2, b: Vec2): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  if (d < 1e-6) return !grid.opaque(Math.floor(a.x), Math.floor(a.y));
  return raycast(grid, a.x, a.y, dx / d, dy / d, d) >= d - 1e-6;
}

/** Nombre de murs traversés par le segment (sert à atténuer le son). */
export function wallsBetween(grid: Grid, a: Vec2, b: Vec2): number {
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  const steps = Math.ceil(d * 3);
  let walls = 0;
  let lastX = Math.floor(a.x);
  let lastY = Math.floor(a.y);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const cx = Math.floor(a.x + (b.x - a.x) * t);
    const cy = Math.floor(a.y + (b.y - a.y) * t);
    if (cx !== lastX || cy !== lastY) {
      if (grid.opaque(cx, cy)) walls++;
      lastX = cx;
      lastY = cy;
    }
  }
  return walls;
}

/**
 * Polygone de visibilité en éventail : `rays` rayons répartis sur [a0, a0+span].
 * Renvoie un tableau plat [x0,y0,x1,y1,...] des extrémités. Le rendu passe un
 * tampon `out` réutilisé d'une image à l'autre (aucune allocation par image).
 */
export function visibilityFan(
  grid: Grid,
  origin: Vec2,
  a0: number,
  span: number,
  range: number,
  rays: number,
  out: Float32Array = new Float32Array((rays + 1) * 2),
): Float32Array {
  if (out.length < (rays + 1) * 2) throw new RangeError('visibilityFan : tampon trop petit');
  for (let i = 0; i <= rays; i++) {
    const a = a0 + (span * i) / rays;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    const d = raycast(grid, origin.x, origin.y, dx, dy, range);
    out[i * 2] = origin.x + dx * d;
    out[i * 2 + 1] = origin.y + dy * d;
  }
  return out;
}

/** Distance minimale entre le point p et le segment ab. */
export function pointSegmentDistance(p: Vec2, a: Vec2, b: Vec2): number {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const l2 = abx * abx + aby * aby;
  let t = l2 === 0 ? 0 : ((p.x - a.x) * abx + (p.y - a.y) * aby) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + abx * t), p.y - (a.y + aby * t));
}

/**
 * Déplace un cercle de rayon r en glissant le long des murs (résolution par axe).
 * Renvoie la nouvelle position.
 */
export function moveCircle(grid: Grid, pos: Vec2, dx: number, dy: number, r: number): Vec2 {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 0.2));
  let x = pos.x;
  let y = pos.y;
  // Avance au plus loin sans pénétrer (recherche dichotomique quand ça bloque).
  const advance = (from: number, delta: number, test: (v: number) => boolean): number => {
    if (!test(from + delta)) return from + delta;
    let lo = 0;
    let hi = 1;
    for (let k = 0; k < 6; k++) {
      const mid = (lo + hi) / 2;
      if (test(from + delta * mid)) hi = mid;
      else lo = mid;
    }
    return from + delta * lo;
  };
  for (let i = 0; i < steps; i++) {
    x = advance(x, dx / steps, (v) => circleHitsSolid(grid, v, y, r));
    y = advance(y, dy / steps, (v) => circleHitsSolid(grid, x, v, r));
  }
  return { x, y };
}

export function circleHitsSolid(grid: Grid, cx: number, cy: number, r: number): boolean {
  const x0 = Math.floor(cx - r);
  const x1 = Math.floor(cx + r);
  const y0 = Math.floor(cy - r);
  const y1 = Math.floor(cy + r);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (!grid.solid(tx, ty)) continue;
      const nx = Math.max(tx, Math.min(cx, tx + 1));
      const ny = Math.max(ty, Math.min(cy, ty + 1));
      if ((cx - nx) ** 2 + (cy - ny) ** 2 < r * r) return true;
    }
  }
  return false;
}
