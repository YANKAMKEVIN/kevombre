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
// Panneau des fenêtres : rgba(13, 16, 34, 0.86) sur la nuit (pire cas : rien de plus sombre derrière).
const panel = over([13, 16, 34], 0.86, token('night'));
const CVD: Deficiency[] = ['protanopie', 'deutéranopie', 'tritanopie'];

describe('palette : lisibilité (4,5:1 au moins)', () => {
  it('textes sur la nuit et sur le panneau', () => {
    for (const bg of [token('night'), token('ink'), panel]) {
      for (const fg of ['text', 'muted', 'brass', 'jade', 'danger'] as const) {
        expect(contrast(token(fg), bg), `${fg}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
  it('texte du bouton d’action, du haut au bas de son dégradé', () => {
    for (const bg of ['action-hi', 'action-lo'] as const) {
      expect(contrast(token('on-action'), token(bg)), bg).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('fond nuit et texte clair légèrement teinté, jamais noir pur ni blanc pur', () => {
    expect(css).not.toMatch(/--night:\s*#000(000)?\b/i);
    expect(css).not.toMatch(/--text:\s*#fff(fff)?\b/i);
  });
});

describe('palette : daltonisme (ΔE ≥ 10 entre deux couleurs qui portent une règle)', () => {
  it('réussi (jade, ✓) et raté (rouge, ✗) restent distincts', () => {
    for (const d of CVD) expect(deltaE(simulate(token('jade'), d), simulate(token('danger'), d)), d).toBeGreaterThanOrEqual(10);
  });
  it('étoile gagnée (laiton plein) et manquante (contour) restent distinctes', () => {
    for (const d of CVD)
      expect(deltaE(simulate(token('brass'), d), simulate(token('star-off'), d)), d).toBeGreaterThanOrEqual(10);
  });
  it('bouton d’action et boutons discrets se distinguent sur la nuit', () => {
    for (const d of CVD)
      expect(deltaE(simulate(token('action-lo'), d), simulate(token('night'), d)), d).toBeGreaterThanOrEqual(10);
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
