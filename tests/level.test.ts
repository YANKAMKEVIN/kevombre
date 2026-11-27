import { describe, expect, it } from 'vitest';
import { floodDistances } from '../src/sim/pathfinding';
import { LevelError, parseLevel } from '../src/world/level';
import { LEVELS } from '../src/world/levels';
import { Tile } from '../src/world/tiles';
import { makeDef, ROOM } from './helpers';

describe('parseLevel', () => {
  it('lit départ, sortie, butin, cible et lampes', () => {
    const L = parseLevel(makeDef(['#######', '#S.$1.#', '#.,*0.#', '#....E#', '#######']));
    expect(L.start).toEqual([1, 1]);
    expect(L.exits).toEqual([[5, 3]]);
    expect(L.loot).toEqual([[3, 1]]);
    expect(L.target).toEqual([3, 2]);
    expect(L.lamps.map((l) => l.group)).toEqual([1, 0]);
    expect(L.grid.get(5, 3)).toBe(Tile.Exit);
    // Le marqueur hérite du sol voisin (tapis à gauche de la cible).
    expect(L.grid.get(3, 2)).toBe(Tile.Carpet);
  });
  it('rejette les cartes invalides', () => {
    expect(() => parseLevel(makeDef(['#####', '#...#', '#####']))).toThrow(LevelError);
    expect(() => parseLevel(makeDef(['#####', '#S?E#', '#####']))).toThrow(/inconnu/);
    expect(() => parseLevel(makeDef(['#####', '#SSE#', '#####']))).toThrow(/plusieurs/);
    expect(() => parseLevel(makeDef(['#####', '#S.E.', '#####']))).toThrow(/bord/);
    expect(() => parseLevel(makeDef(['##', '#S']))).toThrow(/petite/);
  });
  it('accepte la salle de test', () => {
    expect(() => parseLevel(makeDef(ROOM))).not.toThrow();
  });
});

describe.each(LEVELS.map((l, i) => [i, l] as const))('niveau %i', (_i, def) => {
  const L = parseLevel(def);
  const passable = (x: number, y: number): boolean => L.grid.solid(x, y) && L.grid.get(x, y) !== Tile.Locked;
  const d = floodDistances(L.grid, L.start[0], L.start[1], passable);
  const reach = (c: readonly [number, number]): boolean => (d[c[1] * L.grid.width + c[0]] ?? -1) >= 0;

  it('a une cible, du butin et une sortie accessibles', () => {
    expect(L.target).not.toBeNull();
    expect(L.loot.length).toBeGreaterThan(0);
    for (const c of [...L.loot, L.target!, ...L.exits]) expect(reach(c)).toBe(true);
  });
  it('place gardes, caméras et interrupteurs sur des cases praticables', () => {
    for (const g of def.guards) for (const c of g.patrol) expect(L.grid.solid(c[0], c[1])).toBe(false);
    for (const c of def.cameras ?? []) expect(L.grid.solid(c.at[0], c.at[1])).toBe(false);
    for (const s of def.switches ?? []) {
      expect(L.grid.solid(s.at[0], s.at[1])).toBe(false);
      expect(L.lamps.some((l) => l.group === s.group)).toBe(true);
    }
  });
  it('a des métadonnées complètes', () => {
    expect(def.name.length).toBeGreaterThan(3);
    expect(def.brief.length).toBeGreaterThanOrEqual(2);
    expect(def.parTime).toBeGreaterThan(0);
  });
});

it('les identifiants de niveaux sont uniques', () => {
  expect(new Set(LEVELS.map((l) => l.id)).size).toBe(LEVELS.length);
});
