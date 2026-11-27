import { LEVELS } from '../src/world/levels';
import { parseLevel } from '../src/world/level';
import { floodDistances } from '../src/sim/pathfinding';
for (const def of LEVELS) {
  try {
    const L = parseLevel(def);
    const d = floodDistances(L.grid, L.start[0], L.start[1], (x, y) => L.grid.solid(x, y) && L.grid.get(x, y) !== 6);
    const at = (c: readonly [number, number]) => d[c[1] * L.grid.width + c[0]];
    const issues: string[] = [];
    for (const c of [...L.loot, ...(L.target ? [L.target] : []), ...L.exits]) if (at(c) === -1) issues.push('unreach ' + c);
    def.guards.forEach((g, i) =>
      g.patrol.forEach((c) => {
        if (L.grid.solid(c[0], c[1])) issues.push(`guard${i} solid ${c}`);
      }),
    );
    (def.cameras ?? []).forEach((c, i) => {
      if (L.grid.solid(c.at[0], c.at[1])) issues.push(`cam${i} solid`);
    });
    (def.switches ?? []).forEach((c, i) => {
      if (L.grid.solid(c.at[0], c.at[1])) issues.push(`sw${i} solid`);
    });
    console.log(def.id, L.grid.width + 'x' + L.grid.height, issues.join('; ') || 'ok');
  } catch (e) {
    console.log(def.id, 'ERR', (e as Error).message);
  }
}
