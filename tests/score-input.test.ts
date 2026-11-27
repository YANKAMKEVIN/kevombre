import { describe, expect, it } from 'vitest';
import { InputState, RUN_THRESHOLD } from '../src/input/input';
import { scoreHeist } from '../src/sim/score';
import { makeGame } from './helpers';

describe('score', () => {
  const finished = (alarms: number, allLoot: boolean) => {
    const g = makeGame(['#######', '#S$*.E#', '#..$..#', '#######']);
    g.status = 'escaped';
    g.stats.alarms = alarms;
    g.loot.forEach((l) => (l.taken = l.isTarget || allLoot));
    g.stats.time = 10;
    return scoreHeist(g);
  };
  it('3 étoiles = évasion + tout le butin + aucune alarme', () => {
    expect(finished(0, true).stars).toBe(3);
    expect(finished(0, true).rank).toBe('Spectre');
    expect(finished(1, true).stars).toBe(2);
    expect(finished(0, false).stars).toBe(2);
    expect(finished(2, false).stars).toBe(1);
  });
  it('aucune étoile si non évadé', () => {
    const g = makeGame(['#####', '#S*E#', '#####']);
    expect(scoreHeist(g).stars).toBe(0);
  });
});

describe('entrées', () => {
  it('combine les touches et normalise la diagonale', () => {
    const s = new InputState();
    s.keyDown('KeyW');
    s.keyDown('KeyD');
    const i = s.sample();
    expect(Math.hypot(i.move.x, i.move.y)).toBeCloseTo(1);
    expect(i.move.y).toBeLessThan(0);
  });
  it('Maj = course, C bascule la discrétion', () => {
    const s = new InputState();
    s.keyDown('KeyD');
    s.keyDown('ShiftLeft');
    expect(s.sample().run).toBe(true);
    s.keyUp('ShiftLeft');
    s.keyDown('KeyC');
    expect(s.sample().sneak).toBe(true);
    s.keyDown('KeyC');
    expect(s.sample().sneak).toBe(false);
  });
  it('le joystick module l’allure et les actions ponctuelles ne valent qu’une fois', () => {
    const s = new InputState();
    s.joystick = { x: 1, y: 0 };
    expect(s.sample().run).toBe(RUN_THRESHOLD <= 1);
    s.joystick = { x: 0.3, y: 0 };
    expect(s.sample().run).toBe(false);
    s.queueThrow({ x: 2, y: 3 });
    s.keyDown('KeyR');
    const a = s.sample();
    expect(a.throwAt).toEqual({ x: 2, y: 3 });
    expect(a.smoke).toBe(true);
    const b = s.sample();
    expect(b.throwAt).toBeNull();
    expect(b.smoke).toBe(false);
  });
  it('clear remet tout à zéro', () => {
    const s = new InputState();
    s.keyDown('KeyW');
    s.interactButton = true;
    s.clear();
    const i = s.sample();
    expect(i.move).toEqual({ x: 0, y: 0 });
    expect(i.interact).toBe(false);
  });
});
