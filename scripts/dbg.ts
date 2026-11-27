import { LEVELS } from '../src/world/levels';
import { parseLevel } from '../src/world/level';
import { Game } from '../src/sim/game';
import { InfiltrationBot } from '../src/bot/bot';
import { dangerMap } from '../src/bot/danger';
const id = process.argv[2];
const T = Number(process.argv[3]);
const g = new Game(parseLevel(LEVELS.find((l) => l.id === id)!), 1);
const bot = new InfiltrationBot(g);
while (g.stats.time < T && g.status === 'playing') g.step(bot.next(1 / 60), 1 / 60);
{
  const d = dangerMap(g);
  for (let y = 0; y < g.grid.height; y++) {
    let row = '';
    for (let x = 0; x < g.grid.width; x++) {
      const pl = Math.floor(g.player.pos.x) === x && Math.floor(g.player.pos.y) === y;
      const gu = g.guards.some((q) => Math.floor(q.pos.x) === x && Math.floor(q.pos.y) === y);
      row += pl
        ? '@'
        : gu
          ? 'G'
          : g.grid.solid(x, y)
            ? '#'
            : d[y * g.grid.width + x]! & 3
              ? 'X'
              : d[y * g.grid.width + x]
                ? 'x'
                : '.';
    }
    console.log(row);
  }
}
console.log(
  g.player.pos,
  (bot as any).path,
  g.guards.map((q) => q.mode + ' ' + q.pos.x.toFixed(1) + ',' + q.pos.y.toFixed(1)),
);
