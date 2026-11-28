import { describe, expect, it } from 'vitest';
import { InfiltrationBot } from '../src/bot/bot';
import { ReplayDesk } from '../src/replays';
import { Game } from '../src/sim/game';
import { MAX_REPLAY_BYTES, MAX_REPLAY_STEPS, parseReplay, ReplayPlayer, ReplayRecorder, stateHash } from '../src/sim/replay';
import { idleInput, type SimInput } from '../src/sim/types';
import { caughtScreen, levelsScreen, replayBlock, resultScreen } from '../src/ui/screens';
import { SaveStore } from '../src/save/save';
import type { HeistResult } from '../src/sim/score';
import { parseLevel } from '../src/world/level';
import { LEVELS } from '../src/world/levels';

const DT = 1 / 60;
const step = (move: number): SimInput => ({ ...idleInput(), move: { x: move, y: 0 } });

/** Joue une partie complète « comme l'app » : le bureau des rejeux fournit chaque entrée. */
function playWithDesk(desk: ReplayDesk, levelIndex: number, seed: number): Game {
  const game = new Game(parseLevel(LEVELS[levelIndex]!), seed);
  const bot = new InfiltrationBot(game);
  desk.record(LEVELS[levelIndex]!.id, seed, DT);
  while (game.status === 'playing' && game.stats.time < 1200)
    game.step(
      desk.input(() => bot.next(DT))!,
      DT,
    );
  desk.finish(game);
  return game;
}

/** Regarde un rejeu « comme l'app » jusqu'à la fin de la partie ou du fichier. */
function watchWithDesk(desk: ReplayDesk, text: string): { game: Game; check: string } {
  const r = ReplayDesk.parse(text, LEVELS);
  if (!r.ok) throw new Error(r.error);
  desk.watch(r.replay);
  const game = new Game(parseLevel(LEVELS[r.levelIndex]!), r.replay.seed);
  for (;;) {
    const i = desk.input(() => {
      throw new Error('pendant un rejeu, le joueur n’est jamais lu');
    });
    if (!i) break;
    game.step(i, r.replay.dt);
    if (game.status !== 'playing') break;
  }
  return { game, check: desk.finish(game) };
}

describe('lecture pas à pas (ReplayPlayer)', () => {
  it('déroule chaque plage le bon nombre de fois puis rend null', () => {
    const rec = new ReplayRecorder('x', 1, DT);
    for (let i = 0; i < 3; i++) rec.push(step(1));
    for (let i = 0; i < 2; i++) rec.push(step(-1));
    const p = new ReplayPlayer(rec.replay);
    const seen: number[] = [];
    expect(p.done).toBe(false);
    for (let i = 0; i < 5; i++) seen.push(p.next()!.move.x);
    expect(seen).toEqual([1, 1, 1, -1, -1]);
    expect(p.done).toBe(true);
    expect(p.next()).toBeNull();
    expect(p.next()).toBeNull();
  });
});

