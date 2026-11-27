import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import {
  createGuard,
  guardCallToAlert,
  guardHearNoise,
  REACTION,
  stunGuard,
  STUN_TIME,
  updateGuard,
  type GuardContext,
} from '../src/sim/guard';
import { parseLevel } from '../src/world/level';
import type { GameEvent } from '../src/sim/types';
import { makeDef } from './helpers';

const grid = parseLevel(makeDef(['############', '#S.........#', '#..........#', '#.........E#', '############'])).grid;

function ctx(events: GameEvent[] = [], player = { x: 9.5, y: 2.5 }): GuardContext {
  return { grid, rng: new Rng(1), dt: 1 / 60, playerPos: player, alarm: false, emit: (e) => events.push(e) };
}

describe('garde', () => {
  it('suit sa ronde', () => {
    const g = createGuard(0, {
      patrol: [
        [1, 1],
        [8, 1],
      ],
      wait: 0,
    });
    const c = ctx();
    for (let i = 0; i < 60 * 6; i++) updateGuard(g, false, 0, c);
    expect(g.mode).toBe('patrol');
    expect(g.pos.x).toBeGreaterThan(5);
  });
  it('devient soupçonneux puis alerte quand il voit le joueur', () => {
    const ev: GameEvent[] = [];
    const g = createGuard(0, { patrol: [[1, 2]] });
    const c = ctx(ev);
    updateGuard(g, true, 0.5, c);
    for (let i = 0; i < 30; i++) updateGuard(g, true, 0.5, c);
    expect(['suspicious', 'investigate']).toContain(g.mode);
    expect(ev.some((e) => e.type === 'suspicious')).toBe(true);
    for (let i = 0; i < 200; i++) updateGuard(g, true, 0.5, c);
    expect(g.mode).toBe('alert');
    expect(ev.some((e) => e.type === 'alert')).toBe(true);
  });
  it('la jauge redescend quand le joueur disparaît', () => {
    const g = createGuard(0, { patrol: [[1, 2]] });
    g.suspicion = 0.15;
    const c = ctx();
    for (let i = 0; i < 120; i++) updateGuard(g, false, 0, c);
    expect(g.suspicion).toBe(0);
  });
  it('enquête sur un bruit puis retourne à sa ronde', () => {
    const g = createGuard(0, {
      patrol: [
        [1, 1],
        [3, 1],
      ],
      wait: 0,
    });
    const c = ctx();
    guardHearNoise(g, { x: 6.5, y: 2.5 }, false, c);
    expect(g.mode).toBe('investigate');
    let sawReturn = false;
    for (let i = 0; i < 60 * 30; i++) {
      updateGuard(g, false, 0, c);
      if (g.mode === 'return' || g.mode === 'patrol') sawReturn = true;
    }
    expect(sawReturn).toBe(true);
  });
  it('en alerte, perd la trace puis fouille', () => {
    const g = createGuard(0, { patrol: [[1, 1]] });
    const c = ctx();
    guardCallToAlert(g, { x: 5.5, y: 2.5 }, c);
    expect(g.mode).toBe('alert');
    for (let i = 0; i < 60 * 8; i++) updateGuard(g, false, 0, c);
    expect(['search', 'return', 'patrol']).toContain(g.mode);
  });
  it('a un temps de réaction avant de foncer', () => {
    const g = createGuard(0, { patrol: [[1, 2]] });
    const c = ctx([], { x: 5.5, y: 2.5 });
    guardCallToAlert(g, { x: 5.5, y: 2.5 }, c);
    const x0 = g.pos.x;
    for (let i = 0; i < 10; i++) updateGuard(g, true, 1, c);
    expect(g.alertTime).toBeLessThan(REACTION);
    expect(g.pos.x - x0).toBeLessThan(0.15);
  });
  it('assommé, il dort puis se réveille en fouille', () => {
    const g = createGuard(0, { patrol: [[1, 2]] });
    stunGuard(g);
    const c = ctx();
    for (let i = 0; i < 60 * (STUN_TIME - 1); i++) updateGuard(g, true, 1, c);
    expect(g.mode).toBe('stunned');
    for (let i = 0; i < 120; i++) updateGuard(g, false, 0, c);
    expect(g.mode).toBe('search');
  });
});
