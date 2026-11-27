import { hash2 } from '../core/rng';
import { Tile, type Grid } from '../world/tiles';
import { ctx2d, makeCanvas } from './canvas';
import { PAL } from './palette';

/** Résolution de cuisson du décor (pixels par tuile). */
export const BAKE = 48;
/** Hauteur de la face avant des murs, en fraction de tuile. */
export const WALL_FACE = 0.42;

const isWallish = (t: Tile): boolean => t === Tile.Wall || t === Tile.Void;
const isFloorish = (t: Tile): boolean =>
  t === Tile.Floor || t === Tile.Carpet || t === Tile.Gravel || t === Tile.Door || t === Tile.Exit;

/** Cuit le décor statique (sols, murs, mobilier) dans un canvas. */
export function bakeLevel(grid: Grid, seed: number): HTMLCanvasElement {
  const c = makeCanvas(grid.width * BAKE, grid.height * BAKE);
  const g = ctx2d(c);
  g.fillStyle = PAL.night;
  g.fillRect(0, 0, c.width, c.height);
  for (let y = 0; y < grid.height; y++) for (let x = 0; x < grid.width; x++) drawFloor(g, grid, x, y, seed);
  for (let y = 0; y < grid.height; y++) for (let x = 0; x < grid.width; x++) drawProp(g, grid, x, y, seed);
  // Murs en dernier : leur face avant déborde sur la case du dessous.
  for (let y = 0; y < grid.height; y++) for (let x = 0; x < grid.width; x++) drawWall(g, grid, x, y);
  return c;
}

function drawFloor(g: CanvasRenderingContext2D, grid: Grid, x: number, y: number, seed: number): void {
  const t = grid.get(x, y);
  const px = x * BAKE;
  const py = y * BAKE;
  const r = hash2(x, y, seed);
  switch (t) {
    case Tile.Floor:
    case Tile.Door:
    case Tile.Exit:
    case Tile.Vitrine:
    case Tile.Pillar:
    case Tile.Locked: {
      // Marbre en damier, veines fines.
      const half = BAKE / 2;
      for (let k = 0; k < 4; k++) {
        const ox = (k % 2) * half;
        const oy = Math.floor(k / 2) * half;
        const dark = ((x * 2 + (k % 2) + y * 2 + Math.floor(k / 2)) & 1) === 0;
        g.fillStyle = dark ? PAL.marbleA : PAL.marbleB;
        g.fillRect(px + ox, py + oy, half, half);
      }
      g.strokeStyle = PAL.marbleVein;
      g.lineWidth = 1;
      g.beginPath();
      const v = hash2(x, y, seed + 7);
      g.moveTo(px + v * BAKE, py);
      g.bezierCurveTo(px + r * BAKE, py + BAKE * 0.4, px + (1 - v) * BAKE, py + BAKE * 0.6, px + r * BAKE, py + BAKE);
      g.stroke();
      g.strokeStyle = 'rgba(0,0,0,0.25)';
      g.strokeRect(px + 0.5, py + 0.5, BAKE - 1, BAKE - 1);
      break;
    }
    case Tile.Carpet: {
      g.fillStyle = PAL.carpet;
      g.fillRect(px, py, BAKE, BAKE);
      // Motif losange.
      g.fillStyle = PAL.carpetHi;
      g.beginPath();
      g.moveTo(px + BAKE / 2, py + 6);
      g.lineTo(px + BAKE - 6, py + BAKE / 2);
      g.lineTo(px + BAKE / 2, py + BAKE - 6);
      g.lineTo(px + 6, py + BAKE / 2);
      g.closePath();
      g.fill();
      g.fillStyle = 'rgba(217,164,65,0.35)';
      g.fillRect(px + BAKE / 2 - 2, py + BAKE / 2 - 2, 4, 4);
      // Liseré doré en bordure du tapis.
      g.strokeStyle = PAL.carpetGold;
      g.lineWidth = 2;
      const edge = (nx: number, ny: number): boolean => grid.get(nx, ny) !== Tile.Carpet;
      g.beginPath();
      if (edge(x, y - 1)) {
        g.moveTo(px, py + 4);
        g.lineTo(px + BAKE, py + 4);
      }
      if (edge(x, y + 1)) {
        g.moveTo(px, py + BAKE - 4);
        g.lineTo(px + BAKE, py + BAKE - 4);
      }
      if (edge(x - 1, y)) {
        g.moveTo(px + 4, py);
        g.lineTo(px + 4, py + BAKE);
      }
      if (edge(x + 1, y)) {
        g.moveTo(px + BAKE - 4, py);
        g.lineTo(px + BAKE - 4, py + BAKE);
      }
      g.stroke();
      break;
    }
    case Tile.Gravel: {
      g.fillStyle = PAL.gravel;
      g.fillRect(px, py, BAKE, BAKE);
      for (let i = 0; i < 26; i++) {
        const a = hash2(x * 31 + i, y * 17 - i, seed);
        const b = hash2(x * 13 - i, y * 29 + i, seed + 3);
        g.fillStyle = i % 3 === 0 ? PAL.gravelSpeck : i % 3 === 1 ? '#2c3040' : '#4a5066';
        const s = 1.5 + hash2(i, x + y, seed) * 2.5;
        g.beginPath();
        g.ellipse(px + a * BAKE, py + b * BAKE, s, s * 0.75, a * 3, 0, Math.PI * 2);
        g.fill();
      }
      break;
    }
    default:
      g.fillStyle = PAL.night;
      g.fillRect(px, py, BAKE, BAKE);
  }
  if (t === Tile.Door) {
    // Seuil en bois.
    const vertical = isWallish(grid.get(x, y - 1)) && isWallish(grid.get(x, y + 1));
    g.fillStyle = PAL.wood;
    if (vertical) g.fillRect(px + BAKE * 0.3, py, BAKE * 0.4, BAKE);
    else g.fillRect(px, py + BAKE * 0.3, BAKE, BAKE * 0.4);
    g.fillStyle = 'rgba(217,164,65,0.25)';
    if (vertical) g.fillRect(px + BAKE * 0.48, py, 2, BAKE);
    else g.fillRect(px, py + BAKE * 0.48, BAKE, 2);
  }
  if (t === Tile.Exit) {
    g.fillStyle = '#0b2a2a';
    g.fillRect(px + 4, py + 4, BAKE - 8, BAKE - 8);
    g.strokeStyle = PAL.jadeDeep;
    g.lineWidth = 2;
    g.strokeRect(px + 6, py + 6, BAKE - 12, BAKE - 12);
  }
}

