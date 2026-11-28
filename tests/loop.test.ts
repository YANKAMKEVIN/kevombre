import { describe, expect, it } from 'vitest';
import { FixedLoop, SIM_DT, type FrameScheduler } from '../src/core/loop';

/** Ordonnanceur manuel : on fait avancer le temps image par image. */
class FakeScheduler implements FrameScheduler {
  t = 0;
  pending: ((now: number) => void) | null = null;
  requests = 0;
  request(cb: (now: number) => void): number {
    this.pending = cb;
    return ++this.requests;
  }
  cancel(): void {
    this.pending = null;
  }
  now(): number {
    return this.t;
  }
  frame(ms: number): void {
    this.t += ms;
    const cb = this.pending;
    this.pending = null;
    cb?.(this.t);
  }
}

function setup() {
  const s = new FakeScheduler();
  let steps = 0;
  let renders = 0;
  const loop = new FixedLoop(
    () => steps++,
    () => renders++,
    s,
  );
  return { s, loop, steps: () => steps, renders: () => renders };
}

describe('boucle à pas fixe', () => {
  it('fait 60 pas de simulation par seconde quel que soit le rythme d’affichage', () => {
    for (const fps of [30, 60, 120, 144]) {
      const { s, loop, steps } = setup();
      loop.start();
      for (let i = 0; i < fps; i++) s.frame(1000 / fps);
      expect(Math.abs(steps() - 60)).toBeLessThanOrEqual(1);
    }
  });
  it('plafonne une longue image (pas de rattrapage géant)', () => {
    const { s, loop, steps } = setup();
    loop.start();
    s.frame(5000);
    expect(steps()).toBeLessThanOrEqual(Math.ceil(0.25 / SIM_DT));
  });
  it('accélère avec speed (bot de test)', () => {
    const { s, loop, steps } = setup();
    loop.speed = 8;
    loop.start();
    for (let i = 0; i < 60; i++) s.frame(1000 / 60);
    expect(steps()).toBeGreaterThanOrEqual(470);
  });
  it('onglet caché : plus aucun pas ni rendu, et pas de rattrapage au retour', () => {
    const { s, loop, steps, renders } = setup();
    loop.start();
    s.frame(16);
    loop.setSuspended(true);
    expect(s.pending).toBeNull();
    expect(loop.active).toBe(false);
    const st = steps();
    const r = renders();
    s.frame(10_000);
    expect(steps()).toBe(st);
    expect(renders()).toBe(r);
    s.t += 60_000; // une minute en arrière-plan
    loop.setSuspended(false);
    s.frame(1000 / 60);
    expect(steps() - st).toBeLessThanOrEqual(2);
    expect(renders()).toBe(r + 1);
  });
  it('stop arrête la boucle, et un double start ne crée pas deux boucles', () => {
    const { s, loop } = setup();
    loop.start();
    loop.start();
    expect(s.requests).toBe(1);
    loop.stop();
    expect(s.pending).toBeNull();
    loop.setSuspended(true);
    loop.setSuspended(false);
    expect(s.pending).toBeNull();
  });
});
