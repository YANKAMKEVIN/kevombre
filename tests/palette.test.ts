import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { type Deficiency, type Rgb, contrast, deltaE, hex, simulate } from './support/vision';

const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
const token = (name: string): Rgb => {
  const m = css.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!m) throw new Error(`jeton introuvable : ${name}`);
  return hex(m[1]!);
};
/** Couleur translucide posée sur un fond opaque (alpha composé, comme à l'écran). */
const over = (c: Rgb, a: number, bg: Rgb): Rgb => c.map((v, i) => v * a + bg[i]! * (1 - a)) as Rgb;
// Voile des écrans de pause et de fin : le plan à 86 % sur le casse en cours (pire cas : une lampe du décor derrière).
const voile = over(token('night'), 0.86, [255, 207, 122]);
// Fonds du HUD : rgba(10, 20, 40, 0.78) sur un sol éclairé du casse.
const hud = over([10, 20, 40], 0.78, [120, 110, 90]);
const CVD: Deficiency[] = ['protanopie', 'deutéranopie', 'tritanopie'];

describe('palette : lisibilité (4,5:1 au moins)', () => {
  it('textes posés sur le plan (bleu nuit), sur son voile et sur les fonds du HUD', () => {
    for (const bg of [token('night'), token('ink'), voile, hud]) {
      for (const fg of ['text', 'muted', 'repere-clair', 'torche', 'danger'] as const) {
        expect(contrast(token(fg), bg), `${fg}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
  it('textes tracés sur le calque : encre, crayon, vert de repérage et crayon rouge', () => {
    for (const bg of [token('calque'), token('calque-pli')]) {
      for (const fg of ['encre', 'crayon', 'repere-encre', 'rouge'] as const) {
        expect(contrast(token(fg), bg), `${fg}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
  it('texte du bouton d’action, sur le calque comme sur son surlignage jaune torche', () => {
    for (const bg of ['calque', 'torche'] as const) {
      expect(contrast(token('encre'), token(bg)), bg).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('la palette de la planche est bien celle du jeu', () => {
    expect(css).toMatch(/--night:\s*#0f1b33/i);
    expect(css).toMatch(/--repere:\s*#0e8f6e/i);
    expect(css).toMatch(/--calque:\s*#edede6/i);
    expect(css).toMatch(/--torche:\s*#f2d14b/i);
  });
  it('le trait de repérage (trajets, repères) se voit sur le plan comme sur le calque (3:1 au moins)', () => {
    for (const bg of ['night', 'calque'] as const) expect(contrast(token('repere'), token(bg)), bg).toBeGreaterThanOrEqual(3);
  });
});

describe('palette : daltonisme (ΔE ≥ 10 entre deux couleurs qui portent une règle)', () => {
  it('réussi (vert, ✓) et raté (rouge, ✗) restent distincts, sur le calque comme sur le plan', () => {
    for (const d of CVD) {
      expect(deltaE(simulate(token('repere-encre'), d), simulate(token('rouge'), d)), d).toBeGreaterThanOrEqual(10);
      expect(deltaE(simulate(token('repere-clair'), d), simulate(token('danger'), d)), d).toBeGreaterThanOrEqual(10);
    }
  });
  it('étoile gagnée (encre pleine) et manquante (contour) restent distinctes', () => {
    for (const d of CVD)
      expect(deltaE(simulate(token('encre'), d), simulate(token('star-off'), d)), d).toBeGreaterThanOrEqual(10);
  });
  it('le surlignage du bouton d’action se distingue du calque', () => {
    for (const d of CVD) expect(deltaE(simulate(token('torche'), d), simulate(token('calque'), d)), d).toBeGreaterThanOrEqual(10);
  });
});

describe('jamais la couleur seule', () => {
  it('objectifs ✓/✗, verdict de rejeu ✓/✗, étoile manquante creuse, raison d’échec signée', () => {
    const screens = readFileSync(new URL('../src/ui/screens.ts', import.meta.url), 'utf8');
    expect(screens).toContain("${r.allLoot ? '✓' : '✗'}");
    expect(screens).toContain("${r.ghost ? '✓' : '✗'}");
    expect(screens).toContain('✓ Rejeu fidèle');
    expect(screens).toContain('✗ Le rejeu a divergé');
    expect(screens).toContain('<b aria-hidden="true">!</b>');
    const grille = readFileSync(new URL('../src/ui/grille.css', import.meta.url), 'utf8');
    expect(grille).toMatch(/\.star:not\(\.on\)\s*\{[^}]*color: transparent;[^}]*-webkit-text-stroke/);
  });
});
