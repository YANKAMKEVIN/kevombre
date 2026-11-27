import { angleOf, dist, sub, wrapAngle } from '../core/math';
import { Tile } from '../world/tiles';
import type { Cell } from '../world/types';
import type { Game } from './game';

export type Interaction =
  | { kind: 'lock'; key: string; label: string; duration: number; cell: Cell }
  | { kind: 'switch'; key: string; label: string; duration: number; cell: Cell; group: number }
  | { kind: 'takedown'; key: string; label: string; duration: number; guard: number };

export const LOCKPICK_TIME = 1.4;
export const TAKEDOWN_TIME = 0.45;
export const TAKEDOWN_RANGE = 1.1;

/** Action disponible à proximité du joueur, par ordre de priorité. */
export function findInteraction(game: Game): Interaction | null {
  const p = game.player.pos;
  // Neutraliser un garde de dos, non alerté.
  for (const g of game.guards) {
    if (g.mode === 'stunned' || g.mode === 'alert' || g.seesPlayer) continue;
    if (dist(g.pos, p) > TAKEDOWN_RANGE) continue;
    const behind = Math.abs(wrapAngle(angleOf(sub(p, g.pos)) - g.facing)) > (100 * Math.PI) / 180;
    if (behind) return { kind: 'takedown', key: `ko${g.id}`, label: 'Neutraliser', duration: TAKEDOWN_TIME, guard: g.id };
  }
  for (const s of game.switches) {
    if (dist(s.pos, p) <= 0.95) {
      const on = game.lamps.find((l) => l.group === s.group)?.on ?? false;
      return {
        kind: 'switch',
        key: `sw${s.cell[0]},${s.cell[1]}`,
        label: on ? 'Éteindre' : 'Allumer',
        duration: 0.25,
        cell: s.cell,
        group: s.group,
      };
    }
  }
  const cx = Math.floor(p.x);
  const cy = Math.floor(p.y);
  for (let y = cy - 1; y <= cy + 1; y++) {
    for (let x = cx - 1; x <= cx + 1; x++) {
      if (game.grid.get(x, y) !== Tile.Locked) continue;
      const nx = Math.max(x, Math.min(p.x, x + 1));
      const ny = Math.max(y, Math.min(p.y, y + 1));
      if (Math.hypot(p.x - nx, p.y - ny) <= 0.45)
        return { kind: 'lock', key: `lock${x},${y}`, label: 'Crocheter', duration: LOCKPICK_TIME, cell: [x, y] };
    }
  }
  return null;
}
