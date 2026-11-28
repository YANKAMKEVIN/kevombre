import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { cameraFacingAt, createCamera, updateCamera } from '../src/sim/camera';
import { createGuard, setGuardTarget, updateGuard, type GuardContext } from '../src/sim/guard';
import { findInteraction, LOCKPICK_TIME } from '../src/sim/interact';
import { scoreHeist } from '../src/sim/score';
import { parseLevel } from '../src/world/level';
import { Tile } from '../src/world/tiles';
import { input, makeDef, makeGame, ROOM, run } from './helpers';

describe('caméras', () => {
  const cam = () => createCamera(0, { at: [4, 4], angle: 90, sweep: 60, period: 4 });
  it('balayent entre base ± sweep/2', () => {
    const c = cam();
    const base = Math.PI / 2;
    const half = (30 * Math.PI) / 180;
    expect(cameraFacingAt(c, 0)).toBeCloseTo(base);
    expect(cameraFacingAt(c, 0.25)).toBeCloseTo(base + half);
    expect(cameraFacingAt(c, 0.75)).toBeCloseTo(base - half);
    let min = Infinity;
    let max = -Infinity;
    for (let i = 0; i < 4 * 60; i++) {
      updateCamera(c, false, 0, 1 / 60);
      min = Math.min(min, c.facing);
      max = Math.max(max, c.facing);
    }
    expect(max).toBeLessThanOrEqual(base + half + 1e-9);
    expect(min).toBeGreaterThanOrEqual(base - half - 1e-9);
  });
  it('se fige sur une cible suspecte, puis déclenche et se met en pause', () => {
    const c = cam();
    for (let i = 0; i < 20; i++) updateCamera(c, true, 1, 1 / 60);
    const phase = c.phase;
    updateCamera(c, true, 1, 1 / 60);
    expect(c.phase).toBe(phase);
    let fired = false;
    for (let i = 0; i < 120 && !fired; i++) fired = updateCamera(c, true, 1, 1 / 60);
    expect(fired).toBe(true);
    expect(c.cooldown).toBeGreaterThan(0);
    // Pendant le gel, la caméra ne redéclenche pas.
    for (let i = 0; i < 60; i++) expect(updateCamera(c, true, 5, 1 / 60)).toBe(false);
  });
  it('la jauge redescend quand le joueur sort du champ', () => {
    const c = cam();
    c.suspicion = 0.6;
    for (let i = 0; i < 60 * 3; i++) updateCamera(c, false, 0, 1 / 60);
    expect(c.suspicion).toBe(0);
  });
  it('dans la partie, une caméra regardant ailleurs ne voit pas le joueur', () => {
    const g = makeGame(['##########', '#S..0....#', '#........#', '#.......E#', '##########'], {
      cameras: [{ at: [5, 1], angle: 0, sweep: 0, period: 5 }],
    });
    run(g, 5);
    expect(g.stats.alarms).toBe(0);
    expect(g.cameras[0]!.suspicion).toBe(0);
  });
});

describe('interactions', () => {
  it('la neutralisation n’est proposée que de dos, jamais de face', () => {
    const g = makeGame(ROOM, { guards: [{ patrol: [[2, 1]] }] });
    const gd = g.guards[0]!;
    gd.facing = Math.PI; // regarde le joueur (à l'ouest)
    expect(findInteraction(g)?.kind).not.toBe('takedown');
    gd.facing = 0;
    expect(findInteraction(g)?.kind).toBe('takedown');
    gd.mode = 'alert';
    expect(findInteraction(g)?.kind).not.toBe('takedown');
  });
  it('un garde neutralisé n’est plus une menace et se réveille plus tard', () => {
    const g = makeGame(ROOM, { guards: [{ patrol: [[2, 1]] }] });
    g.guards[0]!.facing = 0;
    g.guards[0]!.waitLeft = 99;
    run(g, 0.6, input({ interact: true, sneak: true }));
    expect(g.guards[0]!.mode).toBe('stunned');
    run(g, 3, input({ move: { x: 0, y: 0 } }));
    expect(g.guards[0]!.seesPlayer).toBe(false);
    expect(g.stats.alarms).toBe(0);
  });
  it('relâcher le bouton annule le crochetage en cours', () => {
    const g = makeGame(['#######', '#SL.*E#', '#######']);
    g.player.pos = { x: 1.75, y: 1.5 };
    run(g, LOCKPICK_TIME * 0.6, input({ interact: true }));
    expect(g.player.actionProgress).toBeGreaterThan(0.4);
    g.step(input(), 1 / 60);
    expect(g.player.actionProgress).toBe(0);
    run(g, LOCKPICK_TIME * 0.6, input({ interact: true }));
    expect(g.grid.get(2, 1)).toBe(Tile.Locked);
  });
  it('crocheter fait un petit bruit et rouvre le passage aux gardes et à la lumière', () => {
    const g = makeGame(['#######', '#SL.*E#', '#######']);
    g.player.pos = { x: 1.75, y: 1.5 };
    const lv = g.lightVersion;
    const events: string[] = [];
    for (let i = 0; i < 100 && g.grid.get(2, 1) === Tile.Locked; i++) {
      g.step(input({ interact: true }), 1 / 60);
      for (const e of g.drainEvents()) events.push(e.type);
    }
    expect(events).toContain('unlock');
    expect(g.lightVersion).toBe(lv + 1);
    expect(g.noises.some((n) => n.fromPlayer && n.radius > 0)).toBe(true);
  });
  it('aucune interaction loin de tout', () => {
    const g = makeGame(ROOM);
    g.player.pos = { x: 5, y: 3 };
    expect(findInteraction(g)).toBeNull();
  });
});

