import type { Game } from './game';

export interface HeistResult {
  stars: number;
  time: number;
  ghost: boolean;
  allLoot: boolean;
  loot: number;
  lootTotal: number;
  alarms: number;
  takedowns: number;
  /** Rang textuel affiché. */
  rank: string;
}

/** 1 étoile : évadé ; +1 : tout le butin ; +1 : aucune alarme (fantôme). */
export function scoreHeist(game: Game): HeistResult {
  const allLoot = game.lootTaken === game.lootTotal;
  const ghost = game.stats.alarms === 0;
  const escaped = game.status === 'escaped';
  const stars = escaped ? 1 + (allLoot ? 1 : 0) + (ghost ? 1 : 0) : 0;
  const fast = game.stats.time <= game.level.def.parTime;
  const rank = !escaped
    ? 'Raté'
    : stars === 3 && game.stats.takedowns === 0
      ? fast
        ? 'Spectre'
        : 'Fantôme'
      : stars === 3
        ? 'Ombre'
        : stars === 2
          ? 'Monte-en-l’air'
          : 'Apprenti';
  return {
    stars,
    time: game.stats.time,
    ghost,
    allLoot,
    loot: game.lootTaken,
    lootTotal: game.lootTotal,
    alarms: game.stats.alarms,
    takedowns: game.stats.takedowns,
    rank,
  };
}
