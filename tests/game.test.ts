import { describe, expect, it } from 'vitest';
import { Tile } from '../src/world/tiles';
import { PLAYER_SPEED } from '../src/sim/player';
import { input, makeGame, ROOM, run } from './helpers';

describe('jeu', () => {
  it('le joueur se déplace aux trois allures', () => {
    for (const [inp, mode] of [
      [input({ move: { x: 1, y: 0 }, sneak: true }), 'sneak'],
      [input({ move: { x: 1, y: 0 } }), 'walk'],
      [input({ move: { x: 1, y: 0 }, run: true }), 'run'],
    ] as const) {
      const g = makeGame(ROOM);
      run(g, 0.5, inp);
      expect(g.player.mode).toBe(mode);
      expect(g.player.pos.x - 1.5).toBeCloseTo(PLAYER_SPEED[mode] * 0.5, 0);
    }
  });
  it('un joystick à demi-course donne la discrétion', () => {
    const g = makeGame(ROOM);
    run(g, 0.2, input({ move: { x: 0.3, y: 0 } }));
    expect(g.player.mode).toBe('sneak');
  });
  it('courir fait du bruit, la discrétion non', () => {
    const g = makeGame(ROOM);
    let noisy = 0;
    for (let i = 0; i < 60; i++) {
      g.step(input({ move: { x: 1, y: 0 }, run: true }), 1 / 60);
      noisy += g.noises.length;
    }
    expect(noisy).toBeGreaterThan(0);
    const h = makeGame(ROOM);
    let quiet = 0;
    for (let i = 0; i < 60; i++) {
      h.step(input({ move: { x: 1, y: 0 }, sneak: true }), 1 / 60);
      quiet += h.noises.length;
    }
    expect(quiet).toBe(0);
  });
  it('ramasse le butin et la cible ; la sortie ne s’ouvre qu’avec la cible', () => {
    const g = makeGame(['########', '#S$*..E#', '########']);
    expect(g.hasTarget).toBe(false);
    run(g, 0.7, input({ move: { x: 1, y: 0 } }));
    expect(g.lootTaken).toBe(1);
    run(g, 3, input({ move: { x: 1, y: 0 } }));
    expect(g.hasTarget).toBe(true);
    expect(g.status).toBe('escaped');
  });
  it('sans cible prise, la sortie ne fait rien', () => {
    const g = makeGame(['#######', '#*...S#', '#....E#', '#######']);
    run(g, 2, input({ move: { x: 0, y: 1 } }));
    expect(g.status).toBe('playing');
  });
  it('crocheter une grille immobilise puis l’ouvre', () => {
    const g = makeGame(['#######', '#S.L.E#', '#######'], { map: ['#######', '#SL.*E#', '#######'] });
    run(g, 0.4, input({ move: { x: 1, y: 0 } }));
    expect(g.interaction?.kind).toBe('lock');
    const before = g.player.pos.x;
    run(g, 0.5, input({ move: { x: 1, y: 0 }, interact: true }));
    expect(g.player.pos.x).toBeCloseTo(before, 3);
    expect(g.player.actionProgress).toBeGreaterThan(0.2);
    run(g, 1.2, input({ interact: true }));
    expect(g.grid.get(2, 1)).toBe(Tile.Door);
    expect(g.gridVersion).toBe(1);
  });
  it('un interrupteur éteint et rallume son groupe de lampes', () => {
    const g = makeGame(['#########', '#S..1...#', '#......E#', '#########'], { switches: [{ at: [1, 1], group: 1 }] });
    const lit = g.light.at({ x: 4.5, y: 1.5 });
    g.step(input(), 1 / 60);
    expect(g.interaction?.kind).toBe('switch');
    run(g, 0.3, input({ interact: true }));
    expect(g.lamps[0]!.on).toBe(false);
    expect(g.light.at({ x: 4.5, y: 1.5 })).toBeLessThan(lit);
    run(g, 0.1, input());
    run(g, 0.3, input({ interact: true }));
    expect(g.lamps[0]!.on).toBe(true);
  });
  it('le caillou retombe, fait du bruit et attire un garde', () => {
    const g = makeGame(['############', '#S.........#', '#..........#', '#.........E#', '############'], {
      guards: [{ patrol: [[9, 3]] }],
    });
    g.guards[0]!.facing = 0;
    const land = g.pebbleLanding({ x: 7.5, y: 3.5 });
    expect(land.x).toBeGreaterThan(5);
    g.step(input({ throwAt: { x: 7.5, y: 3.5 } }), 1 / 60);
    expect(g.gadgets.pebbles).toBe(1);
    run(g, 1);
    expect(g.guards[0]!.mode).toBe('investigate');
  });
  it('le caillou s’arrête devant un mur et la portée est limitée', () => {
    const g = makeGame(['#######', '#S.#..#', '#....E#', '#######']);
    expect(g.pebbleLanding({ x: 5, y: 1.5 }).x).toBeLessThan(3);
    const h = makeGame(['####################', '#S.................#', '#.................E#', '####################']);
    expect(h.pebbleLanding({ x: 18, y: 1.5 }).x).toBeCloseTo(7.5);
  });
  it('le fumigène se dissipe et consomme une charge', () => {
    const g = makeGame(ROOM);
    g.step(input({ smoke: true }), 1 / 60);
    expect(g.smokes.length).toBe(1);
    expect(g.gadgets.smoke).toBe(0);
    g.step(input({ smoke: true }), 1 / 60);
    expect(g.smokes.length).toBe(1);
    run(g, 8);
    expect(g.smokes.length).toBe(0);
  });
  it('un garde qui voit le joueur en pleine lumière finit par l’attraper', () => {
    const g = makeGame(['##########', '#S..0....#', '#........#', '#.......E#', '##########'], {
      guards: [{ patrol: [[6, 1]] }],
    });
    g.guards[0]!.facing = Math.PI;
    run(g, 15);
    expect(g.stats.alarms).toBe(1);
    expect(g.status).toBe('caught');
  });
  it('on peut neutraliser un garde de dos', () => {
    const g = makeGame(['##########', '#S.......#', '#........#', '#.......E#', '##########'], {
      guards: [{ patrol: [[2, 1]] }],
    });
    g.guards[0]!.facing = 0;
    g.guards[0]!.waitLeft = 0;
    g.step(input({ sneak: true }), 1 / 60);
    expect(g.interaction?.kind).toBe('takedown');
    run(g, 0.6, input({ interact: true, sneak: true }));
    expect(g.guards[0]!.mode).toBe('stunned');
    expect(g.stats.takedowns).toBe(1);
  });
  it('une caméra qui repère le joueur déclenche l’alarme et appelle un garde', () => {
    const g = makeGame(['##########', '#S..0....#', '#........#', '#.......E#', '##########'], {
      cameras: [{ at: [5, 1], angle: 180, sweep: 0, period: 5 }],
      guards: [{ patrol: [[8, 3]] }],
    });
    run(g, 14);
    expect(g.stats.alarms).toBeGreaterThanOrEqual(1);
    expect(['alert', 'search']).toContain(g.guards[0]!.mode);
  });
  it('l’alarme retombe avec le temps', () => {
    const g = makeGame(ROOM);
    g.alarmTimer = 1;
    run(g, 1.2);
    expect(g.alarm).toBe(false);
  });
  it('est déterministe pour une même graine', () => {
    const a = makeGame(
      ROOM,
      {
        guards: [
          {
            patrol: [
              [3, 2],
              [7, 2],
            ],
          },
        ],
      },
      9,
    );
    const b = makeGame(
      ROOM,
      {
        guards: [
          {
            patrol: [
              [3, 2],
              [7, 2],
            ],
          },
        ],
      },
      9,
    );
    run(a, 5);
    run(b, 5);
    expect(a.guards[0]!.pos).toEqual(b.guards[0]!.pos);
  });
});