describe('rondes des gardes', () => {
  const grid = parseLevel(makeDef(['############', '#S.........#', '#..##......#', '#.........E#', '############'])).grid;
  const ctx: GuardContext = { grid, rng: new Rng(3), dt: 1 / 60, playerPos: { x: 1, y: 1 }, alarm: false, emit: () => {} };
  it('parcourt tous ses points dans l’ordre et boucle', () => {
    const g = createGuard(0, {
      patrol: [
        [1, 1],
        [9, 1],
        [9, 3],
        [1, 3],
      ],
      wait: 0.2,
    });
    const visited: number[] = [];
    for (let i = 0; i < 60 * 40; i++) {
      const before = g.patrolIndex;
      updateGuard(g, false, 0, ctx);
      if (g.patrolIndex !== before) visited.push(before);
    }
    expect(visited.slice(0, 5)).toEqual([1, 2, 3, 0, 1]);
  });
  it('contourne les murs (chemin A*) sans jamais entrer dans un mur', () => {
    const g = createGuard(0, {
      patrol: [
        [2, 3],
        [5, 1],
      ],
      wait: 0,
    });
    for (let i = 0; i < 60 * 20; i++) {
      updateGuard(g, false, 0, ctx);
      expect(grid.solid(Math.floor(g.pos.x), Math.floor(g.pos.y))).toBe(false);
    }
  });
  it('une cible inaccessible est refusée proprement', () => {
    const g = createGuard(0, { patrol: [[1, 1]] });
    expect(setGuardTarget(g, grid, { x: 3.5, y: 2.5 })).toBe(false);
    expect(g.path).toEqual([]);
  });
  it('pendant une alarme, les gardes vont plus vite', () => {
    const mk = () =>
      createGuard(0, {
        patrol: [
          [1, 1],
          [10, 1],
        ],
        wait: 0,
      });
    const a = mk();
    const b = mk();
    for (let i = 0; i < 60; i++) {
      updateGuard(a, false, 0, ctx);
      updateGuard(b, false, 0, { ...ctx, alarm: true });
    }
    expect(b.pos.x).toBeGreaterThan(a.pos.x);
  });
});

describe('score détaillé', () => {
  const finish = (opts: { alarms?: number; takedowns?: number; time?: number; allLoot?: boolean }) => {
    const g = makeGame(['#######', '#S$*.E#', '#######'], { parTime: 30 });
    g.status = 'escaped';
    g.stats.alarms = opts.alarms ?? 0;
    g.stats.takedowns = opts.takedowns ?? 0;
    g.stats.time = opts.time ?? 10;
    for (const l of g.loot) l.taken = l.isTarget || (opts.allLoot ?? true);
    return scoreHeist(g);
  };
  it('les rangs suivent étoiles, temps et neutralisations', () => {
    expect(finish({}).rank).toBe('Spectre');
    expect(finish({ time: 31 }).rank).toBe('Fantôme');
    expect(finish({ takedowns: 1 }).rank).toBe('Ombre');
    expect(finish({ alarms: 1 }).rank).toBe('Monte-en-l’air');
    expect(finish({ alarms: 1, allLoot: false }).rank).toBe('Apprenti');
  });
  it('rapporte le butin et les statistiques', () => {
    const r = finish({ alarms: 2, takedowns: 1, allLoot: false });
    expect(r).toMatchObject({ loot: 0, lootTotal: 1, alarms: 2, takedowns: 1, ghost: false, allLoot: false, stars: 1 });
  });
  it('une partie ratée vaut « Raté »', () => {
    const g = makeGame(['#######', '#S$*.E#', '#######']);
    g.status = 'caught';
    expect(scoreHeist(g).rank).toBe('Raté');
  });
});
