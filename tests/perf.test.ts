import { describe, expect, it } from 'vitest';
import { Game } from '../src/sim/game';
import { visibilityFan } from '../src/sim/geometry';
import { idleInput } from '../src/sim/types';
import { parseLevel } from '../src/world/level';
import { LEVELS } from '../src/world/levels';

describe('budget de performance (mobile)', () => {
  it('visibilityFan réutilise le tampon fourni et donne le même résultat', () => {
    const g = new Game(parseLevel(LEVELS[0]!), 1);
    const buf = new Float32Array((36 + 1) * 2);
    const a = visibilityFan(g.grid, g.player.pos, 0, 1.2, 7, 36, buf);
    expect(a).toBe(buf);
    expect(Array.from(a)).toEqual(Array.from(visibilityFan(g.grid, g.player.pos, 0, 1.2, 7, 36)));
    expect(() => visibilityFan(g.grid, g.player.pos, 0, 1.2, 7, 36, new Float32Array(4))).toThrow(RangeError);
  });

  it('une minute de simulation du plus grand niveau tient largement dans le budget', () => {
    const def = [...LEVELS].sort((a, b) => b.map.length * b.map[0]!.length - a.map.length * a.map[0]!.length)[0]!;
    const g = new Game(parseLevel(def), 1);
    const input = idleInput();
    // Le joueur reste caché hors carte : on mesure gardes, caméras et perception seuls.
    g.player.pos = { x: 1.5, y: 1.5 };
    const t0 = performance.now();
    for (let i = 0; i < 3600 && g.status === 'playing'; i++) g.step(input, 1 / 60);
    const ms = performance.now() - t0;
    // 3600 pas = 60 s de jeu ; budget très large (≈ 0,4 ms par pas) pour rester stable en CI.
    expect(ms).toBeLessThan(1500);
  });

  it('les noises d’un pas sont vidés au pas suivant sans réallouer le tableau', () => {
    const g = new Game(parseLevel(LEVELS[0]!), 1);
    const ref = g.noises;
    for (let i = 0; i < 30; i++) g.step({ ...idleInput(), move: { x: 1, y: 0 }, run: true }, 1 / 60);
    expect(g.noises).toBe(ref);
  });
});
