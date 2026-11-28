import { describe, expect, it } from 'vitest';
import { PUFFS, SmokePainter, smokeGrowth, smokeOpacity, type PuffSurface } from '../src/render/smoke';
import { SMOKE_RADIUS, SMOKE_TTL } from '../src/sim/game';
import type { SmokeCloud } from '../src/sim/types';

/** Faux contexte : enregistre chaque bouffée et refuse toute valeur non finie. */
class FakeSurface implements PuffSurface {
  globalAlpha = 1;
  draws: Array<{ x: number; y: number; w: number; h: number; alpha: number }> = [];
  drawImage(_img: CanvasImageSource, x: number, y: number, w: number, h: number): void {
    for (const v of [x, y, w, h, this.globalAlpha]) if (!Number.isFinite(v)) throw new Error(`valeur invalide : ${v}`);
    this.draws.push({ x, y, w, h, alpha: this.globalAlpha });
  }
}

const sprite = {} as CanvasImageSource;
const cloud = (ttl: number, x = 5, y = 4): SmokeCloud => ({
  pos: { x, y },
  radius: SMOKE_RADIUS,
  ttl,
  maxTtl: SMOKE_TTL,
});

describe('fumigènes (rendu)', () => {
  it('cuit la bouffée une seule fois, et seulement quand il y a de la fumée', () => {
    let baked = 0;
    const p = new SmokePainter(() => {
      baked++;
      return sprite;
    });
    const g = new FakeSurface();
    p.draw(g, [], 0);
    expect(baked).toBe(0);
    for (let f = 0; f < 120; f++) p.draw(g, [cloud(SMOKE_TTL * 0.5)], f / 60);
    expect(baked).toBe(1);
  });

  it('une bouffée = un drawImage, opacité remise à 1 ensuite', () => {
    const p = new SmokePainter(() => sprite);
    const g = new FakeSurface();
    p.draw(g, [cloud(SMOKE_TTL * 0.5), cloud(SMOKE_TTL * 0.6, 9, 9)], 1.3);
    expect(g.draws).toHaveLength(PUFFS * 2);
    expect(g.globalAlpha).toBe(1);
    for (const d of g.draws) {
      expect(d.alpha).toBeGreaterThan(0);
      expect(d.alpha).toBeLessThanOrEqual(0.35);
      expect(d.w).toBeGreaterThan(0);
      expect(d.w).toBe(d.h);
    }
  });

  it('reste centré sur la zone qui bloque les regards (rayon de la simulation)', () => {
    const p = new SmokePainter(() => sprite);
    const g = new FakeSurface();
    const c = cloud(SMOKE_TTL * 0.5);
    for (let f = 0; f < 300; f++) p.draw(g, [c], f / 30);
    for (const d of g.draws) {
      const cx = d.x + d.w / 2;
      const cy = d.y + d.h / 2;
      expect(Math.hypot(cx - c.pos.x, cy - c.pos.y)).toBeLessThanOrEqual(SMOKE_RADIUS);
      // Le bord visible de chaque bouffée ne déborde pas trop de la zone réelle.
      expect(Math.hypot(cx - c.pos.x, cy - c.pos.y) + d.w / 2).toBeLessThan(SMOKE_RADIUS * 1.6);
    }
  });

  it('éclôt, puis se dissipe jusqu’à disparaître', () => {
    expect(smokeGrowth(1)).toBe(0);
    expect(smokeGrowth(0.9)).toBeCloseTo(0.6);
    expect(smokeGrowth(0.5)).toBe(1);
    expect(smokeOpacity(1)).toBeCloseTo(0.34);
    expect(smokeOpacity(0.2)).toBeLessThan(smokeOpacity(0.5));
    expect(smokeOpacity(0)).toBe(0);
    expect(smokeOpacity(-0.1)).toBe(0);
    expect(smokeOpacity(Number.NaN)).toBe(0);
    // À l'éclosion, toutes les bouffées partent du centre.
    const p = new SmokePainter(() => sprite);
    const g = new FakeSurface();
    p.draw(g, [cloud(SMOKE_TTL)], 0);
    for (const d of g.draws) {
      expect(d.x + d.w / 2).toBeCloseTo(5);
      expect(d.y + d.h / 2).toBeCloseTo(4);
    }
  });

  it('un nuage éteint (ttl nul ou maxTtl nul) ne dessine rien et ne produit pas de NaN', () => {
    const p = new SmokePainter(() => sprite);
    const g = new FakeSurface();
    p.draw(g, [cloud(0), { pos: { x: 1, y: 1 }, radius: 2, ttl: 1, maxTtl: 0 }], 2);
    expect(g.draws).toHaveLength(0);
    expect(g.globalAlpha).toBe(1);
  });

  it('les bouffées bougent avec le temps (la fumée vit), sans hasard', () => {
    const a = new FakeSurface();
    const b = new FakeSurface();
    const c = new FakeSurface();
    new SmokePainter(() => sprite).draw(a, [cloud(3)], 1);
    new SmokePainter(() => sprite).draw(b, [cloud(3)], 1);
    new SmokePainter(() => sprite).draw(c, [cloud(3)], 2);
    expect(a.draws).toEqual(b.draws);
    expect(a.draws).not.toEqual(c.draws);
  });
});
