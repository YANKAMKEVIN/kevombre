import { existsSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cartouche, cheminTrajet, cote, planFond, rondeTorche, TRAJET } from '../src/ui/calque/decor';
import {
  briefScreen,
  caughtScreen,
  finaleScreen,
  levelsScreen,
  optionsScreen,
  pauseScreen,
  titleScreen,
} from '../src/ui/screens';
import { SaveStore } from '../src/save/save';
import { LEVELS } from '../src/world/levels';

const lire = (f: string): string => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
const feuilles = ['style.css', 'ui/calque/calque.css', 'ui/calque/plan.css', 'ui/hud.css', 'ui/compact.css', 'ui/grille.css'];
const css = feuilles.map(lire).join('\n');

describe('identité « plan de cambriolage sur calque » : décor', () => {
  it('le trajet part du bas de l’écran, finit sur la cible et reste dans le plan', () => {
    expect(TRAJET.length).toBeGreaterThanOrEqual(4);
    expect(TRAJET[0]!.y).toBeGreaterThan(90);
    expect(TRAJET[TRAJET.length - 1]!.y).toBeLessThan(20);
    for (const p of TRAJET) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(100);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(100);
    }
  });

  it('le tracé en pointillés et la ronde de la torche sortent des mêmes points', () => {
    expect(
      cheminTrajet([
        { x: 1, y: 2 },
        { x: 3, y: 4 },
      ]),
    ).toBe('M1 2L3 4');
    expect(
      rondeTorche([
        { x: 1, y: 2 },
        { x: 3, y: 4 },
      ]),
    ).toBe('--x0:1vw;--y0:2vh;--x1:3vw;--y1:4vh');
    const html = planFond();
    expect(html).toContain(`d="${cheminTrajet()}"`);
    expect(html).toContain(`style="${rondeTorche()}"`);
    // L'animation CSS lit exactement autant d'étapes que le trajet a de points.
    const plan = lire('ui/calque/plan.css');
    const etapes = [...plan.matchAll(/translate\(var\(--x(\d)\), var\(--y\1\)\)/g)].map((m) => Number(m[1]));
    expect(new Set(etapes)).toEqual(new Set(TRAJET.map((_, i) => i)));
  });

  it('le décor ne porte aucune information : caché aux lecteurs d’écran, sauf la cote lisible', () => {
    expect(planFond()).toContain('class="plan" aria-hidden="true"');
    expect(cartouche(['A', 'B'])).toBe('<div class="cartouche" aria-hidden="true"><span>A</span><span>B</span></div>');
    expect(cote('3 m')).toContain('aria-hidden="true"');
    expect(cote('3 m', true)).toBe('<p class="cote"><span>3 m</span></p>');
  });
});

describe('identité : écrans', () => {
  it('le verbe du jeu remplace « Jouer » et « Commencer »', () => {
    expect(titleScreen(false)).toContain('<span>Passer à l’acte</span>');
    expect(titleScreen(true)).toContain('<span>Reprendre le casse</span>');
    expect(briefScreen(LEVELS[0]!, 0)).toContain('>Entrer</button>');
    expect(pauseScreen()).toContain('>Se replier</button>');
    for (const html of [titleScreen(false), titleScreen(true), briefScreen(LEVELS[0]!, 0)]) {
      expect(html).not.toMatch(/>\s*(Jouer|Commencer|Continuer)\s*</);
    }
  });

  it('l’accueil pose le plan, la feuille du titre (nom lisible) et la photo de repérage', () => {
    const html = titleScreen(false, { index: 0, name: 'La Galerie endormie' });
    expect(html).toContain('class="plan"');
    expect(html).toContain('class="torche"');
    expect(html).toContain('<h1 class="logo" aria-label="Pénombre">');
    expect(html).toContain('<figure class="reperage"');
    expect(html).toContain('Casse I · La Galerie endormie');
    expect(html.match(/btn primary/g)).toHaveLength(1);
  });

  it('chaque feuille de menu porte son cartouche', () => {
    const save = new SaveStore(null);
    for (const html of [
      titleScreen(false),
      briefScreen(LEVELS[0]!, 0),
      pauseScreen(),
      caughtScreen(),
      optionsScreen(save),
      finaleScreen(3, 18),
    ]) {
      expect(html).toContain('class="cartouche"');
    }
    // La carte : une fiche par étape du trajet, chacune avec sa photo de repérage et son repère.
    const carte = levelsScreen(LEVELS, save);
    expect(carte.match(/class="card-photo"/g)).toHaveLength(LEVELS.length);
    expect(carte.match(/class="card-num"/g)).toHaveLength(LEVELS.length);
  });
});

