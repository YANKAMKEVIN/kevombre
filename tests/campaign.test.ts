import { describe, expect, it } from 'vitest';
import { runBot } from '../src/bot/bot';
import { Game } from '../src/sim/game';
import { parseLevel } from '../src/world/level';
import { LEVELS } from '../src/world/levels';

/**
 * Parcours complet : le bot d'infiltration joue toute la campagne comme un joueur,
 * en recommençant un casse s'il se fait prendre (graines successives).
 */
describe('campagne complète par le bot', () => {
  for (const def of LEVELS) {
    it(`réussit « ${def.name} »`, () => {
      let attempts = 0;
      let escaped = false;
      let lastAlarms = 0;
      for (let seed = 1; seed <= 6 && !escaped; seed++) {
        attempts++;
        const g = new Game(parseLevel(def), seed);
        const r = runBot(g, 1200);
        escaped = r.status === 'escaped';
        lastAlarms = r.alarms;
        if (escaped) {
          expect(r.loot).toBe(r.lootTotal);
          expect(g.hasTarget).toBe(true);
        }
      }
      expect(escaped).toBe(true);
      expect(attempts).toBeLessThanOrEqual(4);
      expect(lastAlarms).toBeGreaterThanOrEqual(0);
    }, 120_000);
  }

  it('réussit les trois premiers casses en fantôme (aucune alarme) avec la graine 1', () => {
    for (const def of LEVELS.slice(0, 3)) {
      const r = runBot(new Game(parseLevel(def), 1), 1200);
      expect(r.status).toBe('escaped');
      expect(r.alarms).toBe(0);
    }
  }, 120_000);
});