describe('export et import de rejeu (interface)', () => {
  it('exporter une partie, la réimporter et la regarder : rejeu fidèle', () => {
    const desk = new ReplayDesk();
    const game = playWithDesk(desk, 0, 1);
    expect(game.status).toBe('escaped');
    const text = desk.exportText(game)!;
    const json = JSON.parse(text) as { hash: string; outcome: string; level: string };
    expect(json.hash).toBe(stateHash(game));
    expect(json.outcome).toBe('escaped');
    expect(json.level).toBe(LEVELS[0]!.id);
    const watched = watchWithDesk(new ReplayDesk(), text);
    expect(watched.check).toBe('faithful');
    expect(watched.game.status).toBe('escaped');
    expect(watched.game.stats).toEqual(game.stats);
  }, 60_000);

  it('un fichier modifié est détecté comme divergent', () => {
    const desk = new ReplayDesk();
    const game = playWithDesk(desk, 0, 2);
    const json = JSON.parse(desk.exportText(game)!) as { seed: number };
    json.seed += 1; // autre graine : la partie ne se déroule plus pareil
    const watched = watchWithDesk(new ReplayDesk(), JSON.stringify(json));
    expect(watched.check).toBe('diverged');
  }, 60_000);

  it('réexporter un rejeu regardé redonne le même fichier', () => {
    const desk = new ReplayDesk();
    const text = desk.exportText(playWithDesk(desk, 0, 1))!;
    const other = new ReplayDesk();
    const { game } = watchWithDesk(other, text);
    expect(other.exportText(game)).toBe(text);
  }, 60_000);

  it('rien à exporter tant qu’aucune partie n’est terminée', () => {
    const desk = new ReplayDesk();
    const game = new Game(parseLevel(LEVELS[0]!), 1);
    expect(desk.exportText(game)).toBeNull();
    desk.record(LEVELS[0]!.id, 1, DT);
    desk.input(() => idleInput());
    expect(desk.exportText(game)).toBeNull();
    expect(desk.watching).toBe(false);
  });

  it('import refusé : JSON invalide, casse inconnu, fichier trop gros ou trop long', () => {
    expect(ReplayDesk.parse('{pas du json', LEVELS)).toEqual({ ok: false, error: expect.stringMatching(/pas un rejeu/) });
    const rec = new ReplayRecorder('casse-imaginaire', 1, DT);
    rec.push(idleInput());
    expect(ReplayDesk.parse(JSON.stringify(rec.replay), LEVELS)).toEqual({
      ok: false,
      error: expect.stringMatching(/casse inconnu/),
    });
    expect(parseReplay(' '.repeat(MAX_REPLAY_BYTES + 1))).toBeNull();
    const long = { v: 1, level: LEVELS[0]!.id, seed: 1, dt: DT, runs: [{ n: MAX_REPLAY_STEPS + 1, input: idleInput() }] };
    expect(parseReplay(JSON.stringify(long))).toBeNull();
    expect(parseReplay(JSON.stringify({ ...long, runs: [] }))).toBeNull();
    const ok = { ...long, runs: [{ n: 10, input: idleInput() }] };
    expect(parseReplay(JSON.stringify(ok))).not.toBeNull();
    expect(parseReplay(JSON.stringify({ ...ok, hash: 'zz' }))).toBeNull();
    expect(parseReplay(JSON.stringify({ ...ok, hash: '0123abcd', outcome: 'caught' }))).not.toBeNull();
    expect(parseReplay(JSON.stringify({ ...ok, outcome: 'gagné' }))).toBeNull();
  });

  it('un rejeu tronqué s’épuise avant la fin de la partie', () => {
    const desk = new ReplayDesk();
    const game = playWithDesk(desk, 0, 1);
    const json = JSON.parse(desk.exportText(game)!) as { runs: unknown[] };
    json.runs = json.runs.slice(0, 3);
    const watched = watchWithDesk(new ReplayDesk(), JSON.stringify(json));
    expect(watched.game.status).toBe('playing');
  }, 60_000);

  it('nom de fichier lisible et sûr', () => {
    expect(ReplayDesk.fileName('galerie', new Date(2026, 10, 28, 9, 5))).toBe('penombre-galerie-20261128-0905.json');
    expect(ReplayDesk.fileName('../x y', new Date(2026, 0, 1, 0, 0))).toBe('penombre-xy-20260101-0000.json');
  });
});

describe('écrans : boutons de rejeu', () => {
  const save = new SaveStore(null);
  const r: HeistResult = {
    stars: 3,
    rank: 'Spectre',
    time: 61,
    loot: 2,
    lootTotal: 2,
    alarms: 0,
    takedowns: 0,
    allLoot: true,
    ghost: true,
  };

  it('l’écran de fin propose l’export ; le verdict n’apparaît qu’après un rejeu regardé', () => {
    const plain = resultScreen(LEVELS[0]!, r, true, false);
    expect(plain).toContain('data-action="export-replay"');
    expect(plain).not.toContain('replay-check');
    const ok = resultScreen(LEVELS[0]!, r, true, false, { watching: true, check: 'faithful' });
    expect(ok).toContain('Rejeu fidèle');
    expect(caughtScreen({ watching: true, check: 'diverged' })).toContain('divergé');
    expect(caughtScreen()).toContain('export-replay');
    expect(replayBlock({ watching: false, check: 'unknown' })).not.toContain('panel-num');
  });

  it('la carte propose l’import et affiche un refus échappé', () => {
    const html = levelsScreen(LEVELS, save, '<b>refusé</b>');
    expect(html).toContain('data-action="import-replay"');
    expect(html).toContain('&lt;b&gt;refusé&lt;/b&gt;');
    expect(levelsScreen(LEVELS, save)).not.toContain('data-testid="notice"');
  });
});
