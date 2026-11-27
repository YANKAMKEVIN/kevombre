import { LEVELS } from '../src/world/levels';
import { parseLevel } from '../src/world/level';
import { Game } from '../src/sim/game';
import { runBot } from '../src/bot/bot';
const only = process.argv[2];
for (const def of LEVELS) {
  if (only && def.id !== only) continue;
  for (const seed of (process.env.SEEDS ?? '1,2,3').split(',').map(Number)) {
    const g = new Game(parseLevel(def), seed);
    const t0 = Date.now();
    const r = runBot(g, 1500);
    console.log(
      def.id,
      seed,
      r.status,
      r.time.toFixed(1) + 's',
      'alarms',
      r.alarms,
      `loot ${r.loot}/${r.lootTotal}`,
      `pos ${g.player.pos.x.toFixed(1)},${g.player.pos.y.toFixed(1)}`,
      Date.now() - t0 + 'ms',
    );
  }
}
