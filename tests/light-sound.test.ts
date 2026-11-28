import { describe, expect, it } from 'vitest';
import { AMBIENT, computeLight, LightMap } from '../src/sim/light';
import { hears } from '../src/sim/perception';
import { movePlayer, createPlayer } from '../src/sim/player';
import { parseLevel } from '../src/world/level';
import { Tile } from '../src/world/tiles';
import { input, makeDef, makeGame, run } from './helpers';

// Une lampe (0) dans la salle de gauche, un mur plein au milieu.
const MAP = ['#############', '#S....#.....#', '#..0..#.....#', '#.....#....E#', '#############'];

function lightSetup() {
  const L = parseLevel(makeDef(MAP));
  const lamps = L.lamps.map((l) => ({
    cell: l.cell,
    pos: { x: l.cell[0] + 0.5, y: l.cell[1] + 0.5 },
    group: l.group,
    radius: l.radius,
    on: true,
  }));
  const map = new LightMap(L.grid);
  map.rebuild(lamps);
  return { L, lamps, map };
}

describe('lumière et ombre', () => {
  it('la lampe éclaire autour d’elle et décroît avec la distance', () => {
    const { map } = lightSetup();
    const near = map.at({ x: 3.6, y: 2.6 });
    const far = map.at({ x: 1.2, y: 3.8 });
    expect(near).toBeGreaterThan(0.8);
    expect(far).toBeLessThan(near);
    expect(far).toBeGreaterThanOrEqual(AMBIENT);
  });
  it('un mur projette une ombre nette : derrière, seule la lumière ambiante reste', () => {
    const { map } = lightSetup();
    expect(map.at({ x: 7.5, y: 2.5 })).toBeCloseTo(AMBIENT, 5);
  });
  it('éteindre la lampe ramène tout à l’ambiante', () => {
    const { map, lamps } = lightSetup();
    lamps[0]!.on = false;
    map.rebuild(lamps);
    expect(map.at({ x: 3.5, y: 2.5 })).toBeCloseTo(AMBIENT, 5);
  });
  it('les murs et le hors-carte sont sombres, la lumière est plafonnée à 1', () => {
    const { L, lamps, map } = lightSetup();
    expect(map.at({ x: 6.5, y: 2.5 })).toBe(0);
    expect(map.at({ x: -3, y: 2 })).toBe(AMBIENT);
    expect(map.at({ x: 2, y: 99 })).toBe(AMBIENT);
    const many = [0, 1, 2, 3].map(() => ({ ...lamps[0]! }));
    expect(computeLight(L.grid, many, { x: 3.5, y: 2.5 })).toBe(1);
  });
  it('la carte correspond au calcul exact au centre des sous-cases', () => {
    const { L, lamps, map } = lightSetup();
    for (const p of [
      { x: 1.25, y: 1.25 },
      { x: 4.75, y: 3.25 },
      { x: 9.25, y: 2.75 },
    ])
      expect(map.at(p)).toBeCloseTo(computeLight(L.grid, lamps, p), 5);
  });
  it('dans le noir, un garde met beaucoup plus longtemps à repérer le joueur', () => {
    const timeToAlert = (lampOn: boolean): number => {
      const g = makeGame(['##########', '#S...0...#', '#........#', '#.......E#', '##########'], {
        guards: [{ patrol: [[8, 1]] }],
      });
      g.guards[0]!.facing = Math.PI;
      g.guards[0]!.waitLeft = 99;
      if (!lampOn) {
        g.lamps[0]!.on = false;
        g.light.rebuild(g.lamps);
      }
      g.player.pos = { x: 4.5, y: 1.5 };
      let t = 0;
      while (g.guards[0]!.mode !== 'alert' && t < 30) {
        g.step(input(), 1 / 60);
        t += 1 / 60;
      }
      return t;
    };
    expect(timeToAlert(false)).toBeGreaterThan(timeToAlert(true) * 2);
  });
});

describe('bruit', () => {
  const surfaces = ['#########', '#S......#', '#.,,,,..#', '#.::::.E#', '#########'];
  const stepNoise = (row: number, mode: 'sneak' | 'walk' | 'run'): number => {
    const L = parseLevel(makeDef(surfaces));
    const p = createPlayer({ x: 1.5, y: row + 0.5 });
    p.pos.x = 2.1;
    let max = 0;
    for (let i = 0; i < 40; i++) {
      const r = movePlayer(
        p,
        L.grid,
        input({ move: { x: 1, y: 0 }, sneak: mode === 'sneak', run: mode === 'run' }),
        1 / 60,
        false,
      );
      max = Math.max(max, r.noise);
    }
    return max;
  };
  it('le tapis étouffe, le gravier crisse, la course porte loin', () => {
    const L = parseLevel(makeDef(surfaces));
    expect(L.grid.get(3, 2)).toBe(Tile.Carpet);
    expect(L.grid.get(3, 3)).toBe(Tile.Gravel);
    const floor = stepNoise(1, 'walk');
    expect(stepNoise(2, 'walk')).toBeLessThan(floor);
    expect(stepNoise(3, 'walk')).toBeGreaterThan(floor);
    expect(stepNoise(1, 'run')).toBeGreaterThan(floor * 2);
    // En discrétion : silence sur parquet et tapis, léger crissement sur gravier.
    expect(stepNoise(1, 'sneak')).toBe(0);
    expect(stepNoise(2, 'sneak')).toBe(0);
    expect(stepNoise(3, 'sneak')).toBeGreaterThan(0);
  });
  it('un garde entend la course à travers la salle mais pas à travers deux murs', () => {
    const g = makeGame(['##############', '#S...........#', '#............#', '#...........E#', '##############'], {
      guards: [{ patrol: [[10, 2]] }],
    });
    g.guards[0]!.facing = 0;
    g.guards[0]!.waitLeft = 99;
    run(g, 1.4, input({ move: { x: 1, y: 0 }, run: true }));
    expect(g.guards[0]!.mode).toBe('investigate');
    const grid = parseLevel(makeDef(['###########', '#S..#.#...#', '#...#.#..E#', '###########'])).grid;
    expect(hears(grid, { x: 2.5, y: 1.5 }, 5.2, { x: 8.5, y: 1.5 })).toBe(false);
    expect(hears(grid, { x: 3.5, y: 1.5 }, 5.2, { x: 5.5, y: 1.5 })).toBe(true);
    expect(hears(grid, { x: 2.5, y: 1.5 }, 5.2, { x: 5.5, y: 1.5 })).toBe(false);
  });
  it('le bruit d’un caillou fait enquêter le garde à l’endroit de l’impact, pas sur le joueur', () => {
    const g = makeGame(['##############', '#S...........#', '#............#', '#...........E#', '##############'], {
      guards: [{ patrol: [[11, 1]] }],
    });
    g.guards[0]!.waitLeft = 99;
    g.step(input({ throwAt: { x: 6.5, y: 3.5 } }), 1 / 60);
    run(g, 1);
    const gd = g.guards[0]!;
    expect(gd.mode).toBe('investigate');
    expect(gd.lastKnown!.x).toBeGreaterThan(4);
    expect(Math.abs(gd.lastKnown!.x - g.player.pos.x)).toBeGreaterThan(2);
  });
});
