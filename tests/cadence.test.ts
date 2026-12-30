import { describe, expect, it } from 'vitest';
import { RenderCadence } from '../src/render/cadence';

describe('budget du décor des menus', () => {
  it('limite les halos à 15 rendus/s tout en conservant le temps d’animation', () => {
    const cadence = new RenderCadence();
    cadence.next(0, false);
    const frames: number[] = [];
    for (let i = 0; i < 120; i++) {
      const dt = cadence.next(1 / 120, false);
      if (dt !== null) frames.push(dt);
    }
    expect(frames).toHaveLength(15);
    expect(frames.reduce((sum, dt) => sum + dt, 0)).toBeCloseTo(1);
  });

  it('affiche immédiatement un nouvel écran et ne limite pas le jeu', () => {
    const cadence = new RenderCadence();
    expect(cadence.next(0, false)).toBe(0);
    expect(cadence.next(1 / 120, false)).toBeNull();
    cadence.invalidate();
    expect(cadence.next(1 / 120, false)).toBeCloseTo(1 / 60);
    for (let i = 0; i < 120; i++) expect(cadence.next(1 / 120, true)).toBeCloseTo(1 / 120);
  });
});
