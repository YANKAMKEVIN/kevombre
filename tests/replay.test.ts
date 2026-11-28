import { describe, expect, it } from 'vitest';
import { InfiltrationBot } from '../src/bot/bot';
import { Game } from '../src/sim/game';
import { parseReplay, playReplay, ReplayRecorder, stateHash } from '../src/sim/replay';
import { parseLevel } from '../src/world/level';
import { LEVELS } from '../src/world/levels';
import { input } from './helpers';

const DT = 1 / 60;

function recordBot(levelIndex: number, seed: number, maxTime = 1200): { game: Game; rec: ReplayRecorder } {
  const def = LEVELS[levelIndex]!;
  const game = new Game(parseLevel(def), seed);
  const bot = new InfiltrationBot(game);
  const rec = new ReplayRecorder(def.id, seed, DT);
  while (game.status === 'playing' && game.stats.time < maxTime) {
    const i = bot.next(DT);
    rec.push(i);
    game.step(i, DT);
  }
  return { game, rec };
}

function replayOn(levelId: string, seed: number, rec: ReplayRecorder): Game {
  const def = LEVELS.find((l) => l.id === levelId)!;
  const g = new Game(parseLevel(def), seed);
  playReplay(g, rec.replay);
  return g;
}

describe('rejeu déterministe', () => {
  it('rejouer les entrées du bot redonne exactement la même partie', () => {
    const { game, rec } = recordBot(0, 1);
    expect(game.status).toBe('escaped');
    const again = replayOn(rec.replay.level, rec.replay.seed, rec);
    expect(again.status).toBe('escaped');
    expect(again.stats).toEqual(game.stats);
    expect(stateHash(again)).toBe(stateHash(game));
  }, 60_000);

  it('le rejeu survit à un aller-retour JSON et se compresse par plages', () => {
    const { game, rec } = recordBot(1, 2);
    const text = JSON.stringify(rec.replay);
    const parsed = parseReplay(text);
    expect(parsed).not.toBeNull();
    // Beaucoup moins de plages que de pas : les entrées identiques sont regroupées.
    expect(rec.replay.runs.length).toBeLessThan(rec.steps);
    const g = new Game(parseLevel(LEVELS[1]!), 2);
    playReplay(g, parsed!);
    expect(stateHash(g)).toBe(stateHash(game));
  }, 60_000);

  it('une autre graine fait diverger la partie', () => {
    const { rec } = recordBot(0, 1, 20);
    const a = replayOn('galerie', 1, rec);
    const b = replayOn('galerie', 2, rec);
    expect(stateHash(a)).not.toBe(stateHash(b));
  });

  it('l’empreinte change dès qu’une entrée change', () => {
    const def = LEVELS[0]!;
    const a = new Game(parseLevel(def), 3);
    const b = new Game(parseLevel(def), 3);
    for (let i = 0; i < 60; i++) {
      a.step(input({ move: { x: 1, y: 0 } }), DT);
      b.step(input({ move: { x: 1, y: i === 30 ? 0.99 : 0 } }), DT);
    }
    expect(stateHash(a)).not.toBe(stateHash(b));
  });

  it('parseReplay rejette les rejeux mal formés', () => {
    const ok = { v: 1, level: 'x', seed: 1, dt: DT, runs: [{ n: 2, input: input() }] };
    expect(parseReplay(JSON.stringify(ok))).not.toBeNull();
    expect(parseReplay('{oups')).toBeNull();
    expect(parseReplay('null')).toBeNull();
    expect(parseReplay(JSON.stringify({ ...ok, v: 2 }))).toBeNull();
    expect(parseReplay(JSON.stringify({ ...ok, dt: 0 }))).toBeNull();
    expect(parseReplay(JSON.stringify({ ...ok, runs: [{ n: 0, input: input() }] }))).toBeNull();
    expect(parseReplay(JSON.stringify({ ...ok, runs: [{ n: 1, input: { ...input(), run: 'oui' } }] }))).toBeNull();
    expect(parseReplay(JSON.stringify({ ...ok, runs: [{ n: 1, input: { ...input(), throwAt: { x: 'a' } } }] }))).toBeNull();
  });
});
