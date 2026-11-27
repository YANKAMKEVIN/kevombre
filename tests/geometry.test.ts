import { describe, expect, it } from 'vitest';
import {
  circleHitsSolid,
  lineOfSight,
  moveCircle,
  pointSegmentDistance,
  raycast,
  visibilityFan,
  wallsBetween,
} from '../src/sim/geometry';
import { parseLevel } from '../src/world/level';
import { makeDef } from './helpers';

const grid = parseLevel(makeDef(['#########', '#S..#...#', '#...#...#', '#.......#', '#......E#', '#########'])).grid;

describe('geometry', () => {
  it('raycast s’arrête au premier mur', () => {
    expect(raycast(grid, 1.5, 1.5, 1, 0, 20)).toBeCloseTo(2.5);
    expect(raycast(grid, 1.5, 3.5, 1, 0, 3)).toBe(3);
  });
  it('lineOfSight est bloquée par un mur et libre sinon', () => {
    expect(lineOfSight(grid, { x: 1.5, y: 1.5 }, { x: 6.5, y: 1.5 })).toBe(false);
    expect(lineOfSight(grid, { x: 1.5, y: 3.5 }, { x: 6.5, y: 3.5 })).toBe(true);
    expect(lineOfSight(grid, { x: 2, y: 2 }, { x: 2, y: 2 })).toBe(true);
  });
  it('wallsBetween compte les murs traversés', () => {
    expect(wallsBetween(grid, { x: 1.5, y: 1.5 }, { x: 6.5, y: 1.5 })).toBe(1);
    expect(wallsBetween(grid, { x: 1.5, y: 3.5 }, { x: 6.5, y: 3.5 })).toBe(0);
  });
  it('visibilityFan renvoie rays+1 points ne traversant pas les murs', () => {
    const f = visibilityFan(grid, { x: 1.5, y: 1.5 }, 0, Math.PI * 2, 10, 32);
    expect(f.length).toBe(66);
    for (let i = 0; i < f.length; i += 2) {
      const end = { x: f[i]!, y: f[i + 1]! };
      const back = { x: 1.5 + (end.x - 1.5) * 0.98, y: 1.5 + (end.y - 1.5) * 0.98 };
      expect(lineOfSight(grid, { x: 1.5, y: 1.5 }, back)).toBe(true);
    }
  });
  it('moveCircle glisse le long des murs', () => {
    const p = moveCircle(grid, { x: 3.5, y: 1.5 }, 2, 0, 0.3);
    expect(p.x).toBeCloseTo(3.7, 1);
    expect(circleHitsSolid(grid, p.x, p.y, 0.3)).toBe(false);
    const q = moveCircle(grid, { x: 3.5, y: 1.5 }, 0, 1, 0.3);
    expect(q.y).toBeCloseTo(2.5);
  });
  it('pointSegmentDistance', () => {
    expect(pointSegmentDistance({ x: 0, y: 1 }, { x: -1, y: 0 }, { x: 1, y: 0 })).toBeCloseTo(1);
    expect(pointSegmentDistance({ x: 3, y: 0 }, { x: -1, y: 0 }, { x: 1, y: 0 })).toBeCloseTo(2);
  });
});
