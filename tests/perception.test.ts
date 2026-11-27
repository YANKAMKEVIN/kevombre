import { describe, expect, it } from 'vitest';
import { canSee, detectionRate, hears, inCone, smokeBlocks } from '../src/sim/perception';
import { parseLevel } from '../src/world/level';
import { makeDef } from './helpers';

const grid = parseLevel(makeDef(['############', '#S.........#', '#....#.....#', '#.........E#', '############'])).grid;
const cone = { pos: { x: 1.5, y: 1.5 }, facing: 0, halfAngle: 0.7, range: 7 };

describe('perception', () => {
  it('inCone respecte angle et portée', () => {
    expect(inCone(cone, { x: 5, y: 1.5 })).toBe(true);
    expect(inCone(cone, { x: 1.5, y: 5 })).toBe(false);
    expect(inCone(cone, { x: 9.5, y: 1.5 })).toBe(false);
  });
  it('canSee exige la ligne de vue mais sent la proximité', () => {
    expect(canSee(grid, [], cone, { x: 5, y: 1.5 })).toBe(true);
    expect(canSee(grid, [], { ...cone, pos: { x: 3.5, y: 2.5 } }, { x: 7.5, y: 2.5 })).toBe(false);
    // Juste derrière le garde : senti malgré le cône.
    expect(canSee(grid, [], { ...cone, pos: { x: 3.5, y: 1.5 } }, { x: 2.6, y: 1.5 })).toBe(true);
  });
  it('la fumée bloque la vue', () => {
    const smoke = [{ pos: { x: 3.5, y: 1.5 }, radius: 1.5, ttl: 5, maxTtl: 7 }];
    expect(smokeBlocks(smoke, { x: 1.5, y: 1.5 }, { x: 6, y: 1.5 })).toBe(true);
    expect(canSee(grid, smoke, cone, { x: 6, y: 1.5 })).toBe(false);
  });
  it('la détection est plus lente dans l’ombre, de loin et en discrétion', () => {
    const lit = detectionRate(0.9, 3, 7, 'walk', true);
    expect(detectionRate(0.1, 3, 7, 'walk', true)).toBeLessThan(lit * 0.3);
    expect(detectionRate(0.9, 6.5, 7, 'walk', true)).toBeLessThan(lit);
    expect(detectionRate(0.9, 3, 7, 'sneak', true)).toBeLessThan(lit);
    expect(detectionRate(0.9, 3, 7, 'run', true)).toBeGreaterThan(lit);
  });
  it('le son est atténué par les murs', () => {
    expect(hears(grid, { x: 3.5, y: 2.5 }, 3, { x: 6.2, y: 2.5 })).toBe(false);
    expect(hears(grid, { x: 3.5, y: 1.5 }, 3, { x: 6.2, y: 1.5 })).toBe(true);
    expect(hears(grid, { x: 1.5, y: 1.5 }, 2, { x: 8, y: 1.5 })).toBe(false);
  });
});
