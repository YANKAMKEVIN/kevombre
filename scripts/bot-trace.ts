import { LEVELS } from '../src/world/levels';
import { parseLevel } from '../src/world/level';
import { Game } from '../src/sim/game';
import { InfiltrationBot } from '../src/bot/bot';
const id = process.argv[2];
const seed = Number(process.argv[3] ?? 1);
const def = LEVELS.find((l) => l.id === id)!;
const g = new Game(parseLevel(def), seed);
const bot = new InfiltrationBot(g);
let lastLog = -1;
while (g.status === 'playing' && g.stats.time < 900) {
  g.step(bot.next(1 / 60), 1 / 60);
  for (const e of g.drainEvents())
    if (e.type !== 'step') console.log(g.stats.time.toFixed(1), e.type, e.pos.x.toFixed(1), e.pos.y.toFixed(1));
  const t = Math.floor(g.stats.time / Number(process.env.EVERY ?? 5));
  if (t !== lastLog) {
    lastLog = t;
    console.log(
      `  t=${g.stats.time.toFixed(0)} p=${g.player.pos.x.toFixed(1)},${g.player.pos.y.toFixed(1)} goal=${bot.goalLabel} path=${(bot as any).path.length}:${JSON.stringify((bot as any).path.slice(0, 3))} flee=${(bot as any).fleeing} guards=` +
        g.guards.map((x) => `${x.mode}@${x.pos.x.toFixed(0)},${x.pos.y.toFixed(0)}/${x.suspicion.toFixed(2)}`).join(' '),
    );
  }
}
console.log(g.status);
