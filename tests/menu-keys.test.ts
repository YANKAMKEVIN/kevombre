import { describe, expect, it } from 'vitest';
import type { AppState } from '../src/app';
import { SaveStore } from '../src/save/save';
import type { HeistResult } from '../src/sim/score';
import { canvasThrows, escapeAction, focusTarget, tabTarget } from '../src/ui/menuKeys';
import { levelsScreen, resultScreen } from '../src/ui/screens';
import { LEVELS } from '../src/world/levels';

describe('Échap dans les menus', () => {
  it('revient à l’écran précédent depuis la carte, le briefing et les options', () => {
    expect(escapeAction('levels')).toBe('title');
    expect(escapeAction('brief')).toBe('levels');
    expect(escapeAction('options')).toBe('back');
  });

  it('ne fait rien sur le titre ni sur les écrans de fin (un appui réflexe ne fait pas perdre le résultat)', () => {
    const none: AppState[] = ['title', 'caught', 'result', 'finale', 'playing', 'paused'];
    for (const s of none) expect(escapeAction(s)).toBeNull();
  });
});

describe('appui sur le canvas', () => {
  it('à la souris, le clic gauche lance un caillou, pas les autres boutons', () => {
    expect(canvasThrows('mouse', 0, false)).toBe(true);
    expect(canvasThrows('mouse', 2, false)).toBe(false);
  });

  it('au doigt ou au stylet, seulement en mode visée (bouton ● puis toucher la cible)', () => {
    expect(canvasThrows('touch', 0, false)).toBe(false);
    expect(canvasThrows('pen', 0, false)).toBe(false);
    expect(canvasThrows('touch', 0, true)).toBe(true);
    expect(canvasThrows('pen', 0, true)).toBe(true);
  });
});

/** Faux conteneur : `querySelector` renvoie l'élément enregistré pour chaque sélecteur. */
function fakeRoot(found: Record<string, string>): ParentNode {
  return {
    querySelector: (sel: string) => (found[sel] ? ({ id: found[sel] } as unknown as Element) : null),
  } as unknown as ParentNode;
}

describe('focus à l’ouverture d’un écran', () => {
  it('préfère l’élément marqué, puis le bouton principal, puis le premier bouton actif', () => {
    const all = { '[data-focus]': 'marque', '.btn.primary': 'principal', 'button:not([disabled])': 'premier' };
    expect((focusTarget(fakeRoot(all)) as unknown as { id: string }).id).toBe('marque');
    const noMark = { '.btn.primary': 'principal', 'button:not([disabled])': 'premier' };
    expect((focusTarget(fakeRoot(noMark)) as unknown as { id: string }).id).toBe('principal');
    expect((focusTarget(fakeRoot({ 'button:not([disabled])': 'premier' })) as unknown as { id: string }).id).toBe('premier');
    expect(focusTarget(fakeRoot({}))).toBeNull();
  });

  it('la carte s’ouvre sur le dernier casse débloqué (un seul marqué)', () => {
    const save = new SaveStore(null);
    const marked = (html: string): string[] => [...html.matchAll(/data-testid="(level-\d)" data-focus/g)].map((m) => m[1]!);
    expect(marked(levelsScreen(LEVELS, save))).toEqual(['level-0']);
    save.submit(LEVELS[0]!.id, { stars: 1, time: 90, ghost: false, allLoot: false });
    save.submit(LEVELS[1]!.id, { stars: 2, time: 90, ghost: false, allLoot: false });
    expect(marked(levelsScreen(LEVELS, save))).toEqual(['level-2']);
  });
});

describe('écran de résultat', () => {
  const r: HeistResult = {
    stars: 2,
    rank: 'Ombre',
    time: 75,
    loot: 1,
    lootTotal: 2,
    alarms: 0,
    takedowns: 1,
    allLoot: false,
    ghost: true,
  } as HeistResult;

  it('range le bilan et les boutons en deux colonnes (téléphone couché), sans balise orpheline', () => {
    const html = resultScreen(LEVELS[0]!, r, true, false);
    expect(html.match(/class="res-col"/g)).toHaveLength(2);
    expect(html.match(/<div\b/g)!.length).toBe(html.match(/<\/div>/g)!.length);
    // Ordre de lecture conservé : bilan, chiffres, objectifs, boutons, export.
    const order = ['big-stars', 'class="stats"', 'class="goals"', 'data-testid="next"', 'export-replay'];
    const pos = order.map((k) => html.indexOf(k));
    expect(pos.every((p, i) => p > 0 && (i === 0 || p > pos[i - 1]!))).toBe(true);
  });
});

describe('Tab reste dans l’écran ouvert', () => {
  const items = ['jouer', 'casses', 'options'];

  it('passe au suivant, puis revient au premier après le dernier (sans sortir de la page)', () => {
    expect(tabTarget(items, 'jouer', false)).toBe('casses');
    expect(tabTarget(items, 'options', false)).toBe('jouer');
  });

  it('Maj+Tab remonte, et du premier repart du dernier', () => {
    expect(tabTarget(items, 'casses', true)).toBe('jouer');
    expect(tabTarget(items, 'jouer', true)).toBe('options');
  });

  it('focus hors de l’écran (page, bouton disparu) : Tab prend le premier, Maj+Tab le dernier', () => {
    expect(tabTarget(items, null, false)).toBe('jouer');
    expect(tabTarget(items, 'ailleurs', false)).toBe('jouer');
    expect(tabTarget(items, 'ailleurs', true)).toBe('options');
  });

  it('écran sans commande (en partie) : Tab ne fait rien', () => {
    expect(tabTarget([], null, false)).toBeNull();
    expect(tabTarget([], 'x', true)).toBeNull();
  });
});
