import { describe, expect, it } from 'vitest';
import { findPath, floodDistances } from '../src/sim/pathfinding';
import { parseLevel } from '../src/world/level';
import { makeDef } from './helpers';

const grid = parseLevel(makeDef(['#######', '#S.#..#', '#..#..#', '#.....#', '#....E#', '#######'])).grid;

describe('pathfinding', () => {
  it('trouve un chemin contournant le mur', () => {
    const p = findPath(grid, 1, 1, 4, 1);
    expect(p).not.toBeNull();
    expect(p![p!.length - 1]).toEqual([4, 1]);
    for (const [x, y] of p!) expect(grid.solid(x, y)).toBe(false);
  });
  it('ne coupe jamais un coin de mur', () => {
    const p = findPath(grid, 2, 2, 4, 2)!;
    let prev: [number, number] = [2, 2];
    for (const c of p) {
      const dx = c[0] - prev[0];
      const dy = c[1] - prev[1];
      if (dx && dy) expect(grid.solid(prev[0] + dx, prev[1]) || grid.solid(prev[0], prev[1] + dy)).toBe(false);
      prev = c;
    }
  });
  it('renvoie [] si départ = arrivée, null si cible solide', () => {
    expect(findPath(grid, 1, 1, 1, 1)).toEqual([]);
    expect(findPath(grid, 1, 1, 3, 1)).toBeNull();
  });
  it('un coût infini interdit des cases', () => {
    const p = findPath(grid, 1, 1, 4, 1, (x, y) => (y === 3 && x === 3 ? Infinity : 0));
    expect(p).not.toBeNull();
    expect(p!.some(([x, y]) => x === 3 && y === 3)).toBe(false);
  });
  it('floodDistances donne -1 aux cases inaccessibles', () => {
    const d = floodDistances(grid, 1, 1);
    expect(d[1 * grid.width + 1]).toBe(0);
    expect(d[0]).toBe(-1);
    expect(d[4 * grid.width + 5]).toBeGreaterThan(0);
  });
});
