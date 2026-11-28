import { describe, expect, it } from 'vitest';
import { InfiltrationBot } from '../src/bot/bot';
import { Game } from '../src/sim/game';
import { playReplay, ReplayRecorder, stateHash } from '../src/sim/replay';
import { scoreHeist } from '../src/sim/score';
import { parseLevel } from '../src/world/level';
import { LEVELS } from '../src/world/levels';

const DT = 1 / 60;

/**
 * Solveur : pour chaque casse, le bot doit trouver (en quelques graines) une partie
 * « fantôme » : évasion avec tout le butin, sans jamais déclencher d'alarme ni
 * qu'un garde passe en alerte. La partie trouvée est ensuite rejouée à l'identique
 * à partir des seules entrées enregistrées.
 */
describe('chaque casse est réussissable sans être repéré', () => {
  for (const def of LEVELS) {
    it(`« ${def.name} » en fantôme 3 étoiles, puis rejeu identique`, () => {
      let found: { seed: number; game: Game; rec: ReplayRecorder } | null = null;
      for (let seed = 1; seed <= 4 && !found; seed++) {
        const game = new Game(parseLevel(def), seed);
        const bot = new InfiltrationBot(game);
        const rec = new ReplayRecorder(def.id, seed, DT);
        let everAlert = false;
        while (game.status === 'playing' && game.stats.time < 1200) {
          const i = bot.next(DT);
          rec.push(i);
          game.step(i, DT);
          if (game.guards.some((g) => g.mode === 'alert')) everAlert = true;
        }
        if (game.status === 'escaped' && game.stats.alarms === 0 && !everAlert) found = { seed, game, rec };
      }
      expect(found, 'aucune partie fantôme trouvée').not.toBeNull();
      const r = scoreHeist(found!.game);
      expect(r.stars).toBe(3);
      expect(r.ghost).toBe(true);
      expect(r.allLoot).toBe(true);
      const again = new Game(parseLevel(def), found!.seed);
      playReplay(again, found!.rec.replay);
      expect(again.status).toBe('escaped');
      expect(stateHash(again)).toBe(stateHash(found!.game));
    }, 120_000);
  }
});
