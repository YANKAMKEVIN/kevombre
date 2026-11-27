import { parseLevel } from '../src/world/level';
import type { LevelDef } from '../src/world/types';
import { Game } from '../src/sim/game';
import { idleInput, type SimInput } from '../src/sim/types';

export function makeDef(map: string[], extra: Partial<LevelDef> = {}): LevelDef {
  return {
    id: 'test',
    name: 'Test',
    subtitle: '',
    brief: [],
    map,
    guards: [],
    gadgets: { pebbles: 2, smoke: 1 },
    parTime: 60,
    hue: 0,
    ...extra,
  };
}

export function makeGame(map: string[], extra: Partial<LevelDef> = {}, seed = 1): Game {
  return new Game(parseLevel(makeDef(map, extra)), seed);
}

export function input(p: Partial<SimInput> = {}): SimInput {
  return { ...idleInput(), ...p };
}

export function run(game: Game, seconds: number, inp: SimInput | (() => SimInput) = idleInput()): void {
  const dt = 1 / 60;
  for (let t = 0; t < seconds && game.status === 'playing'; t += dt) game.step(typeof inp === 'function' ? inp() : inp, dt);
}

export const ROOM = ['##########', '#S.......#', '#........#', '#........#', '#.......E#', '##########'];