describe('identité : feuilles de style', () => {
  it('la police de titre est embarquée, avec sa licence', () => {
    const polices = lire('ui/calque/polices.css');
    for (const f of ['latin', 'latin-ext']) {
      const nom = `major-mono-display-${f}-400-normal.woff2`;
      expect(polices).toContain(`./fonts/${nom}`);
      expect(statSync(`src/ui/calque/fonts/${nom}`).size).toBeGreaterThan(8000);
    }
    expect(existsSync('src/ui/calque/fonts/OFL-MajorMonoDisplay.txt')).toBe(true);
    expect(lire('style.css')).toMatch(/--title:\s*'Major Mono Display'/);
    // Aucune police ni image tirée du réseau.
    expect(css + polices).not.toMatch(/url\(\s*['"]?(https?:)?\/\//);
  });

  it('les composants génériques ont disparu : ni laiton, ni pastilles, ni flou plein écran', () => {
    expect(css).not.toMatch(/--brass|--action-hi|Cinzel/);
    expect(css).not.toMatch(/backdrop-filter/);
    expect(lire('main.ts')).not.toContain('cinzel');
    // Boutons : des cases à angles droits.
    expect(css).toMatch(/\.btn \{[^}]*border-radius: 0;/);
    // HUD : butin, chrono et pause sans coins arrondis (les seuls ronds sont les repères tactiles).
    const hud = lire('ui/hud.css');
    for (const sel of ['.hud-loot,\n.hud-time', '.hud-pause', '.hud-toast,\n.coach-tip', '.hud-prompt']) {
      const bloc = hud.slice(hud.indexOf(`${sel} {`), hud.indexOf('}', hud.indexOf(`${sel} {`)));
      expect(bloc.length, sel).toBeGreaterThan(10);
      expect(bloc, sel).not.toMatch(/border-radius: (?!0)/);
    }
  });

  it('le mouvement signature n’anime que transform et s’arrête en mouvement réduit', () => {
    const plan = lire('ui/calque/plan.css');
    const ronde = plan.slice(plan.indexOf('@keyframes ronde'), plan.indexOf('@media (prefers-reduced-motion: reduce)'));
    const props = [...ronde.matchAll(/^\s+([a-z-]+):/gm)].map((m) => m[1]);
    expect(new Set(props)).toEqual(new Set(['transform']));
    expect(plan).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.torche \{\s*animation: none;/);
    expect(lire('style.css')).toMatch(/\.reduced-motion \* \{\s*animation: none !important;/);
  });

  it('le focus clavier reste un trait net (en plus du halo de la torche)', () => {
    expect(css).toMatch(/\.btn:focus-visible \{\s*outline: 2px solid var\(--encre\);/);
    expect(css).toMatch(/\.card:focus-visible,\s*\.opt input:focus-visible \{\s*outline: 2px solid var\(--encre\);/);
  });

  it('les cibles des boutons font au moins 48 px (44 px en téléphone couché)', () => {
    expect(css).toMatch(/\.btn \{[^}]*min-height: 48px;/);
    expect(css).toMatch(/\.btn\.small \{[^}]*min-height: 48px;/);
  });
});
