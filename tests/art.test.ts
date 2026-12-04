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

describe('identité « Pénombre »', () => {
  it('le titre, le logo et le manifeste portent le nom du jeu', async () => {
    const { readFileSync } = await import('node:fs');
    expect(readFileSync('index.html', 'utf8')).toContain('<title>Pénombre</title>');
    expect(titleScreen(false)).toContain('<h1 class="logo" aria-label="Pénombre">');
    const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8')) as {
      name: string;
      icons: { src: string }[];
    };
    expect(manifest.name).toBe('Pénombre');
    for (const icon of manifest.icons) expect(existsSync(`public/${icon.src}`), icon.src).toBe(true);
  });
});