function drawProp(g: CanvasRenderingContext2D, grid: Grid, x: number, y: number, seed: number): void {
  const t = grid.get(x, y);
  const px = x * BAKE;
  const py = y * BAKE;
  const cx = px + BAKE / 2;
  const cy = py + BAKE / 2;
  if (t === Tile.Vitrine) {
    g.fillStyle = 'rgba(0,0,0,0.45)';
    g.fillRect(px + 5, py + 9, BAKE - 6, BAKE - 6);
    g.fillStyle = PAL.wood;
    g.fillRect(px + 3, py + 3, BAKE - 6, BAKE - 6);
    g.fillStyle = PAL.woodHi;
    g.fillRect(px + 3, py + 3, BAKE - 6, 4);
    g.fillStyle = '#0f1424';
    g.fillRect(px + 8, py + 8, BAKE - 16, BAKE - 16);
    // Objet exposé.
    const kind = Math.floor(hash2(x, y, seed + 11) * 3);
    g.fillStyle = kind === 0 ? '#c7a65a' : kind === 1 ? '#8fb7c9' : '#b46b7d';
    g.beginPath();
    if (kind === 0) g.arc(cx, cy, 6, 0, Math.PI * 2);
    else if (kind === 1) {
      g.moveTo(cx, cy - 8);
      g.lineTo(cx + 6, cy + 6);
      g.lineTo(cx - 6, cy + 6);
    } else g.ellipse(cx, cy, 4, 8, 0.3, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = PAL.glass;
    g.fillRect(px + 8, py + 8, BAKE - 16, BAKE - 16);
    g.strokeStyle = 'rgba(255,255,255,0.35)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(px + 11, py + BAKE - 14);
    g.lineTo(px + BAKE - 14, py + 11);
    g.stroke();
    g.strokeStyle = PAL.brassDim;
    g.strokeRect(px + 3.5, py + 3.5, BAKE - 7, BAKE - 7);
  } else if (t === Tile.Pillar) {
    g.fillStyle = 'rgba(0,0,0,0.45)';
    g.beginPath();
    g.ellipse(cx + 3, cy + 6, BAKE * 0.4, BAKE * 0.3, 0, 0, Math.PI * 2);
    g.fill();
    const grad = g.createRadialGradient(cx - 5, cy - 5, 2, cx, cy, BAKE * 0.42);
    grad.addColorStop(0, '#4b4f73');
    grad.addColorStop(1, '#1d1f36');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(cx, cy, BAKE * 0.4, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = PAL.brass;
    g.lineWidth = 2;
    g.beginPath();
    g.arc(cx, cy, BAKE * 0.3, 0, Math.PI * 2);
    g.stroke();
  } else if (t === Tile.Locked) {
    const vertical = isWallish(grid.get(x, y - 1)) || isWallish(grid.get(x, y + 1));
    g.fillStyle = '#10121f';
    g.fillRect(px, py, BAKE, BAKE);
    g.strokeStyle = '#7b8199';
    g.lineWidth = 3;
    g.beginPath();
    for (let i = 1; i < 5; i++) {
      const o = (BAKE * i) / 5;
      if (vertical) {
        g.moveTo(px + 8, py + o);
        g.lineTo(px + BAKE - 8, py + o);
      } else {
        g.moveTo(px + o, py + 6);
        g.lineTo(px + o, py + BAKE - 6);
      }
    }
    g.stroke();
    g.strokeStyle = '#a9afc4';
    g.lineWidth = 2;
    g.strokeRect(px + 4, py + 4, BAKE - 8, BAKE - 8);
    g.fillStyle = PAL.brass;
    g.fillRect(cx - 6, cy - 7, 12, 14);
    g.fillStyle = '#2a1e08';
    g.beginPath();
    g.arc(cx, cy - 1, 2.5, 0, Math.PI * 2);
    g.fill();
    g.fillRect(cx - 1, cy, 2, 5);
  }
}

function drawWall(g: CanvasRenderingContext2D, grid: Grid, x: number, y: number): void {
  const t = grid.get(x, y);
  if (!isWallish(t)) return;
  const px = x * BAKE;
  const py = y * BAKE;
  const below = grid.get(x, y + 1);
  // Dessus du mur.
  g.fillStyle = t === Tile.Void ? PAL.night : PAL.wallTop;
  g.fillRect(px, py, BAKE, BAKE);
  if (t === Tile.Void) return;
  const open = (nx: number, ny: number): boolean => !isWallish(grid.get(nx, ny));
  g.fillStyle = PAL.wallTopHi;
  if (open(x, y - 1)) g.fillRect(px, py, BAKE, 3);
  if (open(x - 1, y)) g.fillRect(px, py, 3, BAKE);
  if (open(x + 1, y)) g.fillRect(px + BAKE - 3, py, 3, BAKE);
  // Liseré laiton art déco, continu le long des arêtes visibles.
  g.strokeStyle = 'rgba(217,164,65,0.38)';
  g.lineWidth = 1.5;
  g.beginPath();
  const o = 6.5;
  if (open(x, y - 1)) {
    g.moveTo(px, py + o);
    g.lineTo(px + BAKE, py + o);
  }
  if (open(x, y + 1)) {
    g.moveTo(px, py + BAKE - o);
    g.lineTo(px + BAKE, py + BAKE - o);
  }
  if (open(x - 1, y)) {
    g.moveTo(px + o, py);
    g.lineTo(px + o, py + BAKE);
  }
  if (open(x + 1, y)) {
    g.moveTo(px + BAKE - o, py);
    g.lineTo(px + BAKE - o, py + BAKE);
  }
  g.stroke();
  // Petit losange décoratif au centre des murs épais.
  if (!open(x, y - 1) && !open(x, y + 1) && !open(x - 1, y) && !open(x + 1, y) && (x + y) % 3 === 0) {
    g.fillStyle = 'rgba(217,164,65,0.12)';
    g.beginPath();
    g.moveTo(px + BAKE / 2, py + BAKE / 2 - 5);
    g.lineTo(px + BAKE / 2 + 5, py + BAKE / 2);
    g.lineTo(px + BAKE / 2, py + BAKE / 2 + 5);
    g.lineTo(px + BAKE / 2 - 5, py + BAKE / 2);
    g.fill();
  }
  // Face avant si la case du dessous est un sol.
  if (isFloorish(below) || below === Tile.Vitrine || below === Tile.Pillar || below === Tile.Locked) {
    const fh = BAKE * WALL_FACE;
    const fy = py + BAKE;
    const grad = g.createLinearGradient(0, fy, 0, fy + fh);
    grad.addColorStop(0, PAL.wallFace);
    grad.addColorStop(1, PAL.wallFaceLo);
    g.fillStyle = grad;
    g.fillRect(px, fy, BAKE, fh);
    // Cannelures verticales.
    g.fillStyle = 'rgba(255,255,255,0.04)';
    for (let i = 0; i < 4; i++) g.fillRect(px + 5 + i * 12, fy + 3, 3, fh - 6);
    g.fillStyle = PAL.brass;
    g.fillRect(px, fy, BAKE, 2);
    g.fillStyle = 'rgba(217,164,65,0.4)';
    g.fillRect(px, fy + fh - 3, BAKE, 1);
    // Ombre portée sur le sol.
    const sh = g.createLinearGradient(0, fy + fh, 0, fy + fh + BAKE * 0.35);
    sh.addColorStop(0, 'rgba(0,0,0,0.45)');
    sh.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = sh;
    g.fillRect(px, fy + fh, BAKE, BAKE * 0.35);
  }
}
