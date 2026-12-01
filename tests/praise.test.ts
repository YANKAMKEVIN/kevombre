import { describe, expect, it } from 'vitest';
import type { HeistResult } from '../src/sim/score';
import { caughtReason, nextReward, performanceLine, titleSeed, WIN_TITLES, winTitle } from '../src/ui/praise';
import { caughtScreen, resultScreen } from '../src/ui/screens';
import { LEVELS } from '../src/world/levels';

const res = (over: Partial<HeistResult>): HeistResult => ({
  stars: 3,
  time: 40,
  ghost: true,
  allLoot: true,
  loot: 2,
  lootTotal: 2,
  alarms: 0,
  takedowns: 0,
  rank: 'Spectre',
  ...over,
});

describe('victoire : titre, exploit, prochaine récompense', () => {
  it('8 titres distincts, qui varient d’une évasion à l’autre', () => {
    expect(new Set(WIN_TITLES).size).toBe(8);
    const seen = new Set<string>();
    for (let heists = 0; heists < 30; heists++) seen.add(winTitle(titleSeed(heists % 6, heists, 30 + heists * 1.37)));
    expect(seen.size).toBeGreaterThanOrEqual(6);
    // Deux évasions de suite sur le même casse, au même temps : le titre change.
    expect(winTitle(titleSeed(0, 4, 50))).not.toBe(winTitle(titleSeed(0, 5, 50)));
    expect(WIN_TITLES).toContain(winTitle(-17));
  });

  it('la phrase nomme la performance', () => {
    expect(performanceLine(res({}), 70)).toBe('Tout le butin, pas une alarme, et 30 s d’avance sur la référence.');
    expect(performanceLine(res({ time: 80 }), 70)).toBe('Tout le butin et pas une alarme, en 1:20.0.');
    expect(performanceLine(res({ stars: 2, allLoot: false, loot: 1 }), 70)).toBe(
      'Pas une alarme en 0:40.0, mais une pièce de butin vous attend encore.',
    );
    expect(performanceLine(res({ stars: 2, allLoot: false, loot: 0, lootTotal: 3 }), 70)).toContain(
      '3 pièces de butin vous attendent',
    );
    expect(performanceLine(res({ stars: 2, ghost: false, alarms: 2 }), 70)).toBe('Tout le butin en poche, malgré 2 alarmes.');
    expect(performanceLine(res({ stars: 1, ghost: false, alarms: 1, allLoot: false, loot: 0 }), 70)).toBe(
      'La pièce maîtresse est à vous, malgré 1 alarme et 2 pièces oubliées.',
    );
  });

  it('la prochaine récompense dit quoi viser, du butin au rang Spectre puis au casse suivant', () => {
    expect(nextReward(res({ allLoot: false, loot: 1 }), 70, 'L’Hôtel Lumière')).toBe(
      'Prochaine étoile : rafler tout le butin (encore 1).',
    );
    expect(nextReward(res({ ghost: false }), 70, null)).toBe('Prochaine étoile : s’évader sans déclencher la moindre alarme.');
    expect(nextReward(res({ takedowns: 1 }), 70, null)).toContain('sans neutraliser');
    expect(nextReward(res({ time: 90 }), 70, null)).toBe('Rang Spectre : passer sous la référence de 1:10.0.');
    expect(nextReward(res({}), 70, 'L’Hôtel Lumière')).toBe('Rang Spectre décroché. Casse suivant : L’Hôtel Lumière.');
    expect(nextReward(res({}), 70, null)).toContain('épilogue');
  });

  it('l’écran de victoire déroule sa file toutes les 300 ms, la récompense en dernier', () => {
    const html = resultScreen(LEVELS[0]!, res({}), true, false, undefined, 'À pas de velours', 'L’Hôtel Lumière');
    const order = [...html.matchAll(/style="--i:(\d+)"/g)].map((m) => Number(m[1]));
    expect(order).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(html.indexOf('data-testid="reward"')).toBeGreaterThan(html.indexOf('class="goals"'));
    expect(html).toContain('À pas de velours');
    // Après une victoire, on rejoue ; « Revanche » n'a de sens qu'après une défaite.
    expect(html).not.toContain('Revanche');
    expect(html).toContain('Rejouer');
  });
});

describe('échec : court, dit pourquoi, relance en un toucher', () => {
  it('nomme la faute et la règle à retenir', () => {
    expect(caughtReason({ lit: true, running: true, alarm: true }).why).toContain('pleine lumière');
    expect(caughtReason({ lit: false, running: true, alarm: true }).rule).toContain('La course s’entend');
    expect(caughtReason({ lit: false, running: false, alarm: true }).why).toContain('alarme');
    expect(caughtReason({ lit: false, running: false, alarm: false }).rule).toContain('dos tourné');
  });

  it('l’écran d’échec affiche la raison et un seul bouton principal « Réessayer »', () => {
    const html = caughtScreen(undefined, caughtReason({ lit: true, running: false, alarm: false }));
    expect(html).toContain('pleine lumière');
    expect(html.match(/btn primary/g)).toHaveLength(1);
    expect(html).toMatch(/data-testid="retry">Réessayer</);
  });
});
