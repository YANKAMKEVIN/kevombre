import type { SmokeCloud } from '../sim/types';
import { ctx2d, makeCanvas } from './canvas';

/**
 * Nuages de fumigène.
 *
 * Avant : 14 dégradés radiaux créés par nuage et par image (plus 14 chaînes de couleur).
 * Maintenant : une bouffée est cuite une seule fois dans un petit canvas, puis chaque bouffée
 * n'est qu'un `drawImage` avec une opacité. Aucune allocation par image, et un nuage plus
 * vivant (bouffées qui tournent, gonflent puis se dissipent, cœur plus dense que les bords).
 *
 * Purement visuel : le rayon qui bloque les regards reste celui de la simulation (`SMOKE_RADIUS`).
 */

/** Surface minimale utilisée (le vrai contexte Canvas 2D, ou un faux dans les tests). */
export interface PuffSurface {
  globalAlpha: number;
  drawImage(img: CanvasImageSource, dx: number, dy: number, dw: number, dh: number): void;
}

export const PUFFS = 11;
const SPRITE = 64;
/** Couleur de la fumée (gris bleuté, lisible sur la nuit sans masquer les gardes). */
const TINT = '170,176,205';

/** Paramètres fixes de chaque bouffée : angle, sens de rotation, distance, taille, densité. */
const ANGLE = new Float32Array(PUFFS);
const SPIN = new Float32Array(PUFFS);
const DIST = new Float32Array(PUFFS);
const SIZE = new Float32Array(PUFFS);
const DENSITY = new Float32Array(PUFFS);
for (let i = 0; i < PUFFS; i++) {
  ANGLE[i] = i * 2.4;
  SPIN[i] = (i % 2 ? 1 : -1) * (0.16 + 0.05 * (i % 3));
  // La première bouffée reste au centre : le cœur du nuage est plus dense.
  DIST[i] = i === 0 ? 0 : 0.22 + ((i * 37) % 10) / 15;
  SIZE[i] = i === 0 ? 0.62 : 0.42 + ((i * 53) % 7) / 28;
  DENSITY[i] = i === 0 ? 1 : 0.7 + ((i * 29) % 5) / 14;
}

/** Bouffée cuite : disque à bord très doux (opacité 1 au centre, 0 au bord). */
export function bakePuff(): HTMLCanvasElement {
  const c = makeCanvas(SPRITE, SPRITE);
  const g = ctx2d(c);
  const h = SPRITE / 2;
  const grad = g.createRadialGradient(h, h, 0, h, h, h);
  grad.addColorStop(0, `rgba(${TINT},1)`);
  grad.addColorStop(0.4, `rgba(${TINT},0.62)`);
  grad.addColorStop(0.75, `rgba(${TINT},0.18)`);
  grad.addColorStop(1, `rgba(${TINT},0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, SPRITE, SPRITE);
  return c;
}

/** Opacité globale d'un nuage selon sa vie restante (`life` = ttl / maxTtl, de 1 à 0). */
export function smokeOpacity(life: number): number {
  if (!(life > 0)) return 0;
  return 0.34 * Math.min(1, life * 3);
}

/** Gonflement du nuage à l'éclosion (0 → 1 pendant le premier sixième de sa vie). */
export function smokeGrowth(life: number): number {
  return Math.max(0, Math.min(1, (1 - life) * 6));
}

export class SmokePainter {
  private sprite: CanvasImageSource | null = null;

  constructor(private readonly makeSprite: () => CanvasImageSource = bakePuff) {}

  draw(g: PuffSurface, smokes: readonly SmokeCloud[], t: number): void {
    if (smokes.length === 0) return;
    const sprite = (this.sprite ??= this.makeSprite());
    for (let s = 0; s < smokes.length; s++) {
      const cloud = smokes[s]!;
      const life = cloud.maxTtl > 0 ? cloud.ttl / cloud.maxTtl : 0;
      const alpha = smokeOpacity(life);
      if (alpha <= 0) continue;
      const grow = smokeGrowth(life);
      // Lente dérive vers l'extérieur pendant que le nuage se dissipe.
      const spread = cloud.radius * grow * (0.9 + 0.18 * (1 - life));
      for (let i = 0; i < PUFFS; i++) {
        const a = ANGLE[i]! + t * SPIN[i]!;
        const r = spread * DIST[i]!;
        const px = cloud.pos.x + Math.cos(a) * r * 0.72;
        const py = cloud.pos.y + Math.sin(a) * r * 0.6;
        // Chaque bouffée « respire » légèrement, déphasée des autres.
        const pr = cloud.radius * SIZE[i]! * (0.6 + 0.4 * grow) * (1 + 0.06 * Math.sin(t * 0.9 + i));
        g.globalAlpha = alpha * DENSITY[i]!;
        g.drawImage(sprite, px - pr, py - pr, pr * 2, pr * 2);
      }
    }
    g.globalAlpha = 1;
  }
}
