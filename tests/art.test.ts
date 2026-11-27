import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { artUrl, briefScreen, caughtScreen, finaleScreen, titleScreen } from '../src/ui/screens';
import { LEVELS } from '../src/world/levels';

const ART_IDS = ['titre', 'ombre', 'garde', 'fin', ...LEVELS.map((l) => l.id)];

describe('illustrations', () => {
  it('construit une URL relative et assainie', () => {
    expect(artUrl('galerie')).toBe('art/galerie.webp');
    expect(artUrl('../x"y')).toBe('art/xy.webp');
  });

  it('chaque illustration référencée existe dans public/art', () => {
    for (const id of ART_IDS) expect(existsSync(`public/${artUrl(id)}`), id).toBe(true);
  });

  it('les écrans posent leur illustration', () => {
    expect(titleScreen(false)).toContain('art/titre.webp');
    expect(caughtScreen()).toContain('art/garde.webp');
    expect(finaleScreen(3, 18)).toContain('art/fin.webp');
    for (const [i, l] of LEVELS.entries()) expect(briefScreen(l, i)).toContain(artUrl(l.id));
  });
});
