import { describe, expect, it } from 'vitest';
import { clamp, dist, normalize, smoothstep, turnTowards, wrapAngle } from '../src/core/math';
import { hash2, Rng } from '../src/core/rng';

describe('math', () => {
  it('wrapAngle reste dans ]-PI, PI]', () => {
    for (const a of [0, 4, -4, 10, -10, Math.PI, -Math.PI]) {
      const w = wrapAngle(a);
      expect(w).toBeGreaterThan(-Math.PI - 1e-9);
      expect(w).toBeLessThanOrEqual(Math.PI + 1e-9);
      expect(Math.cos(w)).toBeCloseTo(Math.cos(a));
    }
  });
  it('turnTowards limite la rotation et prend le chemin court', () => {
    expect(turnTowards(0, 1, 0.1)).toBeCloseTo(0.1);
    expect(turnTowards(0, 0.05, 0.1)).toBeCloseTo(0.05);
    expect(turnTowards(3, -3, 0.1)).toBeCloseTo(3.1);
  });
  it('normalize, clamp, dist, smoothstep', () => {
    expect(normalize({ x: 3, y: 4 })).toEqual({ x: 0.6, y: 0.8 });
    expect(normalize({ x: 0, y: 0 })).toEqual({ x: 0, y: 0 });
    expect(clamp(5, 0, 1)).toBe(1);
    expect(dist({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
    expect(smoothstep(0, 1, 0.5)).toBeCloseTo(0.5);
    expect(smoothstep(0, 1, -1)).toBe(0);
  });
});

describe('rng', () => {
  it('est déterministe pour une graine donnée', () => {
    const a = new Rng(42);
    const b = new Rng(42);
    for (let i = 0; i < 50; i++) expect(a.next()).toBe(b.next());
  });
  it('reste dans [0,1[ et range/int respectent les bornes', () => {
    const r = new Rng(3);
    for (let i = 0; i < 500; i++) {
      const v = r.next();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
      const k = r.int(2, 5);
      expect(k).toBeGreaterThanOrEqual(2);
      expect(k).toBeLessThan(5);
    }
  });
  it('hash2 est stable et varié', () => {
    expect(hash2(1, 2)).toBe(hash2(1, 2));
    expect(hash2(1, 2)).not.toBe(hash2(2, 1));
  });
});
