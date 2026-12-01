/**
 * Mots de fin de casse (module pur, sans DOM) : titres de victoire qui varient, phrase qui nomme
 * la performance, prochaine récompense, et raison d'un échec avec la règle à retenir.
 */
import type { HeistResult } from '../sim/score';
import { formatTime } from './format';

/** Titres de l'écran de victoire : ils changent d'une évasion à l'autre. */
export const WIN_TITLES = [
  'Évasion réussie',
  'Disparu dans la nuit',
  'Envolé avant l’aube',
  'Le butin est à vous',
  'Une ombre parmi les ombres',
  'À pas de velours',
  'La nuit vous couvre',
  'Personne ne vous a suivi',
] as const;

/** Titre de victoire tiré d'une graine (casse, nombre d'évasions, temps). */
export function winTitle(seed: number): string {
  const n = WIN_TITLES.length;
  return WIN_TITLES[((Math.floor(seed) % n) + n) % n]!;
}

/** Graine du titre : deux évasions de suite n'ont presque jamais le même. */
export function titleSeed(levelIndex: number, heists: number, time: number): number {
  return levelIndex * 7 + heists * 3 + Math.floor(time * 10);
}

const pl = (n: number, one: string, many: string): string => `${n} ${n > 1 ? many : one}`;

/** Une phrase qui nomme ce que le joueur vient de faire. */
export function performanceLine(r: HeistResult, parTime: number): string {
  const left = r.lootTotal - r.loot;
  if (r.stars === 3) {
    const ahead = Math.floor(parTime - r.time);
    return ahead >= 1
      ? `Tout le butin, pas une alarme, et ${ahead} s d’avance sur la référence.`
      : `Tout le butin et pas une alarme, en ${formatTime(r.time)}.`;
  }
  if (r.ghost) {
    const rest = left > 1 ? `${left} pièces de butin vous attendent` : 'une pièce de butin vous attend';
    return `Pas une alarme en ${formatTime(r.time)}, mais ${rest} encore.`;
  }
  if (r.allLoot) return `Tout le butin en poche, malgré ${pl(r.alarms, 'alarme', 'alarmes')}.`;
  return `La pièce maîtresse est à vous, malgré ${pl(r.alarms, 'alarme', 'alarmes')} et ${pl(left, 'pièce oubliée', 'pièces oubliées')}.`;
}

/** Ce qui attend le joueur : affiché en dernier sur l'écran de victoire. */
export function nextReward(r: HeistResult, parTime: number, nextLevel: string | null): string {
  if (!r.allLoot) return `Prochaine étoile : rafler tout le butin (encore ${r.lootTotal - r.loot}).`;
  if (!r.ghost) return 'Prochaine étoile : s’évader sans déclencher la moindre alarme.';
  if (r.takedowns > 0) return 'Rang Spectre : refaire le casse sans neutraliser un seul garde.';
  if (r.time > parTime) return `Rang Spectre : passer sous la référence de ${formatTime(parTime)}.`;
  return nextLevel ? `Rang Spectre décroché. Casse suivant : ${nextLevel}.` : 'Rang Spectre décroché. L’épilogue vous attend.';
}

/** Ce qu'on sait de l'instant où l'Ombre s'est fait prendre (lu dans la partie, jamais modifiée). */
export interface CaughtFacts {
  /** L'Ombre se tenait dans la lumière. */
  lit: boolean;
  /** Elle courait (pas bruyants). */
  running: boolean;
  /** Une alarme a sonné pendant le casse. */
  alarm: boolean;
}

/** Pourquoi le casse a échoué, et la règle à retenir pour la prochaine fois. */
export function caughtReason(f: CaughtFacts): { why: string; rule: string } {
  if (f.lit)
    return {
      why: 'Un garde vous a vu en pleine lumière.',
      rule: 'Restez dans l’ombre : dans le noir, on vous repère bien moins vite.',
    };
  if (f.running)
    return {
      why: 'Vous couriez : vos pas ont attiré le garde.',
      rule: 'La course s’entend de loin : près d’un garde, avancez doucement.',
    };
  if (f.alarm)
    return {
      why: 'L’alarme a lancé les gardes à vos trousses.',
      rule: 'Quand l’alarme sonne, cachez-vous : elle finit par retomber.',
    };
  return {
    why: 'Un garde vous a surpris de trop près.',
    rule: 'Attendez qu’il ait le dos tourné avant de passer.',
  };
}
